"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Bot, PartyPopper } from "lucide-react";
import {
  OnboardingWizard,
  StepHeader,
  hasOnboardingContent,
  onboardingPrimaryButtonClass,
  onboardingSecondaryButtonClass,
  readUserOnboardingForm,
  type OnboardingFinalStepContext,
} from "@iblai/iblai-js/web-containers";
import { useTenantMetadata } from "@iblai/iblai-js/web-utils";
import { SETUP_SENT } from "@/components/house/first-run-gate";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import { onboardingFlow } from "@/lib/iblai/house-journeys";

/**
 * `…/onboarding/[[...agentId]]` (house-02 to house-10, mob-09): the SDK's onboarding wizard inside
 * the shell. Members get the platform's own form and its agent on the last step; an admin's first
 * run is the setup flow, which asks only what no app recorded yet; `?flow=` switches.
 */
export function OnboardingPage() {
  return (
    <Suspense fallback={<LoadingScreen className="min-h-0 flex-1" />}>
      <Onboarding />
    </Suspense>
  );
}

function Onboarding() {
  const params = useParams<{ agentId?: string[] }>();
  const agentId = params.agentId?.[0];
  const flowParam = useSearchParams().get("flow");
  const { tenantKey, username, isAdmin, href } = useSession();
  const { metadata } = useTenantMetadata({ org: tenantKey });
  const form = readUserOnboardingForm(metadata);
  const formReady = form.enabled && hasOnboardingContent(form);
  const flow = onboardingFlow({ isAdmin, flowParam, agentId, formReady });
  const member = flow === "user";
  // A one-way door, left by a full navigation: the gate reads the record again (house-04).
  const leave = () => {
    sessionStorage.setItem(SETUP_SENT, tenantKey);
    window.location.assign(href());
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <OnboardingWizard
        // A switch of flow or agent link starts a fresh run.
        key={`${flow}:${agentId ?? ""}`}
        tenant={tenantKey}
        username={username}
        brandName={config.appName() || undefined}
        isAdminOnboarding={!member}
        agentId={agentId}
        renderFinalStep={(context) =>
          member ? (
            <MeetAgentStep {...context} configured={formReady} />
          ) : (
            <AllSetStep {...context} />
          )
        }
        // An admin following a member link is looking, not answering (house-08).
        onResponsesSubmit={isAdmin && member ? async () => {} : undefined}
        onComplete={leave}
      />
    </div>
  );
}

/** The member flow's last step: the agent the platform hands over, then recruit (house-06, house-07, house-09). */
function MeetAgentStep({
  agent,
  goBack,
  complete,
  configured,
}: OnboardingFinalStepContext & { configured: boolean }) {
  const t = useTranslations("house.onboarding");
  return (
    <div>
      <StepHeader
        icon={agent ? Bot : PartyPopper}
        title={
          agent
            ? agent.title || t("meetTitle", { name: agent.name ?? "" })
            : t(configured ? "allSetTitle" : "nothingTitle")
        }
        subtitle={
          agent
            ? agent.description || t("meetBody")
            : t(configured ? "allSetMember" : "nothingBody")
        }
      />
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => complete(agent?.mentor_unique_id ?? null)}
          className={onboardingPrimaryButtonClass}
        >
          {t("continue")}
        </button>
        <button type="button" onClick={goBack} className={onboardingSecondaryButtonClass}>
          {t("back")}
        </button>
      </div>
    </div>
  );
}

/** The setup flow's last step: the SDK ships none, so recruit does (house-02). */
function AllSetStep({ answers, goBack, complete }: OnboardingFinalStepContext) {
  const t = useTranslations("house.onboarding");
  return (
    <div>
      <StepHeader
        icon={PartyPopper}
        title={t("allSetTitle")}
        subtitle={t("allSetBody", { platform: answers.organizationName || t("yourPlatform") })}
      />
      <div className="space-y-3">
        <button type="button" onClick={() => complete()} className={onboardingPrimaryButtonClass}>
          {t("complete")}
        </button>
        <button type="button" onClick={goBack} className={onboardingSecondaryButtonClass}>
          {t("back")}
        </button>
      </div>
    </div>
  );
}
