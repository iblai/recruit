"use client";

/**
 * The signed-in app's provider chain, as the OS runs it:
 *
 *   Redux > next-intl (English) > AuthProvider > TenantProvider > {children}
 *
 * - AuthProvider: no session that hasn't expired → the sign-in app. The sign-in landings and the
 *   error notices need none.
 * - TenantProvider: the platform in the address against the one the session is scoped to; when
 *   they differ it signs in again for the address's platform.
 *
 * The platform asked for is the address's when the user belongs to it, else their own: a platform
 * they lack is previewed by the platform layout, never joined from a link.
 */

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Provider as ReduxProvider, useDispatch } from "react-redux";
import { useParams, usePathname, useRouter } from "next/navigation";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import {
  initializeDataLayer,
  useGetUserTenantsQuery,
  useLazyGetUserTenantsQuery,
} from "@iblai/iblai-js/data-layer";
import {
  AuthProvider,
  ServiceWorkerProvider,
  TenantProvider,
  useTenantSwitchSync,
  refreshTenantSwitchLock,
  isTenantSwitchInProgress,
  deleteCookieOnAllDomains,
  updateRbacPermissions,
  type Tenant,
} from "@iblai/iblai-js/web-utils";
import { WebContainersI18nProvider } from "@iblai/iblai-js/web-containers/next";
import { Toaster } from "sonner";
import { ErrorNotice } from "@/components/error-notice";
import { RadixPointerEventsGuard } from "@/components/radix-pointer-events-guard";
import { LoadingScreen } from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import { iblaiStore } from "@/store/iblai-store";
import { storageService } from "@/lib/iblai/storage-service";
import config from "@/lib/iblai/config";
import { bodyOf, dispatchCreditsExhausted } from "@/lib/iblai/credits";
import { signInIfSessionEnded } from "@/lib/iblai/session-check";
import { readStoredTenantKey, readTenants, readUsername } from "@/lib/iblai/tenant";
import { decideEntry } from "@/lib/iblai/house-journeys";
import { readShell, type Shell } from "@/lib/iblai/native";
import { redirectToAuthSpa, handleTenantSwitch, LOCAL_STORAGE_KEYS } from "@/lib/iblai/auth-utils";
import messages from "@/messages/en.json";

// The SDK logs the session tokens with console.log; production keeps warnings and errors (FR-016).
if (process.env.NODE_ENV === "production" && typeof window !== "undefined") {
  console.log = console.info = console.debug = () => {};
}

/** The routes that need no session (`false` = public). */
const PUBLIC_ROUTES = new Map<RegExp, () => Promise<boolean>>([
  [/^\/sso-login/, async () => false],
  [/^\/mobile-sso-login/, async () => false],
  [/^\/error\/[0-9]+/, async () => false],
]);
const isPublicRoute = (pathname: string) => [...PUBLIC_ROUTES.keys()].some((r) => r.test(pathname));

// Dates read in the viewer's own zone; the server renders only the spinner, so nothing mismatches.
const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const save = (key: string, value: unknown) =>
  localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));

/** The service worker's offline page in recruit's words (nat-16); it keeps them for a cold start. */
function OfflineCopy() {
  const t = useTranslations("offline");
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const copy = { title: t("title"), body: t("body"), retry: t("retry") };
    void navigator.serviceWorker.ready.then((r) =>
      r.active?.postMessage({ type: "SET_COPY", copy }),
    );
  }, [t]);
  return null;
}

const PermissionsLoaded = createContext(false);
/** Whether the SDK has reported the platform permissions, whatever it found. */
export const usePermissionsLoaded = () => useContext(PermissionsLoaded);

function Providers({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const params = useParams<{ tenantKey?: string }>();
  const dispatch = useDispatch();
  const t = useTranslations("auth");
  const tShell = useTranslations("shell");
  // The SDK reports the platform permissions once, as `undefined` when the read failed.
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);
  const routeTenant = params?.tenantKey ? decodeURIComponent(params.tenantKey) : "";
  const skip = isPublicRoute(pathname);

  // Before any child renders, so the SDK's queries know the platform's addresses on their first call.
  const [isInitialized] = useState(() => {
    if (typeof window === "undefined") return false;
    initializeDataLayer(
      config.dmUrl(),
      config.lmsUrl(),
      config.legacyLmsUrl(),
      storageService,
      // The DM answers an ended session 403 on most views: a refusal asks whether it ended (auth-21).
      // Spent credits go to the platform page's handler (spec 002, FR-C01).
      {
        401: () => void redirectToAuthSpa(undefined, undefined, true),
        402: (error: unknown) => dispatchCreditsExhausted(bodyOf(error)),
        403: () => void signInIfSessionEnded(),
      },
      undefined,
      undefined,
      // LMS calls (the Profile save) go through the DM's edX proxy: sign-ins carry no edX token.
      { edxProxy: true },
    );
    return true;
  });

  // The server and the first client render both show the loading screen: no hydration mismatch.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // The shell's lock and purchase rule, read before anything decides a platform.
  const [shell, setShell] = useState<Shell>();
  useEffect(() => void readShell().then(setShell), []);

  // Landing from a switch: clear its cookie, hold the lock so a stale tab can't revert it, and
  // follow switches made in other tabs.
  useEffect(() => {
    deleteCookieOnAllDomains("ibl_tenant_switching", window.location.hostname);
    refreshTenantSwitchLock();
  }, []);
  useTenantSwitchSync();

  const username = useMemo(() => (mounted ? readUsername() : ""), [mounted]);
  const storedTenant = useMemo(() => (mounted ? readStoredTenantKey() : ""), [mounted]);

  // The memberships, before the SDK could attempt a join from a link: what the sign-in stored, else
  // one read, whose failure says so (auth-07). A fresh profile has no session to ask with.
  const storedTenants = useMemo(() => (mounted ? readTenants() : []), [mounted]);
  const needFetch = mounted && !skip && !!username && storedTenants.length === 0;
  const memberships = useGetUserTenantsQuery({ username }, { skip: !needFetch });
  // The SDK's provider signs out when it can't join the address's platform, and its own failed
  // memberships read looks the same to it: the list is read again here and decides (auth-22).
  const [readAgain, again] = useLazyGetUserTenantsQuery();
  const [gaveUpOn, setGaveUpOn] = useState<string | null>(null);
  const gaveUp = gaveUpOn !== null;
  const fresh = gaveUp ? again : memberships;
  const tenants = gaveUp || needFetch ? fresh.data : storedTenants;
  const failed = (gaveUp || needFetch) && fresh.isError && !fresh.isFetching;
  // An outage, not a refusal: the provider's next failed join comes here again, not to its 403.
  useEffect(() => {
    if (gaveUpOn && failed) sessionStorage.removeItem(`tenant_access_attempt_${gaveUpOn}`);
  }, [gaveUpOn, failed]);
  const requestedTenant =
    tenants && shell
      ? decideEntry({ routeOrg: routeTenant, stored: storedTenant, tenants, locked: shell.locked })
          .org
      : "";

  // The session mirrors into the cross-app `ibl_*` cookies on real hosts only: on localhost every
  // dev server shares them, and on *.iblai.me they belong to unrelated apps.
  const enableStorageSync =
    typeof window !== "undefined" &&
    !/^(localhost|127\.0\.0\.1|\[::1\])$|\.iblai\.me$/.test(window.location.hostname);

  const loading = <LoadingScreen />;
  if (!isInitialized || !mounted || !shell) return loading;
  if (failed) {
    return (
      <main className="flex min-h-dvh flex-col bg-[var(--sidebar-bg,#fafbfc)]">
        <ErrorNotice title={t("platformsFailed")}>
          <Button
            variant="outline"
            onClick={() => void (gaveUp ? readAgain({ username }) : memberships.refetch())}
          >
            {t("tryAgain")}
          </Button>
        </ErrorNotice>
      </main>
    );
  }
  // While the list is read again the provider is gone, and starts over on what it says.
  if (!tenants || (gaveUp && again.isFetching)) return loading;

  return (
    <>
      <RadixPointerEventsGuard />
      <Toaster
        position="bottom-right"
        richColors
        closeButton
        containerAriaLabel={tShell("toasts")}
      />
      <ServiceWorkerProvider basePath="">
        <OfflineCopy />
        <AuthProvider
          skip={skip}
          redirectToAuthSpa={(redirectTo, platformKey, logout, saveRedirect) =>
            void redirectToAuthSpa(redirectTo, platformKey, logout, saveRedirect)
          }
          username={username}
          pathname={pathname}
          storageService={storageService}
          middleware={PUBLIC_ROUTES}
          enableStorageSync={enableStorageSync}
          fallback={loading}
        >
          <TenantProvider
            skip={skip}
            // The platform comes from the address, never from a custom domain.
            skipCustomDomainCheck
            currentTenant={storedTenant}
            requestedTenant={requestedTenant}
            username={username}
            saveCurrentTenant={(t: Tenant) => {
              save(LOCAL_STORAGE_KEYS.CURRENT_TENANT, t);
              save(LOCAL_STORAGE_KEYS.TENANT, t.key);
            }}
            saveUserTenants={(t: Tenant[]) => save(LOCAL_STORAGE_KEYS.TENANTS, t)}
            saveVisitingTenant={(t: Tenant) => save(LOCAL_STORAGE_KEYS.VISITING_TENANT, t)}
            removeVisitingTenant={() => localStorage.removeItem(LOCAL_STORAGE_KEYS.VISITING_TENANT)}
            saveTenant={(t: string) => save(LOCAL_STORAGE_KEYS.TENANT, t)}
            handleTenantSwitch={(tenant: string, saveRedirect: boolean) =>
              handleTenantSwitch(tenant, saveRedirect)
            }
            redirectToAuthSpa={(redirectTo, platformKey, logout, saveRedirect) => {
              if (!logout)
                return void redirectToAuthSpa(redirectTo, platformKey, logout, saveRedirect);
              // Its failed join. An ended session fails it too, and that one does sign in again.
              void signInIfSessionEnded().then((ended) => {
                if (ended) return;
                setGaveUpOn(requestedTenant);
                void readAgain({ username });
              });
            }}
            onAuthFailure={(reason: string) => {
              console.error("[TenantProvider] Auth failure:", reason);
              // An ended session fails the join too: the 403 notice only while it holds.
              void signInIfSessionEnded().then((ended) => {
                if (!ended) router.push("/error/403");
              });
            }}
            onLoadPlatformPermissions={(permissions) => {
              dispatch(
                updateRbacPermissions(
                  (permissions ?? {}) as Parameters<typeof updateRbacPermissions>[0],
                ),
              );
              setPermissionsLoaded(true);
            }}
            onTenantMismatch={() => {
              // A stale tab sees its old address against the new session during a switch: no ping-pong.
              if (isTenantSwitchInProgress()) return;
              window.location.href = "/";
            }}
            fallback={loading}
          >
            <PermissionsLoaded.Provider value={permissionsLoaded}>
              {children}
            </PermissionsLoaded.Provider>
          </TenantProvider>
        </AuthProvider>
      </ServiceWorkerProvider>
    </>
  );
}

export function IblaiProviders({ children }: { children: ReactNode }) {
  return (
    <ReduxProvider store={iblaiStore}>
      {/* English only, the SDK's parts included (constitution V). */}
      <NextIntlClientProvider locale="en" messages={messages} timeZone={localTimeZone}>
        <WebContainersI18nProvider locale="en">
          <Providers>{children}</Providers>
        </WebContainersI18nProvider>
      </NextIntlClientProvider>
    </ReduxProvider>
  );
}
