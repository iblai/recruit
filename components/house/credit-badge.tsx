"use client";

import {
  CreditBalance,
  isPlatformNavbarCreditBalanceVisible,
} from "@iblai/iblai-js/web-containers";
import { useSubscriptionConfig } from "@iblai/iblai-js/web-utils";
import config from "@/lib/iblai/config";
import { isTrialUser, loginReturnUrl } from "@/lib/iblai/house-journeys";
import { readTenants, readUserEmail, readUsername } from "@/lib/iblai/tenant";

/** The SDK's rule for the badge: a live admin behind the paywall, or a trial user on the SDK's main platform. */
export function creditBadgeVisible(org: string, isLiveAdmin: boolean, mainKey: string): boolean {
  const tenants = readTenants();
  return isPlatformNavbarCreditBalanceVisible({
    tenantKey: org,
    currentTenant: { key: org, show_paywall: tenants.find((t) => t.key === org)?.show_paywall },
    // The hosted platform's ecommerce switch is on.
    stripeEnabled: true,
    isLiveAdmin,
    userOnFreeTrial: isTrialUser(org, tenants, mainKey),
    mainPlatformKey: mainKey,
    currentUserEmail: readUserEmail(),
    username: readUsername(),
  });
}

/**
 * The OS's credit badge: the plan, the credits and the SDK's checkouts, which return through the
 * sign-in app (house-22, house-23). `sheet` is the phone's, opened from the profile menu.
 */
export function CreditBadge({
  org,
  sheet,
  open,
  onOpenChange,
}: {
  org: string;
  sheet: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { mainTenantKey } = useSubscriptionConfig();
  return (
    <CreditBalance
      tenant={org}
      username={readUsername()}
      mainPlatformKey={mainTenantKey}
      currentUserEmail={readUserEmail()}
      redirectUrl={loginReturnUrl(config.appUrl())}
      sheet={sheet}
      open={open}
      onOpenChange={onOpenChange}
    />
  );
}
