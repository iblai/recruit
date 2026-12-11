import { describe, expect, it } from "vitest";
import { dashboardReads } from "@/lib/crm/dashboard";
import { needsYouPage, needsYouQueries } from "@/lib/recruit/needs-you-query";
import { readRecruitSettings } from "@/lib/recruit/org-settings";
import { sampleChats } from "@/lib/recruit/sample/chats";
import {
  NOT_FOUND,
  sampleOf,
  sampleResponse,
  samplePublicSettings,
} from "@/lib/recruit/sample/respond";
import { lastDays, windows } from "@/lib/recruit/scoreboard";
import { readSisRecord, SIS_KEY, sisStatus } from "@/lib/recruit/sis";
import type { Person } from "@/lib/crm/types";

const now = new Date("2027-03-10T15:00:00Z");
const env = { now, visitor: { id: 42, username: "jane", name: "Jane Doe" } };
const get = (url: string, params?: object) =>
  sampleResponse("GET", url, params as Record<string, unknown> | undefined, env);
type Page = { count: number; results: Record<string, unknown>[] };
const s = sampleOf(now, env.visitor);

describe("the sample answers every read recruit makes (FR-220, smp-03 to smp-15)", () => {
  // Each list and record route of contracts/platform-api.md's CRM table recruit reads from the browser.
  const prospect = s.prospects[0].id;
  const school = s.schools[0].id;
  const deal = s.applications[0].id;
  const activity = s.activities[0].id;
  const form = s.forms[0].slug;
  const reads: [string, Record<string, unknown>?][] = [
    ["/overview/"],
    ["/persons/", { active: true, page_size: 50 }],
    [`/persons/${prospect}/`],
    ["/organizations/", { page_size: 50 }],
    [`/organizations/${school}/`],
    ["/deals/", { page_size: 50 }],
    ["/deals/board/", { pipeline: s.pipeline.id, limit: 20 }],
    [`/deals/${deal}/`],
    ["/activities/", { page_size: 50 }],
    [`/activities/${activity}/`],
    ["/pipelines/", { page_size: 100 }],
    [`/pipelines/${s.pipeline.id}/`],
    [`/pipelines/${s.pipeline.id}/stages/`, { page_size: 100 }],
    ["/lead-sources/", { page_size: 100 }],
    ["/tags/", { page_size: 100 }],
    ["/members/", { query: "" }],
    ["/search/", { q: "a", limit: 5 }],
    ["/web-forms/", { page: 1, page_size: 100 }],
    [`/web-forms/${form}/`],
    [`/web-forms/${form}/submissions/`, { page_size: 20 }],
  ];

  it.each(reads)("answers %s", (url, params) => {
    const answer = get(url, params);
    expect(answer).not.toBe(NOT_FOUND);
    expect(answer).toBeDefined();
  });

  it("answers the SIS status's reads with enrolled students in each status (sis-30, R15)", () => {
    const read = (name: string) => {
      const person = s.prospects.find((p) => p.name === name)!;
      expect(get(`/persons/${person.id}/`)).toEqual(person);
      const records = (
        get("/deals/", { person: person.id, metadata__has_key: SIS_KEY, page_size: 50 }) as Page
      ).results.flatMap((d) => readSisRecord(d.metadata as Record<string, unknown>) ?? []);
      const enrolled = get("/deals/", { person: person.id, status: "won", page_size: 1 }) as Page;
      return { status: sisStatus(get(`/persons/${person.id}/`) as Person, records), enrolled };
    };
    const joined = read("Zara Ahmed");
    expect(joined.status).toEqual({ kind: "in-sis" });
    expect(s.prospects.find((p) => p.name === "Zara Ahmed")).toMatchObject({ active: false });
    const sent = read("Tomás Herrera").status;
    expect(sent).toMatchObject({
      kind: "invited",
      record: { email: "tomas.herrera@example.edu", sent_by: 9103, sent_by_name: "Ben Achebe" },
    });
    expect(sent.kind === "invited" && Date.parse(sent.record.sent_at!)).toBeLessThan(now.getTime());
    expect(read("Leila Karimi").status).toEqual({
      kind: "invited",
      record: {
        email: "leila.karimi@example.edu",
        sent_at: null,
        sent_by: null,
        sent_by_name: null,
      },
    });
    expect(read("Owen Fitzgerald").status).toMatchObject({
      kind: "not-invited",
      stale: { email: "owen.fitz@example.com", sent_by_name: "Rosa Delgado" },
    });
    for (const name of ["Grace Mbeki", "Noah Williams"])
      expect({ name, ...read(name).status }).toEqual({ name, kind: "not-invited" });
    // Each is enrolled, and the prospect page's read finds the application.
    for (const name of [
      "Zara Ahmed",
      "Tomás Herrera",
      "Leila Karimi",
      "Owen Fitzgerald",
      "Grace Mbeki",
    ])
      expect(read(name).enrolled.results).toMatchObject([{ status: "won", person_name: name }]);
    // Nobody else holds a record.
    expect((get("/deals/", { metadata__has_key: SIS_KEY, page_size: 50 }) as Page).count).toBe(3);
  });

  it("answers Home's brief: the overview, the newest prospects, what's up next and the live pages (T119)", () => {
    const reads = dashboardReads(now);
    expect((get("/persons/", { ...reads.prospects, page_size: 4 }) as Page).results).toHaveLength(
      4,
    );
    expect((get("/activities/", { ...reads.upNext, page_size: 4 }) as Page).count).toBeGreaterThan(
      0,
    );
    const pages = get("/web-forms/", { page: 1, page_size: 100 }) as Page;
    expect(pages.results.filter((p) => p.is_published)).toHaveLength(pages.count);
  });

  it("says nothing needs you, every list and the count alike (need-16, smp-14)", () => {
    const viewer = { adminMode: true, userId: env.visitor.id };
    for (const kind of ["shortlist", "handoff", "follow_up"] as const)
      expect((get("/activities/", needsYouPage(kind, viewer)!) as Page).count).toBe(0);
    for (const query of needsYouQueries(viewer))
      expect((get("/activities/", query!) as Page).count).toBe(0);
    // No page waits for approval.
    expect(
      (get("/web-forms/", { page: 1, page_size: 100 }) as Page).results.every(
        (p) => p.is_published,
      ),
    ).toBe(true);
  });

  it("answers the Scoreboard's CRM reads, and its chats from the sample (score-09, conv-04)", () => {
    for (const w of windows(now)) {
      expect(
        get("/activities/", { type: "note", search: "Stage changed", ...w, page_size: 100 }),
      ).not.toBe(NOT_FOUND);
      expect(
        get("/deals/", {
          metadata__has_key: "event",
          created_at__gte: `${w.start_date}T00:00:00`,
          created_at__lte: `${w.end_date}T23:59:59.999`,
          page_size: 1,
        }),
      ).not.toBe(NOT_FOUND);
    }
    const quarter = lastDays(now, 90);
    expect(
      get("/activities/", { metadata__has_key: "shortlist", ...quarter, page_size: 100 }),
    ).not.toBe(NOT_FOUND);
    expect(get("/persons/", { metadata__has_key: "found", page_size: 100 })).not.toBe(NOT_FOUND);
    expect(sampleChats(now).length).toBeGreaterThan(0);
  });

  it("reads recruit's settings from the sample: the sample's name, and no agent of its own (smp-11, smp-15, rec-38)", () => {
    const settings = readRecruitSettings(samplePublicSettings("main").metadata);
    expect(settings.institutionName).toBeTruthy();
    for (const key of ["agentId", "studentAgentId", "outboxAgentId", "mailConnector", "foundBasis"])
      expect(settings).not.toHaveProperty(key);
  });

  it("writes nothing: every write is no answer, which opens the upgrade dialog (smp-08)", () => {
    for (const method of ["POST", "PATCH", "PUT", "DELETE"])
      expect(sampleResponse(method, "/persons/", undefined, env)).toBeUndefined();
  });
});
