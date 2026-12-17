"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CircleAlert, CircleCheck, ExternalLink, RefreshCw, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminMode } from "@/components/crm/admin-mode";
import { ChiefOfStaffSetupCard, SetupLog } from "@/components/recruit/chief-of-staff/setup-card";
import { LoadingScreen } from "@/components/loading-screen";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import { formatDate } from "@/lib/crm/format";
import config from "@/lib/iblai/config";
import { RECRUIT_TOOLS } from "@/lib/mcp/tools";
import { firstSentence, isAgentId, toolEndpoint } from "@/lib/recruit/agent-setup";
import { useAgentSetup, useToolEndpointCheck } from "@/lib/recruit/use-agent-setup";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";

const card = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4";

/** Settings → Chief of Staff (cos-14 to cos-25): the agent, its setup and re-sync, and its tools. */
export function ChiefOfStaffTab() {
  const t = useTranslations("chiefOfStaff.settings");
  const ts = useTranslations("chiefOfStaff.setup");
  const { tenantKey, href } = useSession();
  const { isAdmin, adminMode } = useAdminMode();
  const sample = useSampleMode();
  const { settings, agentId, branding, isLoading, error, refetch, update } = useRecruitSettings();
  const check = useToolEndpointCheck(tenantKey);
  const { run, busy, lines, failure } = useAgentSetup();
  const [institution, setInstitution] = useState<string | null>(null);
  const [manualId, setManualId] = useState("");
  const [saving, setSaving] = useState(false);
  const named = settings.institutionName ?? (branding.name !== tenantKey ? branding.name : "");
  useHoldsEdits((institution !== null && institution.trim() !== named) || manualId.trim() !== "");

  // The community platform has no Chief of Staff of its own (cos-25).
  if (sample) return <ChiefOfStaffSetupCard compact />;
  if (isLoading) return <LoadingScreen className="h-96 min-h-0 bg-transparent" />;

  const name = institution ?? named;
  const canRun = isAdmin && adminMode && !error;

  const setUp = async () => {
    const result = await run("chief", { institutionName: name });
    if (!result) return;
    toast.success(result.created ? t("created") : t("resynced"));
    await refetch();
  };

  const saveExisting = async () => {
    if (!isAgentId(manualId)) {
      toast.error(t("badAgentId"));
      return;
    }
    setSaving(true);
    try {
      if (await update({ agentId: manualId.trim() })) {
        toast.success(t("agentSaved"));
        setManualId("");
      }
    } catch (e) {
      toast.error(apiErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const osAgent = agentId
    ? `${config.osUrl()}/platform/${encodeURIComponent(tenantKey)}/${encodeURIComponent(agentId)}`
    : "";

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <section aria-labelledby="cos-agent" className={card}>
        <h2 id="cos-agent" className="text-sm font-semibold text-gray-900">
          {t("agent")}
        </h2>
        {error ? (
          <p role="alert" className="text-destructive mt-3 text-sm">
            {apiErrorMessage(error)}
          </p>
        ) : null}
        <dl className="mt-3 divide-y divide-gray-100 text-sm">
          <Row label={t("status")}>
            {agentId
              ? settings.setupCompletedAt
                ? t("setUpOn", { date: formatDate(settings.setupCompletedAt) })
                : t("setUp")
              : t("notSetUp")}
          </Row>
          <Row label={t("agentId")}>
            {agentId ? (
              <code className="font-mono text-xs break-all text-gray-700">{agentId}</code>
            ) : (
              "—"
            )}
          </Row>
          <Row label={t("toolServer")}>
            {settings.mcpServerId ? (
              <span className="break-all">
                {t("server", { id: settings.mcpServerId, url: toolEndpoint(tenantKey) })}
              </span>
            ) : (
              t("notRegistered")
            )}
          </Row>
        </dl>
        {agentId ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              render={
                <a
                  href={osAgent}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label={t("tune")}
                />
              }
            >
              {t("tune")} <ExternalLink aria-hidden />
            </Button>
            <Button variant="outline" size="sm" render={<Link href={href()} />}>
              {t("openConversation")}
            </Button>
          </div>
        ) : null}
        <p className="text-muted-foreground mt-3 text-xs">{t("tuneHint")}</p>
      </section>

      <section aria-labelledby="cos-setup" className={card}>
        <h2 id="cos-setup" className="text-sm font-semibold text-gray-900">
          {agentId ? t("resyncTitle") : t("setUpTitle")}
        </h2>
        {check === "checking" ? (
          <p className="text-muted-foreground mt-3 text-sm">{ts("checking")}</p>
        ) : (
          <p className="mt-3 flex items-start gap-2 text-sm text-gray-700">
            {check === "reachable" ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-gray-500" aria-hidden />
            ) : (
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-gray-500" aria-hidden />
            )}
            {check === "reachable" ? ts("reachable") : ts("unreachable")}
          </p>
        )}
        <div className="mt-4 grid gap-1.5">
          <Label htmlFor="cos-settings-institution">{ts("institution")}</Label>
          <Input
            id="cos-settings-institution"
            value={name}
            onChange={(e) => setInstitution(e.target.value)}
            disabled={!canRun}
            className="h-9"
          />
        </div>
        {agentId ? (
          <p className="text-muted-foreground mt-3 text-xs">{t("resyncWarning")}</p>
        ) : null}
        <Button
          className="ibl-button-primary mt-3"
          size="sm"
          disabled={busy || !canRun}
          onClick={() => void setUp()}
        >
          {busy ? (
            <Spinner size="sm" className="size-4 text-current" />
          ) : agentId ? (
            <RefreshCw aria-hidden />
          ) : (
            <Wand2 aria-hidden />
          )}
          {agentId ? t("resync") : ts("setUp")}
        </Button>
        <div className="mt-3">
          <SetupLog lines={lines} failure={failure} />
        </div>
        <details className="mt-4">
          <summary className="text-muted-foreground cursor-pointer text-xs">
            {t("useExisting")}
          </summary>
          <div className="mt-2 flex items-center gap-2">
            <Input
              aria-label={t("existingLabel")}
              value={manualId}
              onChange={(e) => setManualId(e.target.value)}
              placeholder={t("existingPlaceholder")}
              disabled={!canRun}
              className="h-8 font-mono text-xs"
            />
            <Button
              variant="outline"
              size="sm"
              disabled={saving || !canRun || !manualId.trim()}
              onClick={() => void saveExisting()}
            >
              {t("saveAgent")}
            </Button>
          </div>
        </details>
      </section>

      <section aria-labelledby="cos-tools" className={`${card} p-0 xl:col-span-2`}>
        <div className="border-b border-gray-100 px-4 py-3">
          <h2 id="cos-tools" className="text-sm font-semibold text-gray-900">
            {t("tools")}
          </h2>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {settings.toolsAccess === "crm-user" ? t("actsAsRole") : t("actsAsAdmin")}
          </p>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-[#fafbfc] text-gray-600">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">
                {t("tool")}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t("does")}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t("kind")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {RECRUIT_TOOLS.map((tool) => (
              <tr key={tool.name}>
                <td className="px-4 py-2 align-top font-mono whitespace-nowrap text-gray-900">
                  {tool.name}
                </td>
                <td className="text-muted-foreground px-4 py-2">{firstSentence(tool)}</td>
                <td className="px-4 py-2 align-top whitespace-nowrap text-gray-700">
                  {tool.annotations?.readOnlyHint ? t("reads") : t("writes")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-2 py-2">
      <dt className="text-muted-foreground pt-0.5 text-xs font-medium">{label}</dt>
      <dd className="min-w-0 text-sm text-gray-900">{children}</dd>
    </div>
  );
}
