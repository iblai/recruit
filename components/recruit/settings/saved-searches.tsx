"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  useCreatePeriodicAgentMutation,
  useDeletePeriodicAgentMutation,
  useGetPeriodicAgentsQuery,
} from "@iblai/iblai-js/data-layer";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SimpleSelect } from "@/components/crm/simple-select";
import { changedFrom, useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import { CHANNELS, PLATFORMS } from "@/lib/recruit/found";
import { isTimeZone } from "@/lib/recruit/landing-pages";
import {
  FIND_PREFIX,
  dailyAt,
  findingPrompt,
  findingTitle,
  rightAway,
  schoolTime,
  schoolWeekday,
  weeklyAt,
  type Crontab,
  type SavedSearch,
  type Schedule,
} from "@/lib/recruit/schedule";

const card = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4";

const BLANK: SavedSearch = {
  program: "",
  area: "",
  classYear: "",
  channels: [...PLATFORMS],
  where: "",
  every: "week",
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
 * Settings → Schedule's saved searches (FR-194, sched-07 to sched-12): searches the Chief of Staff
 * runs on the school's clock, each a platform task; every run ends in a shortlist a person reviews.
 */
export function SavedSearches({
  agentId,
  basis,
  timeZone,
}: {
  agentId: string;
  basis: boolean;
  timeZone: string;
}) {
  const t = useTranslations("savedSearches");
  const { tenantKey, username, isAdmin } = useSession();
  // The generated argument types leave out `userId`; the platform's path needs it.
  const identity = { org: tenantKey, userId: username } as { org: string; userId: string };
  // ponytail: one page of the agent's tasks; Run now's spent one-offs count against it.
  const tasks = useGetPeriodicAgentsQuery(
    { ...identity, mentorId: agentId, pageSize: 100 },
    { skip: !tenantKey || !username || !agentId },
  );
  const [create] = useCreatePeriodicAgentMutation();
  const [remove] = useDeletePeriodicAgentMutation();
  const [form, setForm] = useState<SavedSearch>(BLANK);
  const [busy, setBusy] = useState(false);
  useHoldsEdits(changedFrom(BLANK, form));
  const searches = ((tasks.data?.results ?? []) as unknown as Task[]).filter(
    (task) => task.title.startsWith(FIND_PREFIX) && !task.one_off,
  );
  const zoned = isTimeZone(timeZone);
  const can = isAdmin && basis && !busy;
  const valid =
    !!form.program.trim() &&
    !!form.area.trim() &&
    form.channels.length > 0 &&
    (!form.classYear || /^(19|20)\d\d$/.test(form.classYear));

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

  // The platform answers a delete with no body, which the SDK reports as a failure: whether the task is gone decides.
  const drop = async (id: number) => {
    await remove({ id, ...identity } as never)
      .unwrap()
      .catch(() => undefined);
    const { data } = await tasks.refetch();
    if (((data?.results ?? []) as unknown as Task[]).some((task) => task.id === id))
      throw new Error(t("stillThere"));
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
      const s = {
        ...form,
        program: form.program.trim(),
        area: form.area.trim(),
        where: form.where?.trim(),
      };
      await schedule(
        findingTitle(s),
        findingPrompt(s),
        s.every === "day" ? dailyAt(7, timeZone) : weeklyAt(7, 1, timeZone),
        false,
      );
      setForm(BLANK);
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
      {tasks.error ? (
        <p role="alert" className="text-destructive text-sm">
          {apiErrorMessage(tasks.error)}
        </p>
      ) : null}
      {searches.length ? (
        <ul className="divide-y divide-gray-100 border-y border-gray-100">
          {searches.map((task) => (
            <li
              key={task.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
            >
              <div className="min-w-0">
                <div className="break-words text-gray-900">
                  {task.title.slice(FIND_PREFIX.length)}
                </div>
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
                  onClick={() => void act(() => drop(task.id), t("deleted"))}
                >
                  {t("delete")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="search-program">{t("program")}</Label>
          <Input
            id="search-program"
            maxLength={120}
            value={form.program}
            onChange={(e) => setForm({ ...form, program: e.target.value })}
            disabled={!can}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="search-area">{t("area")}</Label>
          <Input
            id="search-area"
            maxLength={80}
            placeholder={t("areaExample")}
            value={form.area}
            onChange={(e) => setForm({ ...form, area: e.target.value })}
            disabled={!can}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="search-year">{t("classYear")}</Label>
          <Input
            id="search-year"
            inputMode="numeric"
            maxLength={4}
            value={form.classYear}
            onChange={(e) => setForm({ ...form, classYear: e.target.value.trim() })}
            disabled={!can}
          />
        </div>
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
          {PLATFORMS.map((p) => (
            <label key={p} className="flex items-center gap-2 text-sm text-gray-700">
              <Checkbox
                checked={form.channels.includes(p)}
                disabled={!can}
                onCheckedChange={(on) =>
                  setForm({
                    ...form,
                    channels: on ? [...form.channels, p] : form.channels.filter((c) => c !== p),
                  })
                }
              />
              {CHANNELS[p].label}
            </label>
          ))}
        </div>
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
