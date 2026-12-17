import { describe, expect, it } from "vitest";
import { dashboardReads } from "@/lib/crm/dashboard";
import type { CrmOverview } from "@/lib/crm/types";
import { sampleOf, sampleResponse } from "@/lib/recruit/sample/respond";

const now = new Date("2026-10-15T12:00:00Z");
const visitor = { id: 42, username: "jane", name: "Jane Doe" };
type Page = { count: number; results: Record<string, unknown>[] };
const get = (url: string, params?: Record<string, unknown>, at = now) =>
  sampleResponse("GET", url, params, { now: at, visitor });
const page = (url: string, params?: object) => get(url, params as Record<string, unknown>) as Page;

describe("the sample answers Funnel’s reads (T089)", () => {
  const reads = dashboardReads(now);

  it("counts open applications by stage, as the platform does, never the closed ones", () => {
    const { deals } = get("/overview/") as CrmOverview;
    const counts = Object.fromEntries(deals!.by_stage.map((row) => [row.stage.code, row.count]));
    expect(counts.enrolled).toBe(0);
    expect(counts.withdrawn).toBe(0);
    expect(deals!.by_stage.reduce((n, row) => n + row.count, 0)).toBe(deals!.open_count);
  });

  it("counts as overdue anything open that should have started by now, earlier today included", () => {
    expect((get("/overview/") as CrmOverview).activities).toMatchObject({
      due_today: 1,
      overdue: 2,
    });
    // Today's task, at 14:00, once it is 15:00.
    const later = get("/overview/", undefined, new Date("2026-10-15T15:00:00Z")) as CrmOverview;
    expect(later.activities).toMatchObject({ due_today: 1, overdue: 3 });
  });

  it("counts this month's prospects, and lists the newest prospects and applications", () => {
    expect(page("/persons/", reads.inquiries)).toMatchObject({ count: 3 });
    expect(page("/persons/", reads.inquiries).results).toHaveLength(1);
    const prospects = page("/persons/", reads.prospects);
    const created = prospects.results.map((r) => String(r.created_at));
    expect(created).toHaveLength(5);
    expect(created).toEqual([...created].sort().reverse());
    // The seed's twelve and spec 003's five enrolled students.
    expect(page("/deals/", reads.applications)).toMatchObject({ count: 17 });
    expect(page("/deals/", reads.applications).results).toHaveLength(5);
  });

  it("lists the open activities soonest first, six at most", () => {
    const upNext = page("/activities/", reads.upNext);
    const starts = upNext.results.map((r) => String(r.schedule_from));
    expect(upNext.count).toBe(6);
    expect(upNext.results.every((r) => r.is_done === false)).toBe(true);
    expect(starts).toEqual([...starts].sort());
  });
});

describe("the sample answers Settings’ reads and refuses its writes (T095)", () => {
  const s = sampleOf(now, visitor);

  it("lists the funnel with its stages, and pages the sources by name", () => {
    expect(page("/pipelines/", { page: 1, page_size: 100 }).results).toMatchObject([
      { id: s.pipeline.id, is_default: true, stages: s.pipeline.stages },
    ]);
    expect(page("/lead-sources/", { page: 1, page_size: 100 }).results.map((r) => r.name)).toEqual([
      "Campus tour",
      "College fair",
      "Common App",
      "Referral",
      "School visit",
      "Website",
    ]);
    expect(page("/lead-sources/", { page: 2, page_size: 4 })).toMatchObject({
      count: 6,
      next_page: null,
      previous_page: 1,
    });
  });

  it("opens the upgrade path for every Settings write", () => {
    const writes: [string, string][] = [
      ["POST", "/pipelines/"],
      ["PATCH", `/pipelines/${s.pipeline.id}/`],
      ["DELETE", `/pipelines/${s.pipeline.id}/`],
      ["POST", `/pipelines/${s.pipeline.id}/stages/`],
      ["POST", `/pipelines/${s.pipeline.id}/stages/reorder/`],
      ["PATCH", `/pipelines/${s.pipeline.id}/stages/21/`],
      ["DELETE", `/pipelines/${s.pipeline.id}/stages/21/`],
      ["POST", "/lead-sources/"],
      ["PATCH", "/lead-sources/1/"],
      ["DELETE", "/lead-sources/1/"],
    ];
    for (const [method, url] of writes)
      expect(sampleResponse(method, url, undefined, { now, visitor })).toBeUndefined();
  });
});
