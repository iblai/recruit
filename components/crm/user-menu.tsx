"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { UserProfileDropdown } from "@iblai/iblai-js/web-containers/next";
import {
  selectRbacPermissions,
  useSubscriptionConfig,
  useTenantMetadata,
  type Tenant,
} from "@iblai/iblai-js/web-utils";
import { useAdminMode } from "@/components/crm/admin-mode";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import { handleLogout } from "@/lib/iblai/auth-utils";
import { shell } from "@/lib/iblai/native";
import { platformName } from "@/lib/iblai/platform-name";
import { readTenants, type TenantEntry } from "@/lib/iblai/tenant";
import type { IblaiRootState } from "@/store/iblai-store";

/**
 * The SDK's profile menu: profile, the Account tab for admins, the platform's name and the
 * chooser, Help and Log out (nav-15). On a phone it is the SDK's sheet, which also holds the
 * User / Admin picker and, when the badge shows, the credits (`onCredits`).
 */
export function UserMenu({ onCredits }: { onCredits?: () => void }) {
  const { tenantKey, username, email, isAdmin, tenants, href } = useSession();
  const { adminMode, setAdminMode } = useAdminMode();
  const router = useRouter();
  const rbacPermissions = useSelector((s: IblaiRootState) => selectRbacPermissions(s));
  const { metadata } = useTenantMetadata({ org: tenantKey });
  const { locked } = shell();
  const { mainTenantKey } = useSubscriptionConfig();
  // The SDK prints `platform_name`: a platform without one reads "Platform <key>".
  const named = (t: TenantEntry) => ({ ...t, platform_name: platformName(t.key, t) });

  const onTenantUpdate = useCallback(
    (tenant: Tenant) => {
      localStorage.setItem(
        "tenants",
        JSON.stringify(readTenants().map((t) => (t.key === tenant.key ? { ...t, ...tenant } : t))),
      );
      if (tenant.key === tenantKey) localStorage.setItem("current_tenant", JSON.stringify(tenant));
      router.refresh();
    },
    [router, tenantKey],
  );

  return (
    <UserProfileDropdown
      email={email}
      mainPlatformKey={mainTenantKey}
      username={username || undefined}
      userIsAdmin={isAdmin}
      userIsStudent={false}
      tenantKey={tenantKey}
      userTenants={tenants.map(named) as unknown as Tenant[]}
      showProfileTab
      showAccountTab={isAdmin}
      // A locked build has no way to another platform (nat-22); the chooser lists its own (sw-01).
      showTenantSwitcher={!locked}
      showOrganizationsLink={!locked}
      showHelpLink
      showLogoutButton
      // Renders nothing on a desktop; lets the phone sheet carry the User / Admin picker.
      showLearnerModeSwitch
      showPlatformName
      helpCenterUrl={config.helpCenterUrl()}
      enableGravatarOnProfilePic={config.enableGravatarOnProfilePic()}
      currentSPA="recruit"
      currentPlan=""
      metadata={
        metadata as
          | { support_url?: string; help_center_url?: string; show_help?: boolean }
          | undefined
      }
      // Read from the stored platforms, so never pending: a platform without metadata keeps Help.
      metadataLoaded
      authURL={config.authUrl()}
      currentPlatformBaseDomain={config.platformBaseDomain()}
      // Off, the SDK lets everyone through: a non-admin's platform row follows the platform's roles (sw-06).
      enableRbac={config.enableRBAC() || !isAdmin}
      rbacPermissions={rbacPermissions ?? {}}
      onboardingBasePath={`${config.appUrl()}${href()}`}
      onLogout={() => handleLogout()}
      onTenantUpdate={onTenantUpdate}
      onAccountDeleted={() => handleLogout()}
      enableMemoryTab={false}
      accountSheet={{
        onCreditsClick: onCredits,
        adminView: { on: adminMode, onChange: setAdminMode },
      }}
    />
  );
}
