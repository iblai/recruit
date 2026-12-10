import { describe, expect, it } from "vitest";
import {
  FIND_PREFIX,
  OUTREACH_PROMPT,
  dailyAt,
  findingPrompt,
  findingTitle,
  rightAway,
  schoolTime,
  schoolWeekday,
  weeklyAt,
} from "@/lib/recruit/schedule";

const NY = "America/New_York";
const crontab = (minute: string, hour: string, day_of_week = "*") => ({
  minute,
  hour,
  day_of_week,
  day_of_month: "*",
  month_of_year: "*",
});

describe("daily outreach's clock (sched-02, sched-03)", () => {
  it("runs at 8:00 in the school's zone, said in the platform's UTC, from the next time it comes round", () => {
    // 14:30 UTC on Wednesday is 9:30 in New York: 8:00 has passed, so Thursday.
    const later = dailyAt(8, NY, new Date("2027-03-10T14:30:00Z"));
    expect(later).toEqual({ crontab: crontab("0", "13"), start_time: "2027-03-11T13:00:00.000Z" });
    // 10:00 UTC is 5:00 in New York: today.
    expect(dailyAt(8, NY, new Date("2027-03-10T10:00:00Z")).start_time).toBe(
      "2027-03-10T13:00:00.000Z",
    );
  });

  it("keeps a half-hour zone's minutes", () => {
    expect(dailyAt(8, "Asia/Kolkata", new Date("2027-03-10T00:00:00Z")).crontab).toEqual(
      crontab("30", "2"),
    );
  });

  it("refuses to guess a zone", () => {
    expect(() => dailyAt(8, "")).toThrow(RangeError);
    expect(() => weeklyAt(7, 1, "Nowhere/Place")).toThrow(RangeError);
  });

  it("reads a task's time and weekday on the school's clock", () => {
    const now = new Date("2027-03-10T12:00:00Z");
    expect(schoolTime(crontab("0", "13"), NY, now)).toBe("8:00 AM");
    expect(schoolTime(undefined, NY)).toBe("");
    expect(schoolTime(crontab("0", "*"), NY)).toBe("");
    expect(schoolTime(crontab("", "13"), NY)).toBe("");
    expect(schoolTime(crontab("0", "13"), "")).toBe("");
    expect(schoolWeekday(crontab("0", "12", "1"), NY, now)).toBe("Monday");
    expect(schoolWeekday(crontab("0", "12"), NY, now)).toBe("");
    expect(schoolWeekday(crontab("0", "12", ""), NY, now)).toBe("");
  });
});

describe("saved searches' clock (sched-07)", () => {
  it("runs every Monday at 7:00 in the school's zone, from the next Monday", () => {
    // Wednesday 2027-03-10: the next Monday is the 15th, 7:00 EDT is 11:00 UTC.
    const weekly = weeklyAt(7, 1, NY, new Date("2027-03-10T12:00:00Z"));
    expect(weekly).toEqual({
      crontab: crontab("0", "11", "1"),
      start_time: "2027-03-15T11:00:00.000Z",
    });
    // On a Monday after 7:00, the Monday after.
    expect(weeklyAt(7, 1, NY, new Date("2027-03-15T12:00:00Z")).start_time).toBe(
      "2027-03-22T11:00:00.000Z",
    );
  });

  it("runs a one-off from this minute", () => {
    const now = new Date("2027-03-10T12:00:00Z");
    expect(rightAway(now)).toEqual({
      crontab: crontab("*", "*"),
      start_time: now.toISOString(),
    });
  });
});

describe("what the runs are told", () => {
  it("drafts and never sends", () => {
    expect(OUTREACH_PROMPT).toMatch(/list_outreach_due/);
    expect(OUTREACH_PROMPT).toMatch(/You send nothing/);
  });

  it("names a saved search and tells the agent the rules it keeps", () => {
    const search = {
      program: "Nursing",
      area: "Queens",
      classYear: "2027",
      channels: ["reddit", "instagram"] as const,
      every: "week" as const,
    };
    expect(findingTitle({ ...search, channels: [...search.channels] })).toBe(
      `${FIND_PREFIX}Nursing · Queens · 2027`,
    );
    expect(findingTitle({ ...search, channels: [], classYear: undefined })).toBe(
      `${FIND_PREFIX}Nursing · Queens`,
    );
    const prompt = findingPrompt({ ...search, channels: [...search.channels], where: "r/nursing" });
    expect(prompt).toMatch(/class of 2027/);
    expect(prompt).toMatch(/Channels: Reddit, Instagram/);
    expect(prompt).toMatch(/Where to look: r\/nursing/);
    expect(findingPrompt({ ...search, channels: ["x"], classYear: undefined })).toMatch(
      /Where to look: public hashtags/,
    );
  });

  it("tells a scheduled run to ask nothing and that only the shortlist call proposes anyone", () => {
    const prompt = findingPrompt({
      program: "Nursing",
      area: "Queens",
      channels: ["instagram", "reddit"],
      every: "week",
    });
    expect(prompt).toMatch(/ask nothing, and wait for no confirmation/);
    expect(prompt).toMatch(
      /Once every channel is read, if you kept anyone, call shortlist_found_students once with all of them/,
    );
    expect(prompt).toMatch(/a run that ends without it proposed nobody/);
  });
});
