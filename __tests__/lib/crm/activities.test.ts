import { describe, expect, it } from "vitest";
import {
  isAutoStageNote,
  ACTIVITY_PAGE_SIZE,
  RANGES,
  SECTIONS,
  fromLocalInput,
  sectionParams,
  timelineParams,
  toLocalInput,
} from "@/lib/crm/activities";
import type { ActivityListParams } from "@/lib/crm/types";

// Wednesday 2 December 2026, 10:30 in the machine's zone: every bound is that zone's day, in UTC.
const now = new Date(2026, 11, 2, 10, 30);
const local = (...parts: [number, number, number, number?, number?, number?, number?]) =>
  new Date(...parts).toISOString();
const startOfToday = local(2026, 11, 2);
const endOfYesterday = local(2026, 11, 1, 23, 59, 59, 999);
const endOfToday = local(2026, 11, 2, 23, 59, 59, 999);
const startOfTomorrow = local(2026, 11, 3);

/** Whether the platform would list an activity starting at `iso` for these params. */
const lists = (params: ActivityListParams | null, iso: string) =>
  !!params &&
  (!params.schedule_from__gte || iso >= params.schedule_from__gte) &&
  (!params.schedule_from__lte || iso <= params.schedule_from__lte);

describe("the Activities sections", () => {
  it("shows Overdue, Today and Upcoming for Open, Done for Done, all four for All; no Unscheduled", () => {
    expect(SECTIONS).toEqual({
      open: ["overdue", "today", "upcoming"],
      done: ["done"],
      all: ["overdue", "today", "upcoming", "done"],
    });
    expect(RANGES).toEqual(["overdue", "today", "week", "next7", "all"]);
    expect(ACTIVITY_PAGE_SIZE).toBe(100);
  });

  it("asks the platform for each section, open ones soonest first and Done by last change", () => {
    expect(sectionParams("overdue", "all", now)).toEqual({
      is_done: false,
      ordering: "schedule_from",
      schedule_from__lte: endOfYesterday,
    });
    expect(sectionParams("today", "all", now)).toEqual({
      is_done: false,
      ordering: "schedule_from",
      schedule_from__gte: startOfToday,
      schedule_from__lte: endOfToday,
    });
    expect(sectionParams("upcoming", "all", now)).toEqual({
      is_done: false,
      ordering: "schedule_from",
      schedule_from__gte: startOfTomorrow,
    });
    expect(sectionParams("done", "all", now)).toEqual({ is_done: true, ordering: "-updated_at" });
  });

  it("puts earlier today under Today, not Overdue", () => {
    const earlierToday = local(2026, 11, 2, 0, 5);
    expect(lists(sectionParams("today", "all", now), earlierToday)).toBe(true);
    expect(lists(sectionParams("overdue", "all", now), earlierToday)).toBe(false);
    const lastNight = local(2026, 11, 1, 23, 55);
    expect(lists(sectionParams("overdue", "all", now), lastNight)).toBe(true);
    expect(lists(sectionParams("today", "all", now), lastNight)).toBe(false);
    expect(lists(sectionParams("upcoming", "all", now), startOfTomorrow)).toBe(true);
    expect(lists(sectionParams("today", "all", now), startOfTomorrow)).toBe(false);
  });

  it("narrows every section to This week, from Monday to Sunday", () => {
    const monday = local(2026, 10, 30);
    const sunday = local(2026, 11, 6, 23, 59, 59, 999);
    expect(sectionParams("overdue", "week", now)).toMatchObject({
      schedule_from__gte: monday,
      schedule_from__lte: endOfYesterday,
    });
    expect(sectionParams("today", "week", now)).toMatchObject({
      schedule_from__gte: startOfToday,
      schedule_from__lte: endOfToday,
    });
    expect(sectionParams("upcoming", "week", now)).toMatchObject({
      schedule_from__gte: startOfTomorrow,
      schedule_from__lte: sunday,
    });
    expect(sectionParams("done", "week", now)).toMatchObject({
      schedule_from__gte: monday,
      schedule_from__lte: sunday,
    });
    // On Sunday the week is still the one that began on Monday.
    expect(sectionParams("done", "week", new Date(2026, 11, 6, 20))).toMatchObject({
      schedule_from__gte: monday,
      schedule_from__lte: sunday,
    });
    // On Monday nothing of the week is overdue yet.
    expect(sectionParams("overdue", "week", new Date(2026, 10, 30, 9))).toBeNull();
  });

  it("asks only the sections a range leaves something in", () => {
    expect(sectionParams("overdue", "today", now)).toBeNull();
    expect(sectionParams("upcoming", "today", now)).toBeNull();
    expect(sectionParams("done", "today", now)).toMatchObject({
      schedule_from__gte: startOfToday,
      schedule_from__lte: endOfToday,
    });
    expect(sectionParams("today", "overdue", now)).toBeNull();
    expect(sectionParams("upcoming", "overdue", now)).toBeNull();
    expect(sectionParams("done", "overdue", now)).toEqual({
      is_done: true,
      ordering: "-updated_at",
      schedule_from__lte: endOfYesterday,
    });
  });

  it("starts Next 7 days now and ends with the seventh day", () => {
    expect(sectionParams("overdue", "next7", now)).toBeNull();
    expect(sectionParams("today", "next7", now)).toMatchObject({
      schedule_from__gte: now.toISOString(),
      schedule_from__lte: endOfToday,
    });
    expect(sectionParams("upcoming", "next7", now)).toMatchObject({
      schedule_from__gte: startOfTomorrow,
      schedule_from__lte: local(2026, 11, 9, 23, 59, 59, 999),
    });
  });

  it("reads the clock when none is given", () => {
    expect(sectionParams("today", "all")?.schedule_from__gte).toBe(
      new Date(new Date().setHours(0, 0, 0, 0)).toISOString(),
    );
  });
});

describe("a record's timeline", () => {
  it("lists Open soonest first and History by last change, each its own query", () => {
    expect(timelineParams("open")).toEqual({ is_done: false, ordering: "schedule_from" });
    expect(timelineParams("history")).toEqual({ is_done: true, ordering: "-updated_at" });
  });
});

describe("the date and time fields", () => {
  it("show a platform time in the user's zone and send it back unchanged", () => {
    const iso = local(2026, 11, 2, 14, 5);
    expect(toLocalInput(iso)).toBe("2026-12-02T14:05");
    expect(fromLocalInput("2026-12-02T14:05")).toBe(iso);
  });

  it("read an empty or unreadable value as no time", () => {
    expect(toLocalInput(null)).toBe("");
    expect(toLocalInput("not a date")).toBe("");
    expect(fromLocalInput("")).toBeNull();
    expect(fromLocalInput("2026-13-45T99:99")).toBeNull();
  });
});

describe("the platform's stage notes", () => {
  it("are the notes titled Stage changed, nothing else", () => {
    expect(isAutoStageNote({ type: "note", title: "Stage changed" })).toBe(true);
    expect(isAutoStageNote({ type: "call", title: "Stage changed" })).toBe(false);
    expect(isAutoStageNote({ type: "note", title: "Stage changed?" })).toBe(false);
  });
});
