import { afterEach, describe, expect, it, vi } from "vitest";
import type { Activity, Deal, Person, Pipeline } from "@/lib/crm/types";
import { callTool, type ToolResult } from "@/lib/mcp/protocol";
import { FINDER_MCP_INFO, FINDER_TOOLS, type ToolContext } from "@/lib/mcp/tools";
import { foundLine } from "@/lib/finder/follow-ups";
import { dmLine, webIdOf } from "@/lib/finder/found";
import { newLandingPage, toWebForm } from "@/lib/finder/landing-pages";
import {
  DAY,
  agentDrafts,
  allowance,
  horizon,
  needs,
  outreachDue,
  type CourseOffer,
  type EventSignUps,
  type NeedsInput,
} from "@/lib/finder/outreach";
import { fakePlatform, toolContext, type Row } from "./lib/mcp/fake-platform";

afterEach(() => vi.unstubAllGlobals());

const NOW = new Date("2027-03-10T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
const ahead = (days: number) => new Date(NOW.getTime() + days * DAY).toISOString();

const funnel = {
  id: 3,
  code: "admissions",
  rotten_days: 14,
  stages: [
    { id: 11, code: "inquiry", name: "Inquiry", sort_order: 0 },
    { id: 13, code: "applied", name: "Applied", sort_order: 2 },
    { id: 14, code: "admitted", name: "Admitted", sort_order: 3 },
    { id: 15, code: "enrolled", name: "Enrolled", sort_order: 5, is_won: true },
    { id: 16, code: "interview", name: "Interview", sort_order: 1 },
  ],
} as unknown as Pipeline;

const person = (id: string, extra: Partial<Person> = {}) =>
  ({
    id,
    name: `${id[0].toUpperCase()}${id.slice(1)} Park`,
    primary_email: `${id}@x.edu`,
    job_title: "Nursing",
    metadata: { email_consent: true },
    created_at: ago(30),
    active: true,
    ...extra,
  }) as Person;
/** An application created `days` ago, edited today: the clock is its creation, never `updated_at`. */
const deal = (id: number, who: string, stage: number, days: number, extra: Partial<Deal> = {}) =>
  ({
    id,
    person: who,
    pipeline: 3,
    stage,
    status: "open",
    created_at: ago(days),
    updated_at: ago(0),
    metadata: { program: "Nursing" },
    ...extra,
  }) as Deal;
const followUp = (
  who: string,
  extra: Partial<Activity> & {
    kind?: string;
    event?: string;
    step?: string;
    discarded?: boolean;
  } = {},
) => {
  const { kind = "nudge", event, step, discarded, ...rest } = extra;
  return {
    person: who,
    is_done: true,
    created_at: ago(30),
    done_at: ago(30),
    metadata: {
      follow_up: {
        channel: "email",
        kind,
        ...(event && { event }),
        ...(step && { step }),
        ...(discarded && { discarded }),
      },
    },
    ...rest,
  } as Activity;
};
const openHouse = (startsInDays: number, signUps: string[], extra: Partial<EventSignUps> = {}) => ({
  slug: "open-house",
  title: "Open house",
  event: { startsAt: ahead(startsInDays), timeZone: "UTC", place: "Hall" },
  signUps: signUps.map((p) => ({ person: p, at: ago(1) })),
  ...extra,
});
const taster: CourseOffer = {
  slug: "nursing-taster",
  title: "Nursing taster",
  program: " nursing ",
};
const found = (id: string) =>
  person(id, { metadata: { found: { source: "the fair list", basis: "asked", at: ago(2) } } });
const social = (id: string, extra: Partial<Person> = {}) =>
  person(id, {
    primary_email: undefined,
    metadata: {
      found: {
        source: "r/nursing",
        basis: "public post",
        at: ago(1),
        platform: "reddit",
        handle: id,
        said: "I want to be a nurse.",
      },
    },
    ...extra,
  });

const PAGE = "https://forum.example.com/t/bookkeeping-courses?page=2";
const onWeb = (id: string, extra: Partial<Person> = {}) =>
  person(id, {
    primary_email: undefined,
    metadata: {
      found: {
        source: "the open web",
        basis: "public page",
        at: ago(1),
        platform: "web",
        name: "Rosa Alvarez",
        post_url: PAGE,
        said: "I want to learn bookkeeping.",
      },
    },
    ...extra,
  });

function run(input: Partial<NeedsInput>, people: Person[], held?: Set<string>) {
  const full = {
    now: NOW,
    deals: [],
    pipelines: [funnel],
    events: [],
    found: [],
    followUps: [],
    ...input,
  };
  return outreachDue(needs(full), new Map(people.map((p) => [p.id, p])), full.followUps, NOW, held);
}
const reasons = (r: ReturnType<typeof run>) => r.due.map((d) => [d.person, d.reason]);
const ada = person("ada");

describe("event messages", () => {
  it("confirms a sign-up and reminds within 3 days, once each per event", () => {
    expect(reasons(run({ events: [openHouse(10, ["ada"])] }, [ada]))).toEqual([
      ["ada", "confirmation"],
    ]);
    // Signed up two days before: the confirmation alone, never both on one day.
    expect(reasons(run({ events: [openHouse(2, ["ada", "ada"])] }, [ada]))).toEqual([
      ["ada", "confirmation"],
    ]);
    const confirmed = [followUp("ada", { kind: "confirmation", event: "open-house" })];
    expect(reasons(run({ events: [openHouse(2, ["ada"])], followUps: confirmed }, [ada]))).toEqual([
      ["ada", "reminder"],
    ]);
    expect(run({ events: [openHouse(10, ["ada"])], followUps: confirmed }, [ada]).due).toEqual([]);
    const had = [
      followUp("ada", { kind: "confirmation", event: "open-house", is_done: false }),
      followUp("ada", { kind: "reminder", event: "open-house" }),
    ];
    expect(run({ events: [openHouse(2, ["ada"])], followUps: had }, [ada]).due).toEqual([]);
  });

  it("waits for a confirmation that really went out: a discarded one is not sent", () => {
    const discarded = [
      followUp("ada", { kind: "confirmation", event: "open-house", discarded: true }),
    ];
    expect(run({ events: [openHouse(2, ["ada"])], followUps: discarded }, [ada]).due).toEqual([]);
  });

  it("asked-for messages ignore an open draft and the gap", () => {
    const recent = [followUp("ada", { is_done: false, created_at: ago(1) })];
    expect(reasons(run({ events: [openHouse(2, ["ada"])], followUps: recent }, [ada]))).toEqual([
      ["ada", "confirmation"],
    ]);
  });

  it("says nothing about an event that has started", () => {
    expect(run({ events: [openHouse(-0.1, ["ada"])] }, [ada]).due).toEqual([]);
  });
});

describe("the cadence", () => {
  const offers = {
    courses: [taster],
    events: [openHouse(20, [], { slug: "fair", published: true, program: "NURSING" })],
  };
  const at = (days: number, extra: Partial<NeedsInput> = {}) =>
    run({ deals: [deal(1, "ada", 11, days)], ...offers, ...extra }, [ada]).due;

  it("walks an inquiry through days 2, 8, 15, 40 and 60", () => {
    expect(at(1)).toEqual([]);
    expect(at(2)).toMatchObject([
      { reason: "course", step: "inquiry:course:2", course: { slug: "nursing-taster" } },
    ]);
    // Still the course at day 8: the first due step in the table's order.
    expect(at(8)).toMatchObject([{ reason: "course", application: { id: 1, days_in_stage: 8 } }]);
    const tookCourse = [
      followUp("ada", { deal: 1, step: "inquiry:course:2", created_at: ago(12) }),
    ];
    expect(at(15, { followUps: tookCourse })).toMatchObject([
      { reason: "event", step: "inquiry:event:9", event: { slug: "fair" } },
    ]);
    // Switched on late: what is more than 30 days overdue never goes out.
    expect(at(40)).toMatchObject([{ reason: "check_in", step: "inquiry:check_in:23" }]);
    expect(at(60)).toEqual([]);
  });

  it("passes over a step with nothing to offer", () => {
    const none = { courses: [], events: [] };
    expect(at(2, none)).toEqual([]);
    expect(at(9, none)).toEqual([]);
    expect(at(23, none)).toMatchObject([{ reason: "check_in" }]);
  });

  it("lets a draft nobody approves block the next step, and later steps expire rather than pile up", () => {
    const waiting = [
      followUp("ada", { deal: 1, step: "inquiry:course:2", is_done: false, created_at: ago(19) }),
    ];
    expect(at(21, { followUps: waiting })).toEqual([]);
    expect(at(40, { followUps: waiting })).toEqual([]);
    const thrownAway = [
      followUp("ada", { deal: 1, step: "inquiry:course:2", discarded: true, created_at: ago(53) }),
    ];
    expect(at(55, { followUps: thrownAway })).toEqual([]);
  });

  it("runs from the newest stage move, not the last edit", () => {
    const entered = new Map([[1, ago(6)]]);
    // Created long ago, edited today, moved to Applied six days ago.
    const r = run({ deals: [deal(1, "ada", 13, 300)], entered }, [ada]);
    expect(r.due).toMatchObject([{ reason: "check_in", step: "applied:check_in:5" }]);
    expect(run({ deals: [deal(1, "ada", 13, 3)] }, [ada]).due).toEqual([]);
  });

  it("gives a stage the table does not name one check-in at the funnel's stale period", () => {
    expect(run({ deals: [deal(1, "ada", 16, 13)] }, [ada]).due).toEqual([]);
    expect(run({ deals: [deal(1, "ada", 16, 15)] }, [ada]).due).toMatchObject([
      { reason: "check_in", step: "interview:check_in:14" },
    ]);
  });

  it("says nothing for a won stage or a closed application", () => {
    expect(run({ deals: [deal(1, "ada", 15, 15)] }, [ada]).due).toEqual([]);
    expect(run({ deals: [deal(1, "ada", 13, 6, { status: "lost" })] }, [ada]).due).toEqual([]);
  });

  it("welcomes an admitted student", () => {
    expect(run({ deals: [deal(1, "ada", 14, 2)] }, [ada]).due).toMatchObject([
      { reason: "welcome", step: "admitted:welcome:2" },
    ]);
  });

  it("offers a course only in their program, and not to someone who came through one", () => {
    const other = { metadata: { program: "History" } };
    expect(run({ deals: [deal(1, "ada", 11, 2, other)], courses: [taster] }, [ada]).due).toEqual(
      [],
    );
    const came = { metadata: { program: "Nursing", course: "nursing-taster" } };
    expect(run({ deals: [deal(1, "ada", 11, 2, came)], courses: [taster] }, [ada]).due).toEqual([]);
    // No program on the application: the person's.
    const unnamed = deal(1, "ada", 11, 2, { metadata: {} });
    const programs = new Map([["ada", "Nursing"]]);
    expect(run({ deals: [unnamed], courses: [taster], programs }, [ada]).due).toMatchObject([
      { reason: "course" },
    ]);
  });

  it("follows one application per person: the furthest along, then the longest in its stage", () => {
    // Two forms filled, so two applications: the inquiry is not nurtured beside the one that applied.
    const two = [deal(1, "ada", 11, 10), deal(2, "ada", 13, 6)];
    expect(run({ deals: two, ...offers }, [ada]).due).toMatchObject([
      { reason: "check_in", step: "applied:check_in:5", application: { id: 2 } },
    ]);
    // Both inquiries: the older one's clock, so the newer never brings the same event a second time.
    const same = [deal(1, "ada", 11, 30), deal(2, "ada", 11, 10)];
    const invited = [
      followUp("ada", { deal: 1, step: "inquiry:course:2", created_at: ago(28) }),
      followUp("ada", { deal: 1, step: "inquiry:event:9", created_at: ago(21) }),
    ];
    expect(run({ deals: same, ...offers, followUps: invited }, [ada]).due).toMatchObject([
      { reason: "check_in", step: "inquiry:check_in:23", application: { id: 1 } },
    ]);
  });

  it("does not offer the course another of their applications came through", () => {
    const deals = [
      deal(1, "ada", 11, 3),
      deal(2, "ada", 11, 1, { metadata: { program: "Nursing", course: "nursing-taster" } }),
    ];
    expect(run({ deals, courses: [taster] }, [ada]).due).toEqual([]);
  });

  it("stops for someone enrolled or withdrawn, whatever application is still open", () => {
    for (const lifecycle_stage of ["customer", "churned"] as const) {
      const gone = person("ada", { lifecycle_stage });
      expect(run({ deals: [deal(1, "ada", 13, 6)] }, [gone]).due).toEqual([]);
      // What they asked for still comes.
      expect(reasons(run({ events: [openHouse(10, ["ada"])] }, [gone]))).toEqual([
        ["ada", "confirmation"],
      ]);
    }
  });

  it("offers the soonest published event still open, for anyone or their program, that they are not signed up for", () => {
    const events = [
      openHouse(5, [], { slug: "draft", published: false }),
      openHouse(6, [], {
        slug: "closed",
        published: true,
        event: { startsAt: ahead(6), timeZone: "UTC", signUpBy: ago(1) },
      }),
      openHouse(7, ["ada"], { slug: "theirs", published: true }),
      openHouse(8, [], { slug: "law", published: true, program: "Law" }),
      openHouse(12, [], { slug: "later", published: true }),
      openHouse(9, [], { slug: "soonest", published: true, program: "" }),
    ];
    // Ada's confirmation for the one she signed up for went out long ago.
    const followUps = [followUp("ada", { kind: "confirmation", event: "theirs" })];
    expect(run({ deals: [deal(1, "ada", 11, 9)], events, followUps }, [ada]).due).toMatchObject([
      { reason: "event", event: { slug: "soonest" } },
    ]);
  });
});

describe("who gets a nudge", () => {
  it("holds it for an open draft, within 7 days, a counselor's handoff, and to one per person", () => {
    const deals = [
      deal(1, "ada", 13, 6),
      deal(2, "ada", 14, 2),
      deal(3, "bo", 13, 6),
      deal(4, "cy", 13, 6),
      deal(5, "di", 13, 6),
    ];
    const followUps = [
      followUp("bo", { is_done: false }),
      followUp("cy", { created_at: ago(40), done_at: ago(6) }),
    ];
    const people = ["ada", "bo", "cy", "di"].map((id) => person(id));
    const r = run({ deals, followUps }, people, new Set(["di"]));
    expect(r.due.map((d) => d.person)).toEqual(["ada"]);
    // One open draft of any kind: a nudge waits behind a confirmation in the same answer.
    const both = run({ deals: [deal(1, "ada", 13, 6)], events: [openHouse(10, ["ada"])] }, [ada]);
    expect(reasons(both)).toEqual([["ada", "confirmation"]]);
  });

  it("does not count a discarded draft as written to", () => {
    const followUps = [followUp("ada", { created_at: ago(1), done_at: ago(1), discarded: true })];
    expect(reasons(run({ deals: [deal(1, "ada", 13, 6)], followUps }, [ada]))).toEqual([
      ["ada", "check_in"],
    ]);
  });

  it("never lists the opted out or the unreachable, and counts them by reason", () => {
    const r = run({ deals: [deal(1, "ada", 13, 6)], events: [openHouse(10, ["bo"])] }, [
      person("ada", { metadata: { opted_out: true } }),
      person("bo", { primary_email: "" }),
    ]);
    expect(r.due).toEqual([]);
    expect(r.refused).toEqual({ check_in: 1, confirmation: 1 });
  });

  it("answers 50 at most, oldest need first, and says how many are left", () => {
    const people = Array.from({ length: 60 }, (_, i) => person(`p${i}`));
    const deals = people.map((p, i) => deal(i, p.id, 13, 6 + i / 10));
    const r = run({ deals }, people);
    expect(r.due).toHaveLength(50);
    expect(r.left_over).toBe(10);
    expect(r.due[0].person).toBe("p59");
  });
});

describe("introductions", () => {
  it("writes once to a found person: by dm when found on a social channel with no email, else by email", () => {
    const r = run(
      {
        found: [found("fay"), social("sam"), found("gil")],
        followUps: [followUp("gil", { discarded: true })],
      },
      [found("fay"), social("sam"), found("gil")],
    );
    expect(r.due).toMatchObject([
      { person: "fay", reason: "introduction", channel: "email", found_source: "the fair list" },
      { person: "sam", reason: "introduction", channel: "dm" },
    ]);
    expect(r.due).toHaveLength(2);
  });

  it("writes to a student found on X by dm, and never to one found on YouTube, which has no direct messages", () => {
    const on = (id: string, platform: string) => {
      const p = social(id);
      return {
        ...p,
        metadata: { found: { ...(p.metadata?.found as object), platform } },
      } as Person;
    };
    const people = [on("xia", "x"), on("yul", "youtube")];
    const r = run({ found: people }, people);
    expect(r.due).toMatchObject([{ person: "xia", reason: "introduction", channel: "dm" }]);
    expect(r.due).toHaveLength(1);
  });
});

describe("the limits finder adds", () => {
  it("leaves out and counts someone who never consented to email, and a record a merge retired", () => {
    const r = run({ deals: [deal(1, "ada", 13, 6), deal(2, "bo", 13, 6)] }, [
      person("ada", { metadata: {} }),
      person("bo", { active: false }),
    ]);
    expect(r.due).toEqual([]);
    expect(r.refused).toEqual({ check_in: 2 });
  });

  it("introduces someone found only within 30 days of finding them, like a step", () => {
    const old = person("fay", {
      metadata: { found: { source: "a list", basis: "b", at: ago(31) } },
    });
    expect(run({ found: [old] }, [old]).due).toEqual([]);
    const noDate = person("gil", {
      created_at: ago(5),
      metadata: { found: { source: "a list", basis: "b" } },
    });
    expect(reasons(run({ found: [noDate] }, [noDate]))).toEqual([["gil", "introduction"]]);
  });

  it("lets a program not known yet fit every course and event, only when asked, and only while unknown", () => {
    const unnamed = deal(1, "ada", 11, 2, { metadata: {} });
    const base = { deals: [unnamed], courses: [{ ...taster, program: "Law" }] };
    expect(run(base, [ada]).due).toEqual([]);
    expect(run({ ...base, unknownFits: true }, [ada]).due).toMatchObject([{ reason: "course" }]);
    // Their record read: their own program decides.
    const programs = new Map([["ada", "Nursing"]]);
    expect(run({ ...base, unknownFits: true, programs }, [ada]).due).toEqual([]);
  });

  it("reads the day's allowance from Settings, 50 unless a whole number from 1 to 500", () => {
    expect(allowance({})).toBe(50);
    expect(allowance({ dailyDrafts: 3 })).toBe(3);
    for (const dailyDrafts of [0, 501, 2.5, "10" as unknown as number])
      expect(allowance({ dailyDrafts })).toBe(50);
  });

  it("counts the agents' drafts of the last 24 hours only", () => {
    const drafted = (by: string, days: number) =>
      ({ created_at: ago(days), metadata: { follow_up: { by } } }) as unknown as Activity;
    expect(
      agentDrafts(
        [
          drafted("Finder (AI)", 0.5),
          drafted("Chief of Staff (AI)", 0.9),
          drafted("Kim", 0.1),
          drafted("Finder (AI)", 1.5),
        ],
        NOW,
      ),
    ).toBe(2);
  });

  it("looks as far back as a funnel's stale days allow, at least 70 days", () => {
    expect(horizon([])).toBe(70);
    expect(horizon([{ ...funnel, rotten_days: 60 }])).toBe(90);
  });
});

// ------------------------------------------------------------------ tools
const call = async (name: string, args: Row, ctx: ToolContext) =>
  callTool({ info: FINDER_MCP_INFO, tools: FINDER_TOOLS, open: async () => ctx }, name, args, ctx);
const text = (r: ToolResult) => r.content[0].text;
const out = (r: ToolResult) => r.structuredContent as Row;
const form = (page: ReturnType<typeof newLandingPage>, id: number) => ({
  ...toWebForm(page),
  id,
  created_at: ago(40),
  updated_at: ago(40),
});
const openHousePage = form(
  newLandingPage({
    title: "Open house",
    slug: "open-house",
    published: true,
    event: { startsAt: ahead(2), timeZone: "UTC", place: "Hall" },
  }),
  1,
);
const tasterPage = form(
  newLandingPage({
    title: "Nursing taster",
    slug: "nursing-taster",
    program: "Nursing",
    published: true,
    course: { lessons: [{ title: "One", body: ["Hello."] }] },
  }),
  2,
);
const stageNote = (dealId: number, days: number) => ({
  id: 500 + dealId,
  type: "note",
  title: "Stage changed",
  deal: dealId,
  person: "ada",
  is_done: true,
  created_at: ago(days),
});

function platform({
  people = [] as Partial<Person>[],
  activities = [] as Row[],
  deals = [deal(1, "ada", 13, 20)] as Row[],
  signUps = ["bo"],
  settings = {} as Row,
  foundToday = [] as Row[],
} = {}) {
  return fakePlatform({
    now: NOW.toISOString(),
    settings: {
      institutionName: "Northfield University",
      mailingAddress: "1 Main St",
      ...settings,
    },
    pipelines: [funnel],
    "web-forms": [openHousePage, tasterPage],
    submissions: { "open-house": signUps.map((p) => ({ person: p, created_at: ago(1) })) },
    persons: [...people, ...foundToday],
    deals,
    activities,
  });
}
const due = async (fake: ReturnType<typeof platform>, appUrl = "") =>
  out(await call("list_outreach_due", {}, await toolContext(fake, { now: NOW, appUrl })));

describe("list_outreach_due", () => {
  it("lists who, why and on which channel, with no address, phone or notes", async () => {
    const fake = platform({
      people: [
        person("ada", { contact_numbers: ["+1555"] }),
        person("bo"),
        found("fay"),
        social("sam"),
      ],
      activities: [stageNote(1, 6)],
    });
    const r = await due(fake);
    const rows = [...r.due].sort((a: Row, b: Row) => a.prospect_id.localeCompare(b.prospect_id));
    expect(rows).toEqual([
      {
        prospect_id: "ada",
        first_name: "Ada",
        intended_program: "Nursing",
        reason: "check_in",
        kind: "nudge",
        channel: "email",
        application: { id: 1, stage: "Applied", days_in_stage: 6 },
      },
      expect.objectContaining({
        prospect_id: "bo",
        reason: "confirmation",
        kind: "confirmation",
        event: expect.objectContaining({ slug: "open-house" }),
      }),
      expect.objectContaining({
        prospect_id: "fay",
        reason: "introduction",
        channel: "email",
        found_source: "the fair list",
      }),
      expect.objectContaining({
        prospect_id: "sam",
        reason: "introduction",
        channel: "dm",
        platform: "reddit",
        said: "I want to be a nurse.",
      }),
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/@x\.edu|\+1555/);
    expect(r).toMatchObject({ drafts_left_today: 50, not_contactable: {}, left_over: 0 });
  });

  it("lists no first message for a person found on the Web, even with an address on their record (web-11)", async () => {
    const rosa = onWeb("rosa");
    const badPage = onWeb("wen", {
      primary_email: "wen@x.edu",
      metadata: { found: { ...(rosa.metadata?.found as object), post_url: "http://x" } },
    });
    const fake = platform({
      people: [rosa, onWeb("omar", { primary_email: "omar@x.edu" }), badPage, social("sam")],
      deals: [],
      signUps: [],
    });
    const r = await due(fake);
    expect(r.due.map((d: Row) => d.prospect_id)).toEqual(["sam"]);
    expect(r).toMatchObject({ not_contactable: {}, left_over: 0 });
  });

  it("reads through the platform's filters: open applications changed within the horizon, follow-ups since then", async () => {
    const fake = platform({ people: [person("ada")], activities: [stageNote(1, 6)] });
    await due(fake);
    const asked = (pred: (q: Row, path: string) => boolean) =>
      fake.sent.filter((s) => pred(s.query, s.path)).map((s) => s.query);
    expect(asked((q, p) => p.endsWith("/deals/") && q.status === "open")).toEqual([
      expect.objectContaining({ ordering: "-updated_at", page_size: "500", page: "1" }),
    ]);
    expect(asked((q) => q.metadata__has_key === "follow_up" && !!q.start_date)).toEqual([
      expect.objectContaining({
        start_date: "2026-12-30",
        end_date: "2027-03-11",
        ordering: "-created_at",
      }),
    ]);
    expect(asked((q) => q.metadata__has_key === "booking")).toEqual([
      expect.objectContaining({ schedule_from__gte: NOW.toISOString() }),
    ]);
    expect(asked((q) => q.type === "note")).toEqual([
      expect.objectContaining({ search: "Stage changed" }),
    ]);
    // A normal day fits the budget with room to spare.
    expect(fake.sent.length).toBeLessThan(25);
  });

  it("drafts a confirmation for a chat sign-up, and a reminder once the confirmation went out", async () => {
    const booking = {
      id: 90,
      type: "lunch",
      person: "cy",
      schedule_from: ahead(2),
      created_at: ago(3),
      metadata: { booking: { event: "open-house" } },
    };
    const sent = {
      id: 91,
      person: "cy",
      is_done: true,
      created_at: ago(2),
      done_at: ago(2),
      metadata: {
        follow_up: {
          channel: "email",
          kind: "confirmation",
          event: "open-house",
          sent: { at: ago(2) },
        },
      },
    };
    const first = await due(
      platform({ people: [person("cy")], deals: [], signUps: [], activities: [booking] }),
    );
    expect(first.due).toEqual([
      expect.objectContaining({ prospect_id: "cy", reason: "confirmation" }),
    ]);
    const next = await due(
      platform({ people: [person("cy")], deals: [], signUps: [], activities: [booking, sent] }),
    );
    expect(next.due).toEqual([
      expect.objectContaining({ prospect_id: "cy", reason: "reminder", kind: "reminder" }),
    ]);
  });

  it("remembers a step drafted weeks ago, within the horizon", async () => {
    const hers = {
      id: 70,
      person: "ada",
      deal: 1,
      is_done: true,
      created_at: ago(20),
      done_at: ago(20),
      metadata: { follow_up: { channel: "email", kind: "nudge", step: "applied:check_in:5" } },
    };
    const r = await due(
      platform({
        people: [person("ada")],
        deals: [deal(1, "ada", 13, 30)],
        signUps: [],
        activities: [hers],
      }),
    );
    expect(r.due).toEqual([
      expect.objectContaining({ reason: "event", application: expect.objectContaining({ id: 1 }) }),
    ]);
  });

  it("leaves out someone a counselor has an open handoff with, and counts who may not be written to", async () => {
    const handoff = {
      id: 80,
      person: "ada",
      is_done: false,
      created_at: ago(1),
      metadata: { handoff: { reason: "Aid" } },
    };
    const r = await due(
      platform({
        people: [person("ada"), person("bo", { metadata: {} })],
        deals: [deal(1, "ada", 13, 6)],
        activities: [handoff],
      }),
    );
    expect(r.due).toEqual([]);
    expect(r.not_contactable).toEqual({ confirmation: 1 });
  });

  it("builds a course link with where it went and to whom, only on a public address", async () => {
    const people = [person("ada", { job_title: "nursing" })];
    const args = { people, deals: [deal(1, "ada", 11, 3, { metadata: {} })], signUps: [] };
    const [d] = (await due(platform(args), "https://finder.example.edu")).due;
    expect(d).toMatchObject({
      reason: "course",
      course: {
        title: "Nursing taster",
        url: "https://finder.example.edu/p/northfield/nursing-taster?utm_source=finder&utm_medium=email&utm_content=ada",
      },
    });
    const [plain] = (await due(platform(args), "http://localhost:3210")).due;
    expect(plain.reason).toBe("course");
    expect(plain).not.toHaveProperty("course");
  });

  it("offers an event's link on an event step", async () => {
    const tookCourse = {
      ...followUp("ada", {
        deal: 1,
        step: "inquiry:course:2",
        created_at: ago(8),
        done_at: ago(8),
      }),
      id: 1,
    };
    const r = await due(
      platform({
        people: [person("ada")],
        deals: [deal(1, "ada", 11, 9)],
        signUps: [],
        activities: [tookCourse],
      }),
      "https://finder.example.edu",
    );
    expect(r.due).toEqual([
      expect.objectContaining({
        reason: "event",
        event_url:
          "https://finder.example.edu/p/northfield/open-house?utm_source=finder&utm_medium=email&utm_content=ada",
      }),
    ]);
  });

  it("offers a student found on a social channel the taster for their program, by dm", async () => {
    const args = { people: [social("sam")], deals: [], signUps: [] };
    const [d] = (await due(platform(args), "https://finder.example.edu")).due;
    expect(d).toMatchObject({
      prospect_id: "sam",
      reason: "introduction",
      channel: "dm",
      course: {
        title: "Nursing taster",
        url: "https://finder.example.edu/p/northfield/nursing-taster?utm_source=reddit&utm_medium=dm&utm_content=sam",
      },
    });
    const named = await due(
      platform({ ...args, people: [social("sam", { job_title: "B.S. Nursing" })] }),
      "https://finder.example.edu",
    );
    expect(named.due[0]).toMatchObject({ course: { title: "Nursing taster" } });
    const other = await due(platform({ ...args, people: [social("sam", { job_title: "Law" })] }));
    expect(other.due[0]).not.toHaveProperty("course");
  });

  it("leaves out a record a merge retired, and someone deleted, without counting them as left over", async () => {
    const r = await due(
      platform({
        people: [social("sam"), social("old", { active: false })],
        deals: [],
        signUps: ["ghost"],
      }),
    );
    expect(r.due.map((d: Row) => d.prospect_id)).toEqual(["sam"]);
    expect(r.left_over).toBe(0);
  });

  it("lists no more than the day's allowance has room for, and reads nobody past it", async () => {
    const people = ["fay", "gil", "hal", "ivy"].map(found);
    const r = await due(platform({ people, deals: [], signUps: [], settings: { dailyDrafts: 3 } }));
    expect(r.due).toHaveLength(3);
    expect(r.left_over).toBe(1);
    const spent = Array.from({ length: 3 }, (_, i) => ({
      id: 60 + i,
      person: "zed",
      is_done: true,
      created_at: ago(0.2),
      metadata: { follow_up: { channel: "email", kind: "nudge", by: "Finder (AI)" } },
    }));
    const none = await due(
      platform({ people, deals: [], signUps: [], settings: { dailyDrafts: 3 }, activities: spent }),
    );
    expect(none).toMatchObject({ due: [], drafts_left_today: 0, left_over: 4 });
  });

  it("reads people in the order they are due until the list is full, ten at a time", async () => {
    const people = Array.from({ length: 70 }, (_, i) => person(`p${String(i).padStart(2, "0")}`));
    const deals = people.map((p, i) => deal(i + 1, p.id, 13, 6 + i / 100));
    const fake = platform({ people, deals, signUps: [] });
    const r = await due(fake);
    expect(r.due).toHaveLength(50);
    expect(r.left_over).toBe(20);
    const reads = fake.sent.filter((s) => /\/persons\/p\d+\/$/.test(s.path));
    expect(reads).toHaveLength(50);
    expect(fake.sent.length).toBeLessThan(80);
  });
});

describe("queue_message limits", () => {
  const queue = async (fake: ReturnType<typeof platform>, args: Row, appUrl = "") =>
    call(
      "queue_message",
      { prospect_id: "ada", channel: "email", body: "Hi.", ...args },
      await toolContext(fake, { now: NOW, appUrl }),
    );
  const draftsOf = (fake: ReturnType<typeof platform>) =>
    fake.rows.activities.filter((a) => a.id >= 1000);

  it("refuses a second open draft, but not a confirmation for an event they have none for", async () => {
    const fake = platform({
      people: [person("ada")],
      activities: [followUp("ada", { is_done: false, id: 1 } as Partial<Activity>)],
      signUps: ["ada"],
    });
    expect(text(await queue(fake, { kind: "reply" }))).toMatch(/already have a message waiting/);
    expect(out(await queue(fake, { kind: "confirmation", event: "open-house" }))).toMatchObject({
      queued: true,
    });
    expect(draftsOf(fake)[0].metadata).toEqual({
      follow_up: {
        channel: "email",
        kind: "confirmation",
        by: "Chief of Staff (AI)",
        event: "open-house",
      },
    });
    expect(text(await queue(fake, { kind: "confirmation", event: "open-house" }))).toMatch(
      /already have a confirmation for open-house/,
    );
  });

  it("lets the word 'confirmation' skip no wait: the event must be real and theirs", async () => {
    const fake = platform({
      people: [person("ada")],
      activities: [followUp("ada", { is_done: false, id: 1 } as Partial<Activity>)],
      signUps: [],
    });
    expect(text(await queue(fake, { kind: "confirmation", event: "made-up-1" }))).toMatch(
      /is not an event page/,
    );
    expect(text(await queue(fake, { kind: "confirmation", event: "nursing-taster" }))).toMatch(
      /is not an event page/,
    );
    expect(text(await queue(fake, { kind: "reminder", event: "open-house" }))).toMatch(
      /not signed up for that event/,
    );
    expect(text(await queue(fake, { kind: "confirmation" }))).toMatch(
      /already have a message waiting/,
    );
    expect(draftsOf(fake)).toEqual([]);
  });

  it("finds a sign-up through the form's application, the chat, or the submission", async () => {
    const viaDeal = platform({
      people: [person("ada")],
      signUps: [],
      deals: [deal(1, "ada", 11, 5, { metadata: { event: "open-house" } })],
    });
    expect(out(await queue(viaDeal, { kind: "confirmation", event: "open-house" }))).toMatchObject({
      queued: true,
    });
    const viaChat = platform({
      people: [person("ada")],
      signUps: [],
      activities: [
        {
          id: 5,
          person: "ada",
          created_at: ago(1),
          metadata: { booking: { event: "open-house" } },
        },
      ],
    });
    expect(out(await queue(viaChat, { kind: "confirmation", event: "open-house" }))).toMatchObject({
      queued: true,
    });
  });

  it("refuses any unasked message inside 7 days, whatever it is called", async () => {
    const fake = platform({
      people: [person("ada")],
      activities: [followUp("ada", { done_at: ago(3), id: 1 } as Partial<Activity>)],
    });
    for (const kind of ["nudge", "reply", "confirmation", undefined])
      expect(text(await queue(fake, { kind }))).toMatch(/last 7 days/);
    expect(draftsOf(fake)).toEqual([]);
  });

  it("stops at the daily allowance: 50, or the platform's own from 1 to 500", async () => {
    const drafts = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        ...followUp("zed"),
        id: 100 + i,
        created_at: ago(0.5),
        metadata: { follow_up: { by: "Finder (AI)" } },
      }));
    expect(
      text(
        await queue(platform({ people: [person("ada")], activities: drafts(50) }), {
          kind: "nudge",
        }),
      ),
    ).toBe(
      "Not queued. The agents wrote 50 drafts in the last 24 hours, the most allowed; try again tomorrow.",
    );
    expect(
      text(
        await queue(
          platform({
            people: [person("ada")],
            activities: drafts(3),
            settings: { dailyDrafts: 3 },
          }),
          { kind: "nudge" },
        ),
      ),
    ).toMatch(/3 drafts in the last 24 hours/);
    expect(
      out(
        await queue(
          platform({
            people: [person("ada")],
            activities: drafts(60),
            settings: { dailyDrafts: 100 },
          }),
          { kind: "nudge" },
        ),
      ),
    ).toMatchObject({ queued: true });
  });

  it("stamps the cadence step the code finds due, and attaches it to that application", async () => {
    const fake = platform({ people: [person("ada")], activities: [stageNote(1, 6)] });
    await queue(fake, { kind: "nudge" });
    expect(draftsOf(fake)[0]).toMatchObject({
      deal: 1,
      metadata: { follow_up: { kind: "nudge", step: "applied:check_in:5" } },
    });
    // Nothing due: an ad-hoc message, as the agent wrote it.
    const none = platform({ people: [person("ada")], deals: [deal(1, "ada", 13, 2)] });
    await queue(none, { kind: "nudge" });
    expect(draftsOf(none)[0]).toMatchObject({
      deal: null,
      metadata: { follow_up: { channel: "email", kind: "nudge", by: "Chief of Staff (AI)" } },
    });
    // No open application: no step.
    const free = platform({ people: [person("ada")], deals: [] });
    await queue(free, { kind: "nudge", application_id: 7 });
    expect(draftsOf(free)[0]).toMatchObject({ deal: 7 });
    // A reply asked for in chat is not the step, which stays due; nor is a nudge to someone enrolled.
    const reply = platform({ people: [person("ada")], activities: [stageNote(1, 6)] });
    await queue(reply, { kind: "reply" });
    expect(draftsOf(reply)[0]).toMatchObject({ deal: null });
    const enrolled = platform({
      people: [person("ada", { lifecycle_stage: "customer" })],
      activities: [stageNote(1, 6)],
    });
    await queue(enrolled, { kind: "nudge" });
    expect(draftsOf(enrolled)[0]).toMatchObject({ deal: null });
  });

  it("stamps an event step past the events they joined", async () => {
    const tookCourse = {
      ...followUp("ada", {
        deal: 1,
        step: "inquiry:course:2",
        created_at: ago(8),
        done_at: ago(8),
      }),
      id: 1,
    };
    const fake = platform({
      people: [person("ada")],
      deals: [deal(1, "ada", 11, 9)],
      signUps: ["ada"],
      activities: [tookCourse],
    });
    const noApplication = {
      ...openHousePage,
      routing: { ...openHousePage.routing, create_deal: false },
    };
    fake.rows["web-forms"][0] = { ...noApplication, app: "finder", tags: [] };
    await queue(fake, { kind: "nudge" });
    // Signed up for the one event, through a form that opens no application: the event step offers nothing.
    expect(draftsOf(fake)[0].metadata.follow_up).not.toHaveProperty("step");
  });

  it("refuses a record a merge retired", async () => {
    const fake = platform({ people: [person("ada", { active: false })] });
    expect(text(await queue(fake, { kind: "nudge" }))).toMatch(/retired by a merge/);
  });

  it("refuses a link that is not on finder's pages or the school's sites, bare domains included", async () => {
    const fake = platform({
      people: [person("ada")],
      settings: { websiteOrigins: ["https://www.northfield.edu"] },
    });
    for (const body of [
      "Apply at https://apply.other.org/x",
      "See www.other.org.",
      "Old http://www.northfield.edu",
      "Apply at apply.other.org today.",
      "Our partner: other.org/apply",
    ])
      expect(
        text(await queue(fake, { kind: "nudge", body }, "https://finder.example.edu")),
      ).toMatch(
        /is not on finder's pages or the school's own sites\. Leave it out: a person can add it when they review the draft\./,
      );
    expect(
      text(
        await queue(
          fake,
          { kind: "nudge", subject: "Verify at evil.example" },
          "https://finder.example.edu",
        ),
      ),
    ).toMatch(/link to evil\.example/);
    expect(
      text(
        await queue(fake, { kind: "nudge", body: "See https://[x" }, "https://finder.example.edu"),
      ),
    ).toMatch(/link to https:\/\/\[x/);
    expect(draftsOf(fake)).toEqual([]);
    expect(
      out(
        await queue(
          fake,
          {
            kind: "nudge",
            body: "See https://finder.example.edu/p/northfield/x and www.northfield.edu/visit. Write to admissions@northfield.edu, a 3.5 GPA, e.g. U.S. students.",
          },
          "https://finder.example.edu",
        ),
      ),
    ).toMatchObject({ queued: true });
  });

  it("writes to someone found by a connector by email only, with the line once, and the postal address", async () => {
    const fake = platform({ people: [found("fay")] });
    const line = foundLine("Northfield University", "the fair list", "1 Main St");
    expect(text(await queue(fake, { prospect_id: "fay", channel: "text" }))).toMatch(
      /written to by email only/,
    );
    expect(text(await queue(fake, { prospect_id: "fay", channel: "dm" }))).toMatch(
      /only for a student found on a social channel/,
    );
    await queue(fake, { prospect_id: "fay", kind: "nudge", body: `Hi Fay.\n\n${line}` });
    expect(draftsOf(fake)[0].comment).toBe(`Hi Fay.\n\n${line}`);
    const noAddress = platform({ people: [found("fay")], settings: { mailingAddress: "" } });
    expect(text(await queue(noAddress, { prospect_id: "fay" }))).toMatch(
      /postal address, and none is set/,
    );
  });

  it("queues nothing to a person found on the Web, by any means (web-11)", async () => {
    const consent = { email_consent: true, sms_consent: true };
    const rosa = onWeb("rosa");
    const fake = platform({
      people: [
        {
          ...rosa,
          primary_email: "rosa@x.edu",
          contact_numbers: ["+15550100"],
          metadata: { ...rosa.metadata, ...consent },
        },
      ],
    });
    for (const channel of ["email", "text"])
      expect(text(await queue(fake, { prospect_id: "rosa", channel }))).toBe(
        "Not queued. They were found on the Web: they are never written to.",
      );
    expect(text(await queue(fake, { prospect_id: "rosa", channel: "dm" }))).toMatch(
      /^Not queued\. Web has no direct messages/,
    );
    expect(draftsOf(fake)).toEqual([]);
  });

  it("queues one dm to a student found on a social channel, with the line, under 900 characters", async () => {
    const line = dmLine("Northfield University", "reddit");
    const fake = platform({
      people: [
        social("sam"),
        social("ola", { metadata: { ...social("ola").metadata, opted_out: true } }),
        social("lee", { primary_email: "lee@x.io" }),
      ],
    });
    const dm = (args: Row) =>
      queue(fake, { prospect_id: "sam", channel: "dm", kind: "nudge", ...args });
    expect(text(await dm({ prospect_id: "ola" }))).toMatch(/asked not to be contacted/);
    expect(text(await dm({ channel: "email" }))).toMatch(/found on a social channel/);
    // An address on their record changes nothing: the one message is on the channel, by hand.
    expect(text(await dm({ prospect_id: "lee", channel: "email" }))).toMatch(
      /found on a social channel/,
    );
    expect(text(await dm({ channel: "text" }))).toMatch(/found on a social channel/);
    const long = "x".repeat(900 - line.length - 2 + 5);
    expect(text(await dm({ body: long }))).toMatch(/5 characters over the 900/);
    expect(out(await dm({ body: "Saw your post." }))).toMatchObject({ queued: true });
    expect(draftsOf(fake)[0]).toMatchObject({
      type: "task",
      title: "Message on Reddit",
      comment: `Saw your post.\n\n${line}`,
      metadata: { follow_up: { channel: "dm", kind: "nudge", by: "Chief of Staff (AI)" } },
    });
    // One ever, even once it was discarded.
    const again = platform({
      people: [social("sam")],
      activities: [
        {
          ...followUp("sam", { created_at: ago(40), done_at: ago(40) }),
          id: 1,
          metadata: { follow_up: { channel: "dm", discarded: true } },
        },
      ],
    });
    expect(text(await queue(again, { prospect_id: "sam", channel: "dm", body: "Hi." }))).toMatch(
      /already had their one message on Reddit/,
    );
  });
});

describe("add_found_prospects", () => {
  const basis = { foundBasis: "They asked for information at the fair." };
  const add = async (fake: ReturnType<typeof platform>, people: Row[], extra: Row = {}) =>
    call(
      "add_found_prospects",
      { source: "https://fair.example.org/list", people, ...extra },
      await toolContext(fake, { now: NOW }),
    );

  it("adds new people as found inquiries, never touches one on file, and counts", async () => {
    const fake = platform({
      people: [person("ada", { primary_email: "ada@x.edu" })],
      settings: basis,
    });
    const r = out(
      await add(fake, [
        {
          name: "Fay Lin",
          email: "FAY@x.edu",
          program: "Nursing",
          school: "Lincoln High",
          note: "Runs the fair.",
        },
        { name: "Gil Ray", email: "gil@x.edu", school: "lincoln high" },
        { name: "Ada Park", email: "ada@x.edu" },
        { name: "Fay again", email: "fay@x.edu" },
        { name: "Bad", email: "not-an-email" },
        { name: "", email: "x@x.edu" },
        { name: "Long", email: "l@x.edu", note: "x".repeat(501) },
      ]),
    );
    expect(r).toEqual({
      added: 2,
      already_on_file: 2,
      refused: {
        "The email address is not valid.": 1,
        "A name is missing or longer than 80 characters.": 1,
        "A program, school or note is too long.": 1,
      },
    });
    const school = fake.rows.organizations[0].id;
    expect(fake.posted("persons")).toEqual([
      {
        name: "Fay Lin",
        primary_email: "fay@x.edu",
        job_title: "Nursing",
        organization: school,
        lifecycle_stage: "lead",
        metadata: {
          found: {
            source: "https://fair.example.org/list",
            basis: "They asked for information at the fair.",
            at: NOW.toISOString(),
          },
        },
      },
      expect.objectContaining({ name: "Gil Ray", organization: school }),
    ]);
    // One school read for both.
    expect(fake.posted("organizations")).toHaveLength(1);
    expect(fake.posted("activities")).toEqual([
      expect.objectContaining({ type: "note", comment: "Runs the fair." }),
    ]);
  });

  it("stops at 200 a day and refuses a bad source, or no basis from Settings", async () => {
    const today = Array.from({ length: 199 }, (_, i) => ({
      id: `f${i}`,
      name: "F",
      created_at: ago(0.5),
      metadata: { found: {} },
    }));
    const fake = platform({ settings: basis, foundToday: today });
    expect(
      out(
        await add(fake, [
          { name: "A", email: "a@x.edu" },
          { name: "B", email: "b@x.edu" },
        ]),
      ),
    ).toMatchObject({
      added: 1,
      refused: { "The platform's limit of 200 found people a day is reached.": 1 },
    });
    expect(
      text(await add(fake, [{ name: "A", email: "a@x.edu" }], { source: "http://x.org" })),
    ).toMatch(/https URL/);
    expect(text(await add(fake, [{ name: "A", email: "a@x.edu" }], { source: "x" }))).toMatch(
      /3 to 200/,
    );
    expect(text(await add(fake, []))).toMatch(/1 to 50/);
    // The basis is the admin's: one the agent gives is not taken.
    const unset = platform();
    expect(
      text(
        await add(unset, [{ name: "A", email: "a@x.edu" }], {
          basis: "They asked for information at the fair.",
        }),
      ),
    ).toMatch(/Settings → Connectors/);
  });

  describe("of someone found on the Web (web-17)", () => {
    const FOUND_ON_WEB = "Found on the Web: they are never written to.";
    const shortlist = (id: number, metadata: Row, done = false) => ({
      id,
      type: "task",
      is_done: done,
      created_at: ago(10),
      metadata,
    });
    const waiting = shortlist(1, {
      shortlist: {
        people: [
          {
            name: "Wen Li",
            platform: "web",
            post_url: PAGE,
            said: "I want to learn bookkeeping.",
            why: "Asks about courses.",
          },
        ],
      },
    });
    const passed = shortlist(2, { passed: [webIdOf(PAGE, "Pat Doe")] }, true);
    const seeded = () =>
      platform({
        people: [onWeb("rosa", { unique_id: webIdOf(PAGE, "Rosa Alvarez") })],
        activities: [waiting, passed],
        settings: basis,
      });
    const people = [
      { name: "wen  li", email: "wen@x.edu" },
      { name: "Rosa Alvarez", email: "rosa@x.edu" },
      { name: "Pat Doe", email: "pat@x.edu" },
      { name: "Cam Ortiz", email: "cam@x.edu" },
    ];

    it("refuses who is waiting, kept or passed over under the page given as the source, and adds the rest", async () => {
      const fake = seeded();
      expect(out(await add(fake, people, { source: `${PAGE}#post-7` }))).toEqual({
        added: 1,
        already_on_file: 0,
        refused: { [FOUND_ON_WEB]: 3 },
      });
      expect(fake.posted("persons")).toEqual([
        expect.objectContaining({ name: "Cam Ortiz", primary_email: "cam@x.edu" }),
      ]);
    });

    it("makes its three reads before it adds anyone", async () => {
      const fake = seeded();
      await add(fake, people, { source: PAGE });
      const reads = fake.sent.filter(
        (s) =>
          s.query.metadata__has_key === "shortlist" ||
          s.query.metadata__has_key === "passed" ||
          s.query.search?.startsWith("web:"),
      );
      expect(reads.map((s) => s.query.metadata__has_key ?? "search").sort()).toEqual([
        "passed",
        "search",
        "search",
        "shortlist",
      ]);
      const first = fake.sent.findIndex((s) => s.method !== "GET");
      for (const s of reads) expect(fake.sent.indexOf(s)).toBeLessThan(first);
    });

    it("recognises nobody when the source is a name, another page, or a social channel's site", async () => {
      for (const source of [
        "The bookkeeping forum",
        "https://forum.example.com/t/other",
        "https://www.reddit.com/r/smallbusiness/",
      ]) {
        const fake = seeded();
        expect(out(await add(fake, people, { source }))).toEqual({
          added: 4,
          already_on_file: 0,
          refused: {},
        });
        const asked = fake.sent.some((s) => s.query.search?.startsWith("web:"));
        expect(asked).toBe(source.includes("forum.example.com"));
      }
    });
  });
});
