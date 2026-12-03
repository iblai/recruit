"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { useGetUserPlatformMetadataQuery } from "@iblai/iblai-js/data-layer";
import {
  hasOnboardingContent,
  readUserOnboardingForm,
  readUserOnboardingSubmission,
} from "@iblai/iblai-js/web-containers";
import { useTenantMetadata } from "@iblai/iblai-js/web-utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/crm/empty-state";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import { firstRunTarget, mainOrg } from "@/lib/iblai/house-journeys";

/** The platform an admin was sent to setup for, or finished it on, this session (data-model.md, On the device). */
export const SETUP_SENT = "house_setup_sent";

/**
 * First run (house-01 to house-07, house-11): an admin who hasn't finished setup is sent to it once
 * a session, in User mode too; a member is sent to the platform's form until they answer it. The
 * onboarding route and the community platform pass through; a check that fails says so.
 */
export function FirstRunGate({
  isAdmin,
  onboarding,
  children,
}: {
  isAdmin: boolean;
  /** This platform's onboarding route. */
  onboarding: string;
  children: ReactNode;
}) {
  const t = useTranslations("house.firstRun");
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const { tenantKey, username } = useSession();
  // Read on every decision: the layout lives on across the flow and back.
  const sent = typeof window !== "undefined" && sessionStorage.getItem(SETUP_SENT) === tenantKey;
  const skip = pathname.startsWith(onboarding) || tenantKey === mainOrg() || (isAdmin && sent);
  const user = useGetUserPlatformMetadataQuery({ tenantKey }, { skip: skip || !isAdmin });
  // The member's own platforms already hold its metadata: no request, nothing to wait for.
  const platform = useTenantMetadata({ org: tenantKey, skip: skip || isAdmin });
  const loading = !skip && isAdmin && user.isLoading;
  const failed = !skip && isAdmin && user.isError;

  // Decided while rendering, so the page never shows before a redirect.
  let target: "admin" | "user" | null = null;
  if (!skip && !loading && !failed) {
    if (isAdmin) {
      const record = (user.data?.metadata as { onboarding?: { completed?: boolean } } | null)
        ?.onboarding;
      target = firstRunTarget({
        isAdmin,
        completed: record?.completed === true,
        formReady: false,
        submitted: false,
      });
    } else {
      const form = readUserOnboardingForm(platform.metadata);
      target = firstRunTarget({
        isAdmin,
        completed: true,
        formReady: form.enabled && hasOnboardingContent(form),
        submitted: !!readUserOnboardingSubmission(platform.metadata, username),
      });
    }
  }

  useEffect(() => {
    if (!target) return;
    if (target === "admin") sessionStorage.setItem(SETUP_SENT, tenantKey);
    router.replace(target === "admin" ? `${onboarding}?flow=admin` : onboarding);
  }, [target, tenantKey, onboarding, router]);

  if (failed)
    return (
      <EmptyState
        className="m-4 md:m-6"
        icon={<CircleAlert aria-hidden />}
        title={t("failed")}
        description={t("failedBody")}
        action={
          <Button variant="outline" onClick={() => void user.refetch()}>
            {t("tryAgain")}
          </Button>
        }
      />
    );
  if (loading || target) return <LoadingScreen className="min-h-0 flex-1" />;
  return <>{children}</>;
}
