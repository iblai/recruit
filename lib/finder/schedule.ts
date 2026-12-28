/**
 * The Chief of Staff's scheduled runs (reference: Scheduled runs): daily outreach at 8:00 and saved
 * searches at 7:00, in the school's time zone. The platform's crontab runs in UTC and takes no zone,
 * so the hour is turned into UTC from the next day it comes round, and moves with daylight saving.
 */
import { CHANNELS, PLATFORMS, lookGuide, type FoundPlatform } from "@/lib/finder/found";
import { isTimeZone, wallTime, zonedInstant } from "@/lib/finder/landing-pages";

/** The task's name, and how the app finds it again. */
export const OUTREACH_TASK = "Daily outreach";

export const OUTREACH_PROMPT = `Run today's outreach.
1. Call list_outreach_due.
2. For each person it returns, write one short, warm message in the school's voice with one clear next step, and queue it with queue_message, with the channel and kind it gives. Pass the event when the reason names one. Use a link only when it gives one, exactly as given; state no cost, deadline or requirement.
3. Queue nothing for anyone it did not return, and do not work around a refusal.
4. When it reports people left over, call it again and go on with anyone it returns that you have not seen yet; stop when it returns no one new.
Finish with one line: how many you queued, and how many were refused and why. You send nothing: every message waits under Needs you for a person.`;

export interface Crontab {
  minute: string;
  hour: string;
  day_of_week: string;
  day_of_month: string;
  month_of_year: string;
}

export interface Schedule {
  crontab: Crontab;
  start_time: string;
}

/** The next instant the school's clock reads `hour`:00, on `weekday` (0 is Sunday) when given. */
function nextAt(hour: number, timeZone: string, now: Date, weekday?: number): Date {
  const today = wallTime(now.toISOString(), timeZone).slice(0, 10);
  const day = new Date(`${today}T00:00Z`);
  if (weekday !== undefined)
    day.setUTCDate(day.getUTCDate() + ((weekday - day.getUTCDay() + 7) % 7));
  const at = () =>
    new Date(
      zonedInstant(
        `${day.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00`,
        timeZone,
      ),
    );
  let start = at();
  if (start <= now) {
    day.setUTCDate(day.getUTCDate() + (weekday === undefined ? 1 : 7));
    start = at();
  }
  return start;
}

const utc = (start: Date, weekly: boolean): Schedule => ({
  crontab: {
    minute: String(start.getUTCMinutes()),
    hour: String(start.getUTCHours()),
    day_of_week: weekly ? String(start.getUTCDay()) : "*",
    day_of_month: "*",
    month_of_year: "*",
  },
  start_time: start.toISOString(),
});

/** Every day at `hour` in the school's zone, from the next time it comes round (sched-02). */
// ponytail: a fixed UTC hour, an hour off across a clock change (sched-03 says so); a zone on the task when the platform takes one.
export function dailyAt(hour: number, timeZone: string, now = new Date()): Schedule {
  if (!isTimeZone(timeZone)) throw new RangeError("timeZone");
  return utc(nextAt(hour, timeZone, now), false);
}

/** Every week on `weekday` (0 is Sunday) at `hour` in the school's zone (sched-07). */
export function weeklyAt(
  hour: number,
  weekday: number,
  timeZone: string,
  now = new Date(),
): Schedule {
  if (!isTimeZone(timeZone)) throw new RangeError("timeZone");
  return utc(nextAt(hour, timeZone, now, weekday), true);
}

/** A one-off run: its first minute from now, after which the platform turns it off. */
export const rightAway = (now = new Date()): Schedule => ({
  crontab: { minute: "*", hour: "*", day_of_week: "*", day_of_month: "*", month_of_year: "*" },
  start_time: now.toISOString(),
});

/** A crontab's UTC time today. */
function utcToday(crontab: Partial<Crontab>, now: Date): Date | null {
  const hour = Number(crontab.hour);
  const minute = Number(crontab.minute);
  if (!crontab.hour || !crontab.minute || !Number.isInteger(hour) || !Number.isInteger(minute))
    return null;
  const at = new Date(now);
  at.setUTCHours(hour, minute, 0, 0);
  return at;
}

/** When a task runs on the school's clock ("8:00 AM"); "" when it isn't at a fixed time. */
export function schoolTime(
  crontab: Partial<Crontab> | undefined,
  timeZone: string,
  now = new Date(),
) {
  const at = crontab && isTimeZone(timeZone) ? utcToday(crontab, now) : null;
  if (!at) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" })
    .format(at)
    .replace(/[\u00a0\u2009\u202f]/g, " ");
}

/** The school's weekday of a weekly task ("Monday"); "" when it runs every day. */
export function schoolWeekday(
  crontab: Partial<Crontab> | undefined,
  timeZone: string,
  now = new Date(),
) {
  const day = Number(crontab?.day_of_week);
  const at = crontab && isTimeZone(timeZone) ? utcToday(crontab, now) : null;
  if (!at || !crontab?.day_of_week || !Number.isInteger(day)) return "";
  at.setUTCDate(at.getUTCDate() + ((day - at.getUTCDay() + 7) % 7));
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long" }).format(at);
}

/** Every row of a list the platform pages: `ask` is called until it says no page follows. */
export async function everyPage<T>(
  ask: (page: number) => Promise<{ results?: T[]; next?: unknown; next_page?: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const answer = await ask(page);
    rows.push(...(answer.results ?? []));
    // An empty page ends it too: a platform that always names a next page would never.
    if (!(answer.next || answer.next_page) || !answer.results?.length) return rows;
  }
}

/** How a search saved before feature 006 is told: by its title. */
export const FIND_PREFIX = "Find students: ";
/** How a search is told since: by the first line of its request, which holds its whole sentence. */
export const SEARCH_PREFIX = "Saved search: ";

const WHO_LENGTH = [10, 300] as const;
/** The whole title: with Run now's " (now)" it leaves the platform's own task name room for the task's number. */
const TITLE_MAX = 160;

/** Who a saved search looks for, and how often; it runs as a platform task with `findingPrompt`. */
export interface SavedSearch {
  /** Who to look for, in the admin's own words. */
  who: string;
  channels: FoundPlatform[];
  /** Hashtags, communities, search terms; the agent chooses when empty. */
  where?: string;
  every: "day" | "week";
}

/** Who to look for as it is saved: one line, its runs of white space made one space. */
export const whoOf = (raw: string) => raw.trim().replace(/\s+/g, " ");

/** Whether who to look for is 10 to 300 characters once it is one line. */
export function validWho(raw: string): boolean {
  const { length } = whoOf(raw);
  return length >= WHO_LENGTH[0] && length <= WHO_LENGTH[1];
}

export function findingTitle(s: SavedSearch): string {
  const title = `Find: ${whoOf(s.who)}`;
  return title.length <= TITLE_MAX ? title : `${title.slice(0, TITLE_MAX - 1)}…`;
}

/** What the closing line also says of the Web: finder sees neither its searches nor its pages. */
const WEB_CLOSING =
  " For the Web, say too how many pages gave no one, and whether you stopped at 50 results or at 20 pages. If the Web's search refuses, use no other search: propose nobody from the Web, say so in that line, and go on with the other channels.";

/** What the Chief of Staff is told on each run: the search, then the rules every shortlist keeps. */
export function findingPrompt(s: SavedSearch): string {
  const who = whoOf(s.who);
  return `${SEARCH_PREFIX}${who}
Run it now. No one answers during a scheduled run: ask nothing, and wait for no confirmation.
Channels: ${s.channels.map((p) => CHANNELS[p].label).join(", ")}. Where to look: ${s.where?.trim() || "public hashtags, communities, search terms and videos you choose to fit who the search describes"}.
1. On each channel, look with the connector's scrapers, at most 50 results a call, public posts only: ${lookGuide(s.channels)}
2. Keep only people who say in their own words that they are who the search describes. Leave out anyone who says or appears to be under 16, and anyone not writing about themselves.
3. Once every channel is read, if you kept anyone, call shortlist_found_students once with all of them, at most 50 (the best matches), the criteria "${who}", and where you looked as the source. Only that call proposes them: a run that ends without it proposed nobody. If it refuses, stop and report why.
4. Finish with one line: how many you proposed on each channel in that call, and why any channel gave none.${s.channels.includes("web") ? WEB_CLOSING : ""}`;
}

/** A task read as a saved search, and the line it is listed by; null for a Run now and any other task. */
export function searchOf(task: {
  title?: string;
  prompt?: string;
  one_off?: boolean;
}): { line: string; made: "now" | "before" } | null {
  if (task.one_off) return null;
  const first = (task.prompt ?? "").split("\n")[0];
  if (first.startsWith(SEARCH_PREFIX) && first.length > SEARCH_PREFIX.length)
    return { line: first.slice(SEARCH_PREFIX.length), made: "now" };
  const title = task.title ?? "";
  return title.startsWith(FIND_PREFIX)
    ? { line: title.slice(FIND_PREFIX.length), made: "before" }
    : null;
}

type SearchTask = Parameters<typeof searchOf>[0];

/** The channels a saved search looks on, read back from its request's `Channels:` line; none for any other task. */
export function channelsOf(task: SearchTask): FoundPlatform[] {
  if (!searchOf(task)) return [];
  const line = (task.prompt ?? "").split("\n").find((l) => l.startsWith("Channels: "));
  const named = line?.slice("Channels: ".length).split(". ")[0].split(", ") ?? [];
  return PLATFORMS.filter((p) => named.includes(CHANNELS[p].label));
}

/** How many of `tasks` are saved searches that look on `channel` (chan-08). */
export const searchesOn = (tasks: readonly SearchTask[], channel: FoundPlatform) =>
  tasks.filter((task) => channelsOf(task).includes(channel)).length;
