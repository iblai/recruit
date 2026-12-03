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
} from "@iblai/iblai-js/web-utils";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import { createPlatformUrl, loginReturnUrl, mainOrg } from "@/lib/iblai/house-journeys";
import { shell } from "@/lib/iblai/native";

type State = {
  subscription?: { openPricingModal?: boolean; openContactAdminModal?: boolean };
  appleRestriction?: { openAppleRestrictionModal?: boolean };
};

/**
 * The SDK's "Upgrade for free" dialog (house-19, house-20, house-24, smp-02): the $0 checkout that
 * gives someone on the community platform one of their own, opened outside the app in the shell
 * (nat-15, nat-26) and returning through the sign-in app. Opened by any trial-gated click and by a
 * 402 with a pricing table; mounted once in the layout, beside the SDK's other purchase notices.
 */
export function UpgradeModal() {
  const t = useTranslations("house.upgrade");
  const dispatch = useDispatch();
  const { tenantKey, email } = useSession();
  const pricing = useSelector((state: State) => !!state.subscription?.openPricingModal);
  const contact = useSelector((state: State) => !!state.subscription?.openContactAdminModal);
  const restricted = useSelector(
    (state: State) => !!state.appleRestriction?.openAppleRestrictionModal,
  );
  // An iOS build without in-app purchase shows the SDK's notice instead of any checkout (nat-25).
  if (restricted || (pricing && shell().noCheckout))
    return (
      <AppleRestrictionModal
        isOpen
        onClose={() => {
          dispatch(setOpenAppleRestrictionModal(false));
          dispatch(setOpenPricingModal(false));
        }}
      />
    );
  if (contact)
    return <ContactAdminModal isOpen onClose={() => dispatch(setOpenContactAdminModal(false))} />;
  if (!pricing) return null;
  return (
    <UpgradePackageModal
      open
      onClose={() => dispatch(setOpenPricingModal(false))}
      redirectUrl={loginReturnUrl(config.appUrl())}
      checkoutUrl={createPlatformUrl(config.appUrl(), email)}
      ctaLabel={t("cta")}
      sourcePlatformKey={tenantKey}
      mainPlatformKey={mainOrg()}
      currentUserEmail={email}
    />
  );
}
