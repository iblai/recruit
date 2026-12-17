"use client";

import { useDispatch, useSelector } from "react-redux";
import { useTranslations } from "next-intl";
import {
  AppleRestrictionModal,
  ContactAdminModal,
  UpgradePackageModal,
} from "@iblai/iblai-js/web-containers";
import {
  setOpenAppleRestrictionModal,
  setOpenContactAdminModal,
  setOpenPricingModal,
  useSubscriptionConfig,
} from "@iblai/iblai-js/web-utils";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import { createPlatformUrl, loginReturnUrl } from "@/lib/iblai/house-journeys";
import { shell } from "@/lib/iblai/native";
import { setUpgradeReason, type UpgradeReason } from "@/store/upgrade-reason";

type State = {
  subscription?: { openPricingModal?: boolean; openContactAdminModal?: boolean };
  appleRestriction?: { openAppleRestrictionModal?: boolean };
  upgradeReason?: UpgradeReason;
};

/**
 * The SDK's plan picker on the shared upgrade flag, mounted once in the layout beside the SDK's
 * other purchase notices. Recruit's house gate opens "Upgrade for free" (house-19, house-20,
 * smp-02): the $0 checkout that gives someone on the community platform one of their own, opened
 * outside the app in the shell (nat-15, nat-26) and returning through the sign-in app. A refusal
 * opens "Choose Your Plan" with the main platform's plans (cred-14, cred-15).
 */
export function UpgradeModal() {
  const t = useTranslations("house.upgrade");
  const dispatch = useDispatch();
  const { tenantKey, email } = useSession();
  const { mainTenantKey } = useSubscriptionConfig();
  const pricing = useSelector((state: State) => !!state.subscription?.openPricingModal);
  const contact = useSelector((state: State) => !!state.subscription?.openContactAdminModal);
  const restricted = useSelector(
    (state: State) => !!state.appleRestriction?.openAppleRestrictionModal,
  );
  const house = useSelector((state: State) => state.upgradeReason === "house");
  const close = () => {
    dispatch(setOpenPricingModal(false));
    dispatch(setUpgradeReason(null));
  };
  // An iOS build without in-app purchase shows the SDK's notice instead of any checkout (nat-25).
  if (restricted || (pricing && shell().noCheckout))
    return (
      <AppleRestrictionModal
        isOpen
        onClose={() => {
          dispatch(setOpenAppleRestrictionModal(false));
          close();
        }}
      />
    );
  if (contact)
    return <ContactAdminModal isOpen onClose={() => dispatch(setOpenContactAdminModal(false))} />;
  if (!pricing) return null;
  return (
    <UpgradePackageModal
      open
      onClose={close}
      redirectUrl={loginReturnUrl(config.appUrl())}
      {...(house && { checkoutUrl: createPlatformUrl(config.appUrl(), email), ctaLabel: t("cta") })}
      sourcePlatformKey={tenantKey}
      mainPlatformKey={mainTenantKey}
      currentUserEmail={email}
    />
  );
}
