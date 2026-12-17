import { afterEach, describe, expect, it, vi } from "vitest";
import { sectionParams, type Section } from "@/lib/crm/activities";
import { ACTIVITY_TYPES, LIFECYCLE_STAGES } from "@/lib/crm/types";
import { ADMISSIONS_STAGES } from "@/lib/recruit/admissions";
import {
  DEMO_PROSPECTS,
  DEMO_TERM,
  demoApplicationTitle,
  lifecycleFor,
} from "@/lib/recruit/demo-data";
import { buildSample, sampleMembers } from "@/lib/recruit/sample/data";
import { sampleSession, sampleVisitor } from "@/lib/recruit/sample/mode";
import { NOT_FOUND, sampleOf, sampleResponse } from "@/lib/recruit/sample/respond";

const now = new Date("2026-10-15T12:00:00Z");
const visitor = { id: 42, username: "jane", name: "Jane Doe" };
const env = { now, visitor };
type Page = {
  count: number;
  next_page: number | null;
  previous_page: number | null;
  results: Record<string, unknown>[];
};
const get = (url: string, params?: Record<string, unknown>) =>
  sampleResponse("GET", url, params, env);
const page = (url: string, params?: Record<string, unknown>) => get(url, params) as Page;
const s = sampleOf(now, visitor);

describe("the demo workspace", () => {
  it("maps each admissions stage to the CRM lifecycle the seed writes", () => {
    expect(ADMISSIONS_STAGES.map((st) => lifecycleFor(st.code))).toEqual([
      "lead",
      "qualified",
      "opportunity",
      "opportunity",
      "opportunity",
      "customer",
      "churned",
    ]);
  });

  it("titles each application as the platform's default does", () => {
    expect(demoApplicationTitle(DEMO_PROSPECTS[0], "Spring 2028")).toBe(
      "Ada Lovelace — B.S. Computer Science · Spring 2028",
    );
  });

  it("speaks the CRM API's values", () => {
    expect(s.prospects.every((p) => LIFECYCLE_STAGES.includes(p.lifecycle_stage!))).toBe(true);
    expect(s.activities.every((a) => ACTIVITY_TYPES.includes(a.type))).toBe(true);
  });

  it("holds only synthetic addresses (FR-220)", () => {
    const emails = [...s.prospects.map((p) => p.primary_email), ...s.members.map((m) => m.email)];
    expect(emails.filter(Boolean).every((e) => e!.endsWith("@example.edu"))).toBe(true);
  });
});

describe("recruit's sample", () => {
  it("is deterministic for a day and a visitor, and every record is recruit's", () => {
    expect(JSON.stringify(buildSample(now, visitor))).toBe(
      JSON.stringify(buildSample(now, visitor)),
    );
    expect(sampleMembers({ id: 7, username: "x" })[0]).toMatchObject({ id: 7, name: "x" });
    const records = [
      ...s.prospects,
      ...s.schools,
      ...s.applications,
      ...s.activities,
      ...s.tags,
      ...s.sources,
      ...s.forms,
      s.pipeline,
    ];
    expect(records.every((r) => r.app === "recruit")).toBe(true);
  });

  it("is built once a day per visitor, dated from today (FR-221)", () => {
    expect(sampleOf(new Date("2026-10-15T23:59:00Z"), visitor)).toBe(s);
    const tomorrow = sampleOf(new Date("2026-10-16T08:00:00Z"), visitor);
    expect(tomorrow).not.toBe(s);
    const shift = (iso: string, days: number) =>
      new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();
    expect(tomorrow.prospects[0].created_at).toBe(shift(s.prospects[0].created_at, 1));
    expect(sampleOf(now, { ...visitor, id: 43 })).not.toBe(tomorrow);
  });

  it("gives the visitor a quarter and three counselors the rest (FR-221)", () => {
    const owners = s.prospects.map((p) => p.owner);
    // Of the active ones, which Prospects lists: a student who joined the SIS is retired (spec 003).
    const active = s.prospects.filter((p) => p.active).map((p) => p.owner);
    expect(active.filter((o) => o === visitor.id)).toHaveLength(active.length / 4);
    expect(new Set(owners)).toEqual(new Set([42, 9102, 9103, 9104]));
    expect(s.members.map((m) => m.name)).toEqual([
      "Jane Doe",
      "Rosa Delgado",
      "Ben Achebe",
      "Mira Kapoor",
    ]);
  });

  it("is the seed's workspace: one application per prospect, a stage each, enrolled won and withdrawn lost", () => {
    // The seed's, then spec 003's five enrolled students, one in each SIS status.
    expect(s.prospects).toHaveLength(DEMO_PROSPECTS.length + 5);
    expect(s.applications.map((d) => d.person)).toEqual(s.prospects.map((p) => p.id));
    expect(s.pipeline.stages.map((st) => st.code)).toEqual(ADMISSIONS_STAGES.map((st) => st.code));
    expect(s.pipeline.name).toBe(`Admissions ${DEMO_TERM}`);
    expect(s.applications.find((d) => d.person_name === "Noah Williams")).toMatchObject({
      status: "won",
    });
    expect(s.applications.find((d) => d.person_name === "Jamal Robinson")).toMatchObject({
      status: "lost",
      lost_reason: "Chose another institution",
    });
    expect(
      s.applications.filter((d) => d.status === "open").every((d) => d.closed_at === null),
    ).toBe(true);
    expect(s.activities.filter((a) => !a.is_done)).toHaveLength(6);
  });
});

describe("sampleResponse", () => {
  it("pages, orders, searches and filters prospects", () => {
    // The seed's twelve and spec 003's five.
    expect(page("/persons/")).toMatchObject({ count: 17, next_page: null });
    expect(page("/persons/", { page_size: 5 })).toMatchObject({
      count: 17,
      next_page: 2,
      previous_page: null,
    });
    expect(page("/persons/", { page: 4, page_size: 5 })).toMatchObject({
      next_page: null,
      previous_page: 3,
    });
    const names = page("/persons/", { ordering: "name", page_size: 50 }).results.map((r) =>
      String(r.name),
    );
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    const created = page("/persons/", { page_size: 50 }).results.map((r) => String(r.created_at));
    expect(created).toEqual([...created].sort().reverse());
    expect(page("/persons/", { search: "ada lovelace" }).count).toBe(1);
    expect(page("/persons/", { search: "ada nursing" }).count).toBe(0);
    expect(
      page("/persons/", { lifecycle_stage: "opportunity", page_size: 50 }).results.every(
        (r) => r.lifecycle_stage === "opportunity",
      ),
    ).toBe(true);
    expect(page("/persons/", { tags: "1", page_size: 50 }).count).toBe(
      page("/persons/", { tags: "honors", page_size: 50 }).count,
    );
    expect(page("/persons/", { tags: "1,2", page_size: 50 }).count).toBe(1);
    expect(
      page("/persons/", { owner: 42, page_size: 50 }).results.every((r) => r.owner === 42),
    ).toBe(true);
    expect(
      page("/persons/", { created_at__gte: "2026-10-01", page_size: 50 }).results.every(
        (r) => String(r.created_at) >= "2026-10-01",
      ),
    ).toBe(true);
    expect(
      page("/persons/", { created_at__lte: "2026-09-10", page_size: 50 }).count,
    ).toBeGreaterThan(0);
    expect(
      page("/persons/", { organization: s.schools[1].id, page_size: 50 }).results.every(
        (r) => r.organization === s.schools[1].id,
      ),
    ).toBe(true);
  });

  it("filters by a metadata key both ways", () => {
    expect(page("/persons/", { metadata__has_key: "gpa", page_size: 50 }).count).toBe(17);
    expect(page("/persons/", { metadata__has_key: "found" }).count).toBe(0);
    expect(page("/activities/", { metadata__has_key: "follow_up" }).count).toBe(0);
  });

  it("lists schools, applications, activities, tags, the funnel, its stages, sources and members", () => {
    expect(page("/organizations/", { name: "lincoln" }).count).toBe(1);
    expect(page("/organizations/", { search: "catherine" }).count).toBe(1);
    expect(page("/organizations/").results.map((r) => r.name)).toEqual([
      "Lincoln High School",
      "St. Catherine Academy",
      "Westbrook Community College",
    ]);
    expect(
      page("/deals/", { status: "open", pipeline: 2, page_size: 100 }).results.every(
        (r) => r.status === "open",
      ),
    ).toBe(true);
    expect(page("/deals/", { search: "nursing" }).count).toBe(1);
    expect(
      page("/deals/", { expected_close_date__lte: "2026-11-15", page_size: 100 }).count,
    ).toBeGreaterThan(0);
    expect(page("/deals/", { expected_close_date__gte: "2026-12-01" }).count).toBe(6);
    const mine = page("/activities/", { owner: 42, is_done: false, page_size: 100 });
    expect(mine.results.every((r) => r.owner === 42 && r.is_done === false)).toBe(true);
    expect(page("/activities/", { type: "lunch" }).results.every((r) => r.type === "lunch")).toBe(
      true,
    );
    expect(page("/activities/", { search: "campus" }).count).toBeGreaterThan(0);
    expect(
      page("/activities/", {
        schedule_from__gte: "2026-10-15",
        schedule_from__lte: "2026-10-15T23:59:59Z",
      }).count,
    ).toBeGreaterThan(0);
    expect(page("/tags/", { page_size: 100 }).count).toBe(5);
    expect(page("/tags/", { name: "first" }).count).toBe(1);
    expect(page("/tags/", { search: "legacy" }).count).toBe(1);
    expect(page("/pipelines/", { page_size: 100 }).results[0]).toMatchObject({
      code: "admissions",
      is_default: true,
    });
    expect(page("/pipelines/", { code: "sales" }).count).toBe(0);
    expect(page("/pipelines/", { search: "admissions" }).count).toBe(1);
    expect(page("/pipelines/2/stages/", { page_size: 100 }).count).toBe(7);
    expect(page("/lead-sources/", { page_size: 100 }).count).toBe(6);
    expect(page("/lead-sources/", { search: "fair" }).count).toBe(1);
    expect(page("/members/", { page: 1, page_size: 100 })).toMatchObject({
      count: 4,
      next_page: null,
    });
    expect(page("/members/", { query: "rosa" }).results).toMatchObject([{ id: 9102 }]);
    expect(page("/members/", { query: "kapoor" }).results).toMatchObject([{ id: 9104 }]);
  });

  it("answers each Activities section as the platform does, for Mine and for Everyone (T069)", () => {
    const section = (name: Section, owner?: number) =>
      page("/activities/", { ...sectionParams(name, "all", now), owner, page_size: 100 });
    const counts = (owner?: number) =>
      (["overdue", "today", "upcoming", "done"] as const).map((name) => section(name, owner).count);
    expect(counts(visitor.id)).toEqual([1, 1, 1, 3]);
    expect(counts()).toEqual([2, 1, 3, 12]);
    const starts = section("upcoming").results.map((r) => String(r.schedule_from));
    expect(starts).toEqual([...starts].sort());
    const changed = section("done").results.map((r) => String(r.updated_at));
    expect(changed).toEqual([...changed].sort().reverse());
    // With no ordering, newest first, as the platform lists activities.
    const created = page("/activities/", { page_size: 100 }).results.map((r) =>
      String(r.created_at),
    );
    expect(created).toEqual([...created].sort().reverse());
    // A school's timeline: the sample's activities hang off prospects and applications only.
    expect(page("/activities/", { organization: s.schools[0].id }).count).toBe(0);
    expect(page("/activities/", { person: s.prospects[0].id }).count).toBe(2);
  });

  it("searches prospects as the platform does: name, email and program, never the school (T063)", () => {
    expect(page("/persons/", { search: "lincoln", page_size: 50 }).count).toBe(0);
    expect(page("/persons/", { search: "nursing" }).results).toMatchObject([
      { name: "Priya Natarajan" },
    ]);
    // Spec 003's student who joined the SIS is retired.
    expect(page("/persons/", { active: true, page_size: 50 }).count).toBe(16);
    expect(page("/persons/", { active: false }).count).toBe(1);
    // ⌘K: active prospects by name, email or program, ordered by name.
    const found = (get("/search/", { q: "b.s.", limit: 3 }) as { persons: { name: string }[] })
      .persons;
    expect(found.map((p) => p.name)).toEqual(["Ada Lovelace", "Carlos Mendes", "Diego Alvarez"]);
    expect(page("/members/", { query: "rosa" }).results).toMatchObject([{ name: "Rosa Delgado" }]);
  });

  it("finds a tag by its exact name, case aside, for the picker's Create (T077)", () => {
    expect(page("/tags/", { name__iexact: "honors" }).results).toMatchObject([{ name: "Honors" }]);
    expect(page("/tags/", { name__iexact: "hon" }).count).toBe(0);
  });

  it("answers a record by id and says not found for any other (smp-05)", () => {
    expect(get(`/persons/${s.prospects[0].id}/`)).toEqual(s.prospects[0]);
    expect(get(`/organizations/${s.schools[0].id}/`)).toEqual(s.schools[0]);
    expect(get("/deals/301/")).toMatchObject({ id: 301 });
    expect(get("/activities/401/")).toMatchObject({ id: 401 });
    expect(get("/pipelines/2/")).toEqual(s.pipeline);
    for (const url of [
      "/persons/nope/",
      "/organizations/nope/",
      "/deals/1/",
      "/activities/1/",
      "/pipelines/1/",
      "/pipelines/1/stages/",
      "/web-forms/nope/",
      "/web-forms/nope/submissions/",
      "/favorites/",
    ]) {
      expect(get(url)).toBe(NOT_FOUND);
    }
  });

  it("derives the overview, scoped to recruit, and finds records by search", () => {
    const o = get("/overview/") as Record<string, any>;
    expect(o.app).toBe("recruit");
    expect(o.persons.count).toBe(17);
    expect(o.organizations.count).toBe(3);
    expect(o.deals.open_count).toBe(10);
    expect(o.deals.by_stage).toHaveLength(7);
    expect(o.deals.won_this_month_count + o.deals.lost_this_month_count).toBe(2);
    expect(o.deals.won_lost_by_month).toHaveLength(6);
    expect(o.deals.won_lost_by_month.at(-1).month).toBe("2026-10");
    expect(o.activities.overdue).toBe(2);
    expect(o.activities.due_today).toBe(1);
    expect((get("/overview/", { pipeline: 9 }) as Record<string, any>).deals.open_count).toBe(0);
    const hits = get("/search/", { q: "lincoln", limit: 3 }) as Record<string, { app: string }[]>;
    expect(hits.organizations).toHaveLength(1);
    expect(hits.persons).toEqual([]);
    expect((get("/search/", { q: "ada" }) as Record<string, unknown[]>).persons).toHaveLength(1);
    expect((get("/search/", { q: "nursing" }) as Record<string, unknown[]>).deals).toHaveLength(1);
    expect((get("/search/", { q: "b.s." }) as Record<string, unknown[]>).deals).toHaveLength(5);
    expect(
      [...hits.persons, ...hits.organizations, ...hits.deals].every((r) => r.app === "recruit"),
    ).toBe(true);
  });

  it("is no answer for anything but a read, which the seam turns into the upgrade dialog", () => {
    for (const method of ["POST", "PATCH", "DELETE"])
      expect(sampleResponse(method, "/persons/", undefined, env)).toBeUndefined();
  });
});

describe("sampleSession and sampleVisitor", () => {
  const store = (entries: Record<string, string>) => {
    const ls = {
      getItem: (k: string) => entries[k] ?? null,
      setItem: () => {},
      removeItem: () => {},
    };
    vi.stubGlobal("window", { localStorage: ls });
    vi.stubGlobal("localStorage", ls);
  };
  afterEach(() => vi.unstubAllGlobals());

  it("browses the sample on the community platform, for everyone, its admins included", () => {
    store({
      tenants: JSON.stringify([{ key: "main", is_admin: false }]),
      current_tenant: JSON.stringify({ key: "main" }),
    });
    expect(sampleSession("/platform/main/prospects")).toBe(true);
    expect(sampleSession("/platform/acme/prospects")).toBe(false);
    expect(sampleSession("/")).toBe(true);
    store({ tenants: JSON.stringify([{ key: "main", is_admin: true }]) });
    expect(sampleSession("/platform/main")).toBe(true);
    expect(sampleSession("/")).toBe(false);
  });

  it("names the visitor from the session, with stand-ins when it says nothing", () => {
    store({
      userData: JSON.stringify({ user_id: 5, user_nicename: "sam", user_fullname: "Sam Lee" }),
    });
    expect(sampleVisitor()).toEqual({ id: 5, username: "sam", name: "Sam Lee" });
    store({ userData: JSON.stringify({ user_id: 6, user_display_name: " Kim " }) });
    expect(sampleVisitor()).toEqual({ id: 6, username: "you", name: "Kim" });
    store({});
    expect(sampleVisitor()).toEqual({ id: 9101, username: "you", name: undefined });
  });
});
