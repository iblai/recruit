"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Building2 } from "lucide-react";
import {
  AppleRestrictionModal,
  OnboardingShell,
  StepHeader,
  onboardingPrimaryButtonClass,
  onboardingSecondaryButtonClass,
} from "@iblai/iblai-js/web-containers";
import { useGetTenantMetadataQuery } from "@iblai/iblai-js/data-layer";
import { openExternalUrl, redirectToAuthSpaJoinTenant } from "@iblai/iblai-js/web-utils";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import { createPlatformUrl } from "@/lib/iblai/house-journeys";
import { shell } from "@/lib/iblai/native";

/** The outlined twin of the SDK's primary onboarding button. */
const outlined =
  "inline-flex h-10 w-full items-center justify-center rounded-md border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50";

/**
 * A signed-in user on a platform they don't belong to (house-12 to house-16): its logo and name
 * (its key until the name loads), Join, a platform of their own through ibl.ai's $0 sign-up (opened
 * outside the app in the shell), or back to their own; no shell.
 */
export function OrganizationPreview({ platform, home }: { platform: string; home: string }) {
  const t = useTranslations("house.preview");
  const { email } = useSession();
  // The platform's public read: a platform the user lacks isn't among their own.
  const { data } = useGetTenantMetadataQuery([{ org: platform }]);
  const [logo, setLogo] = useState(true);
  const { locked, noCheckout } = shell();
  const [notice, setNotice] = useState(false);
  const name = (data as { platform_name?: string } | undefined)?.platform_name || platform;
  return (
    <OnboardingShell totalSteps={1} currentStep={1}>
      <div className="space-y-6">
        {logo ? (
          // One that fails to load is left out (house-16); for a platform without its own the route
          // serves the community platform's (Waiting: A platform's own logo, or none).
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`${config.dmUrl()}/api/core/orgs/${encodeURIComponent(platform)}/logo/`}
            alt=""
            onError={() => setLogo(false)}
            className="mx-auto h-12 w-auto object-contain"
          />
        ) : null}
        <StepHeader
          icon={Building2}
          title={name}
          subtitle={t(locked ? "bodyLocked" : "body", { name })}
        />
        <div className="space-y-3">
          <button
            type="button"
            className={onboardingPrimaryButtonClass}
            onClick={() =>
              redirectToAuthSpaJoinTenant(config.authUrl(), platform, window.location.href)
            }
          >
            {t("join", { name })}
          </button>
          {/* A locked build offers Join only (nat-24). */}
          {locked ? null : (
            <>
              <button
                type="button"
                className={outlined}
                onClick={() =>
                  noCheckout
                    ? setNotice(true)
                    : void openExternalUrl(createPlatformUrl(config.appUrl(), email))
                }
              >
                {t("create")}
              </button>
              <Link href={home} className={onboardingSecondaryButtonClass}>
                {t("back")}
              </Link>
            </>
          )}
        </div>
      </div>
      <AppleRestrictionModal isOpen={notice} onClose={() => setNotice(false)} />
    </OnboardingShell>
  );
}
