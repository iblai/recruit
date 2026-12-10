/**
 * Journey 12 — Chief of Staff tools and setup (US9): recruit's tool endpoint called as the platform
 * calls it, with a key minted the way setup mints the Chief of Staff's (contracts/tool-endpoints.md),
 * over records seeded through the platform; and Settings → Chief of Staff as an admin in Admin
 * mode. The tests' keys are their own, never the agent's, and are revoked after each test. Records
 * are `E2E`-named and swept after the run; settings a test changes are put back.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, localAt, sweep, type Crm } from "../fixtures/crm";
import {
  change,
  chiefOf,
  clearRecords,
  endpointOf,
  mailSent,
  platformOf,
  prospectOf,
  settingsOf,
  withoutChief,
  type Platform,
} from "../fixtures/agents";
import { APP_HOST, APP_URL, MAIN, home, landOnHome, stamp, visit } from "../fixtures/session";
import { formatDate } from "../../lib/crm/format";
import type {
  Activity,
  Deal,
  LeadSource,
  Paginated,
  Person,
  Pipeline,
  PipelineStage,
  WebForm,
} from "../../lib/crm/types";
import { RECRUIT_TOOLS } from "../../lib/mcp/tools";
import { applicationTitle } from "../../lib/recruit/admissions";
import { SUGGESTED_PROMPTS, firstSentence } from "../../lib/recruit/agent-setup";
import { slugify } from "../../lib/recruit/landing-pages";

// FR-153: the Chief of Staff's 28 tools.
const READS = [
  "daily_brief",
  "search_prospects",
  "get_prospect",
  "list_schools",
  "list_funnels",
  "list_applications",
  "list_tasks",
  "list_tags",
  "list_team",
  "list_landing_pages",
];
const WRITES = [
  "create_prospect",
  "update_prospect",
  "create_school",
  "create_application",
  "move_application",
  "mark_enrolled",
  "mark_withdrawn",
  "update_application",
  "log_activity",
  "complete_task",
  "tag_record",
  "create_landing_page",
  "list_outreach_due",
  "queue_message",
  "shortlist_found_students",
  "enrich_found_prospect",
  "add_found_prospects",
  "queue_event_messages",
];
const METADATA = /\/api\/core\/orgs\/[^/]+\/metadata\/(\?|$)/;
const AGENT_SETTINGS = /\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/mentors\/[^/]+\/settings\//;
const PERSON_ONLY = (field: string) =>
  `Not changed. "${field}" is set by a person only: Do not contact, consent, where someone was found and their conversations are never an agent's to change.`;
const REACHABLE = "The platform can reach recruit’s tools over https.";
const UNREACHABLE =
  "The platform can’t reach recruit’s tools over https, so the Chief of Staff would get no tools.";
const OS = (process.env.NEXT_PUBLIC_OS_URL || "https://os.ibl.ai").replace(/\/+$/, "");
const HTTPS = APP_URL.startsWith("https://");
const DAY = 24 * 60 * 60 * 1000;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const main = (page: Page) => page.locator("#main-content");
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const region = (page: Page, name: string | RegExp) =>
  main(page).getByRole("region", { name, exact: typeof name === "string" });
const setupCard = (page: Page) => region(page, /^(Set up|Re-sync)$/);
const setupLog = (scope: Locator) => scope.getByRole("list", { name: "Setup log" });
const settingsUrl = (org: string, query = "") => `${APP_HOST}${home(org)}/settings${query}`;
const needsUrl = (org: string) => `${APP_HOST}${home(org)}/needs-you`;
const endpointUrl = (org: string) => `${APP_URL}/api/mcp/${encodeURIComponent(org)}`;
const serverIds = (servers: unknown) =>
  (Array.isArray(servers) ? servers : []).map((s: number | { id: number }) =>
    typeof s === "object" ? s.id : s,
  );

/** Holds every request to `url` until the returned call lets them through. */
async function hold(page: Page, url: RegExp) {
  let release = () => {};
  const gate = new Promise<void>((done) => (release = done));
  await page.route(url, async (route) => {
    await gate;
    await route.continue().catch(() => {});
  });
  return release;
}

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Cos ${what} ${run}-${++serial}`;
const mail = (what: string) => `e2e.cos.${what}.${run}-${++serial}@example.edu`;
const KEY = `e2e-cos-${run}`;

let crm: Crm;
let org: string;

test.beforeEach(async ({ page }) => {
  // Setup runs every step against the platform.
  test.slow();
  org = await landOnHome(page);
  crm = await crmOf(page, org);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.describe("Journey 12: the Chief of Staff's tool endpoint", () => {
  let platform: Platform;
  let tools: ReturnType<typeof endpointOf>;
  let key: string;

  test.beforeEach(async ({ page }) => {
    platform = await platformOf(page, org);
    tools = endpointOf(page, org);
    key = (await platform.mintKey(KEY)).key;
  });

  test.afterEach(async () => {
    await platform.dropKey(KEY);
  });

  test("cos-01: daily_brief answers open applications by stage, due today and overdue, inquiries in the last seven days, stale applications and deadlines in the next fourteen days", async () => {
    type Brief = {
      open_applications: number;
      funnels: { funnel: string; total_open: number; stages: { stage: string; count: number }[] }[];
      due_today: { count: number; first: unknown[] };
      overdue: { count: number; first: { id: number }[] };
      new_inquiries_7d: number;
      stale_applications: unknown[];
      deadlines_next_14_days: { count: number; first: { id: number }[] };
    };
    const before = (await tools.call<Brief>(key, "daily_brief")).data;
    const person = await crm.prospect(name("Brief"));
    await crm.activity({
      title: name("Overdue call"),
      person: person.id,
      schedule_from: localAt(-2, 9),
    });
    const application = await crm.application(person.id, name("Brief application"));
    await crm.call("PATCH", `/deals/${application.id}/`, {
      expected_close_date: new Date(Date.now() + 7 * DAY).toISOString().slice(0, 10),
    });
    const answer = await tools.call<Brief>(key, "daily_brief");
    expect(answer.isError, answer.text).toBe(false);
    const brief = answer.data;
    expect(brief.open_applications).toBe(before.open_applications + 1);
    const funnel = brief.funnels.find((f) =>
      f.stages.some((s) => s.stage === "E2E Inquiry" && s.count > 0),
    );
    expect(funnel?.stages.map((s) => s.stage)).toEqual(["E2E Inquiry", "E2E Applied"]);
    expect(brief.due_today.count).toBe(before.due_today.count);
    expect(brief.overdue.count).toBe(before.overdue.count + 1);
    expect(brief.new_inquiries_7d).toBe(before.new_inquiries_7d + 1);
    expect(Array.isArray(brief.stale_applications)).toBe(true);
    expect(brief.deadlines_next_14_days.count).toBe(before.deadlines_next_14_days.count + 1);
    expect(brief.deadlines_next_14_days.first.map((d) => d.id)).toContain(application.id);
  });

  test("cos-03: before it answers about people or numbers it can look up prospects, applications, tasks, schools, tags, the team and pages", async () => {
    const person = await prospectOf(crm, name("Look"), { email: mail("look") });
    const school = await crm.school(name("Look school"));
    const tag = await crm.tag(name("Look tag"));
    const application = await crm.application(person.id, name("Look application"));
    const task = await crm.activity({
      title: name("Look task"),
      person: person.id,
      schedule_from: localAt(1, 10),
    });
    const landing = await crm.page(name("Look page"));
    const ids = async (tool: string, args: Record<string, unknown>, list: string, id = "id") => {
      const answer = await tools.call<Record<string, unknown>>(key, tool, args);
      expect(answer.isError, `${tool}: ${answer.text}`).toBe(false);
      expect(typeof answer.data.count, tool).toBe("number");
      return (answer.data[list] as Record<string, unknown>[]).map((row) => row[id]);
    };
    expect(await ids("search_prospects", { query: person.name }, "prospects")).toContain(person.id);
    expect(await ids("list_applications", { prospect_id: person.id }, "applications")).toContain(
      application.id,
    );
    expect(await ids("list_tasks", { range: "week" }, "tasks")).toContain(task.id);
    expect(await ids("list_schools", { query: school.name }, "schools")).toContain(school.id);
    expect(await ids("list_tags", { query: tag.name }, "tags")).toContain(tag.id);
    expect((await ids("list_team", { query: platform.username }, "team")).length).toBeGreaterThan(
      0,
    );
    expect(
      await ids("list_landing_pages", { query: landing.name }, "landing_pages", "slug"),
    ).toContain(landing.slug);
  });

  test("cos-04: “add a prospect” with an email already on file is refused, naming who has it", async () => {
    const email = mail("dupe");
    const first = await prospectOf(crm, name("On file"), { email });
    const refused = await tools.call(key, "create_prospect", { name: name("Second"), email });
    expect(refused.isError).toBe(true);
    expect(refused.text).toBe(
      `Not created. ${email} is already on file: ${first.name} (id ${first.id}). Use update_prospect or log_activity instead.`,
    );
    const { count } = await crm.call<Paginated<Person>>(
      "GET",
      `/persons/?primary_email=${encodeURIComponent(email)}&page_size=5`,
    );
    expect(count).toBe(1);
  });

  test("cos-05: a change to Do not contact, email consent or SMS consent is refused: a person sets them", async () => {
    const person = await prospectOf(crm, name("Consent"), {
      email: mail("consent"),
      consent: true,
    });
    for (const [field, value] of [
      ["opted_out", true],
      ["email_consent", false],
      ["sms_consent", true],
    ] as const) {
      const refused = await tools.call(key, "update_prospect", {
        prospect_id: person.id,
        fields: { [field]: value },
      });
      expect(refused.isError, field).toBe(true);
      expect(refused.text).toBe(PERSON_ONLY(field));
    }
    const after = await crm.call<Person>("GET", `/persons/${person.id}/`);
    expect(after.metadata?.opted_out).toBeUndefined();
    expect(after.metadata?.email_consent).toBe(true);
    expect(after.metadata?.sms_consent).toBeUndefined();
  });

  test("cos-06: a change to where someone was found, or to their conversations, is refused: a person sets them", async () => {
    const person = await prospectOf(crm, name("Found"), { email: mail("found") });
    for (const [field, value] of [
      ["found", { platform: "instagram", handle: "e2e_found" }],
      ["conversations", ["e2e-session-0001"]],
    ] as const) {
      const refused = await tools.call(key, "update_prospect", {
        prospect_id: person.id,
        fields: { [field]: value },
      });
      expect(refused.isError, field).toBe(true);
      expect(refused.text).toBe(PERSON_ONLY(field));
    }
    const after = await crm.call<Person>("GET", `/persons/${person.id}/`);
    expect(after.metadata?.found).toBeUndefined();
    expect(after.metadata?.conversations).toBeUndefined();
  });

  test("cos-07: it opens, moves, enrolls, withdraws with a reason and edits applications", async () => {
    // A funnel of the run's own, by stage codes. The refusal on a platform with no funnel can't be
    // made where funnels exist; lib/mcp/tools.ts's unit tests prove it.
    const code = `e2e-${run}-${++serial}`;
    const funnel = await crm.call<Pipeline>("POST", "/pipelines/", { name: name("Funnel"), code });
    const stages: PipelineStage[] = [];
    for (const [i, [stage, stageCode, extra]] of (
      [
        ["E2E Inquiry", "e2e-inquiry", {}],
        ["E2E Applied", "e2e-applied", {}],
        ["E2E Enrolled", "e2e-enrolled", { is_won: true }],
        ["E2E Withdrawn", "e2e-withdrawn", { is_lost: true }],
      ] as const
    ).entries())
      stages.push(
        await crm.call<PipelineStage>("POST", `/pipelines/${funnel.id}/stages/`, {
          name: stage,
          code: stageCode,
          sort_order: i,
          probability: 10,
          ...extra,
        }),
      );
    const person = await crm.prospect(name("Applicant"));
    type Opened = { application: { id: number; stage: string; title: string } };
    const open = () =>
      tools.call<Opened>(key, "create_application", {
        prospect_id: person.id,
        funnel_code: code,
        program: "E2E Biology",
        term: "Fall 2027",
      });
    const opened = await open();
    expect(opened.isError, opened.text).toBe(false);
    expect(opened.data.application.stage).toBe("E2E Inquiry");
    expect(opened.data.application.title).toBe(
      applicationTitle(person.name, "E2E Biology", "Fall 2027"),
    );
    const id = opened.data.application.id;
    const deal = () => crm.call<Deal>("GET", `/deals/${id}/`);

    const moved = await tools.call<Opened>(key, "move_application", {
      application_id: id,
      stage_code: "e2e-applied",
    });
    expect(moved.data.application.stage).toBe("E2E Applied");
    expect((await deal()).stage).toBe(stages[1].id);
    const sideways = await tools.call(key, "move_application", {
      application_id: id,
      stage_code: "e2e-enrolled",
    });
    expect(sideways.text).toBe(
      "Not moved. Use mark_enrolled to close it as enrolled: that also sets the prospect Enrolled.",
    );

    const edited = await tools.call(key, "update_application", {
      application_id: id,
      program: "E2E Chemistry",
      decision_deadline: "2027-05-01",
    });
    expect(edited.isError, edited.text).toBe(false);
    expect((await deal()).metadata?.program).toBe("E2E Chemistry");
    expect((await deal()).expected_close_date).toBe("2027-05-01");

    const noReason = await tools.call(key, "mark_withdrawn", { application_id: id });
    expect(noReason.text).toBe('Invalid arguments: "reason" is required');
    expect((await deal()).status).toBe("open");
    const withdrawn = await tools.call(key, "mark_withdrawn", {
      application_id: id,
      reason: "E2E Chose another school",
    });
    expect(withdrawn.isError, withdrawn.text).toBe(false);
    expect(await deal()).toMatchObject({ status: "lost", lost_reason: "E2E Chose another school" });

    const second = await open();
    const enrolled = await tools.call(key, "mark_enrolled", {
      application_id: second.data.application.id,
    });
    expect(enrolled.isError, enrolled.text).toBe(false);
    expect((await crm.call<Deal>("GET", `/deals/${second.data.application.id}/`)).status).toBe(
      "won",
    );
    expect((await crm.call<Person>("GET", `/persons/${person.id}/`)).lifecycle_stage).toBe(
      "customer",
    );
  });

  test("cos-08: it logs an activity on a prospect or an application, completes tasks and tags records", async () => {
    const person = await crm.prospect(name("Work"));
    const application = await crm.application(person.id, name("Work application"));
    const called = name("Called");
    const met = name("Met");
    expect(
      (
        await tools.call(key, "log_activity", {
          type: "call",
          title: called,
          prospect_id: person.id,
          done: true,
        })
      ).isError,
    ).toBe(false);
    const meeting = await tools.call(key, "log_activity", {
      type: "meeting",
      title: met,
      application_id: application.id,
      scheduled_for: new Date(Date.now() + DAY).toISOString(),
    });
    expect(meeting.isError, meeting.text).toBe(false);
    const loose = await tools.call(key, "log_activity", { type: "note", title: name("Loose") });
    expect(loose.text).toBe(
      "Not logged. Give a prospect_id or an application_id so it lands on a record.",
    );
    const timeline = (
      await crm.call<Paginated<Activity>>("GET", `/activities/?person=${person.id}&page_size=50`)
    ).results;
    expect(timeline.find((a) => a.title === called)?.is_done).toBe(true);
    expect(timeline.find((a) => a.title === met)).toMatchObject({
      deal: application.id,
      is_done: false,
    });

    const task = await crm.activity({ title: name("Task"), person: person.id });
    expect((await tools.call(key, "complete_task", { activity_id: task.id })).isError).toBe(false);
    expect((await crm.call<Activity>("GET", `/activities/${task.id}/`)).is_done).toBe(true);

    const tag = name("Tag");
    expect(
      (await tools.call(key, "tag_record", { record_type: "prospect", record_id: person.id, tag }))
        .isError,
    ).toBe(false);
    const tagged = await crm.call<Person>("GET", `/persons/${person.id}/`);
    expect((tagged.tags ?? []).map((t) => t.name)).toContain(tag);
  });

  test("cos-09: “create a landing page” drafts an unpublished page with an existing source at a free address, gives its link and editor link, and it waits under Pages to approve", async ({
    page,
  }) => {
    const title = name("Open house");
    const slug = slugify(title);
    type Made = {
      created: boolean;
      slug: string;
      published: boolean;
      source: string | null;
      url: string;
      edit_in_app: string;
    };
    // A funnel of the run's own: a page's application needs one, and the platform has no default.
    const funnelCode = `e2e-${run}-${++serial}`;
    const funnel = await crm.call<Pipeline>("POST", "/pipelines/", {
      name: name("Funnel"),
      code: funnelCode,
    });
    await crm.call("POST", `/pipelines/${funnel.id}/stages/`, {
      name: "E2E Inquiry",
      code: "e2e-inquiry",
      sort_order: 0,
      probability: 10,
    });
    const made = await tools.call<Made>(key, "create_landing_page", {
      title,
      funnel_code: funnelCode,
    });
    expect(made.isError, made.text).toBe(false);
    const web = (
      await crm.call<Paginated<LeadSource>>("GET", "/lead-sources/?code=web&page_size=5")
    ).results.some((s) => s.code === "web");
    expect(made.data).toEqual({
      created: true,
      slug,
      published: false,
      source: web ? "web" : null,
      url: `${APP_URL}/p/${encodeURIComponent(org)}/${slug}`,
      edit_in_app: `${APP_URL}/platform/${encodeURIComponent(org)}/landing-pages/${slug}`,
    });
    const form = await crm.call<WebForm>("GET", `/web-forms/${slug}/`);
    expect(form.is_published).toBe(false);
    expect(form.routing.lead_source_code).toBe(web ? "web" : "");

    const taken = await tools.call(key, "create_landing_page", { title: name("Again"), slug });
    expect(taken.text).toBe(`A landing page at "${slug}" already exists. Pick another slug.`);
    const missing = `e2e-none-${run}`;
    const nowhere = await tools.call(key, "create_landing_page", {
      title: name("Nowhere"),
      source_code: missing,
    });
    expect(nowhere.isError).toBe(true);
    expect(nowhere.text).toMatch(
      new RegExp(`^Source "${esc(missing)}" doesn't exist\\. Sources: `),
    );

    await visit(page, needsUrl(org));
    const waiting = region(page, /^Pages to approve · /)
      .getByRole("listitem")
      .filter({ hasText: title });
    await expect(waiting.getByRole("link", { name: "Review", exact: true })).toHaveAttribute(
      "href",
      `${home(org)}/landing-pages/${slug}`,
    );
  });

  test("cos-10: a request to delete or merge finds no tool for it, and the agent is told to point to the record page", async ({
    page,
  }) => {
    const names = (await tools.list(key)).map((t) => t.name);
    expect(names.filter((n) => /delete|merge|remove|destroy/.test(n))).toEqual([]);
    const init = await tools.send(
      key,
      tools.message("initialize", { protocolVersion: "2025-06-18" }),
    );
    const { result } = (await init.json()) as { result: { instructions: string } };
    expect(result.instructions).toContain("Nothing here deletes, merges, sends or publishes.");
    const agent = await chiefOf(page, crm, org);
    expect(String((await platform.agent(agent)).system_prompt ?? "")).toContain(
      "You cannot delete or merge records. Point the user to the record page in the app for that.",
    );
  });

  test("cos-11: it sends nothing: what it drafts waits under Needs you, and no tool can close it", async ({
    page,
  }) => {
    const names = (await tools.list(key)).map((t) => t.name);
    expect(names.filter((n) => /send|publish|mail/.test(n))).toEqual([]);
    const email = mail("draft");
    const person = await prospectOf(crm, name("Written"), { email, consent: true });
    try {
      const subject = name("Hello");
      const queued = await tools.call<{ queued: boolean; id: number; waits_for: string }>(
        key,
        "queue_message",
        {
          prospect_id: person.id,
          channel: "email",
          subject,
          body: "E2E: we would love to show you the campus.",
        },
      );
      expect(queued.data).toMatchObject({ queued: true, waits_for: "a person, under Needs you" });
      const draft = await crm.call<Activity>("GET", `/activities/${queued.data.id}/`);
      expect(draft.is_done).toBe(false);
      expect(draft.metadata?.follow_up).toMatchObject({
        channel: "email",
        by: "Chief of Staff (AI)",
      });
      expect(
        (draft.metadata?.follow_up as Record<string, unknown> | undefined)?.sent,
      ).toBeUndefined();
      const close = await tools.call(key, "complete_task", { activity_id: queued.data.id });
      expect(close.text).toBe(
        "Not done. This message waits under Needs you: a person sends it, marks it sent or discards it.",
      );
      expect(mailSent().filter((m) => m.to === email)).toEqual([]);
      await visit(page, needsUrl(org));
      await expect(
        region(page, /^Messages to send · /)
          .getByRole("listitem")
          .filter({ hasText: subject }),
      ).toBeVisible({ timeout: 30_000 });
    } finally {
      await clearRecords(crm, [person.id]);
    }
  });

  test("cos-12: a tool the platform refuses tells the agent “Platform request failed (<status>): …”", async () => {
    const refused = await tools.call(key, "get_prospect", {
      prospect_id: "00000000-0000-4000-8000-000000000000",
    });
    expect(refused.isError).toBe(true);
    expect(refused.text).toMatch(/^Platform request failed \(4\d\d\): /);
  });

  test.fixme("cos-13: on a platform that cannot keep apps apart every tool fails with the scope message", async () => {
    // The endpoint reads the platform from recruit's server, where a journey can't make a healthy
    // platform stop echoing the scope; lib/mcp/platform.ts's and lib/mcp/protocol.ts's unit tests
    // prove that every call then answers "This platform’s CRM doesn’t keep apps’ records apart yet…".
  });

  test("cos-26: listed with the key, the endpoint's tools are the Chief of Staff's 28, reads and writes as FR-153 has them", async () => {
    const listed = await tools.list(key);
    expect(listed.map((t) => t.name).sort()).toEqual([...READS, ...WRITES].sort());
    for (const tool of listed)
      expect(!!tool.annotations?.readOnlyHint, tool.name).toBe(READS.includes(tool.name));
  });

  test("cos-27: no key answers 401, more than ten messages 400, a GET 405, a DELETE 204 and a notification 202", async () => {
    expect((await tools.send(null, tools.message("tools/list"))).status()).toBe(401);
    const many = (n: number) => Array.from({ length: n }, () => tools.message("ping"));
    expect((await tools.send(key, many(11))).status()).toBe(400);
    expect((await tools.send(key, many(10))).status()).toBe(200);
    const get = await tools.send(key, undefined, "GET");
    expect(get.status()).toBe(405);
    expect(get.headers().allow).toBe("POST");
    expect((await tools.send(key, undefined, "DELETE")).status()).toBe(204);
    expect(
      (await tools.send(key, { jsonrpc: "2.0", method: "notifications/initialized" })).status(),
    ).toBe(202);
  });

  test("cos-28: each call reads the platform's settings and records with the key it presents and keeps nothing after it answers", async () => {
    // The per-call budget would take 300 platform requests in one call to reach; lib/mcp/budget.ts's
    // and lib/mcp/tools.ts's unit tests prove the stop and its message.
    const restore = await change(crm, { timeZone: "America/Chicago" });
    try {
      const zone = async () =>
        (await tools.call<{ time_zone: string }>(key, "list_tasks", { range: "today", limit: 1 }))
          .data.time_zone;
      expect(await zone()).toBe("America/Chicago");
      await crm.settings({ timeZone: "Europe/Paris" });
      expect(await zone()).toBe("Europe/Paris");
      // Revoked, the key opens nothing: no earlier call's context is reused.
      await platform.dropKey(KEY);
      const after = await tools.send(
        key,
        tools.message("tools/call", { name: "list_tasks", arguments: {} }),
      );
      expect(after.status()).toBe(401);
    } finally {
      await restore();
    }
  });
});

test.describe("Journey 12: Settings → Chief of Staff", () => {
  test("cos-02: the Chief of Staff offers its eight suggested prompts, “Who should we write to today?” and “Find students on Reddit who are planning to study nursing.” among them", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    expect(SUGGESTED_PROMPTS).toHaveLength(8);
    expect(SUGGESTED_PROMPTS).toEqual(
      expect.arrayContaining([
        "Who should we write to today?",
        "Find students on Reddit who are planning to study nursing.",
      ]),
    );
    expect(await platform.prompts(agent)).toEqual(expect.arrayContaining(SUGGESTED_PROMPTS));

    // The SDK chat offers them in the composer's Prompts gallery, here in a new conversation on Home.
    await page.goto(`${APP_HOST}${home(org)}?new=${stamp()}`);
    await page.waitForURL((url) => url.pathname === home(org) && !url.searchParams.has("new"), {
      timeout: 60_000,
    });
    const plus = main(page).getByRole("button", { name: "Attach file", exact: true });
    await expect(plus).toBeEnabled({ timeout: 60_000 });
    await plus.click();
    await page.getByRole("menuitem", { name: "Prompts", exact: true }).click();
    const gallery = page.getByRole("dialog", { name: "Prompt Gallery" });
    // Six cards a page: See More until the platform has no more.
    const cards = gallery.getByRole("button", { name: "Run", exact: true });
    const more = gallery.getByRole("button", { name: "See More", exact: true });
    await expect(cards.first()).toBeVisible({ timeout: 30_000 });
    while (await more.isVisible()) {
      const shown = await cards.count();
      await more.click();
      await expect.poll(() => cards.count(), { timeout: 30_000 }).toBeGreaterThan(shown);
    }
    for (const prompt of SUGGESTED_PROMPTS)
      await expect(gallery.getByText(prompt, { exact: true }), prompt).toBeVisible();
  });

  test("cos-14: The agent shows Status “Set up · <date>” or “Not set up yet”, the agent id, and the tool server “MCP server #id → <address>” or “Not registered”, dates in English", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const saved = await settingsOf(crm);
    await visit(page, settingsUrl(org, "?tab=agent"));
    const card = region(page, "The agent");
    await expect(card.getByRole("definition")).toHaveText(
      [
        saved.setupCompletedAt ? `Set up · ${formatDate(saved.setupCompletedAt)}` : "Set up",
        agent,
        saved.mcpServerId
          ? `MCP server #${saved.mcpServerId} → ${endpointUrl(org)}`
          : "Not registered",
      ],
      { timeout: 30_000 },
    );
    await withoutChief(page);
    await page.reload();
    await expect(card.getByRole("definition")).toHaveText(
      ["Not set up yet", "—", "Not registered"],
      { timeout: 60_000 },
    );
  });

  test("cos-15: “Tune in the Agentic OS” opens the agent in the OS, and “Open the conversation” opens Home", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    await visit(page, settingsUrl(org, "?tab=agent"));
    const card = region(page, "The agent");
    const tune = card.getByRole("link", { name: "Tune in the Agentic OS" });
    await expect(tune).toHaveAttribute(
      "href",
      `${OS}/platform/${encodeURIComponent(org)}/${encodeURIComponent(agent)}`,
    );
    await expect(tune).toHaveAttribute("target", "_blank");
    await card.getByRole("link", { name: "Open the conversation" }).click();
    await page.waitForURL((url) => url.pathname === home(org), { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Chief of Staff" })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("cos-16: the setup card reads “Checking…”, then whether the platform can reach the tool endpoint over https", async ({
    page,
  }) => {
    const reachable = HTTPS && (await page.request.get(endpointUrl(org))).status() === 405;
    const release = await hold(page, new RegExp(`^${esc(APP_URL)}/api/mcp/`));
    await visit(page, settingsUrl(org, "?tab=agent"));
    // Over https the check is a request, held here; at an http address there is nothing to ask.
    if (HTTPS) await expect(setupCard(page).getByText("Checking…", { exact: true })).toBeVisible();
    release();
    await expect(
      setupCard(page).getByText(reachable ? REACHABLE : UNREACHABLE, { exact: true }),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("cos-17: with an Institution name, Set up the Chief of Staff makes the agent, registers the tool endpoint, puts a recruit-tools key in the platform's connection, wires the tools, adds the prompts and saves the ids: “Chief of Staff created” with the step log", async ({
    page,
  }) => {
    const platform = await platformOf(page, org);
    const before = await settingsOf(crm);
    const institution = `E2E Institution ${run}`;
    // A platform with none: the agent this run makes stays the platform's Chief of Staff.
    await crm.settings({ agentId: null, setupCompletedAt: null });
    try {
      await visit(page, settingsUrl(org, "?tab=agent"));
      const setup = setupCard(page);
      await setup.getByLabel("Institution name (how the agent refers to you)").fill(institution);
      await setup.getByRole("button", { name: "Set up the Chief of Staff", exact: true }).click();
      await expect(toast(page, "Chief of Staff created")).toBeVisible({ timeout: 180_000 });
      const after = await settingsOf(crm);
      expect(after.agentId).toBeTruthy();
      expect(after.agentId).not.toBe(before.agentId);
      expect(after.institutionName).toBe(institution);
      expect(after.setupCompletedAt).toBeTruthy();
      const log = setupLog(setup);
      await expect(log.getByRole("listitem").first()).toHaveText(
        `Made the agent ${after.agentId}.`,
      );
      await expect(log.getByRole("listitem").last()).toHaveText(
        "Saved the setup for every member.",
      );
      if (HTTPS) {
        const server = (await platform.servers()).find((s) => s.id === after.mcpServerId);
        expect(server?.url).toBe(endpointUrl(org));
        expect(await platform.keyNames()).toContain("recruit-tools");
        expect(serverIds((await platform.agent(after.agentId!)).mcp_servers)).toContain(
          after.mcpServerId,
        );
        await expect(log).toContainText("Put the key in the platform’s connection.");
        await expect(log).toContainText("Wired the tools to the agent.");
      }
      expect(await platform.prompts(after.agentId!)).toEqual(
        expect.arrayContaining(SUGGESTED_PROMPTS),
      );
      // The key went to the platform's connection; recruit keeps no key or token.
      expect(Object.keys(after).filter((k) => /key|token|secret/i.test(k))).toEqual([]);
    } finally {
      await crm.settings({ institutionName: before.institutionName ?? null });
    }
  });

  test("cos-18: Re-sync the agent puts back recruit's prompt over one edited in the OS, as its warning says, gives the agent a new key, and says “Chief of Staff re-synced”", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    await platform.putAgent(agent, { system_prompt: `E2E: an edited prompt ${run}` });
    await visit(page, settingsUrl(org, "?tab=agent"));
    const setup = region(page, "Re-sync");
    await expect(
      setup.getByText(
        "Re-sync puts back recruit’s prompt, replacing one edited in the Agentic OS, and gives the agent a new key.",
      ),
    ).toBeVisible();
    await setup.getByRole("button", { name: "Re-sync the agent", exact: true }).click();
    await expect(toast(page, "Chief of Staff re-synced")).toBeVisible({ timeout: 180_000 });
    const log = setupLog(setup);
    await expect(log.getByRole("listitem").first()).toHaveText(
      `Agent ${agent} is there: using it.`,
    );
    if (HTTPS)
      await expect(log).toContainText(/Made the tools’ key (with the CRM User role\.|acting as )/);
    const prompt = String((await platform.agent(agent)).system_prompt ?? "");
    expect(prompt).not.toContain("E2E: an edited prompt");
    expect(prompt).toMatch(/^You are the Chief of Staff for /);
    expect((await settingsOf(crm)).agentId).toBe(agent);
  });

  test("cos-19: where the platform limits keys by role the tools act with the CRM User role, otherwise as the admin who ran setup, and the tool table says which", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    // A key minted as setup mints one says what this platform allows.
    const probe = `e2e-role-${run}`;
    const { access } = await platform.mintKey(probe);
    await platform.dropKey(probe);
    const { toolsAccess: saved, mcpServerId } = await settingsOf(crm);
    // Recorded with the tools: at an http address setup wires none, so only an https setup's stays.
    expect(saved).toBe(HTTPS || mcpServerId ? access : undefined);
    await visit(page, settingsUrl(org, "?tab=agent"));
    await expect(region(page, "What the agent can do")).toContainText(
      saved === "crm-user"
        ? "Every tool acts with the CRM User role, on the records recruit shows. None deletes, merges, sends or publishes."
        : "Every tool acts as the admin who last ran setup, on the records recruit shows. None deletes, merges, sends or publishes.",
    );
  });

  test("cos-20: when the tool endpoint is not reachable over https, setup makes the agent with no tools and the log says so", async ({
    page,
  }) => {
    const platform = await platformOf(page, org);
    // A platform with none, put back after: the toolless agent this run makes stays unused.
    const restore = await change(crm, {
      agentId: null,
      mcpServerId: null,
      toolsAccess: null,
      setupCompletedAt: null,
      institutionName: null,
    });
    try {
      // Setup asks the endpoint as the card does; here it doesn't answer.
      await page.route(new RegExp(`^${esc(APP_URL)}/api/mcp/`), (route) => route.abort());
      await visit(page, settingsUrl(org, "?tab=agent"));
      const setup = setupCard(page);
      await expect(setup.getByText(UNREACHABLE, { exact: true })).toBeVisible({ timeout: 30_000 });
      await setup
        .getByLabel("Institution name (how the agent refers to you)")
        .fill(`E2E Institution ${run}`);
      await setup.getByRole("button", { name: "Set up the Chief of Staff", exact: true }).click();
      await expect(toast(page, "Chief of Staff created")).toBeVisible({ timeout: 180_000 });
      const log = setupLog(setup);
      await expect(log).toContainText(
        "No tools: the platform can’t reach recruit’s tools over https.",
      );
      await expect(log).not.toContainText("Wired the tools to the agent.");
      const after = await settingsOf(crm);
      expect(after.agentId).toBeTruthy();
      expect(after.mcpServerId ?? null).toBeNull();
      const ours = (await platform.servers())
        .filter((s) => s.url === endpointUrl(org))
        .map((s) => s.id);
      const wired = serverIds((await platform.agent(after.agentId!)).mcp_servers);
      expect(wired.filter((id) => ours.includes(id))).toEqual([]);
    } finally {
      await page.unrouteAll({ behavior: "wait" });
      await restore();
    }
  });

  test.describe("a setup that fails part-way", () => {
    test.use({ allowedConsoleErrors: [/\/api\/ai-mentor\//] });

    test("cos-21: when setup failed after the agent was made, running it again reuses that agent", async ({
      page,
    }) => {
      const agent = await chiefOf(page, crm, org);
      // The agent is there; its prompt is refused.
      await page.route(AGENT_SETTINGS, (route) =>
        route.request().method() === "PUT"
          ? route.fulfill({ status: 500, json: { detail: "E2E: no prompts today." } })
          : route.continue(),
      );
      await visit(page, settingsUrl(org, "?tab=agent"));
      const setup = region(page, "Re-sync");
      const resync = setup.getByRole("button", { name: "Re-sync the agent", exact: true });
      await resync.click();
      await expect(setup.getByRole("alert")).toHaveText(
        "Giving it recruit’s prompt: E2E: no prompts today.",
        { timeout: 60_000 },
      );
      expect((await settingsOf(crm)).agentId).toBe(agent);
      await page.unroute(AGENT_SETTINGS);
      await resync.click();
      await expect(toast(page, "Chief of Staff re-synced")).toBeVisible({ timeout: 180_000 });
      await expect(setupLog(setup).getByRole("listitem").first()).toHaveText(
        `Agent ${agent} is there: using it.`,
      );
      expect((await settingsOf(crm)).agentId).toBe(agent);
    });
  });

  test.describe("an unreadable status", () => {
    test.use({ allowedConsoleErrors: allowConsole(METADATA, /data-layer/) });

    test("cos-22: for a member who is not an admin, or when the status can't be read, Set up is disabled", async ({
      page,
      pageAs,
    }) => {
      await page.route(METADATA, (route) =>
        route.request().method() === "GET"
          ? route.fulfill({ status: 403, json: { detail: "E2E: no settings for you." } })
          : route.continue(),
      );
      await page.goto(settingsUrl(org, "?tab=agent"));
      await expect(region(page, "The agent").getByRole("alert")).toHaveText(
        "You don’t have permission to do that",
        { timeout: 60_000 },
      );
      await expect(
        setupCard(page).getByRole("button", { name: "Set up the Chief of Staff", exact: true }),
      ).toBeDisabled();

      // A member: nothing they reach sets it up.
      const member = await pageAs("member");
      await withoutChief(member);
      const own = await landOnHome(member);
      const enabled = member
        .getByRole("button", { name: /^(Set up the Chief of Staff|Re-sync the agent)$/ })
        .and(member.locator(":enabled"));
      await expect(
        main(member).getByText(
          "A platform admin has not set up the Chief of Staff yet. Ask them to open Settings → Chief of Staff.",
        ),
      ).toBeVisible({ timeout: 60_000 });
      await expect(enabled).toHaveCount(0);
      await member.goto(settingsUrl(own, "?tab=agent"));
      await member.waitForURL((url) => url.pathname === home(own), { timeout: 60_000 });
      await expect(enabled).toHaveCount(0);
    });
  });

  test("cos-23: “Use an agent you already have instead” saves an agent id with “Agent saved. Run setup to give it the recruitment tools.”; a malformed one reads “That does not look like an agent id…”", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    await visit(page, settingsUrl(org, "?tab=agent"));
    const setup = setupCard(page);
    await setup.getByText("Use an agent you already have instead", { exact: true }).click();
    const field = setup.getByRole("textbox", { name: "Agent id", exact: true });
    const save = setup.getByRole("button", { name: "Save", exact: true });
    await field.fill("not-an-agent");
    await save.click();
    await expect(
      toast(
        page,
        "That does not look like an agent id: the long id at the end of its Agentic OS address.",
      ),
    ).toBeVisible();
    expect((await settingsOf(crm)).agentId).toBe(agent);
    // The id already saved, saved again: the platform keeps the same agent.
    await field.fill(agent);
    await save.click();
    await expect(
      toast(page, "Agent saved. Run setup to give it the recruitment tools."),
    ).toBeVisible({
      timeout: 30_000,
    });
    expect((await settingsOf(crm)).agentId).toBe(agent);
  });

  test("cos-24: “What the agent can do” lists every tool with its first sentence and whether it reads or writes", async ({
    page,
  }) => {
    expect(RECRUIT_TOOLS.map((t) => t.name).sort()).toEqual([...READS, ...WRITES].sort());
    await visit(page, settingsUrl(org, "?tab=agent"));
    const rows = region(page, "What the agent can do")
      .getByRole("row")
      .filter({ has: page.getByRole("cell") });
    await expect(rows).toHaveCount(28, { timeout: 30_000 });
    await expect(rows.locator("td:nth-child(1)")).toHaveText(RECRUIT_TOOLS.map((t) => t.name));
    await expect(rows.locator("td:nth-child(2)")).toHaveText(RECRUIT_TOOLS.map(firstSentence));
    await expect(rows.locator("td:nth-child(3)")).toHaveText(
      RECRUIT_TOOLS.map((t) => (t.annotations.readOnlyHint ? "Reads" : "Writes")),
    );
  });

  test("cos-25: on the community platform no Chief of Staff can be set up, and the tool endpoint refuses its calls", async ({
    page,
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await visit(visitor, settingsUrl(MAIN, "?tab=agent"));
    await expect(
      main(visitor).getByRole("tab", { name: "Chief of Staff", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      main(visitor)
        .getByRole("region", { name: "Meet your Chief of Staff" })
        .getByRole("button", { name: "Create Your Platform" }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      visitor.getByRole("button", { name: /^(Set up the Chief of Staff|Re-sync the agent)$/ }),
    ).toHaveCount(0);
    const community = endpointOf(page, MAIN);
    const refused = await community.send(`e2e-any-key-${run}`, community.message("tools/list"));
    expect(refused.status()).toBe(403);
    expect(await refused.json()).toEqual({ error: "The community platform has no agent tools." });
  });
});
