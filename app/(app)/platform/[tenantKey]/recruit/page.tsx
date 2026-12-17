"use client";

import { useState } from "react";
import { useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import { Bot, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import {
  AgentDatasetsTab,
  AgentDisclaimersTab,
  AgentLLMTab,
  AgentSafetyTab,
  AgentSettingsTab,
  AgentSpendCapsTab,
} from "@iblai/iblai-js/web-containers/next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { OwnerSelect } from "@/components/crm/owner-select";
import { PageHeader } from "@/components/crm/page-header";
import { LoadingScreen } from "@/components/loading-screen";
import { AgentFrame } from "@/components/recruit/agent-frame";
import { SetupLog } from "@/components/recruit/chief-of-staff/setup-card";
import { changedFrom, useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import config from "@/lib/iblai/config";
import { cleanOrigins } from "@/lib/recruit/org-settings";
import { useAgentSetup } from "@/lib/recruit/use-agent-setup";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";
import { openHouseUpgrade } from "@/store/upgrade-reason";

const card = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4";
// The SDK's panels fill what is left, with no card around them.
const PANEL = "flex min-h-0 flex-1 flex-col bg-white md:px-2";
const TABS = [
  "sources",
  "voice",
  "notice",
  "guardrails",
  "model",
  "spend",
  "website",
  "handoffs",
  "channels",
] as const;

type Recruit = ReturnType<typeof useRecruitSettings>;
type Setup = ReturnType<typeof useAgentSetup>;

/**
 * Recruit's page (FR-130, FR-134, rec-17 to rec-38): its setup, what it knows, how it sounds, what
 * it must not say, where it appears and who gets its handoffs. The agent's own settings are the
 * SDK's tabs as shipped; the rest is recruit's.
 */
export default function RecruitPage() {
  const t = useTranslations("recruitAgent");
  const tn = useTranslations("nav");
  const { href } = useSession();
  const recruit = useRecruitSettings();
  const sample = useSampleMode();
  const setup = useAgentSetup();
  const [tab, setTab] = useState<string>("sources");
  useBreadcrumbs([{ label: tn("recruit"), href: href("/recruit") }]);
  const agentId = recruit.settings.studentAgentId ?? "";
  const name = recruit.settings.institutionName ?? recruit.branding.name;

  const resync = async (voice = recruit.settings.studentVoice ?? "") => {
    const result = await setup.run("recruit", { institutionName: name, voice });
    if (result) await recruit.refetch();
    return result;
  };

  return (
    <>
      <PageHeader
        icon={<Bot />}
        title={tn("recruit")}
        description={
          agentId ? t(recruit.settings.studentMcpServerId ? "toolsOn" : "toolsOff") : undefined
        }
        actions={
          agentId && !sample ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={setup.busy}
                    onClick={async () => {
                      if (await resync()) toast.success(t("resynced"));
                    }}
                  />
                }
              >
                {setup.busy ? (
                  <Spinner size="sm" className="size-4 text-current" />
                ) : (
                  <RefreshCw aria-hidden />
                )}
                {t("runAgain")}
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("runAgainTip")}</TooltipContent>
            </Tooltip>
          ) : null
        }
      />
      {recruit.isLoading ? (
        <LoadingScreen className="min-h-0 flex-1" />
      ) : !agentId ? (
        <div className="flex-1 overflow-auto p-4 md:p-6">
          <SetUp recruit={recruit} setup={setup} />
        </div>
      ) : (
        <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col gap-0">
          {/* On a phone the tabs scroll sideways (rec-26). */}
          <div className="shrink-0 overflow-x-auto overflow-y-hidden border-b border-gray-200 bg-white px-4 md:px-6">
            <TabsList variant="line" className="h-9 pb-1">
              {TABS.map((id) => (
                <TabsTrigger key={id} value={id}>
                  {t(`tabs.${id}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {setup.lines.length || setup.failure ? (
            <div className="px-4 pt-3 md:px-6">
              <SetupLog lines={setup.lines} failure={setup.failure} />
            </div>
          ) : null}
          <AgentFrame agentId={agentId}>
            <TabsContent value="sources" className={PANEL}>
              <AgentDatasetsTab maxUploadSizeMb={50} />
            </TabsContent>
            <TabsContent value="voice" className="min-h-0 flex-1 overflow-auto">
              <div className="p-4 md:p-6">
                <Voice recruit={recruit} resync={resync} />
              </div>
              <AgentSettingsTab tenants={[]} />
            </TabsContent>
            <TabsContent value="notice" className={PANEL}>
              <AgentDisclaimersTab />
            </TabsContent>
            <TabsContent value="guardrails" className={PANEL}>
              <AgentSafetyTab showFlaggedPrompts={false} />
            </TabsContent>
            <TabsContent value="model" className={PANEL}>
              <AgentLLMTab />
            </TabsContent>
            <TabsContent value="spend" className={PANEL}>
              <AgentSpendCapsTab />
            </TabsContent>
          </AgentFrame>
          <TabsContent value="website" className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
            <Website recruit={recruit} />
          </TabsContent>
          <TabsContent value="handoffs" className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
            <Handoffs recruit={recruit} />
          </TabsContent>
          <TabsContent value="channels" className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
            <Channels recruit={recruit} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

/** A save that says how it went: "Saved", else the platform's words or "That didn’t save" (rec-36). */
function useSave() {
  const t = useTranslations("recruitAgent");
  const [busy, setBusy] = useState(false);
  const save = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      if ((await work()) !== false) toast.success(t("saved"));
    } catch (e) {
      toast.error(apiErrorMessage(e, t("didntSave")));
    } finally {
      setBusy(false);
    }
  };
  return { busy, save };
}

/** Set up Recruit (rec-19 to rec-21, rec-38). */
function SetUp({ recruit, setup }: { recruit: Recruit; setup: Setup }) {
  const t = useTranslations("recruitAgent");
  const { isAdmin } = useSession();
  const sample = useSampleMode();
  const dispatch = useDispatch();
  const [institution, setInstitution] = useState<string | null>(null);
  const named = recruit.settings.institutionName ?? recruit.branding.name;
  const name = institution ?? named;
  useHoldsEdits(institution !== null && institution.trim() !== named);

  const run = async () => {
    const result = await setup.run("recruit", {
      institutionName: name,
      voice: recruit.settings.studentVoice ?? "",
    });
    if (!result) return;
    toast.success(t("ready"));
    await recruit.refetch();
  };

  return (
    <section aria-labelledby="recruit-setup" className={`${card} mx-auto grid max-w-xl gap-3`}>
      <h2 id="recruit-setup" className="text-sm font-semibold text-gray-900">
        {t("setupTitle")}
      </h2>
      <p className="text-sm text-gray-600">{sample ? t("community") : t("setupBody")}</p>
      {sample ? (
        <div>
          <Button className="ibl-button-primary" onClick={() => openHouseUpgrade(dispatch)}>
            {t("setup")}
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor="recruit-institution">{t("institution")}</Label>
            <Input
              id="recruit-institution"
              value={name}
              onChange={(e) => setInstitution(e.target.value)}
              className="h-9"
            />
          </div>
          <div>
            <Button
              className="ibl-button-primary"
              onClick={() => void run()}
              disabled={setup.busy || !isAdmin}
            >
              {setup.busy ? t("settingUp") : t("setup")}
            </Button>
          </div>
          <SetupLog lines={setup.lines} failure={setup.failure} />
        </>
      )}
    </section>
  );
}

/** How Recruit sounds; saving runs setup again with it (rec-28). */
function Voice({
  recruit,
  resync,
}: {
  recruit: Recruit;
  resync: (voice: string) => Promise<unknown>;
}) {
  const t = useTranslations("recruitAgent");
  const { busy, save } = useSave();
  const [voice, setVoice] = useState(recruit.settings.studentVoice ?? "");
  useHoldsEdits(voice.trim() !== (recruit.settings.studentVoice ?? "").trim());

  return (
    <section className={`${card} grid max-w-2xl gap-2`}>
      <Label htmlFor="recruit-voice">{t("voiceLabel")}</Label>
      <Textarea
        id="recruit-voice"
        rows={4}
        maxLength={1500}
        value={voice}
        onChange={(e) => setVoice(e.target.value)}
        aria-describedby="recruit-voice-hint"
      />
      <p id="recruit-voice-hint" className="text-muted-foreground text-xs">
        {t("voiceHint")}
      </p>
      <div>
        <Button
          size="sm"
          className="ibl-button-primary"
          disabled={busy}
          onClick={() => void save(async () => (await resync(voice)) !== null)}
        >
          {t("save")}
        </Button>
      </div>
    </section>
  );
}

/** The chat page, the sites that may frame it, and the launcher's line (rec-31 to rec-33). */
function Website({ recruit }: { recruit: Recruit }) {
  const t = useTranslations("recruitAgent");
  const { tenantKey } = useSession();
  const { busy, save } = useSave();
  const [sites, setSites] = useState((recruit.settings.websiteOrigins ?? []).join("\n"));
  const typed = sites
    .split("\n")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  const valid = cleanOrigins(typed);
  const good = valid.length === typed.length;
  useHoldsEdits(changedFrom(recruit.settings.websiteOrigins ?? [], typed));
  const app = config.appUrl();
  const chat = `${app}/chat/${encodeURIComponent(tenantKey)}`;
  const snippet = `<script src="${app}/embed.js" data-platform="${tenantKey}" async></script>`;

  return (
    <div className="grid max-w-2xl gap-4">
      <section className={`${card} grid gap-1.5`}>
        <h2 className="text-sm font-medium text-gray-900">{t("chatLink")}</h2>
        <a
          href={chat}
          target="_blank"
          rel="noreferrer noopener"
          className="font-mono text-xs break-all text-gray-700 underline underline-offset-4"
        >
          {chat}
        </a>
      </section>
      <section className={`${card} grid gap-2`}>
        <Label htmlFor="recruit-sites">{t("sites")}</Label>
        <Textarea
          id="recruit-sites"
          rows={3}
          value={sites}
          onChange={(e) => setSites(e.target.value)}
          placeholder={t("sitesPlaceholder")}
          aria-invalid={!good}
          aria-describedby="recruit-sites-hint"
          className="font-mono text-xs"
        />
        <p
          id="recruit-sites-hint"
          className={good ? "text-muted-foreground text-xs" : "text-destructive text-xs"}
        >
          {good ? t("sitesHint") : t("sitesInvalid")}
        </p>
        <div>
          <Button
            size="sm"
            className="ibl-button-primary"
            disabled={busy || !good}
            onClick={() => void save(() => recruit.update({ websiteOrigins: valid }))}
          >
            {t("save")}
          </Button>
        </div>
      </section>
      <section className={`${card} grid gap-2`}>
        <h2 className="text-sm font-medium text-gray-900">{t("snippet")}</h2>
        <code className="rounded bg-gray-100 px-2 py-1.5 font-mono text-[11px] break-all text-gray-700">
          {snippet}
        </code>
      </section>
    </div>
  );
}

/** Who gets Recruit's handoffs: by program, then the platform's person (rec-34). */
function Handoffs({ recruit }: { recruit: Recruit }) {
  const t = useTranslations("recruitAgent");
  const { busy, save } = useSave();
  const stored = recruit.settings.counselors ?? {};
  const [fallback, setFallback] = useState<number | null>(
    recruit.settings.handoffCounselorId ?? null,
  );
  const [rows, setRows] = useState<{ program: string; counselor: number | null }[]>(() =>
    Object.entries(stored)
      .filter(([, counselor]) => counselor != null)
      .map(([program, counselor]) => ({ program, counselor })),
  );
  const edit = (i: number, patch: Partial<(typeof rows)[number]>) =>
    setRows((list) => list.map((row, n) => (n === i ? { ...row, ...patch } : row)));
  // The platform merges the map: a program removed or renamed goes as `null`, which unsets it.
  const counselors = {
    ...Object.fromEntries(Object.keys(stored).map((program) => [program, null])),
    ...Object.fromEntries(
      rows
        .filter((r) => r.program.trim() && r.counselor !== null)
        .map((r) => [r.program.trim().toLowerCase(), r.counselor]),
    ),
  };
  const assigned = (map: Record<string, number | null>) =>
    JSON.stringify(
      Object.entries(map)
        .filter(([, counselor]) => counselor != null)
        .map(([program, counselor]) => [program.trim().toLowerCase(), counselor])
        .sort(),
    );
  // What Save would store, or a row with only its program or only its counselor.
  useHoldsEdits(
    fallback !== (recruit.settings.handoffCounselorId ?? null) ||
      assigned(counselors) !== assigned(stored) ||
      rows.some((r) => !r.program.trim() !== (r.counselor === null)),
  );

  return (
    <section className={`${card} grid max-w-2xl gap-4`}>
      <div className="grid gap-1.5">
        <Label htmlFor="handoff-default">{t("handoffDefault")}</Label>
        <OwnerSelect
          id="handoff-default"
          value={fallback}
          onChange={setFallback}
          noneLabel={t("handoffAnyone")}
        />
      </div>
      <div className="grid gap-2">
        <h2 className="text-sm font-medium text-gray-900">{t("byProgram")}</h2>
        {rows.map((row, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
            <Input
              value={row.program}
              onChange={(e) => edit(i, { program: e.target.value })}
              placeholder={t("program")}
              aria-label={t("program")}
              className="h-8 text-sm"
            />
            <OwnerSelect
              value={row.counselor}
              onChange={(counselor) => edit(i, { counselor })}
              noneLabel={t("counselor")}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRows((list) => list.filter((_, n) => n !== i))}
            >
              {t("remove")}
            </Button>
          </div>
        ))}
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRows((list) => [...list, { program: "", counselor: null }])}
          >
            {t("addProgram")}
          </Button>
        </div>
      </div>
      <div>
        <Button
          size="sm"
          className="ibl-button-primary"
          disabled={busy}
          onClick={() =>
            void save(() => recruit.update({ handoffCounselorId: fallback, counselors }))
          }
        >
          {t("save")}
        </Button>
      </div>
    </section>
  );
}

/** Where Recruit answers, and what it may send through (rec-35). */
function Channels({ recruit }: { recruit: Recruit }) {
  const t = useTranslations("recruitAgent");
  const mail = recruit.settings.mailConnector?.name;
  const rows = [
    { name: t("website"), state: t("connected") },
    {
      name: t("email"),
      state: mail ? t("emailOn", { connector: mail }) : `${t("notConnected")} · ${t("emailOff")}`,
    },
    { name: t("text"), state: `${t("notConnected")} · ${t("later")}` },
    { name: t("phone"), state: `${t("notConnected")} · ${t("later")}` },
  ];
  return (
    <ul className={`${card} max-w-2xl divide-y divide-gray-100 !p-0`}>
      {rows.map((row) => (
        <li key={row.name} className="flex items-baseline justify-between gap-4 px-4 py-3 text-sm">
          <span className="font-medium text-gray-900">{row.name}</span>
          <span className="text-right text-xs text-gray-600">{row.state}</span>
        </li>
      ))}
    </ul>
  );
}
