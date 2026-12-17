import { describe, expect, it } from "vitest";
import { DEFAULT_WINDOW, isWindow, opensAt, sendCheck, windowOf } from "@/lib/recruit/quiet-hours";

const NY = "America/New_York";

describe("the sending window (FR-177)", () => {
  it("is 8:00 to 21:00 unless Settings names a good one", () => {
    expect(windowOf({})).toEqual(DEFAULT_WINDOW);
    expect(windowOf({ sendWindow: { start: "09:30", end: "17:00" } })).toEqual({
      start: "09:30",
      end: "17:00",
    });
    for (const sendWindow of [
      { start: "17:00", end: "09:00" },
      { start: "9:00", end: "17:00" },
      { start: "09:00", end: "24:00" },
      { start: "09:00", end: "09:00" },
    ])
      expect(windowOf({ sendWindow })).toEqual(DEFAULT_WINDOW);
    expect(isWindow(undefined)).toBe(false);
    expect(isWindow({ start: 9, end: "17:00" })).toBe(false);
  });
});

describe("whether a message may go now (out-39, sched-13)", () => {
  it("asks for the school's time zone first: it has no default", () => {
    expect(sendCheck({}, new Date())).toEqual({ ok: false, reason: "noZone" });
    expect(sendCheck({ timeZone: "Mars/Olympus" })).toEqual({ ok: false, reason: "noZone" });
  });

  it("lets a message go inside the window, read in the school's zone", () => {
    // 15:00 UTC is 10:00 in New York in winter.
    expect(sendCheck({ timeZone: NY }, new Date("2026-12-02T15:00:00Z"))).toEqual({ ok: true });
    // The window's first minute goes; its end doesn't.
    expect(sendCheck({ timeZone: NY }, new Date("2026-12-02T13:00:00Z")).ok).toBe(true);
    expect(sendCheck({ timeZone: NY }, new Date("2026-12-03T02:00:00Z")).ok).toBe(false);
  });

  it("before the window, says it opens that morning", () => {
    // 11:00 UTC is 6:00 in New York.
    const check = sendCheck({ timeZone: NY }, new Date("2026-12-02T11:00:00Z"));
    expect(check).toEqual({
      ok: false,
      reason: "quiet",
      opens: "2026-12-02T13:00:00.000Z",
      timeZone: NY,
    });
    expect(opensAt(check as Extract<typeof check, { reason: "quiet" }>)).toBe("Wed 8:00 AM");
  });

  it("after the window, says it opens the next morning, in the school's own window", () => {
    // 04:00 UTC on the 3rd is 23:00 on the 2nd in New York.
    const check = sendCheck(
      { timeZone: NY, sendWindow: { start: "09:30", end: "18:00" } },
      new Date("2026-12-03T04:00:00Z"),
    );
    expect(check).toMatchObject({ reason: "quiet", opens: "2026-12-03T14:30:00.000Z" });
  });

  it("follows the zone across a change of clocks", () => {
    // 2027-03-14 is the spring change in New York: 8:00 is then 12:00 UTC.
    const check = sendCheck({ timeZone: NY }, new Date("2027-03-14T03:00:00Z"));
    expect(check).toMatchObject({ reason: "quiet", opens: "2027-03-14T12:00:00.000Z" });
  });
});
