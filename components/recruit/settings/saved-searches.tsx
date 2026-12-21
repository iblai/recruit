"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  useCreatePeriodicAgentMutation,
  useDeletePeriodicAgentMutation,
  useLazyGetPeriodicAgentsQuery,
} from "@iblai/iblai-js/data-layer";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SimpleSelect } from "@/components/crm/simple-select";
import { changedFrom, useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import { platformFetch } from "@/lib/iblai/platform";
import { attachedIds, onChannels } from "@/lib/recruit/connectors";
import { CHANNELS, type FoundPlatform } from "@/lib/recruit/found";
import type { RecruitSettings } from "@/lib/recruit/org-settings";
import { isTimeZone } from "@/lib/recruit/landing-pages";
import {
  dailyAt,
  everyPage,
  findingPrompt,
  findingTitle,
  rightAway,
  schoolTime,
  schoolWeekday,
  searchOf,
  validWho,
  weeklyAt,
  whoOf,
  type Crontab,
  type SavedSearch,
  type Schedule,
} from "@/lib/recruit/schedule";

const card = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4";

/** What the form holds: every channel that is on is ticked until it is unticked here. */
const BLANK = {
  who: "",
  where: "",
  every: "week" as SavedSearch["every"],
  unticked: [] as FoundPlatform[],
};

/** The scheduler's task names are unique (200 characters at most): the time makes each one its own. */
const taskName = (title: string) => `${title.slice(0, 170)} ${new Date().toISOString()}`;

interface Task {
  id: number;
  title: string;
  prompt?: string;
  one_off: boolean;
  task?: { crontab?: Partial<Crontab> | null } | null;
}

/**
 * Settings → Schedule's saved searches (FR-194, sched-07 to sched-12, srch-01 to srch-15): searches
 * the Chief of Staff runs on the school's clock, each a platform task; every run ends in a shortlist
 * a person reviews. It offers the channels that are on (chan-17).
 */
export function SavedSearches({
  agentId,
  basis,
  timeZone,
  settings,
}: {
  agentId: string;
  basis: boolean;
  timeZone: string;
  settings: RecruitSettings;
}) {
  const t = useTranslations("savedSearches");
  const { tenantKey, username, isAdmin } = useSession();
  const [ask] = useLazyGetPeriodicAgentsQuery();
  const [create] = useCreatePeriodicAgentMutation();
  const [remove] = useDeletePeriodicAgentMutation();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [failure, setFailure] = useState<unknown>(null);
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  // The connectors on the Chief of Staff; null until the platform answered.
  const [attached, setAttached] = useState<number[] | null>(null);
  const [attachedFailure, setAttachedFailure] = useState<unknown>(null);
  useHoldsEdits(changedFrom(BLANK, form));
  // The generated argument types leave out `userId`; the platform's path needs it.
  const identity = { org: tenantKey, userId: username } as { org: string; userId: string };

  /** Every page of the Chief of Staff's tasks the platform's own filters keep. */
  const every = useCallback(
    (filter: Record<string, unknown>) =>
      everyPage<Task>((page) =>
        ask(
          { org: tenantKey, userId: username, mentorId: agentId, page, ...filter } as never,
          false,
        ).unwrap(),
      ),
    [ask, tenantKey, username, agentId],
  );
  // Enabled leaves out what Run now spent; both kinds of search hold these words in their request.
  const reload = useCallback(async () => {
    try {
      setTasks(await every({ enabled: true, search: "saved search" }));
      setFailure(null);
    } catch (error) {
      setTasks([]);
      setFailure(error);
    }
  }, [every]);
  useEffect(() => {
    if (tenantKey && username && agentId) void reload();
  }, [tenantKey, username, agentId, reload]);
  useEffect(() => {
    if (!tenantKey || !username || !agentId) return;
    let live = true;
    const enc = encodeURIComponent;
    platformFetch<{ mcp_servers?: unknown }>(
      `/api/ai-mentor/orgs/${enc(tenantKey)}/users/${enc(username)}/mentors/${enc(agentId)}/settings/`,
    )
      .then((s) => live && setAttached(attachedIds(s.mcp_servers)))
      // Not known is said: no channel is offered on a guess.
      .catch((error: unknown) => live && setAttachedFailure(error));
    return () => {
      live = false;
    };
  }, [tenantKey, username, agentId]);

  const on = onChannels(settings, attached ?? []);
  const ticked = on.filter((p) => !form.unticked.includes(p));

  const searches = tasks.flatMap((task) => {
    const read = searchOf(task);
    return read ? [{ task, line: read.line }] : [];
  });
  const zoned = isTimeZone(timeZone);
  const can = isAdmin && basis && !busy;
  const typed = !!form.who.trim();
  const valid = validWho(form.who) && ticked.length > 0;

  const schedule = (title: string, prompt: string, when: Schedule, once: boolean) =>
    create({
      ...identity,
      requestBody: {
        mentor: agentId,
        title,
        prompt,
        task: {
          name: taskName(title),
          crontab: when.crontab,
          enabled: true,
          one_off: once,
          start_time: when.start_time,
        },
      } as never,
    }).unwrap();

  // The platform answers a delete with no body, which the SDK reports as a failure: whether the
  // platform still has a task of that title, on or off, decides.
  const drop = async (task: Task) => {
    await remove({ id: task.id, ...identity } as never)
      .unwrap()
      .catch(() => undefined);
    if ((await every({ title: task.title })).some((left) => left.id === task.id))
      throw new Error(t("stillThere"));
    await reload();
  };

  const act = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      toast.success(done);
    } catch {
      toast.error(t("failed"));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    // 7:00 on the school's clock, never a guess (sched-13).
    if (!zoned) return toast.error(t("noZone"));
    return act(async () => {
      const s: SavedSearch = {
        who: whoOf(form.who),
        channels: ticked,
        where: form.where.trim(),
        every: form.every,
      };
      await schedule(
        findingTitle(s),
        findingPrompt(s),
        s.every === "day" ? dailyAt(7, timeZone) : weeklyAt(7, 1, timeZone),
        false,
      );
      setForm(BLANK);
      await reload();
    }, t("saved"));
  };

  const when = (task: Task) => {
    const crontab = task.task?.crontab ?? undefined;
    const time = schoolTime(crontab, timeZone);
    const day = crontab?.day_of_week === "*" ? "" : schoolWeekday(crontab, timeZone);
    return day ? t("weekly", { day, time }) : t("daily", { time });
  };

  return (
    <section aria-labelledby="searches-title" className={`${card} grid max-w-2xl gap-3`}>
      <h2 id="searches-title" className="text-sm font-semibold text-gray-900">
        {t("title")}
      </h2>
      <p className="text-sm text-gray-600">{t("body")}</p>
      {basis ? null : <p className="text-xs text-gray-600">{t("needBasis")}</p>}
      {(failure ?? attachedFailure) ? (
        <p role="alert" className="text-destructive text-sm">
          {apiErrorMessage(failure ?? attachedFailure)}
        </p>
      ) : null}
      {searches.length ? (
        <ul className="divide-y divide-gray-100 border-y border-gray-100">
          {searches.map(({ task, line }) => (
            <li
              key={task.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
            >
              <div className="min-w-0">
                <div className="break-words text-gray-900">{line}</div>
                <div className="text-xs text-gray-600">{when(task)}</div>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!can}
                  onClick={() =>
                    void act(
                      () => schedule(`${task.title} (now)`, task.prompt ?? "", rightAway(), true),
                      t("started"),
                    )
                  }
                >
                  {t("runNow")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!isAdmin || busy}
                  onClick={() => void act(() => drop(task), t("deleted"))}
                >
                  {t("delete")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="grid gap-1.5">
        <Label htmlFor="search-who">{t("who")}</Label>
        <Textarea
          id="search-who"
          rows={2}
          value={form.who}
          onChange={(e) => setForm({ ...form, who: e.target.value })}
          disabled={!can}
          aria-describedby="search-who-hint"
          aria-invalid={typed && !validWho(form.who)}
        />
        <p
          id="search-who-hint"
          className={
            typed && !validWho(form.who)
              ? "text-destructive text-xs"
              : "text-muted-foreground text-xs"
          }
        >
          {typed && !validWho(form.who) ? t("whoLength") : t("whoHint")}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="search-every">{t("every")}</Label>
          <SimpleSelect
            id="search-every"
            value={form.every}
            onChange={(v) => setForm({ ...form, every: v === "day" ? "day" : "week" })}
            options={[
              { value: "week", label: t("everyWeek") },
              { value: "day", label: t("everyDay") },
            ]}
            disabled={!can}
          />
        </div>
      </div>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium text-gray-900">{t("channels")}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {on.map((p) => (
            <label key={p} className="flex items-center gap-2 text-sm text-gray-700">
              <Checkbox
                checked={!form.unticked.includes(p)}
                disabled={!can}
                onCheckedChange={(yes) =>
                  setForm({
                    ...form,
                    unticked: yes ? form.unticked.filter((c) => c !== p) : [...form.unticked, p],
                  })
                }
              />
              {CHANNELS[p].label}
            </label>
          ))}
        </div>
        {basis && attached && !on.length ? (
          <p className="text-muted-foreground text-xs">{t("noChannel")}</p>
        ) : null}
      </fieldset>
      <div className="grid gap-1.5">
        <Label htmlFor="search-where">{t("where")}</Label>
        <Textarea
          id="search-where"
          maxLength={300}
          rows={2}
          value={form.where}
          onChange={(e) => setForm({ ...form, where: e.target.value })}
          disabled={!can}
          aria-describedby="search-where-hint"
        />
        <p id="search-where-hint" className="text-muted-foreground text-xs">
          {t("whereHint")}
        </p>
      </div>
      <div>
        <Button
          size="sm"
          className="ibl-button-primary"
          disabled={!can || !valid}
          onClick={() => void save()}
        >
          {t("save")}
        </Button>
      </div>
    </section>
  );
}
