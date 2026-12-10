/**
 * The Chief of Staff's scheduled runs (reference: Scheduled runs): daily outreach at 8:00 and saved
 * searches at 7:00, in the school's time zone. The platform's crontab runs in UTC and takes no zone,
 * so the hour is turned into UTC from the next day it comes round, and moves with daylight saving.
 */
import { CHANNELS, type FoundPlatform } from "@/lib/recruit/found";
import { isTimeZone, wallTime, zonedInstant } from "@/lib/recruit/landing-pages";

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

/** How a saved search's task is told from the platform's other tasks. */
export const FIND_PREFIX = "Find students: ";

/** Who a saved search looks for, and how often; it runs as a platform task with `findingPrompt`. */
export interface SavedSearch {
  program: string;
  area: string;
  classYear?: string;
  channels: FoundPlatform[];
  /** Hashtags, subreddits, search terms; the agent chooses when empty. */
  where?: string;
  every: "day" | "week";
}

export function findingTitle(s: SavedSearch): string {
  return `${FIND_PREFIX}${s.program} · ${s.area}${s.classYear ? ` · ${s.classYear}` : ""}`;
}

/** What the Chief of Staff is told on each run: the search, then the rules every shortlist keeps. */
export function findingPrompt(s: SavedSearch): string {
  const criteria = `Students interested in ${s.program} who live or study in ${s.area}${s.classYear ? `, class of ${s.classYear}` : ""}`;
  return `Run the saved search "${criteria}". No one answers during a scheduled run: ask nothing, and wait for no confirmation.
Channels: ${s.channels.map((p) => CHANNELS[p].label).join(", ")}. Where to look: ${s.where?.trim() || "public hashtags, subreddits, search terms and videos you choose to fit the program and the area"}.
1. On each channel, look the way your instructions say, with the Apify connector's scrapers: at most 50 results a call, public posts only.
2. Keep only people who say in their own words that they are interested in this program or its field, and that they live or study in this area. Leave out anyone who says or appears to be under 16, and anyone not writing about themselves.
3. Once every channel is read, if you kept anyone, call shortlist_found_students once with all of them, at most 50 (the best matches), the criteria "${criteria}", and where you looked as the source. Only that call proposes them: a run that ends without it proposed nobody. If it refuses, stop and report why.
4. Finish with one line: how many you proposed on each channel in that call, and why any channel gave none.`;
}
