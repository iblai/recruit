"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { useTranslations } from "next-intl";
import { ShieldCheck, UserPlus, X } from "lucide-react";
import { InviteUserDialog, InvitedUsersDialog } from "@iblai/iblai-js/web-containers";
import { Account } from "@iblai/iblai-js/web-containers/next";
import {
  selectRbacPermissions,
  useSubscriptionConfig,
  type Tenant,
} from "@iblai/iblai-js/web-utils";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/crm/page-header";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import type { IblaiRootState } from "@/store/iblai-store";
import { openHouseUpgrade } from "@/store/upgrade-reason";

/** Users & roles: the SDK's management surface, where the CRM roles are given (US14). */
export default function UsersAndRolesPage() {
  const t = useTranslations("members");
  const router = useRouter();
  const dispatch = useDispatch();
  const sample = useSampleMode();
  const { tenantKey, tenants, username, email, isAdmin, href } = useSession();
  const rbacPermissions = useSelector((s: IblaiRootState) => selectRbacPermissions(s)) ?? {};
  const { mainTenantKey } = useSubscriptionConfig();
  const [inviting, setInviting] = useState(false);
  const [pending, setPending] = useState(false);

  // The community platform's people are never shown here (mem-09).
  useEffect(() => {
    if (!sample) return;
    openHouseUpgrade(dispatch);
    router.replace(href());
  }, [sample, dispatch, router, href]);
  if (sample) return null;

  // The SDK's surface has no close of its own at 3.5.0: this one goes Home (mem-04).
  const close = () => router.push(href());

  return (
    <>
      <PageHeader
        icon={<ShieldCheck />}
        title={t("title")}
        description={t("description")}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setPending(true)}>
              {t("pending")}
            </Button>
            <Button size="sm" className="ibl-button-primary" onClick={() => setInviting(true)}>
              <UserPlus data-icon="inline-start" aria-hidden /> {t("invite")}
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={t("close")} onClick={close}>
              <X aria-hidden />
            </Button>
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        <Account
          tenant={tenantKey}
          tenants={tenants as unknown as Tenant[]}
          username={username}
          email={email}
          mainPlatformKey={mainTenantKey}
          isAdmin={isAdmin}
          authURL={config.authUrl()}
          currentPlatformBaseDomain={config.platformBaseDomain()}
          currentSPA="recruit"
          onInviteClick={() => setInviting(true)}
          onClose={close}
          targetTab="management"
          showPlatformName
          useGravatarPicFallback
          enableRbac={config.enableRBAC()}
          rbacPermissions={rbacPermissions}
          onboardingBasePath={`${config.appUrl()}${href()}`}
        />
      </div>
      <InviteUserDialog isOpen={inviting} onClose={() => setInviting(false)} tenant={tenantKey} />
      {pending ? <InvitedUsersDialog onClose={() => setPending(false)} tenant={tenantKey} /> : null}
    </>
  );
}
