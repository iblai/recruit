"use client";

import { useTranslations } from "next-intl";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAdminMode } from "@/components/crm/admin-mode";
import { cn } from "@/lib/utils";

/** The User / Admin switch for a platform's admins; nothing for members. */
export function AdminModeSwitch({ className }: { className?: string }) {
  const t = useTranslations("shell");
  const { isAdmin, adminMode, setAdminMode } = useAdminMode();
  if (!isAdmin) return null;
  return (
    <div className={cn("flex items-center gap-2 text-sm font-medium text-[#646464]", className)}>
      <span className={adminMode ? "" : "text-[#0058cc]"}>{t("userMode")}</span>
      <Tooltip>
        <TooltipTrigger
          render={
            <Switch
              id="admin-mode"
              checked={adminMode}
              onCheckedChange={setAdminMode}
              aria-label={t("adminModeLabel")}
              className="data-[checked]:bg-[#0058cc]"
            />
          }
        />
        <TooltipContent side="bottom">{t("adminModeTip")}</TooltipContent>
      </Tooltip>
      <span className={adminMode ? "text-[#0058cc]" : ""}>{t("adminMode")}</span>
    </div>
  );
}
