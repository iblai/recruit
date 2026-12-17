import { describe, expect, it } from "vitest";
import { dashboardReads, isEmptyPlatform, monthBars, stageBars, tiles } from "@/lib/crm/dashboard";
import type { CrmOverview, PipelineStage } from "@/lib/crm/types";

const stage = (id: number, name: string, extra: Partial<PipelineStage> = {}) =>
  ({ id, name, pipeline: 2, code: name.toLowerCase(), ...extra }) as PipelineStage;

const overview: CrmOverview = {
  app: "recruit",
  persons: { count: 12 },
  organizations: { count: 3 },
  deals: {
    pipeline: null,
    currency: "EUR",
    open_count: 10,
    pipeline_value: "245000.00",
    weighted_value: "98250.50",
    won_this_month_count: 1,
    won_this_month_value: "18000.00",
    lost_this_month_count: 1,
    lost_this_month_value: "0.00",
    by_stage: [
      { stage: stage(21, "Inquiry"), count: 3, total_value: "54000.00", weighted_value: "5400.00" },
      { stage: stage(22, "Applied"), count: 0, total_value: "0.00", weighted_value: "0.00" },
      {
        stage: stage(26, "Enrolled", { is_won: true }),
        count: 0,
        total_value: "0.00",
        weighted_value: "0.00",
      },
      {
        stage: stage(27, "Withdrawn", { is_lost: true }),
        count: 0,
        total_value: "0.00",
        weighted_value: "0.00",
      },
    ],
    won_lost_by_month: [
      { month: "2026-07", won_count: 0, won_value: "0.00", lost_count: 1, lost_value: "9000.00" },
      { month: "2026-12", won_count: 2, won_value: "36000.00", lost_count: 0, lost_value: "0.00" },
      { month: "2027-01", won_count: 0, won_value: "0.00", lost_count: 0, lost_value: "0.00" },
    ],
  },
  activities: { open_count: 6, due_today: 1, overdue: 2 },
};

describe("the reads beside the overview (FR-085)", () => {
  const reads = dashboardReads(new Date(2026, 11, 17, 15, 30));

  it("counts this month's active prospects on the platform, asking for one row", () => {
    expect(reads.inquiries).toEqual({
      active: true,
      created_at__gte: new Date(2026, 11, 1).toISOString(),
      page_size: 1,
    });
  });

  it("asks the platform for the five newest prospects and applications", () => {
    expect(reads.prospects).toEqual({ active: true, ordering: "-created_at", page_size: 5 });
    expect(reads.applications).toEqual({ ordering: "-created_at", page_size: 5 });
  });

  it("asks for the six soonest open activities in the platform's order, never sorting them here", () => {
    expect(reads.upNext).toEqual({ is_done: false, ordering: "schedule_from", page_size: 6 });
  });
});

describe("the tiles (fun-05 to fun-10)", () => {
  it("are the overview's own counts and totals, in its currency", () => {
    expect(tiles(overview, "USD")).toEqual({
      currency: "EUR",
      open: 10,
      value: 245000,
      weighted: 98250.5,
      enrolled: 1,
      enrolledValue: 18000,
      prospects: 12,
      dueToday: 1,
      overdue: 2,
    });
  });

  it("fall back to the configured currency, and leave out what the caller may not list, never 0", () => {
    const { deals, ...rest } = overview;
    expect(tiles({ ...overview, deals: { ...deals!, currency: null } }, "USD").currency).toBe(
      "USD",
    );
    expect(tiles({ app: "recruit", persons: { count: 4 } }, "USD")).toEqual({
      currency: "USD",
      open: undefined,
      value: undefined,
      weighted: undefined,
      enrolled: undefined,
      enrolledValue: undefined,
      prospects: 4,
      dueToday: undefined,
      overdue: undefined,
    });
    expect(tiles(rest, "USD").open).toBeUndefined();
  });
});

describe("Applications by stage (fun-11, fun-12)", () => {
  it("are the default funnel's open stages, in its order, sized by est. net tuition", () => {
    expect(stageBars(overview)).toEqual([
      { name: "Inquiry", count: 3, value: 54000 },
      { name: "Applied", count: 0, value: 0 },
    ]);
  });

  it("are none without a default funnel", () => {
    expect(stageBars({ app: "recruit" })).toEqual([]);
  });
});

describe("Enrolled vs withdrawn (fun-13)", () => {
  it("is the platform's months, each labelled in English", () => {
    expect(monthBars(overview)).toEqual([
      { key: "2026-07", label: "Jul", won: 0, lost: 1, wonValue: 0, lostValue: 9000 },
      { key: "2026-12", label: "Dec", won: 2, lost: 0, wonValue: 36000, lostValue: 0 },
      { key: "2027-01", label: "Jan", won: 0, lost: 0, wonValue: 0, lostValue: 0 },
    ]);
    expect(monthBars({ app: "recruit" })).toEqual([]);
  });
});

describe("the getting-started card (fun-03)", () => {
  it("shows on a platform with no prospects and no applications", () => {
    const none = { ...overview, persons: { count: 0 } };
    expect(isEmptyPlatform(none, 0)).toBe(true);
    expect(isEmptyPlatform(none, 1)).toBe(false);
    expect(isEmptyPlatform(overview, 0)).toBe(false);
    // A caller who may not list prospects is not told the platform is empty.
    expect(isEmptyPlatform({ app: "recruit" }, 0)).toBe(false);
  });
});
