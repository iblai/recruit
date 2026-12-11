import { describe, expect, it } from "vitest";
import { timelineParams } from "@/lib/crm/activities";
import { fromWebForm, validateLandingPage } from "@/lib/recruit/landing-pages";
import {
  NOT_FOUND,
  sampleOf,
  samplePublicForm,
  samplePublicSettings,
  sampleResponse,
} from "@/lib/recruit/sample/respond";

const now = new Date("2026-10-15T12:00:00Z");
const visitor = { id: 42, username: "jane", name: "Jane Doe" };
const env = { now, visitor };
type Page = { count: number; results: Record<string, unknown>[] };
const get = (url: string, params?: Record<string, unknown>) =>
  sampleResponse("GET", url, params, env);
const page = (url: string, params?: Record<string, unknown>) => get(url, params) as Page;
const lincoln = sampleOf(now, visitor).schools.find((o) => o.name === "Lincoln High School")!;

describe("the sample answers the school pages’ reads (T075)", () => {
  it("lists schools by name, counselor and tag, ordered by name, 50 a page", () => {
    expect(page("/organizations/", { page: 1, page_size: 50 }).results.map((r) => r.name)).toEqual([
      "Lincoln High School",
      "St. Catherine Academy",
      "Westbrook Community College",
    ]);
    expect(page("/organizations/", { name: "COMMUNITY", page_size: 50 }).results).toMatchObject([
      { name: "Westbrook Community College" },
    ]);
    expect(page("/organizations/", { owner: visitor.id, page_size: 50 }).results).toMatchObject([
      { id: lincoln.id },
    ]);
    expect(page("/organizations/", { tags: "1", page_size: 50 }).count).toBe(0);
    // The platform searches a school by its name only.
    expect(page("/organizations/", { search: "lincoln" }).count).toBe(1);
    expect(page("/organizations/", { search: "austin" }).count).toBe(0);
  });

  it("answers a school by id, and not found for one it doesn’t have", () => {
    expect(get(`/organizations/${lincoln.id}/`)).toMatchObject({
      name: "Lincoln High School",
      address: { city: "Austin", state: "TX" },
      metadata: { school_type: "high_school" },
    });
    expect(get("/organizations/7ec00002-0000-4000-8000-000000000099/")).toBe(NOT_FOUND);
  });

  it("pages a school’s active prospects and its applications", () => {
    const prospects = page("/persons/", { organization: lincoln.id, active: true, page_size: 50 });
    expect(prospects.count).toBe(5);
    expect(prospects.results.every((r) => r.organization === lincoln.id)).toBe(true);
    const applications = page("/deals/", { organization: lincoln.id, page_size: 50 });
    expect(applications.count).toBe(5);
    expect(applications.results.every((r) => r.organization === lincoln.id)).toBe(true);
  });

  it("answers a school’s timeline with what is logged on the school itself: nothing in the sample", () => {
    for (const part of ["open", "history"] as const)
      expect(
        page("/activities/", { organization: lincoln.id, ...timelineParams(part), page_size: 100 }),
      ).toMatchObject({ count: 0, results: [] });
  });

  it("opens the upgrade path for a school write", () => {
    expect(sampleResponse("POST", "/organizations/", undefined, env)).toBeUndefined();
  });
});

describe("the sample answers the applications pages’ reads (T085)", () => {
  type Board = {
    pipeline: { id: number };
    limit: number;
    stages: {
      stage: { code: string };
      count: number;
      total_value: string;
      weighted_value: string;
      has_more: boolean;
      deals: { id: number; created_at: string }[];
    }[];
  };
  const board = (params?: Record<string, unknown>) => get("/deals/board/", params) as Board;
  const s = sampleOf(now, visitor);

  it("answers the default funnel’s board: every stage in order with its count and totals", () => {
    const b = board({ limit: 50 });
    expect(b.pipeline.id).toBe(s.pipeline.id);
    expect(b.limit).toBe(50);
    expect(b.stages.map((st) => st.stage.code)).toEqual(s.pipeline.stages.map((st) => st.code));
    // The seed's twelve and spec 003's five enrolled students.
    expect(b.stages.reduce((n, st) => n + st.count, 0)).toBe(17);
    const applied = b.stages.find((st) => st.stage.code === "applied")!;
    // Marcus 20,500, Liam 18,000 and Carlos 20,500, weighted at 45 %.
    expect(applied).toMatchObject({ count: 3, has_more: false, total_value: "59000.00" });
    expect(applied.weighted_value).toBe("26550.00");
    const created = applied.deals.map((d) => d.created_at);
    expect(created).toEqual([...created].sort().reverse());
    // The funnel named, and the platform's bounds on `limit`.
    expect(board({ pipeline: s.pipeline.id }).limit).toBe(100);
    expect(board({ limit: 999 }).limit).toBe(200);
    expect(get("/deals/board/", { pipeline: 99 })).toBe(NOT_FOUND);
  });

  it("caps each stage at `limit` and says when it holds more (app-42)", () => {
    const applied = board({ limit: 2 }).stages.find((st) => st.stage.code === "applied")!;
    expect(applied).toMatchObject({ count: 3, has_more: true });
    expect(applied.deals).toHaveLength(2);
    // The next ones, as Show more asks the list for them.
    const stage = s.pipeline.stages.find((st) => st.code === "applied")!.id;
    expect(page("/deals/", { stage, page: 2, page_size: 2 }).results).toHaveLength(1);
  });

  it("filters the board by search, counselor, source and tag, never by stage or order", () => {
    const total = (params: Record<string, unknown>) =>
      board(params).stages.reduce((n, st) => n + st.count, 0);
    expect(total({ search: "nursing" })).toBe(1);
    expect(total({ search: "lincoln" })).toBe(0);
    expect(total({ owner: visitor.id })).toBe(4);
    expect(total({ source: 1 })).toBe(2);
    expect(total({ tags: "1" })).toBe(0);
    expect(total({ stage: 21, ordering: "title" })).toBe(17);
  });

  it("marks stale only what the platform would: none, each changed within the funnel’s 14 days", () => {
    expect(s.pipeline.rotten_days).toBe(14);
    expect(s.applications.every((d) => d.is_stale === false)).toBe(true);
  });

  it("finds funnels by name or code, the default by its flag, and a source by id", () => {
    expect(page("/pipelines/", { search: "admissions", page_size: 20 }).count).toBe(1);
    expect(page("/pipelines/", { is_default: true, page_size: 1 }).results).toMatchObject([
      { id: s.pipeline.id },
    ]);
    expect(page("/pipelines/", { is_default: false }).count).toBe(0);
    expect(page("/lead-sources/", { code: "web" }).results).toMatchObject([{ name: "Website" }]);
    expect(page("/lead-sources/", { search: "campus_tour" }).count).toBe(1);
    expect(get(`/lead-sources/${s.sources[0].id}/`)).toEqual(s.sources[0]);
    expect(get("/lead-sources/99/")).toBe(NOT_FOUND);
  });

  it("searches applications by title and description, as the platform does", () => {
    expect(page("/deals/", { search: "nursing" }).count).toBe(1);
    expect(page("/deals/", { search: "Westbrook" }).count).toBe(0);
  });

  it("opens the upgrade path for an application write", () => {
    expect(sampleResponse("POST", "/organizations/", undefined, env)).toBeUndefined();
    expect(sampleResponse("PATCH", `/organizations/${lincoln.id}/metadata/`, undefined, env)).toBe(
      undefined,
    );
    expect(sampleResponse("DELETE", `/organizations/${lincoln.id}/`, undefined, env)).toBe(
      undefined,
    );
  });
});

describe("the sample answers the landing pages’ reads (T104)", () => {
  const s = sampleOf(now, visitor);

  it("lists its published “Request information” page, searched by name or address and paged", () => {
    const forms = page("/web-forms/", { ordering: "-updated_at", page: 1, page_size: 50 });
    expect(forms).toMatchObject({ count: 1, next_page: null });
    expect(forms.results[0]).toMatchObject({
      slug: "request-information",
      name: "Request information",
      is_published: true,
      app: "recruit",
      routing: { pipeline_code: "admissions", stage_code: "inquiry", create_deal: true },
    });
    expect(page("/web-forms/", { search: "request-info" }).count).toBe(1);
    expect(page("/web-forms/", { search: "information request" }).count).toBe(1);
    expect(page("/web-forms/", { search: "open house" }).count).toBe(0);
  });

  it("is a page the editor would publish as it is", () => {
    const form = fromWebForm(s.forms[0]);
    expect(validateLandingPage(form, { publish: true })).toEqual([]);
    expect(form.term).toBe("Fall 2027");
  });

  it("answers the page by its address, its sign-ups newest first, and not found for others", () => {
    expect(get("/web-forms/request-information/")).toBe(s.forms[0]);
    expect(get("/web-forms/open-house/")).toBe(NOT_FOUND);
    const signUps = page("/web-forms/request-information/submissions/", { page_size: 1 });
    expect(signUps).toMatchObject({ count: 2, next_page: 2 });
    expect(signUps.results[0]).toMatchObject({
      person: s.prospects.find((p) => p.name === "Emma Johansson")?.id,
      utm: { utm_source: "search" },
    });
    expect(get("/web-forms/open-house/submissions/")).toBe(NOT_FOUND);
  });

  it("opens the upgrade path for a page write", () => {
    for (const method of ["POST", "PATCH", "DELETE"])
      expect(sampleResponse(method, "/web-forms/request-information/", undefined, env)).toBe(
        undefined,
      );
  });

  it("serves its published page publicly, without routing or targets, and nothing else (pub-35)", () => {
    const form = samplePublicForm("request-information", now);
    expect(form).toMatchObject({ app: "recruit", slug: "request-information" });
    expect(form).not.toHaveProperty("routing");
    const fields = (form as { fields: Record<string, unknown>[] }).fields;
    expect(fields.length).toBe(11);
    expect(fields.every((f) => !("maps_to" in f))).toBe(true);
    expect(samplePublicForm("open-house", now)).toBe(NOT_FOUND);
  });

  it("brands the sample as the demo institution, never the community platform's settings (smp-15)", () => {
    expect(samplePublicSettings("main")).toEqual({
      platform_key: "main",
      platform_name: "Northfield University",
      metadata: { apps: { recruit: { institutionName: "Northfield University" } } },
    });
  });
});
