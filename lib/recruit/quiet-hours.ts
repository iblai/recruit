/**
 * Quiet hours (FR-177, research R11): a message goes out only inside the school's sending window,
 * read in the school's time zone, which has no default: until it is set, sending asks for it
 * (sched-13). Pure.
 */
import { isTimeZone, wallTime, zonedInstant } from "@/lib/recruit/landing-pages";
import type { RecruitSettings } from "@/lib/recruit/org-settings";

/** When messages may go when Settings → Schedule names no window. */
export const DEFAULT_WINDOW = { start: "08:00", end: "21:00" };

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A window as typed: two clock times, the start first. */
export const isWindow = (w: { start?: unknown; end?: unknown } | undefined) =>
  !!w &&
  typeof w.start === "string" &&
  typeof w.end === "string" &&
  CLOCK.test(w.start) &&
  CLOCK.test(w.end) &&
  w.start < w.end;

/** The school's sending window. */
export const windowOf = (s: Pick<RecruitSettings, "sendWindow">) =>
  isWindow(s.sendWindow) ? s.sendWindow! : DEFAULT_WINDOW;

export type SendCheck =
  | { ok: true }
  | { ok: false; reason: "noZone" }
  /** `opens`: the next instant the window opens, an ISO string. */
  | { ok: false; reason: "quiet"; opens: string; timeZone: string };

/** Whether a message may go at `now` (out-39). */
export function sendCheck(
  s: Pick<RecruitSettings, "timeZone" | "sendWindow">,
  now = new Date(),
): SendCheck {
  const timeZone = s.timeZone;
  if (!isTimeZone(timeZone)) return { ok: false, reason: "noZone" };
  const zone = timeZone as string;
  const { start, end } = windowOf(s);
  const wall = wallTime(now.toISOString(), zone);
  const clock = wall.slice(11, 16);
  if (clock >= start && clock < end) return { ok: true };
  // Before the window it opens today; after it, tomorrow.
  const day = new Date(`${wall.slice(0, 10)}T00:00Z`);
  if (clock >= end) day.setUTCDate(day.getUTCDate() + 1);
  const opens = zonedInstant(`${day.toISOString().slice(0, 10)}T${start}`, zone);
  return { ok: false, reason: "quiet", opens, timeZone: zone };
}

/** When the window opens, as the school reads it: "Thu 8:00 AM". */
export const opensAt = (check: { opens: string; timeZone: string }) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: check.timeZone,
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(check.opens));
