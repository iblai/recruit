/**
 * The platform queries behind Activities and every timeline (FR-071, FR-072): each section is
 * its own paged query, its bounds the user's local day sent in UTC, since the platform filters
 * `schedule_from` with `__gte` and `__lte` only.
 */
import { addDays, endOfDay, endOfWeek, format, startOfDay, startOfWeek } from "date-fns";
import { toDate } from "@/lib/crm/format";
import type { Activity, ActivityListParams } from "@/lib/crm/types";

/** Activities and timelines page 100 at a time (reference: page sizes). */
export const ACTIVITY_PAGE_SIZE = 100;

export type Range = "overdue" | "today" | "week" | "next7" | "all";
export const RANGES: readonly Range[] = ["overdue", "today", "week", "next7", "all"];

export type Status = "open" | "done" | "all";
export type Section = "overdue" | "today" | "upcoming" | "done";

/** The sections each state shows; Unscheduled waits on a "no start time" filter (spec, Waiting). */
export const SECTIONS: Record<Status, readonly Section[]> = {
  open: ["overdue", "today", "upcoming"],
  done: ["done"],
  all: ["overdue", "today", "upcoming", "done"],
};

interface Window {
  from?: Date;
  to?: Date;
}

const beforeToday = (now: Date) => new Date(startOfDay(now).getTime() - 1);

function rangeWindow(range: Range, now: Date): Window {
  switch (range) {
    case "overdue":
      return { to: beforeToday(now) };
    case "today":
      return { from: startOfDay(now), to: endOfDay(now) };
    case "week":
      return {
        from: startOfWeek(now, { weekStartsOn: 1 }),
        to: endOfWeek(now, { weekStartsOn: 1 }),
      };
    case "next7":
      return { from: now, to: endOfDay(addDays(now, 7)) };
    default:
      return {};
  }
}

// Earlier today is Today, never Overdue (spec, Edge Cases).
const SECTION_WINDOWS: Record<Section, (now: Date) => Window> = {
  overdue: (now) => ({ to: beforeToday(now) }),
  today: (now) => ({ from: startOfDay(now), to: endOfDay(now) }),
  upcoming: (now) => ({ from: startOfDay(addDays(now, 1)) }),
  done: () => ({}),
};

const latest = (a?: Date, b?: Date) => (a && b ? (a > b ? a : b) : (a ?? b));
const earliest = (a?: Date, b?: Date) => (a && b ? (a < b ? a : b) : (a ?? b));

/**
 * One section's query within a date range: open sections soonest first, Done by last change
 * (spec, Waiting); `null` when the range leaves the section nothing to ask.
 */
export function sectionParams(
  section: Section,
  range: Range,
  now = new Date(),
): ActivityListParams | null {
  const own = SECTION_WINDOWS[section](now);
  const picked = rangeWindow(range, now);
  const from = latest(own.from, picked.from);
  const to = earliest(own.to, picked.to);
  if (from && to && from > to) return null;
  return {
    is_done: section === "done",
    ordering: section === "done" ? "-updated_at" : "schedule_from",
    ...(from ? { schedule_from__gte: from.toISOString() } : {}),
    ...(to ? { schedule_from__lte: to.toISOString() } : {}),
  };
}

/** A timeline's two lists: Open soonest first, History by last change. */
export function timelineParams(part: "open" | "history"): ActivityListParams {
  return part === "open"
    ? { is_done: false, ordering: "schedule_from" }
    : { is_done: true, ordering: "-updated_at" };
}

/** A platform time as a `datetime-local` value, in the user's zone; "" for none. */
export function toLocalInput(iso?: string | null): string {
  const d = toDate(iso);
  return d ? format(d, "yyyy-MM-dd'T'HH:mm") : "";
}

/** A `datetime-local` value as a platform time; `null` for none. */
export function fromLocalInput(value: string): string | null {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
}

/** The title of the note the platform writes on every stage move. */
export const STAGE_CHANGED = "Stage changed";

/** The note the platform writes on a stage move: shown, never edited, since it dates the stage. */
export const isAutoStageNote = (activity: Pick<Activity, "type" | "title">) =>
  activity.type === "note" && activity.title === STAGE_CHANGED;
