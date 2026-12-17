"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { SidebarInset, SidebarProvider } from "@iblai/iblai-js/web-containers/next";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AccountSheet, AccountSheetProvider } from "@/components/crm/account-sheet";
import { AdminModeProvider, useAdminMode } from "@/components/crm/admin-mode";
import { AppSidebar } from "@/components/crm/app-sidebar";
import { BreadcrumbProvider } from "@/components/crm/breadcrumbs";
import { CommandPaletteProvider } from "@/components/crm/command-palette";
import { CrmScopeGate } from "@/components/crm/scope-gate";
import { TopBar } from "@/components/crm/top-bar";
import {
  AssistantPanel,
  AssistantPanelProvider,
} from "@/components/recruit/chief-of-staff/assistant-panel";
import { CreditsProvider } from "@/components/house/credit-exhaustion";
import { FirstRunGate } from "@/components/house/first-run-gate";
import { OrganizationPreview } from "@/components/house/organization-preview";
import { SampleNotice } from "@/components/house/sample-notice";
import { SwitchFollow } from "@/components/house/switch-follow";
import { UpgradeModal } from "@/components/house/upgrade-modal";
import { LoadingScreen } from "@/components/loading-screen";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import { decideEntry } from "@/lib/iblai/house-journeys";
import { shell } from "@/lib/iblai/native";
import { readCurrentTenantKey, tenantHref } from "@/lib/iblai/tenant";

/**
 * Everything under `/platform/[tenantKey]`: the SDK's sidebar and inset around the top bar and the
 * page. The providers above have already checked the session and the membership.
 */
export default function PlatformLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("shell");
  const { isAdmin, tenantKey, tenants, href } = useSession();
  const sample = useSampleMode();
  // The SDK's provider writes the sidebar's state for seven days; it is read here (nav-06).
  const [sidebarOpen] = useState(() => !/(?:^|; )sidebar_state=false(?:;|$)/.test(document.cookie));
  const router = useRouter();
  // A locked build opens its own platform's home whatever the address names (nat-23).
  const { locked } = shell();
  const away = !!locked && tenantKey !== locked;
  useEffect(() => {
    if (away) router.replace(tenantHref(locked));
  }, [away, locked, router]);
  if (!tenantKey || away) return <LoadingScreen />;
  // A platform they don't belong to is previewed, with no shell (house-12).
  const entry = decideEntry({ routeOrg: tenantKey, stored: readCurrentTenantKey(), tenants });
  if (entry.kind === "preview")
    return <OrganizationPreview platform={tenantKey} home={tenantHref(entry.org)} />;

  // On the community platform everyone browses the sample in Admin mode.
  return (
    <AdminModeProvider isAdmin={isAdmin || sample} tenantKey={tenantKey}>
      <AccountSheetProvider>
        <CreditsProvider>
          <TooltipProvider>
            <CommandPaletteProvider>
              <BreadcrumbProvider>
                {/* The keyboard's first stop on every page (a11y-09). */}
                <a
                  href="#main-content"
                  className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:text-gray-900 focus:shadow-md focus:ring-1 focus:ring-gray-300"
                >
                  {t("skipToContent")}
                </a>
                <SidebarProvider defaultOpen={sidebarOpen} className="min-h-0">
                  <AppSidebar />
                  <AccountSheet />
                  {/* The shell fills the safe area; the body carries the insets as padding. */}
                  <SidebarInset
                    asChild
                    className="flex h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-w-0 flex-col overflow-hidden bg-[var(--sidebar-bg,#fafbfc)]"
                  >
                    <div>
                      <AssistantPanelProvider>
                        <TopBar />
                        <SwitchFollow />
                        {sample ? <SampleNotice /> : null}
                        <div className="flex min-h-0 flex-1">
                          <AdminGate>
                            <main
                              id="main-content"
                              tabIndex={-1}
                              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden outline-none"
                            >
                              <FirstRunGate isAdmin={isAdmin} onboarding={href("/onboarding")}>
                                <CrmScopeGate>{children}</CrmScopeGate>
                              </FirstRunGate>
                            </main>
                          </AdminGate>
                          <AssistantPanel />
                        </div>
                      </AssistantPanelProvider>
                      <UpgradeModal />
                    </div>
                  </SidebarInset>
                </SidebarProvider>
              </BreadcrumbProvider>
            </CommandPaletteProvider>
          </TooltipProvider>
        </CreditsProvider>
      </AccountSheetProvider>
    </AdminModeProvider>
  );
}

// The admin pages and the conversation list; one conversation stays open to its counselor.
// Settings opens to CRM Managers too, so it decides its own access (FR-090).
const ADMIN_PAGES = /\/platform\/[^/]+\/((admin|recruit|scoreboard)(\/|$)|conversations\/?$)/;

/** The admin pages need Admin mode (reference: The admin gate); anyone else, or a switch out of it, goes Home. */
function AdminGate({ children }: { children: ReactNode }) {
  const { adminMode } = useAdminMode();
  const { href } = useSession();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const blocked = ADMIN_PAGES.test(pathname) && !adminMode;

  useEffect(() => {
    if (blocked) router.replace(href());
  }, [blocked, router, href]);

  return blocked ? null : <>{children}</>;
}
