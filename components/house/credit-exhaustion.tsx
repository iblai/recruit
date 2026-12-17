"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSelector } from "react-redux";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useLazyGetAccountBillingInfoQuery } from "@iblai/iblai-js/data-layer";
import { UpgradePackageModal } from "@iblai/iblai-js/web-containers";
import {
  SubscriptionConfigProvider,
  use402ErrorCheck,
  useSubscriptionConfig,
} from "@iblai/iblai-js/web-utils";
import { useOpenAccount } from "@/components/crm/account-sheet";
import { useAdminMode } from "@/components/crm/admin-mode";
import { LoadingScreen } from "@/components/loading-screen";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import {
  CREDITS_EVENT,
  REPEAT_WINDOW_MS,
  billingOn,
  currentPlanKey,
  repeatGate,
  type CreditsExhausted,
} from "@/lib/iblai/credits";
import { loginReturnUrl } from "@/lib/iblai/house-journeys";
import { platformName } from "@/lib/iblai/platform-name";

type Step = "picker" | "noPaywall" | null;

type State = {
  subscription?: { openPricingModal?: boolean; openContactAdminModal?: boolean };
  appleRestriction?: { openAppleRestrictionModal?: boolean };
};

const OpenBillingContext = createContext<(() => void) | null>(null);

/**
 * The one handler for spent credits on a platform page (spec 002, contracts/credits-handler.md):
 * the SDK decides the next step, and an admin's opens here, never in another app.
 */
export function CreditsProvider({ children }: { children: ReactNode }) {
  const { tenantKey, currentTenant } = useSession();
  const [step, setStep] = useState<Step>(null);
  const on = billingOn(currentTenant ?? { key: tenantKey }, true);
  const openBillingTab = useCallback(() => setStep(on ? "picker" : "noPaywall"), [on]);
  const close = useCallback(() => setStep(null), []);
  const subscription = useMemo(
    () => ({ stripeEnabled: true, supportEmail: config.supportEmail(), openBillingTab }),
    [openBillingTab],
  );
  return (
    <SubscriptionConfigProvider config={subscription}>
      <OpenBillingContext.Provider value={openBillingTab}>
        {children}
        <RefusalListener stepOpen={step !== null} />
        {step === "picker" ? <ChangePlan onClose={close} /> : null}
        <NoPaywallNotice open={step === "noPaywall"} onClose={close} />
      </OpenBillingContext.Provider>
    </SubscriptionConfigProvider>
  );
}

/** The admin's next step, for an SDK component that takes `navigateToAdminBilling`. */
export function useOpenBilling(): () => void {
  const open = useContext(OpenBillingContext);
  if (!open) throw new Error("useOpenBilling is used outside CreditsProvider.");
  return open;
}

/** Hands each `creditsexhausted` event to the SDK, once a second and never over an open step (FR-C06). */
function RefusalListener({ stepOpen }: { stepOpen: boolean }) {
  const { handle402Error } = use402ErrorCheck();
  const flagOpen = useSelector(
    (s: State) =>
      !!(
        s.subscription?.openPricingModal ||
        s.subscription?.openContactAdminModal ||
        s.appleRestriction?.openAppleRestrictionModal
      ),
  );
  const latest = useRef({ open: false, handle402Error });
  useEffect(() => {
    latest.current = { open: stepOpen || flagOpen, handle402Error };
  });
  useEffect(() => {
    const pass = repeatGate(REPEAT_WINDOW_MS);
    const onRefusal = (event: Event) => {
      const detail = (event as CustomEvent<CreditsExhausted | undefined>).detail;
      if (detail?.type !== "credits.exhausted" || latest.current.open || !pass(Date.now())) return;
      const { error, message, pricing_table } = detail;
      void latest.current.handle402Error({ error, message, pricing_table });
    };
    document.addEventListener(CREDITS_EVENT, onRefusal);
    return () => document.removeEventListener(CREDITS_EVENT, onRefusal);
  }, []);
  return null;
}

/** The SDK's plan picker in change mode, opened once the platform's plan is read (FR-C03, FR-C04). */
function ChangePlan({ onClose }: { onClose: () => void }) {
  const t = useTranslations("credits");
  const { tenantKey, email } = useSession();
  const { mainTenantKey } = useSubscriptionConfig();
  const { adminMode, setAdminMode } = useAdminMode();
  const openAccount = useOpenAccount();
  const [readBilling] = useLazyGetAccountBillingInfoQuery();
  // `undefined` while the plan is read; `null` when no card is the platform's.
  const [plan, setPlan] = useState<string | null>();

  useEffect(() => {
    let live = true;
    readBilling({ platform_key: tenantKey })
      .unwrap()
      .then(
        (billing) => {
          if (live) setPlan(currentPlanKey(billing, mainTenantKey));
        },
        () => {
          if (!live) return;
          toast.error(t("planFailed"));
          onClose();
        },
      );
    return () => {
      live = false;
    };
  }, [readBilling, tenantKey, mainTenantKey, t, onClose]);

  if (plan === undefined) return <LoadingScreen overlay className="bg-black/10" />;
  return (
    <UpgradePackageModal
      open
      onClose={onClose}
      redirectUrl={loginReturnUrl(config.appUrl())}
      sourcePlatformKey={tenantKey}
      mainPlatformKey={mainTenantKey}
      currentUserEmail={email}
      currentPlanKey={plan}
      // The read refreshes the credit badge's copy of the plan too.
      onPlanChanged={() => void readBilling({ platform_key: tenantKey })}
      onAddCredits={() => {
        onClose();
        if (!adminMode) setAdminMode(true);
        openAccount("billing");
      }}
    />
  );
}

/** cred-07: on a platform with billing off, ibl.ai adds the credits. */
function NoPaywallNotice({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations("credits.noPaywall");
  const tShell = useTranslations("shell");
  const { tenantKey, currentTenant } = useSession();
  const platform = platformName(tenantKey, currentTenant);
  const contact = t("contact");
  const subject = encodeURIComponent(t("subject", { platform }));
  const body = encodeURIComponent(t("mailBody", { platform, key: tenantKey }));
  const mail = `mailto:${config.supportEmail()}?subject=${subject}&body=${body}`;
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title", { platform })}</AlertDialogTitle>
          <AlertDialogDescription>{t("body")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tShell("close")}</AlertDialogCancel>
          <AlertDialogAction render={<a href={mail} aria-label={contact} />} onClick={onClose}>
            {contact}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
