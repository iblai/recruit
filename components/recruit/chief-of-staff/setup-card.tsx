"use client";

import { useState } from "react";
import Link from "next/link";
import { useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import { CircleAlert, CircleCheck, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminMode } from "@/components/crm/admin-mode";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import { useAgentSetup, useToolEndpointCheck } from "@/lib/recruit/use-agent-setup";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";
import { cn } from "@/lib/utils";
import { openHouseUpgrade } from "@/store/upgrade-reason";

/**
 * Where the Chief of Staff would be on a platform without one (home-12 to home-18, home-23): an
 * admin in Admin mode sets it up here, a member is told who can, the community platform offers a
 * platform of one's own.
 */
export function ChiefOfStaffSetupCard({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("chiefOfStaff.setup");
  const { tenantKey, href } = useSession();
  const { isAdmin, adminMode } = useAdminMode();
  const sample = useSampleMode();
  const dispatch = useDispatch();
  const { settings, branding, isLoading, error, refetch } = useRecruitSettings();
  const check = useToolEndpointCheck(tenantKey);
  const { run, busy, lines, failure } = useAgentSetup();
  const [institution, setInstitution] = useState<string | null>(null);
  const named = settings.institutionName ?? (branding.name !== tenantKey ? branding.name : "");
  const name = institution ?? named;
  useHoldsEdits(institution !== null && institution.trim() !== named);

  const setUp = async () => {
    if (await run("chief", { institutionName: name })) {
      toast.success(t("ready"));
      await refetch();
    }
  };

  return (
    <div className={compact ? "p-4" : "mx-auto w-full max-w-2xl p-4 md:p-8"}>
      <section
        aria-labelledby="cos-setup-title"
        className="rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white"
      >
        <div className="px-5 pt-5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-[#eef6fc] text-[#0058cc]">
            <Sparkles className="size-4" aria-hidden />
          </span>
          <h2 id="cos-setup-title" className="mt-3 text-base font-semibold text-gray-900">
            {t("title")}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">{t("body")}</p>
        </div>

        {sample ? (
          <div className="px-5 py-4">
            <Button className="ibl-button-primary" onClick={() => openHouseUpgrade(dispatch)}>
              {t("createPlatform")}
            </Button>
          </div>
        ) : !(isAdmin && adminMode) ? (
          <p className="text-muted-foreground px-5 py-4 text-sm">{t("askAdmin")}</p>
        ) : (
          <div className="grid gap-3 px-5 py-4">
            {error ? (
              <p role="alert" className="text-destructive flex items-start gap-2 text-sm">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {apiErrorMessage(error)}
              </p>
            ) : isLoading || check === "checking" ? (
              <p className="text-muted-foreground text-sm">{t("checking")}</p>
            ) : (
              <p className="flex items-start gap-2 text-sm text-gray-700">
                {check === "reachable" ? (
                  <CircleCheck className="mt-0.5 size-4 shrink-0 text-gray-500" aria-hidden />
                ) : (
                  <CircleAlert className="mt-0.5 size-4 shrink-0 text-gray-500" aria-hidden />
                )}
                {check === "reachable" ? t("reachable") : t("unreachable")}
              </p>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="cos-institution">{t("institution")}</Label>
              <Input
                id="cos-institution"
                value={name}
                onChange={(e) => setInstitution(e.target.value)}
                className="h-9"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                className="ibl-button-primary"
                disabled={busy || isLoading || !!error}
                onClick={() => void setUp()}
              >
                {busy ? (
                  <Spinner size="sm" className="size-4 text-current" />
                ) : (
                  <Wand2 aria-hidden />
                )}
                {t("setUp")}
              </Button>
              <Button variant="outline" render={<Link href={href("/settings?tab=agent")} />}>
                {t("settings")}
              </Button>
            </div>
            <SetupLog lines={lines} failure={failure} />
          </div>
        )}
      </section>
    </div>
  );
}

/** Each step as it finishes, and the step that failed with the platform's words (home-14, home-15). */
export function SetupLog({ lines, failure }: { lines: string[]; failure: string }) {
  const t = useTranslations("agentSetup");
  if (!lines.length && !failure) return null;
  return (
    <div className="rounded-lg bg-gray-50 px-3 py-2 text-xs leading-5">
      <ol aria-label={t("logLabel")} className={cn("text-muted-foreground", failure && "mb-1")}>
        {lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ol>
      {failure ? (
        <p role="alert" className="text-destructive">
          {failure}
        </p>
      ) : null}
    </div>
  );
}
