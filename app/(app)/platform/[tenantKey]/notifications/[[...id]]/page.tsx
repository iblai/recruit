"use client";

import { useParams } from "next/navigation";
import { useSelector } from "react-redux";
import { useTranslations } from "next-intl";
import { Bell } from "lucide-react";
import { NotificationDisplay } from "@iblai/iblai-js/web-containers";
import { selectRbacPermissions } from "@iblai/iblai-js/web-utils";
import { useAdminMode } from "@/components/crm/admin-mode";
import { PageHeader } from "@/components/crm/page-header";
import { useSession } from "@/hooks/use-session";
import type { IblaiRootState } from "@/store/iblai-store";

/** The SDK's notifications, list and detail, for this platform (US23). */
export default function NotificationsPage() {
  const t = useTranslations("notifications");
  const params = useParams<{ id?: string[] }>();
  const { tenantKey, username, isAdmin } = useSession();
  const { adminMode } = useAdminMode();
  const permissions = useSelector((s: IblaiRootState) => selectRbacPermissions(s)) ?? {};
  const userMode = isAdmin && !adminMode;

  return (
    <>
      <PageHeader icon={<Bell />} title={t("title")} description={t("description")} />
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Alerts and sending follow the platform's permissions, never in User mode; a remount
            on a switch keeps an open Alerts tab from outliving it. */}
        <NotificationDisplay
          key={String(userMode)}
          org={tenantKey}
          userId={username}
          isAdmin={isAdmin && adminMode}
          enableRbac
          rbacPermissions={userMode ? {} : permissions}
          selectedNotificationId={params?.id?.[0]}
          className="min-h-0 flex-1"
        />
      </div>
    </>
  );
}
