import { describe, expect, it } from "vitest";
import type { Activity, CrmOverviewStage, Person } from "@/lib/crm/types";
import {
  STAGE_CHANGED,
  chatter,
  lastDays,
  lostFrom,
  medianSeconds,
  outsideOfficeHours,
  reached,
  windows,
} from "@/lib/finder/scoreboard";

const stage = (code: string, sort_order: number, count: number, extra = {}): CrmOverviewStage =>
  ({
    stage: { id: sort_order, code, name: code, sort_order, ...extra },
    count,
  }) as CrmOverviewStage;

// Out of order on purpose: the platform's order is not promised.
const funnel = [
  stage("deposited", 5, 2),
  stage("inquiry", 1, 40),
  stage("applied", 3, 9),
  stage("withdrawn", 7, 3, { is_lost: true }),
  stage("engaged", 2, 5),
  stage("admitted", 4, 4),
  stage("enrolled", 6, 1, { is_won: true }),
];

const move = (comment: string, title = STAGE_CHANGED) => ({ title, comment });
// Stage names are the codes here; the notes name stages, not codes.
const notes = [
  move("inquiry → applied"),
  move("engaged → admitted"),
  move("applied → admitted"),
  move("admitted → deposited"),
  move("inquiry → enrolled"),
  move("applied → withdrawn"),
  move("deposited → withdrawn"),
  move("enrolled → withdrawn"),
  move("inquiry → applied", "Call"),
  move("inquiry → Somewhere"),
  { title: STAGE_CHANGED, comment: undefined },
];

describe("stage moves the platform noted (score-04)", () => {
  it("counts moves into a stage or past it, never into withdrawn", () => {
    expect(reached(notes, funnel, "applied")).toBe(3);
    expect(reached(notes, funnel, "deposited")).toBe(2);
  });

  it("is not a zero when the funnel has no such stage", () => {
    expect(reached(notes, funnel, "aid")).toBeNull();
    expect(reached(notes, [], "applied")).toBeNull();
  });

  it("counts withdrawals after a deposit only", () => {
    expect(lostFrom(notes, funnel, "deposited")).toBe(2);
    expect(lostFrom([], funnel, "deposited")).toBe(0);
    expect(lostFrom(notes, [], "deposited")).toBeNull();
  });
});

describe("the windows", () => {
  it("are the last 30 days and the same days a year earlier", () => {
    expect(windows(new Date("2027-03-15T12:00:00Z"))).toEqual([
      { start_date: "2027-02-14", end_date: "2027-03-15" },
      { start_date: "2026-02-14", end_date: "2026-03-15" },
    ]);
  });

  it("are the last n days up to today, both ends whole days", () => {
    expect(lastDays(new Date("2027-03-10T15:00:00Z"), 90)).toEqual({
      start_date: "2026-12-11",
      end_date: "2027-03-10",
    });
  });
});

describe("outside office hours, on the school's clock (score-03)", () => {
  it("counts evenings, early mornings and weekends in the school's zone", () => {
    // New York is UTC-5 in February.
    expect(
      outsideOfficeHours(
        [
          "2027-02-01T15:30:00Z", // Monday 10:30
          "2027-02-01T21:30:00Z", // Monday 16:30
          "2027-02-01T22:30:00Z", // Monday 17:30
          "2027-02-02T13:30:00Z", // Tuesday 08:30
          "2027-02-06T16:00:00Z", // Saturday
          "2027-02-08T04:00:00Z", // Sunday 23:00
          "not a date",
        ],
        "America/New_York",
      ),
    ).toBe(4);
    expect(outsideOfficeHours([], "America/New_York")).toBe(0);
  });

  it("doesn't guess a zone", () => {
    expect(outsideOfficeHours(["2027-02-01T15:30:00Z"], undefined)).toBeNull();
    expect(outsideOfficeHours(["2027-02-01T15:30:00Z"], "Moon/Base")).toBeNull();
  });
});

describe("the model's response time (score-02)", () => {
  it("turns the platform's milliseconds into seconds, to a tenth", () => {
    expect(medianSeconds([{ p50_latency: 2340 }])).toBe(2.3);
    expect(medianSeconds([{ p50_latency: 950 }])).toBe(1);
  });

  it("is nothing when the platform sent nothing", () => {
    for (const rows of [undefined, [], [{}], [{ p50_latency: null }], [{ p50_latency: "fast" }]])
      expect(medianSeconds(rows)).toBeNull();
  });
});

describe("where students are talking (score-08)", () => {
  const person = (platform: string, handle: string) =>
    ({
      metadata: { found: { platform, handle, source: "s", basis: "b", at: "t" } },
    }) as unknown as Person;
  const candidate = (platform: string, handle: string) => ({
    name: "N",
    platform,
    handle,
    said: "s",
    why: "w",
  });
  const list = (source: string, extra: Record<string, unknown>, is_done: boolean, top = {}) =>
    ({
      is_done,
      metadata: {
        shortlist: { criteria: "c", source, basis: "b", at: "t", people: [], ...extra },
        ...top,
      },
    }) as unknown as Activity;

  it("counts, per channel, the people kept, passed over and still waiting", () => {
    const shortlists = [
      list("r/StudentNurse", { proposed: 3, kept: 2 }, true, { passed: ["reddit:ola_k", 7] }),
      list(
        "#futurenurse",
        { proposed: 2, people: [candidate("instagram", "maya.p"), candidate("x", "jo_rn")] },
        false,
      ),
      list("r/studentnurse", { proposed: 4, expired: true }, true),
      list("", { proposed: 1 }, true),
    ];
    const kept = [
      person("reddit", "sam_p"),
      person("reddit", "lee_q"),
      { metadata: {} } as unknown as Person,
    ];
    const { channels, places } = chatter(shortlists, kept);
    expect(channels).toEqual([
      { platform: "instagram", label: "Instagram", proposed: 1, kept: 0 },
      { platform: "reddit", label: "Reddit", proposed: 3, kept: 2 },
      { platform: "x", label: "X", proposed: 1, kept: 0 },
      { platform: "youtube", label: "YouTube", proposed: 0, kept: 0 },
      { platform: "web", label: "Web", proposed: 0, kept: 0 },
    ]);
    expect(places).toEqual([
      { label: "r/StudentNurse", proposed: 7, kept: 2 },
      { label: "#futurenurse", proposed: 2, kept: 0 },
    ]);
  });

  it("counts the Web's people like any channel's: kept, passed over and waiting (web-15)", () => {
    const rosa = { platform: "web", name: "Rosa", post_url: "https://forum.example.com/t/1" };
    const lists = [
      list(
        "the open web",
        { proposed: 3, people: [{ ...rosa, name: "Wen", said: "s", why: "w" }] },
        false,
        { passed: ["web:0123456789abcdef"] },
      ),
    ];
    const kept = [{ metadata: { found: rosa } } as unknown as Person];
    expect(chatter(lists, kept).channels.at(-1)).toEqual({
      platform: "web",
      label: "Web",
      proposed: 3,
      kept: 1,
    });
  });

  it("lists the eight places that gave the most", () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      list(`r/place${i}`, { proposed: i + 1, kept: 0 }, true),
    );
    expect(chatter(many, []).places.map((p) => p.label)).toEqual(
      [9, 8, 7, 6, 5, 4, 3, 2].map((i) => `r/place${i}`),
    );
  });
});
