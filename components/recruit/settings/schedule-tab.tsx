"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  useCreatePeriodicAgentMutation,
  useGetPeriodicAgentsQuery,
} from "@iblai/iblai-js/data-layer";
import { AgentTasksTab } from "@iblai/iblai-js/web-containers/next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AgentFrame } from "@/components/recruit/agent-frame";
import { SavedSearches } from "@/components/recruit/settings/saved-searches";
import { ZoneSelect } from "@/components/recruit/zone-select";
import { LoadingScreen } from "@/components/loading-screen";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import { hasBasis } from "@/lib/recruit/found";
import { isTimeZone } from "@/lib/recruit/landing-pages";
import { isWindow, windowOf } from "@/lib/recruit/quiet-hours";
import { OUTREACH_PROMPT, OUTREACH_TASK, dailyAt, schoolTime } from "@/lib/recruit/schedule";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";

const card = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4";

/**
 * Settings → Schedule (sched-01 to sched-06, sched-13): the school's time zone and sending window,
 * daily outreach at 8:00 in that zone, the agents' daily allowance, and the platform's own task list.
 */
export function ScheduleTab() {
  const t = useTranslations("schedule");
  const { tenantKey, username, isAdmin } = useSession();
  const { agentId, isLoading, settings, update } = useRecruitSettings();
  const [create, creating] = useCreatePeriodicAgentMutation();
  // The generated argument type leaves out `userId`; the platform's path needs it.
  const identity = { org: tenantKey, userId: username } as { org: string; userId: string };
  const tasks = useGetPeriodicAgentsQuery(
    { ...identity, mentorId: agentId, title: OUTREACH_TASK, pageSize: 5 },
    { skip: !tenantKey || !username || !agentId },
  );
  const [zone, setZone] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const stored = windowOf(settings);
  useHoldsEdits(
    (zone ?? settings.timeZone ?? "") !== (settings.timeZone ?? "") ||
      (start ?? stored.start) !== stored.start ||
      (end ?? stored.end) !== stored.end ||
      Number(drafts ?? settings.dailyDrafts ?? 50) !== (settings.dailyDrafts ?? 50),
  );

  if (isLoading) return <LoadingScreen className="h-96 min-h-0 bg-transparent" />;
  if (!agentId) return <p className="text-sm text-gray-600">{t("needsAgent")}</p>;

  const timeZone = settings.timeZone ?? "";
  const window = windowOf(settings);
  const typed = {
    timeZone: zone ?? timeZone,
    sendWindow: { start: start ?? window.start, end: end ?? window.end },
  };
  const limit = Number(drafts ?? settings.dailyDrafts ?? 50);
  const goodLimit = Number.isInteger(limit) && limit >= 1 && limit <= 500;
  const outreach = tasks.data?.results?.find((task) => task.title === OUTREACH_TASK);

  const save = async (patch: Record<string, unknown>) => {
    try {
      if (await update(patch)) toast.success(t("saved"));
    } catch (e) {
      toast.error(t("didntSave"), { description: apiErrorMessage(e, "") || undefined });
    }
  };

  const schedule = async () => {
    setProblem("");
    // With no zone, 8:00 would be a guess (sched-13).
    if (!isTimeZone(timeZone)) return setProblem(t("noZone"));
    try {
      const { crontab, start_time } = dailyAt(8, timeZone);
      await create({
        ...identity,
        requestBody: {
          mentor: agentId,
          title: OUTREACH_TASK,
          prompt: OUTREACH_PROMPT,
          task: { name: OUTREACH_TASK, crontab, enabled: true, one_off: false, start_time },
        } as never,
      }).unwrap();
      toast.success(t("scheduled"));
    } catch {
      toast.error(t("notScheduled"));
    }
  };

  return (
    <div className="grid gap-4">
      <section aria-labelledby="sched-hours" className={`${card} grid max-w-2xl gap-3`}>
        <div>
          <h2 id="sched-hours" className="text-sm font-semibold text-gray-900">
            {t("hoursTitle")}
          </h2>
          <p className="text-muted-foreground mt-0.5 text-xs">{t("hoursBody")}</p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="sched-zone">{t("zone")}</Label>
          <ZoneSelect
            id="sched-zone"
            value={typed.timeZone}
            onChange={setZone}
            searchPlaceholder={t("searchZones")}
            disabled={!isAdmin}
          />
          {!timeZone ? <p className="text-muted-foreground text-xs">{t("zoneUnset")}</p> : null}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="sched-start">{t("from")}</Label>
            <Input
              id="sched-start"
              type="time"
              value={typed.sendWindow.start}
              onChange={(e) => setStart(e.target.value)}
              disabled={!isAdmin}
              className="h-9 w-32"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="sched-end">{t("until")}</Label>
            <Input
              id="sched-end"
              type="time"
              value={typed.sendWindow.end}
              onChange={(e) => setEnd(e.target.value)}
              disabled={!isAdmin}
              className="h-9 w-32"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            disabled={!isAdmin || !isTimeZone(typed.timeZone) || !isWindow(typed.sendWindow)}
            onClick={() => void save(typed)}
          >
            {t("save")}
          </Button>
        </div>
        {!isWindow(typed.sendWindow) ? (
          <p className="text-destructive text-xs">{t("badWindow")}</p>
        ) : null}
      </section>

      <section aria-labelledby="sched-outreach" className={`${card} grid max-w-2xl gap-2`}>
        <h2 id="sched-outreach" className="text-sm font-semibold text-gray-900">
          {t("outreachTitle")}
        </h2>
        <p className="text-sm text-gray-600">{t("outreachBody")}</p>
        {outreach ? (
          <div className="grid gap-1">
            <p className="text-sm text-gray-900">
              {t("scheduledAt", { time: schoolTime(outreach.task?.crontab, timeZone) })}
            </p>
            <p className="text-muted-foreground text-xs">{t("utcNote")}</p>
          </div>
        ) : (
          <div>
            <Button
              size="sm"
              className="ibl-button-primary"
              disabled={creating.isLoading || tasks.isLoading || !isAdmin}
              onClick={() => void schedule()}
            >
              {t("scheduleOutreach")}
            </Button>
          </div>
        )}
        {problem ? (
          <p role="alert" className="text-destructive text-sm">
            {problem}
          </p>
        ) : null}
        {tasks.error ? (
          <p role="alert" className="text-destructive text-sm">
            {apiErrorMessage(tasks.error)}
          </p>
        ) : null}
        <div className="grid gap-1.5 border-t border-gray-100 pt-3">
          <Label htmlFor="sched-drafts">{t("dailyDrafts")}</Label>
          <div className="flex gap-2">
            <Input
              id="sched-drafts"
              type="number"
              min={1}
              max={500}
              value={drafts ?? String(settings.dailyDrafts ?? 50)}
              onChange={(e) => setDrafts(e.target.value)}
              disabled={!isAdmin}
              aria-describedby="sched-drafts-hint"
              className="h-9 w-24"
            />
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              disabled={!isAdmin || !goodLimit || limit === (settings.dailyDrafts ?? 50)}
              onClick={() => void save({ dailyDrafts: limit })}
            >
              {t("save")}
            </Button>
          </div>
          <p id="sched-drafts-hint" className="text-muted-foreground text-xs">
            {t("dailyDraftsHint")}
          </p>
        </div>
      </section>

      <SavedSearches
        agentId={agentId}
        basis={hasBasis(settings.foundBasis)}
        timeZone={settings.timeZone ?? ""}
        settings={settings}
      />
      {/* The platform's task list fills a frame of its own height (sched-04). */}
      <div className="h-[36rem] overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
        <AgentFrame agentId={agentId}>
          <AgentTasksTab />
        </AgentFrame>
      </div>
    </div>
  );
}
