"use client";

import { Suspense, useEffect, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import { useTranslations } from "next-intl";
import {
  CalendarClock,
  Filter,
  Info,
  Palette,
  Plug,
  Radio,
  Settings,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { selectRbacPermissions } from "@iblai/iblai-js/web-utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminMode } from "@/components/crm/admin-mode";
import { PageHeader } from "@/components/crm/page-header";
import { AboutTab } from "@/components/crm/settings/about-tab";
import { LeadSourcesTab } from "@/components/crm/settings/lead-sources-tab";
import { PipelinesTab } from "@/components/crm/settings/pipelines-tab";
import { LoadError } from "@/components/crm/load-error";
import { BrandingTab } from "@/components/recruit/settings/branding-tab";
import { ChiefOfStaffTab } from "@/components/recruit/settings/chief-of-staff-tab";
import { ConnectorsTab } from "@/components/recruit/settings/connectors-tab";
import { ScheduleTab } from "@/components/recruit/settings/schedule-tab";
import { LoadingScreen } from "@/components/loading-screen";
import { usePermissionsLoaded } from "@/providers/iblai-providers";
import { useSession } from "@/hooks/use-session";
import { settingsAccess } from "@/lib/crm/pipelines";
import type { IblaiRootState } from "@/store/iblai-store";

type TabKey = "agent" | "schedule" | "connectors" | "pipelines" | "sources" | "branding" | "about";

// The seven tabs in order; `admin` ones are for admins in Admin mode only.
const TABS: { key: TabKey; icon: LucideIcon; admin?: true }[] = [
  { key: "agent", icon: Sparkles, admin: true },
  { key: "schedule", icon: CalendarClock, admin: true },
  { key: "connectors", icon: Plug, admin: true },
  { key: "pipelines", icon: Filter },
  { key: "sources", icon: Radio },
  { key: "branding", icon: Palette, admin: true },
  { key: "about", icon: Info },
];

export default function SettingsPage() {
  return (
    <Suspense fallback={<LoadingScreen className="min-h-0 flex-1" />}>
      <SettingsView />
    </Suspense>
  );
}

/**
 * Settings (FR-090): every tab for an admin in Admin mode, everyone on the community platform
 * included; Funnels, Sources and About for a CRM Manager; Home for anyone else.
 */
function SettingsView() {
  const t = useTranslations("settings");
  const tn = useTranslations("nav");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { tenantKey, href } = useSession();
  const { isAdmin, adminMode } = useAdminMode();
  const permissions = useSelector((s: IblaiRootState) => selectRbacPermissions(s));
  const access = settingsAccess(permissions, tenantKey, { isAdmin, adminMode });
  const permissionsLoaded = usePermissionsLoaded();

  // Also when an admin switches to User mode here (set-03).
  useEffect(() => {
    if (access === "none") router.replace(href());
  }, [access, router, href]);

  // A member's permissions arrive after the page renders; a failed read says so.
  if (access === undefined && permissionsLoaded)
    return (
      <LoadError error={null} onRetry={() => window.location.reload()} className="m-4 md:m-6" />
    );
  if (access === undefined) return <LoadingScreen className="min-h-0 flex-1" />;
  if (access === "none") return null;

  const content: Partial<Record<TabKey, ReactNode>> = {
    agent: <ChiefOfStaffTab />,
    schedule: <ScheduleTab />,
    connectors: <ConnectorsTab />,
    pipelines: <PipelinesTab />,
    sources: <LeadSourcesTab />,
    branding: <BrandingTab />,
    about: <AboutTab manageRoles={access === "all"} />,
  };
  const tabs = TABS.filter(({ key, admin }) => content[key] && (access === "all" || !admin));
  // An unknown tab, or one this user can't open, opens the first.
  const tab = tabs.find(({ key }) => key === searchParams.get("tab")) ?? tabs[0];
  const open = (key: TabKey) =>
    router.replace(key === tabs[0].key ? href("/settings") : `${href("/settings")}?tab=${key}`);

  return (
    <>
      <PageHeader icon={<Settings />} title={tn("settings")} description={t("description")} />
      <div className="flex-1 overflow-auto p-4 md:p-6">
        <Tabs value={tab.key} onValueChange={(key) => open(key as TabKey)} className="gap-4">
          <TabsList variant="line" className="h-9 border-b border-gray-200 pb-1">
            {tabs.map(({ key, icon: Icon }) => (
              <TabsTrigger key={key} value={key}>
                <Icon aria-hidden /> {t(`tabs.${key}`)}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map(({ key }) => (
            <TabsContent key={key} value={key}>
              {content[key]}
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </>
  );
}
