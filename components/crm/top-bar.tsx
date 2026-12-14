"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Menu, PanelLeft } from "lucide-react";
import { NotificationDropdown } from "@iblai/iblai-js/web-containers";
import { useSidebar } from "@iblai/iblai-js/web-containers/next";
import { useSubscriptionConfig } from "@iblai/iblai-js/web-utils";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAdminMode } from "@/components/crm/admin-mode";
import { AdminModeSwitch } from "@/components/crm/admin-mode-switch";
import { Breadcrumbs } from "@/components/crm/breadcrumbs";
import { UserMenu } from "@/components/crm/user-menu";
import { CreditBadge, creditBadgeVisible } from "@/components/house/credit-badge";
import { AssistantToggle } from "@/components/recruit/chief-of-staff/assistant-panel";
import { useSession } from "@/hooks/use-session";

/**
 * The OS navbar's shape and type (h-16, white, `#D0E0FF` hairline, the system font at 14 px): the
 * sidebar toggle and the breadcrumbs; then the Admin switch, the credit badge, the SDK's bell and
 * profile menu. On a phone the switch and the badge move into the profile menu's sheet.
 */
export function TopBar() {
  const t = useTranslations("shell");
  const router = useRouter();
  const { tenantKey, username, isAdmin, href } = useSession();
  const { adminMode } = useAdminMode();
  const { toggleSidebar, isMobile } = useSidebar();
  const [creditsOpen, setCreditsOpen] = useState(false);
  const { mainTenantKey } = useSubscriptionConfig();
  const credits = creditBadgeVisible(tenantKey, isAdmin && adminMode, mainTenantKey);

  return (
    <header className="z-10 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#D0E0FF] bg-white pr-3 pl-2 font-[ui-sans-serif,system-ui,sans-serif] md:pr-4">
      <div className="flex min-w-0 items-center gap-1">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="cursor-pointer text-[#646464]"
                onClick={toggleSidebar}
                aria-label={t("toggleSidebar")}
              />
            }
          >
            {isMobile ? <Menu className="size-5" /> : <PanelLeft className="size-5" />}
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("toggleSidebarTip")}</TooltipContent>
        </Tooltip>
        <Breadcrumbs />
      </div>
      <div className="flex shrink-0 items-center gap-2 md:gap-4">
        <AssistantToggle />
        <AdminModeSwitch className="hidden md:flex" />
        {credits ? (
          <CreditBadge
            org={tenantKey}
            sheet={isMobile}
            open={creditsOpen}
            onOpenChange={setCreditsOpen}
          />
        ) : null}
        {tenantKey && username ? (
          <NotificationDropdown
            org={tenantKey}
            userId={username}
            onViewNotifications={(id?: string) =>
              router.push(href(id ? `/notifications/${encodeURIComponent(id)}` : "/notifications"))
            }
          />
        ) : null}
        <UserMenu onCredits={credits ? () => setCreditsOpen(true) : undefined} />
      </div>
    </header>
  );
}
