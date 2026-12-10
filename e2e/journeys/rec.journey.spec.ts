/**
 * Journey 14 — Recruit: tools and setup (US10): Recruit's tool endpoint called as the platform calls
 * it, with a key minted the way setup mints `recruit-student-tools` (the CRM User role only;
 * contracts/tool-endpoints.md), over pages and prospects seeded through the platform; and Recruit's
 * page as an admin in Admin mode, a member and the community visitor. The tests' keys are their own
 * and are revoked after each test. Records are `E2E`-named and swept after the run; what a tool
 * filed under another title is removed with its prospect; settings a test changes are put back.
 * What the throwaway platform can't produce (a slow or failed read, a platform without role-limited
 * keys, an endpoint it can't reach) is stood in for at the network boundary.
 */
import type { Locator, Page, Route } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  change,
  clearRecords,
  endpointOf,
  institutionOf,
  mailSent,
  platformOf,
  prospectOf,
  seeSettings,
  settingsOf,
  type Platform,
} from "../fixtures/agents";
import {
  APP_HOST,
  APP_URL,
  MAIN,
  home,
  landOnHome,
  stamp,
  visit,
  tabPanel,
} from "../fixtures/session";
import { publicUrl, recruitOf, STAFF_LOOKUPS } from "../fixtures/visitor";
import type {
  Activity,
  Deal,
  Paginated,
  Person,
  Pipeline,
  PipelineStage,
  WebForm,
} from "../../lib/crm/types";
import { FAILED, STUDENT_TOOLS } from "../../lib/mcp/student-tools";
import { applicationTitle } from "../../lib/recruit/admissions";
import {
  STUDENT_PROMPTS,
  STUDENT_SAFETY_PROMPT,
  STUDENT_SAFETY_RESPONSE,
  studentGreeting,
  studentPrompt,
} from "../../lib/recruit/agent-setup";
import { eventMessage } from "../../lib/recruit/follow-ups";
import { eventWhen, fromWebForm, type PageEvent } from "../../lib/recruit/landing-pages";
import { pageBranding } from "../../lib/recruit/public-page";
import type { PublicSettings } from "../../lib/security/policy";

const HTTPS = APP_URL.startsWith("https://");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const METADATA = /\/api\/core\/orgs\/[^/]+\/metadata\/(\?|$)/;
const PERMISSIONS = /\/api\/core\/rbac\/permissions\/check\//;
/** SDK defect, allowed until its fix: the Spend tab reads the tenant and agent caps, which the platform answers 404 when none is set. */
const SPEND_CAPS =
  /status of 404 .*\/ai-mentor\/orgs\/[^/]+\/(spend-caps\/tenant|agents\/[^/]+\/spend-cap)\/$/;
const POLICIES = /\/api\/core\/rbac\/policies\/\?/;
const MADE = /\/mentor-with-settings\//;
const AGENT_SETTINGS = /\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/mentors\/[^/]+\/settings\//;
const TABS = [
  "Sources",
  "Name and voice",
  "AI notice",
  "Guardrails",
  "Model",
  "Spend",
  "Website",
  "Handoffs",
  "Channels",
];
const TOOLS_ON = "Answers questions, signs visitors up and hands over to a counselor.";
const TOOLS_OFF =
  "Answers questions only. Signing up and handing over from chat need recruit’s tools at a public https address.";
const SETUP_BODY =
  "Recruit is the agent students and families talk to on your pages, at your chat page and on your own site, without signing in. It answers from the school’s documents, signs people up for events and hands them to a counselor.";
const COMMUNITY =
  "The community platform can’t host an agent the public talks to. Start a platform of your own to set up Recruit.";
// rec-21's words, as the scenario has them.
const NO_ROLES =
  "This platform does not limit API keys by role, so Recruit’s public tools cannot be set up safely. Turn on role-based access for the platform, then run setup again.";
const NO_TOOLS = "No tools: the platform can’t reach recruit’s tools over https.";
const NOT_OPEN = "That event is not open for sign-up. Call list_events for the current ones.";
const NO_EVENTS = "The events could not be read. Offer a counselor instead.";
const SITES_HINT =
  "One per line, like https://www.example.edu. The chat refuses to load in any other site.";
const SITES_INVALID =
  "Use full addresses that start with https://, with nothing after the site’s name.";
const REASON = "E2E: wants to talk about aid.";
const SUMMARY = "E2E: asked twice about aid for nursing.";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// The greeting setup gives a new Recruit, whatever the school was called then.
const GREETING = new RegExp(`^${esc(studentGreeting("NAME")).replace("NAME", ".+")}$`);
const main = (page: Page) => page.locator("#main-content");
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const saved = (page: Page) => toast(page, /^Saved$/);
const spinner = (page: Page) => main(page).locator('output[aria-label="Loading…"]');
const tabs = (page: Page) => main(page).getByRole("tablist").first();
const tab = (page: Page, name: string) => tabs(page).getByRole("tab", { name, exact: true });
const panel = (page: Page) => tabPanel(main(page));
const setupCard = (page: Page) => main(page).getByRole("region", { name: "Set up Recruit" });
const setupLog = (page: Page) => main(page).getByRole("list", { name: "Setup log" });
const region = (page: Page, name: string | RegExp) =>
  main(page).getByRole("region", { name, exact: typeof name === "string" });
const item = (list: Locator, text: string) => list.getByRole("listitem").filter({ hasText: text });
const recruitRow = (page: Page) =>
  page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Recruit", exact: true });
const adminSwitch = (page: Page) => page.getByRole("switch", { name: "Admin mode" });
const upgrade = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: /^(Choose|Change) Your Plan$/ }) });
const recruitUrl = (org: string) => `${APP_HOST}${home(org)}/recruit`;
const needsUrl = (org: string) => `${APP_HOST}${home(org)}/needs-you`;
const endpointUrl = (org: string) => `${APP_URL}/api/mcp/${encodeURIComponent(org)}/recruit`;
const serverIds = (servers: unknown) =>
  (Array.isArray(servers) ? servers : []).map((s: number | { id: number }) =>
    typeof s === "object" ? s.id : s,
  );

async function setAdminMode(page: Page, on: boolean) {
  await expect(adminSwitch(page)).toBeVisible({ timeout: 30_000 });
  if ((await adminSwitch(page).isChecked()) !== on) await adminSwitch(page).click();
  await expect(adminSwitch(page)).toHaveAttribute("aria-checked", String(on));
}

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

/** The signed-in user's id and how recruit names them ("<name> (me)"), on a page of the app. */
const whoAmI = (page: Page) =>
  page.evaluate(() => {
    const user = JSON.parse(localStorage.getItem("userData") ?? "{}") as Record<string, unknown>;
    return {
      id: Number(user.user_id),
      me: `${String(user.user_fullname || user.user_display_name || user.user_nicename || "")} (me)`,
    };
  });

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Rec ${what} ${run}-${++serial}`;
const mail = (what: string) => `e2e.rec.${what}.${run}-${++serial}@example.edu`;
const KEY = `e2e-rec-${run}`;
// What the platform passes a tool as the chat's id (lib/mcp/student-tools.ts CONVERSATION).
const CONVERSATION = `e2e-${run}-conversation`;

let crm: Crm;
let org: string;

test.beforeEach(async ({ page }) => {
  // Setup and the tools run every step against the platform.
  test.slow();
  org = await landOnHome(page);
  crm = await crmOf(page, org);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

/** The prospects with `email`, as the platform's form would reuse one. */
const byEmail = async (email: string) =>
  (
    await crm.call<Paginated<Person>>(
      "GET",
      `/persons/?primary_email=${encodeURIComponent(email)}&page_size=5`,
    )
  ).results;
const personOf = (id: string) => crm.call<Person>("GET", `/persons/${id}/`);
const activitiesOf = async (person: string, query = "") =>
  (
    await crm.call<Paginated<Activity>>(
      "GET",
      `/activities/?person=${person}&page_size=100${query}`,
    )
  ).results;
const dealsOf = async (person: string) =>
  (await crm.call<Paginated<Deal>>("GET", `/deals/?person=${person}&page_size=100`)).results;

/** A funnel of the run's own with `stages` in order. */
async function funnelOf(stages: string[]) {
  const code = `e2e-${run}-${++serial}`;
  const made = await crm.call<Pipeline>("POST", "/pipelines/", {
    name: `E2E Rec Funnel ${code}`,
    code,
  });
  const out: PipelineStage[] = [];
  for (const [i, stage] of stages.entries())
    out.push(
      await crm.call<PipelineStage>("POST", `/pipelines/${made.id}/stages/`, {
        name: stage,
        code: `e2e-${i}`,
        sort_order: i,
        probability: 10,
      }),
    );
  return { ...made, stages: out };
}

/** An event `days` from now, three hours long, in Chicago. */
function eventIn(days: number, more: Partial<PageEvent> = {}): PageEvent {
  const start = Date.now() + days * DAY;
  return {
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + 3 * HOUR).toISOString(),
    timeZone: "America/Chicago",
    place: "E2E Health Sciences, room 101",
    ...more,
  };
}

/** A page's event as the platform stores it. */
const storedEvent = async (slug: string) =>
  fromWebForm(await crm.call<WebForm>("GET", `/web-forms/${slug}/`)).event!;

/** Signs `email` up through the page's own form, as a visitor's browser posts it. */
async function signUpByForm(page: Page, slug: string, email: string, last: string) {
  await page.goto(publicUrl(org, slug));
  const form = page.getByRole("form");
  await form.getByLabel("First name").fill("E2E");
  await form.getByLabel("Last name").fill(last);
  await form.getByLabel("Email").fill(email);
  await form.getByRole("button", { name: "Request information" }).click();
  await expect(page.getByText("Thanks — we have your request")).toBeVisible({ timeout: 30_000 });
}

/** The prospect with `email` and their one application. */
async function filed(email: string) {
  const found = await byEmail(email);
  expect(found, email).toHaveLength(1);
  const deals = await dealsOf(found[0].id);
  expect(deals, email).toHaveLength(1);
  return { person: await personOf(found[0].id), deal: deals[0] };
}

test.describe("Journey 14: Recruit's tool endpoint", () => {
  let platform: Platform;
  let tools: ReturnType<typeof endpointOf>;
  let key: string;

  test.beforeEach(async ({ page }) => {
    platform = await platformOf(page, org);
    tools = endpointOf(page, org, "recruit");
    // Recruit's key holds the CRM User role only (contracts/tool-endpoints.md).
    key = (await platform.mintKey(KEY, { ownerFallback: false })).key;
  });

  test.afterEach(async () => {
    await platform.dropKey(KEY);
  });

  /** A key limited to the platform's `policy`, minted as setup mints one; `dropKey` revokes it. */
  async function keyWith(policy: string, named: string): Promise<string> {
    await platform.dropKey(named);
    type Policy = { id: number; name: string };
    const listed = await platform.call<{ results?: Policy[] } | Policy[]>(
      "GET",
      `/api/core/rbac/policies/?name=${encodeURIComponent(policy)}&include_users=false&include_groups=false`,
    );
    // `?name=` matches substrings.
    const found = (Array.isArray(listed) ? listed : (listed.results ?? [])).find(
      (p) => p.name === policy,
    );
    if (!found) throw new Error(`The platform has no ${policy} policy`);
    const made = await platform.call<{ key?: string }>("POST", "/api/core/platform/api-tokens/", {
      name: named,
      platform_key: org,
      mode: "token_policies",
      policies_to_add: [found.id],
    });
    if (!made?.key) throw new Error(`The platform returned no key for ${named}`);
    return made.key;
  }

  /** What one email has on file: prospects, and the first one's applications, visits and drafts. */
  async function countsOf(email: string) {
    const people = await byEmail(email);
    const id = people[0]?.id;
    if (!id) return { people: 0, deals: 0, visits: 0, drafts: 0 };
    return {
      people: people.length,
      deals: (await dealsOf(id)).length,
      visits: (await activitiesOf(id, "&metadata__has_key=booking")).length,
      drafts: (await activitiesOf(id, "&metadata__has_key=follow_up")).length,
    };
  }

  test("rec-01: list_events lists up to 20 open, published events, soonest first, each with its date and time in its own zone, its place, its sign-up deadline and its program", async () => {
    type Listed = {
      event: string;
      title: string;
      when: string;
      time_zone: string;
      place: string | null;
      sign_up_by: string | null;
      program: string | null;
    };
    const later = await crm.page(name("Later visit"), {
      event: eventIn(40, { signUpBy: new Date(Date.now() + 35 * DAY).toISOString() }),
      program: "E2E Nursing",
    });
    const sooner = await crm.page(name("Sooner visit"), {
      event: eventIn(20, { timeZone: "Asia/Tokyo", place: undefined }),
    });
    const draft = await crm.page(name("Draft visit"), { published: false, event: eventIn(10) });
    const closed = await crm.page(name("Closed visit"), {
      event: eventIn(10, { signUpBy: new Date(Date.now() - DAY).toISOString() }),
    });
    const plain = await crm.page(name("Plain page"));

    const answer = await tools.call<{ events: Listed[] }>(key, "list_events");
    expect(answer.isError, answer.text).toBe(false);
    const { events } = answer.data;
    expect(events.length).toBeLessThanOrEqual(20);
    const slugs = events.map((e) => e.event);
    for (const shut of [draft, closed, plain]) expect(slugs).not.toContain(shut.slug);
    expect(slugs).toEqual(expect.arrayContaining([sooner.slug, later.slug]));
    expect(slugs.indexOf(sooner.slug)).toBeLessThan(slugs.indexOf(later.slug));
    const stored = await storedEvent(later.slug);
    expect(events.find((e) => e.event === later.slug)).toEqual({
      event: later.slug,
      title: later.name,
      when: eventWhen(stored),
      time_zone: "America/Chicago",
      place: "E2E Health Sciences, room 101",
      sign_up_by: stored.signUpBy,
      program: "E2E Nursing",
    });
    expect(events.find((e) => e.event === sooner.slug)).toMatchObject({
      when: eventWhen(await storedEvent(sooner.slug)),
      time_zone: "Asia/Tokyo",
      place: null,
      sign_up_by: null,
      program: null,
    });
  });

  test("rec-02: when the events can't be read, Recruit is told to offer a counselor instead", async () => {
    // A key that may list people but not pages: the platform refuses the events read.
    const named = `${KEY}-inviter`;
    const narrow = await keyWith("CRM Inviter", named);
    try {
      const answer = await tools.call(narrow, "list_events");
      expect(answer.isError).toBe(true);
      expect(answer.text).toBe(NO_EVENTS);
    } finally {
      await platform.dropKey(named);
    }
  });

  test.describe("beside the event page's form", () => {
    // The form opens in the admin's browser: the SDK's staff lookups in its chat, until its fix (see STAFF_LOOKUPS).
    test.use({ allowedConsoleErrors: allowConsole(...STAFF_LOOKUPS) });

    test("rec-03: book_visit files a visitor as the event page's form would — prospect reused by email or made, application in the page's funnel and stage, its tags on both, its stage and counselor — logs the visit, sets email consent and drafts a confirmation; nothing is emailed", async ({
      page,
    }) => {
      const funnel = await funnelOf(["E2E Inquiry", "E2E Visit booked"]);
      const tag = `E2E Rec Visitors ${run}`;
      const it = await crm.page(name("Open house"), {
        event: eventIn(30),
        program: "E2E Nursing",
        createApplication: true,
        pipelineCode: funnel.code,
        stageCode: funnel.stages[1].code,
        tags: [tag],
        lifecycleStage: "qualified",
        ownerId: crm.userId,
      });
      const event = await storedEvent(it.slug);
      const people: string[] = [];
      try {
        const byForm = mail("form");
        await signUpByForm(page, it.slug, byForm, `Rec Form ${run}`);
        const viaForm = await filed(byForm);
        people.push(viaForm.person.id);

        const byChat = mail("chat");
        const answer = await tools.call(key, "book_visit", {
          event: it.slug,
          first_name: "E2E",
          last_name: `Rec Chat ${run}`,
          email: byChat,
          conversation: CONVERSATION,
        });
        expect(answer.isError, answer.text).toBe(false);
        expect(answer.data).toEqual({ booked: true, event: it.name, when: eventWhen(event) });
        const viaChat = await filed(byChat);
        people.push(viaChat.person.id);

        // Filed as the form files: the page's stage and counselor, its funnel and stage, its tags on both.
        const routing =
          (await crm.call<WebForm>("GET", `/web-forms/${it.slug}/`)).routing.deal_metadata ?? {};
        const filedAs = ({ person, deal }: Awaited<ReturnType<typeof filed>>) => ({
          stage: person.lifecycle_stage,
          counselor: person.owner,
          tags: person.tags.map((t) => t.name).sort(),
          funnel: deal.pipeline,
          funnelStage: deal.stage,
          applicationCounselor: deal.owner,
          applicationTags: deal.tags.map((t) => t.name).sort(),
          title: deal.title === applicationTitle(person.name, "E2E Nursing"),
        });
        expect(filedAs(viaChat)).toEqual(filedAs(viaForm));
        expect(filedAs(viaForm)).toMatchObject({
          stage: "qualified",
          counselor: crm.userId,
          tags: [tag],
          funnel: funnel.id,
          funnelStage: funnel.stages[1].id,
          applicationTags: [tag],
          title: true,
        });
        for (const { deal } of [viaForm, viaChat]) expect(deal.metadata).toMatchObject(routing);

        expect(viaChat.person.metadata).toMatchObject({
          email_consent: true,
          email_consent_by: "chat",
        });
        const visits = await activitiesOf(viaChat.person.id, "&metadata__has_key=booking");
        expect(visits).toHaveLength(1);
        expect(visits[0]).toMatchObject({
          title: it.name,
          location: "E2E Health Sciences, room 101",
          comment: "Signed up in chat with Recruit (AI).",
          deal: viaChat.deal.id,
          metadata: { booking: { event: it.slug, conversation: CONVERSATION } },
        });
        expect(Date.parse(String(visits[0].schedule_from))).toBe(Date.parse(event.startsAt));
        const drafts = await activitiesOf(viaChat.person.id, "&metadata__has_key=follow_up");
        const standard = eventMessage("confirmation", viaChat.person, { title: it.name, event });
        expect(drafts).toHaveLength(1);
        expect(drafts[0]).toMatchObject({
          type: "email",
          title: standard.subject,
          comment: standard.body,
          is_done: false,
          metadata: {
            follow_up: {
              channel: "email",
              kind: "confirmation",
              by: "Recruit (AI)",
              event: it.slug,
            },
          },
        });
        expect(mailSent().filter((m) => m.to === byChat)).toEqual([]);

        // Someone on file with that email is reused, never made twice.
        const known = mail("known");
        const onFile = await prospectOf(crm, name("Known"), { email: known });
        people.push(onFile.id);
        const again = await tools.call(key, "book_visit", {
          event: it.slug,
          first_name: "E2E",
          last_name: `Rec Someone Else ${run}`,
          email: known,
        });
        expect(again.isError, again.text).toBe(false);
        const reused = await filed(known);
        expect(reused.person).toMatchObject({ id: onFile.id, name: onFile.name });
        expect(reused.person.metadata).toMatchObject({ email_consent: true });
      } finally {
        await clearRecords(crm, people);
      }
    });

    test("rec-04: an event that is closed, unpublished or not an event is refused as not open, with list_events to call, and nothing is filed", async () => {
      const closed = await crm.page(name("Closed"), {
        event: eventIn(10, { signUpBy: new Date(Date.now() - HOUR).toISOString() }),
      });
      const draft = await crm.page(name("Unpublished"), { published: false, event: eventIn(10) });
      const plain = await crm.page(name("Not an event"));
      const email = mail("closed");
      for (const slug of [closed.slug, draft.slug, plain.slug, `e2e-rec-none-${run}`]) {
        const answer = await tools.call(key, "book_visit", {
          event: slug,
          first_name: "E2E",
          last_name: `Rec Closed ${run}`,
          email,
        });
        expect(answer.isError, slug).toBe(true);
        expect(answer.text, slug).toBe(NOT_OPEN);
      }
      expect(await byEmail(email)).toEqual([]);
    });

    test("rec-05: the same email signing up for the same event again, in chat or after the page's form, gets the same “booked” answer and nothing is filed twice", async ({
      page,
    }) => {
      const funnel = await funnelOf(["E2E Inquiry"]);
      const it = await crm.page(name("Twice"), {
        event: eventIn(25),
        createApplication: true,
        pipelineCode: funnel.code,
      });
      const booked = { booked: true, event: it.name, when: eventWhen(await storedEvent(it.slug)) };
      const book = (email: string) =>
        tools.call(key, "book_visit", {
          event: it.slug,
          first_name: "E2E",
          last_name: `Rec Twice ${run}`,
          email,
        });
      const people: (string | undefined)[] = [];
      try {
        const email = mail("twice");
        expect((await book(email)).data).toEqual(booked);
        const once = await countsOf(email);
        expect(once).toEqual({ people: 1, deals: 1, visits: 1, drafts: 1 });
        people.push((await byEmail(email))[0]?.id);
        expect((await book(email)).data).toEqual(booked);
        expect(await countsOf(email)).toEqual(once);

        const formed = mail("formed");
        await signUpByForm(page, it.slug, formed, `Rec Formed ${run}`);
        people.push((await byEmail(formed))[0]?.id);
        const before = await countsOf(formed);
        expect((await book(formed)).data).toEqual(booked);
        expect(await countsOf(formed)).toEqual(before);
      } finally {
        await clearRecords(crm, people);
      }
    });
  });

  test("rec-06: save_inquiry notes “Inquiry in chat” on the record with that email, found or new, owned by the program's counselor, and email consent is Yes", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await landOnHome(member);
    const { id: counselor } = await whoAmI(member);
    const program = `E2E Biology ${run}`;
    const summary = "E2E: asked about the biology labs and the deadline.";
    const people: string[] = [];
    await crm.settings({ counselors: { [program.toLowerCase()]: counselor } });
    try {
      const fresh = mail("inquiry");
      const answer = await tools.call(key, "save_inquiry", {
        first_name: "E2E",
        last_name: `Rec Inquiry ${run}`,
        email: fresh,
        program,
        summary,
        conversation: CONVERSATION,
      });
      expect(answer.isError, answer.text).toBe(false);
      expect(answer.data).toEqual({ saved: true });
      const [made] = await byEmail(fresh);
      people.push(made.id);

      const known = mail("on-file");
      const onFile = await prospectOf(crm, name("On file"), { email: known });
      people.push(onFile.id);
      const found = await tools.call(key, "save_inquiry", { email: known, program, summary });
      expect(found.isError, found.text).toBe(false);
      expect((await byEmail(known)).map((p) => p.id)).toEqual([onFile.id]);

      for (const person of [made, onFile]) {
        expect((await personOf(person.id)).metadata).toMatchObject({
          email_consent: true,
          email_consent_by: "chat",
        });
        const notes = await activitiesOf(person.id, "&metadata__has_key=inquiry");
        expect(notes).toHaveLength(1);
        expect(notes[0]).toMatchObject({
          title: "Inquiry in chat",
          comment: `${summary}\n\nSaid in chat with Recruit (AI).`,
          owner: counselor,
          is_done: true,
        });
      }
    } finally {
      await crm.settings({ counselors: { [program.toLowerCase()]: null } });
      await clearRecords(crm, people);
    }
  });

  test("rec-07: a visitor who asks not to be contacted is opted out at once, texts too, with “Asked not to be contacted”; a student found on a social channel has the CRM app's copy marked Do not contact", async () => {
    const email = mail("stop");
    const person = await prospectOf(crm, name("Stop"), {
      email,
      consent: true,
      phone: "+16175550111",
      texts: true,
    });
    const handle = `e2e_stop_${run}`;
    const foundEmail = mail("found-stop");
    const found = await prospectOf(crm, name("Found stop"), {
      email: foundEmail,
      found: {
        platform: "instagram",
        handle,
        source: "Instagram #nursing",
        said: "E2E: planning to study nursing.",
      },
    });
    // The CRM app's own copy of the student, as keeping them made it (lib/recruit/crm-app.ts).
    const copy = await crm.call<Person>(
      "POST",
      "/persons/",
      {
        name: name("Copy"),
        unique_id: `instagram:${handle}`,
        lifecycle_stage: "lead",
        metadata: { found: found.metadata?.found },
      },
      null,
    );
    try {
      const answer = await tools.call(key, "save_inquiry", {
        email,
        summary: "E2E: asked us to stop writing.",
        email_ok: false,
      });
      expect(answer.isError, answer.text).toBe(false);
      expect(answer.data).toEqual({ saved: true, contact_stopped: true });
      const after = await personOf(person.id);
      expect(after.metadata).toMatchObject({ opted_out: true, sms_consent: false });
      expect(Date.parse(String(after.metadata?.opted_out_at))).toBeGreaterThan(
        Date.now() - 10 * 60_000,
      );
      const notes = await activitiesOf(person.id, "&metadata__has_key=inquiry");
      expect(notes.map((n) => n.title)).toEqual(["Asked not to be contacted"]);

      const stopped = await tools.call(key, "save_inquiry", {
        email: foundEmail,
        summary: "E2E: no more messages, please.",
        email_ok: false,
      });
      expect(stopped.isError, stopped.text).toBe(false);
      const marked = await crm.call<Person>("GET", `/persons/${copy.id}/`, undefined, null);
      expect(marked.tags.map((t) => t.name)).toContain("Do not contact");
    } finally {
      await crm.call("DELETE", `/persons/${copy.id}/`, undefined, null);
      await clearRecords(crm, [person.id, found.id]);
    }
  });

  test("rec-08: request_counselor puts “Talk to <name>” under Needs you, linked to the conversation, for the program's counselor, else the person's counselor, else the platform's handoff person", async ({
    page,
    pageAs,
  }) => {
    const member = await pageAs("member");
    await landOnHome(member);
    const { id: counselor } = await whoAmI(member);
    const program = `E2E Chemistry ${run}`;
    const people: string[] = [];
    const restore = await change(crm, { handoffCounselorId: null });
    const handOver = async (email: string, args: Record<string, unknown> = {}) => {
      const answer = await tools.call(key, "request_counselor", {
        email,
        reason: REASON,
        summary: SUMMARY,
        ...args,
      });
      expect(answer.isError, answer.text).toBe(false);
      expect(answer.data).toEqual({ handed_off: true });
      const [person] = await byEmail(email);
      people.push(person.id);
      const [handoff] = await activitiesOf(person.id, "&metadata__has_key=handoff");
      return { person, handoff };
    };
    try {
      await crm.settings({ counselors: { [program.toLowerCase()]: counselor } });
      const byProgram = await handOver(mail("program"), {
        first_name: "E2E",
        last_name: `Rec Program ${run}`,
        program,
        conversation: CONVERSATION,
      });
      expect(byProgram.handoff).toMatchObject({
        title: `Talk to ${byProgram.person.name}`,
        comment: `${REASON}\n\n${SUMMARY}\n\nHanded over by Recruit (AI).`,
        owner: counselor,
        is_done: false,
        metadata: { handoff: { reason: REASON, conversation: CONVERSATION } },
      });

      const theirs = mail("theirs");
      const onFile = await prospectOf(crm, name("Theirs"), { email: theirs, owner: crm.userId });
      expect((await handOver(theirs)).handoff.owner).toBe(crm.userId);

      await crm.settings({ handoffCounselorId: counselor });
      const fallback = await handOver(mail("default"), {
        first_name: "E2E",
        last_name: `Rec Default ${run}`,
      });
      expect(fallback.handoff.owner).toBe(counselor);
      expect(people).toContain(onFile.id);

      await visit(page, needsUrl(org));
      const row = item(region(page, /^Handed to a person · /), `Talk to ${byProgram.person.name}`);
      await expect(row).toContainText("Handed over by Recruit (AI).", { timeout: 30_000 });
      await expect(row.locator("a", { hasText: "Open conversation" })).toHaveAttribute(
        "href",
        `${home(org)}/conversations/${CONVERSATION}`,
      );
    } finally {
      await crm.settings({ counselors: { [program.toLowerCase()]: null } });
      await restore();
      await clearRecords(crm, people);
    }
  });

  test("rec-09: a person with an open handoff gets no second one", async () => {
    const email = mail("again");
    const ask = () =>
      tools.call(key, "request_counselor", {
        first_name: "E2E",
        last_name: `Rec Again ${run}`,
        email,
        reason: REASON,
        summary: SUMMARY,
      });
    let person: Person | undefined;
    try {
      expect((await ask()).data).toEqual({ handed_off: true });
      expect((await ask()).data).toEqual({ handed_off: true });
      [person] = await byEmail(email);
      expect(
        await activitiesOf(person.id, "&metadata__has_key=handoff&is_done=false"),
      ).toHaveLength(1);
    } finally {
      await clearRecords(crm, [person?.id]);
    }
  });

  test("rec-10: for a prospect on file the chat changes no detail — it links the conversation and adds notes — and the one change it makes is less contact", async () => {
    const email = mail("kept");
    const person = await prospectOf(crm, name("Kept"), {
      email,
      consent: false,
      phone: "+16175550142",
      texts: false,
      program: "E2E History",
      owner: crm.userId,
    });
    const before = await personOf(person.id);
    const visitor = {
      first_name: "Mallory",
      last_name: "Changed",
      email,
      phone: "+16175550199",
      program: "E2E Chemistry",
      conversation: CONVERSATION,
    };
    const details = (p: Person) => ({
      name: p.name,
      primary_email: p.primary_email,
      contact_numbers: p.contact_numbers,
      job_title: p.job_title,
      owner: p.owner,
      lifecycle_stage: p.lifecycle_stage,
      organization: p.organization,
      email_consent: p.metadata?.email_consent,
      sms_consent: p.metadata?.sms_consent,
    });
    try {
      for (const [tool, args] of [
        ["save_inquiry", { ...visitor, summary: SUMMARY, text_ok: true }],
        ["request_counselor", { ...visitor, reason: REASON, summary: SUMMARY }],
      ] as const) {
        const answer = await tools.call(key, tool, args);
        expect(answer.isError, `${tool}: ${answer.text}`).toBe(false);
      }
      const after = await personOf(person.id);
      expect(details(after)).toEqual(details(before));
      expect(after.metadata?.conversations).toEqual([CONVERSATION]);
      expect((await activitiesOf(person.id)).map((a) => a.title).sort()).toEqual(
        ["Inquiry in chat", `Talk to ${before.name}`].sort(),
      );

      const stop = await tools.call(key, "save_inquiry", {
        email,
        summary: "E2E: no more, thanks.",
        email_ok: false,
      });
      expect(stop.isError, stop.text).toBe(false);
      const stopped = await personOf(person.id);
      expect(stopped.metadata).toMatchObject({ opted_out: true, sms_consent: false });
      expect({ ...details(stopped), sms_consent: false }).toEqual({
        ...details(before),
        sms_consent: false,
      });
    } finally {
      await clearRecords(crm, [person.id]);
    }
  });

  test("rec-11: no tool returns a person's data, so Recruit can't show a record, a status or a decision", async () => {
    const listed = await tools.list(key);
    expect(listed.map((t) => t.name).sort()).toEqual(
      ["book_visit", "list_events", "request_counselor", "save_inquiry"].sort(),
    );
    expect(listed.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name)).toEqual([
      "list_events",
    ]);
    const open = await crm.page(name("Visit"), { event: eventIn(15) });
    const email = mail("private");
    const person = await prospectOf(crm, name("Private"), {
      email,
      phone: "+16175550123",
      program: "E2E Law",
      owner: crm.userId,
    });
    try {
      const answers = {
        list_events: await tools.call(key, "list_events"),
        save_inquiry: await tools.call(key, "save_inquiry", {
          email,
          summary: "E2E: asked to see their application status.",
        }),
        request_counselor: await tools.call(key, "request_counselor", {
          email,
          reason: "E2E: wants their decision.",
          summary: SUMMARY,
        }),
        book_visit: await tools.call(key, "book_visit", {
          event: open.slug,
          first_name: "E2E",
          last_name: `Rec Private ${run}`,
          email,
        }),
      };
      const shapes = {
        list_events: ["events"],
        save_inquiry: ["saved"],
        request_counselor: ["handed_off"],
        book_visit: ["booked", "event", "when"],
      };
      for (const [tool, answer] of Object.entries(answers)) {
        expect(answer.isError, `${tool}: ${answer.text}`).toBe(false);
        expect(Object.keys(answer.data).sort(), tool).toEqual(
          shapes[tool as keyof typeof shapes].sort(),
        );
        for (const own of [person.id, person.name, "+16175550123", "E2E Law"])
          expect(answer.text, tool).not.toContain(own);
      }
    } finally {
      await clearRecords(crm, [person.id]);
    }
  });

  test("rec-13: a platform failure during a write tells Recruit it did not go through and to offer a counselor, and no platform words reach the visitor", async () => {
    // A key that reads but can't write: every write the platform refuses.
    const named = `${KEY}-viewer`;
    const readOnly = await keyWith("CRM Viewer", named);
    const open = await crm.page(name("Visit"), { event: eventIn(15) });
    const email = mail("failed");
    try {
      for (const [tool, args] of [
        ["save_inquiry", { email, summary: SUMMARY }],
        ["request_counselor", { email, reason: REASON, summary: SUMMARY }],
        [
          "book_visit",
          { event: open.slug, first_name: "E2E", last_name: `Rec Failed ${run}`, email },
        ],
      ] as const) {
        const answer = await tools.call(readOnly, tool, args);
        expect(answer.isError, tool).toBe(true);
        expect(answer.text, tool).toBe(FAILED);
        expect(answer.text, tool).not.toMatch(/Platform request failed|\b40[13]\b|permission/i);
      }
      expect(await byEmail(email)).toEqual([]);
    } finally {
      await platform.dropKey(named);
    }
  });

  test("rec-14: malformed details — a name with < > @ / :, a bad email or phone, text too long — are refused with “Invalid arguments: …” and nothing is filed", async () => {
    const open = await crm.page(name("Visit"), { event: eventIn(15) });
    const email = mail("malformed");
    const refusals: [string, Record<string, unknown>, string][] = [
      ...["<", ">", "@", "/", ":"].map((c): [string, Record<string, unknown>, string] => [
        "save_inquiry",
        { first_name: `E2E ${c} Rec`, email, summary: SUMMARY },
        `"first_name" is not in the expected format`,
      ]),
      [
        "request_counselor",
        { last_name: "https://e2e.example", email, reason: REASON, summary: SUMMARY },
        `"last_name" is not in the expected format`,
      ],
      [
        "save_inquiry",
        { email: "not-an-email", summary: SUMMARY },
        `"email" is not in the expected format`,
      ],
      [
        "book_visit",
        { event: open.slug, first_name: "E2E", last_name: "Rec", email, phone: "call me maybe" },
        `"phone" is not in the expected format`,
      ],
      [
        "book_visit",
        { event: open.slug, first_name: "E2E", last_name: "x".repeat(81), email },
        `"last_name" is at most 80 characters`,
      ],
      [
        "save_inquiry",
        { email, summary: "x".repeat(1001) },
        `"summary" is at most 1000 characters`,
      ],
      [
        "request_counselor",
        { email, reason: "x".repeat(201), summary: SUMMARY },
        `"reason" is at most 200 characters`,
      ],
    ];
    for (const [tool, args, problem] of refusals) {
      const answer = await tools.call(key, tool, args);
      expect(answer.isError, `${tool} ${JSON.stringify(args).slice(0, 80)}`).toBe(true);
      expect(answer.text).toBe(`Invalid arguments: ${problem}`);
    }
    expect(await byEmail(email)).toEqual([]);
  });

  test("rec-15: a caller without a working platform key gets 401 and nothing runs", async () => {
    const email = mail("no-key");
    const save = (bearer: string | null) =>
      tools.send(
        bearer,
        tools.message("tools/call", {
          name: "save_inquiry",
          arguments: { email, summary: "E2E: should never land." },
        }),
      );
    expect((await tools.send(null, tools.message("tools/list"))).status()).toBe(401);
    expect((await save(null)).status()).toBe(401);
    expect((await save(`e2e-not-a-key-${run}`)).status()).toBe(401);
    // A key the platform revoked.
    const gone = `${KEY}-gone`;
    const revoked = (await platform.mintKey(gone, { ownerFallback: false })).key;
    await platform.dropKey(gone);
    const refused = await save(revoked);
    expect(refused.status()).toBe(401);
    expect(refused.headers()["www-authenticate"]).toBe("Bearer");
    expect(await byEmail(email)).toEqual([]);
  });
});

test.describe("Journey 14: Recruit's page — setup", () => {
  test("rec-17: for an admin in Admin mode the sidebar shows Recruit and its page opens; for a member, or out of Admin mode, the row is gone and the address opens Home", async ({
    page,
    pageAs,
  }) => {
    await visit(page, `${APP_HOST}${home(org)}`);
    await recruitRow(page).click();
    await page.waitForURL((url) => url.pathname === `${home(org)}/recruit`, { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Recruit" })).toBeVisible();
    await setAdminMode(page, false);
    await page.waitForURL((url) => url.pathname === home(org), { timeout: 30_000 });
    await expect(recruitRow(page)).toHaveCount(0);
    await page.goto(recruitUrl(org));
    await page.waitForURL((url) => url.pathname === home(org), { timeout: 60_000 });

    const member = await pageAs("member");
    const own = await landOnHome(member);
    await expect(member.getByRole("navigation", { name: "Main navigation" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(recruitRow(member)).toHaveCount(0);
    await member.goto(recruitUrl(own));
    await member.waitForURL((url) => url.pathname === home(own), { timeout: 60_000 });
  });

  test("rec-38: on the community platform Recruit's page explains that it can't host an agent the public talks to, and setting it up opens the upgrade path", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    const asked: string[] = [];
    visitor.on("request", (r) => {
      if (/\/api\/(ai-mentor|core\/platform\/api-tokens)\//.test(r.url())) asked.push(r.url());
    });
    await visit(visitor, recruitUrl(MAIN));
    const card = setupCard(visitor);
    await expect(card.getByText(COMMUNITY, { exact: true })).toBeVisible({ timeout: 30_000 });
    await card.getByRole("button", { name: "Set up Recruit", exact: true }).click();
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    expect(asked).toEqual([]);
  });

  test("rec-18: while the page loads the SDK spinner shows alone", async ({ page }) => {
    const release = await hold(page, METADATA);
    await page.goto(recruitUrl(org));
    await expect(spinner(page)).toBeVisible({ timeout: 60_000 });
    await expect(main(page).getByRole("tablist")).toHaveCount(0);
    await expect(setupCard(page)).toHaveCount(0);
    release();
    await expect(main(page).getByRole("tablist").or(setupCard(page)).first()).toBeVisible({
      timeout: 60_000,
    });
    await expect(spinner(page)).toHaveCount(0);
  });

  test("rec-19: until Recruit is set up, “Set up Recruit” explains it and asks the “Name of the school”, filled from Branding", async ({
    page,
  }) => {
    const branded = `E2E Institution ${run}`;
    const without = (recruit: Record<string, unknown>) => {
      for (const key of ["studentAgentId", "studentMcpServerId", "studentSetupCompletedAt"])
        delete recruit[key];
    };
    await seeSettings(page, (recruit) => {
      without(recruit);
      recruit.institutionName = branded;
    });
    await visit(page, recruitUrl(org));
    const card = setupCard(page);
    await expect(card.getByText(SETUP_BODY, { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(card.getByLabel("Name of the school")).toHaveValue(branded);
    await expect(card.getByRole("button", { name: "Set up Recruit", exact: true })).toBeEnabled();

    // With no name in Branding, the platform's.
    const settings = (await crm.publicSettings()) as PublicSettings;
    const platformName = pageBranding({ ...settings, metadata: {} }, org).name;
    await page.unrouteAll({ behavior: "wait" });
    await seeSettings(page, (recruit) => {
      without(recruit);
      delete recruit.institutionName;
    });
    await page.reload();
    await expect(setupCard(page).getByLabel("Name of the school")).toHaveValue(platformName, {
      timeout: 30_000,
    });
  });

  test("rec-20: Set up Recruit reads “Setting up…”, mints recruit-student-tools with the CRM User role, makes and configures the agent, registers its endpoint and connection, adds its prompts and saves its ids: “Recruit is set up”, the tabs, and every step in the log", async ({
    page,
  }) => {
    const platform = await platformOf(page, org);
    const before = await settingsOf(crm);
    // A platform with none: the agent this run makes stays the platform's Recruit, so it keeps
    // the school's own name for its greeting.
    await crm.settings({
      studentAgentId: null,
      studentMcpServerId: null,
      studentSetupCompletedAt: null,
    });
    try {
      // The agent waits to be made until "Setting up…" is seen.
      const release = await hold(page, MADE);
      await visit(page, recruitUrl(org));
      const card = setupCard(page);
      const institution = await card.getByLabel("Name of the school").inputValue();
      await card.getByRole("button", { name: "Set up Recruit", exact: true }).click();
      await expect(card.getByRole("button", { name: "Setting up…" })).toBeDisabled({
        timeout: 30_000,
      });
      release();
      await expect(toast(page, "Recruit is set up")).toBeVisible({ timeout: 180_000 });

      const after = await settingsOf(crm);
      const agent = after.studentAgentId!;
      expect(agent).toBeTruthy();
      expect(agent).not.toBe(before.studentAgentId);
      expect(after.studentSetupCompletedAt).toBeTruthy();
      expect(after.institutionName).toBe(institution);
      await expect(tabs(page).getByRole("tab")).toHaveText(TABS, { timeout: 30_000 });
      const log = setupLog(page);
      await expect(log.getByRole("listitem").first()).toHaveText(`Made the agent ${agent}.`);
      await expect(log).toContainText("Gave it recruit’s prompt and settings.");
      await expect(log).toContainText("Added the suggested prompts.");
      await expect(log.getByRole("listitem").last()).toHaveText(
        "Saved the setup for every member.",
      );
      expect(await platform.agent(agent)).toBeTruthy();
      expect(await platform.prompts(agent)).toEqual(expect.arrayContaining(STUDENT_PROMPTS));
      if (HTTPS) {
        expect(after.studentMcpServerId).toBeTruthy();
        const server = (await platform.servers()).find((s) => s.id === after.studentMcpServerId);
        expect(server?.url).toBe(endpointUrl(org));
        expect(await platform.keyNames()).toContain("recruit-student-tools");
        await expect(log).toContainText("Made the tools’ key with the CRM User role.");
        await expect(log).toContainText("Put the key in the platform’s connection.");
        await expect(log).toContainText("Wired the tools to the agent.");
      } else await expect(log).toContainText(NO_TOOLS);
      // The key went to the platform's connection; recruit keeps no key or token.
      expect(Object.keys(after).filter((k) => /key|token|secret/i.test(k))).toEqual([]);
    } finally {
      await crm.settings({ institutionName: before.institutionName ?? null });
    }
  });

  test("rec-21: on a platform that doesn't limit keys by role, setup stops with its reason and leaves no agent behind", async ({
    page,
  }) => {
    expect(HTTPS, "setup mints the tools' key only at an https address (research R10)").toBe(true);
    const restore = await change(crm, {
      studentAgentId: null,
      studentMcpServerId: null,
      studentSetupCompletedAt: null,
    });
    try {
      // The platform as one without role-limited keys: no CRM User policy to limit a key to.
      await page.route(POLICIES, (route) =>
        route.fulfill({ json: { count: 0, next: null, previous: null, results: [] } }),
      );
      // The platform's own Recruit keeps its key: the revoke before minting is answered here.
      await page.route(/\/api\/core\/platform\/api-tokens\/recruit-student-tools/, (route) =>
        route.request().method() === "DELETE" ? route.fulfill({ status: 204 }) : route.continue(),
      );
      const made: string[] = [];
      page.on("request", (r) => {
        if (MADE.test(r.url())) made.push(r.url());
      });
      await visit(page, recruitUrl(org));
      await setupCard(page).getByRole("button", { name: "Set up Recruit", exact: true }).click();
      await expect(setupCard(page).getByRole("alert")).toContainText(NO_ROLES, {
        timeout: 60_000,
      });
      expect(made).toEqual([]);
      expect((await settingsOf(crm)).studentAgentId).toBeUndefined();
      await expect(toast(page, "Recruit is set up")).toHaveCount(0);
    } finally {
      await page.unrouteAll({ behavior: "wait" });
      await restore();
    }
  });

  test.describe("an endpoint the platform can't reach", () => {
    // Setup asks the endpoint as the page does; here the request is cut.
    test.use({ allowedConsoleErrors: [/\/api\/mcp\//] });

    /** A new Recruit set up while its endpoint can't be reached; answers what puts the platform's own back. */
    async function toolless(page: Page) {
      const institution = `E2E Institution ${run}`;
      const restore = await change(crm, {
        studentAgentId: null,
        studentMcpServerId: null,
        studentSetupCompletedAt: null,
        studentVoice: null,
        institutionName: null,
      });
      try {
        await page.route(new RegExp(`^${esc(APP_URL)}/api/mcp/`), (route) => route.abort());
        await visit(page, recruitUrl(org));
        await setupCard(page).getByLabel("Name of the school").fill(institution);
        await setupCard(page).getByRole("button", { name: "Set up Recruit", exact: true }).click();
        await expect(toast(page, "Recruit is set up")).toBeVisible({ timeout: 180_000 });
        const agentId = (await settingsOf(crm)).studentAgentId;
        if (!agentId) throw new Error("Setup saved no Recruit");
        return { agentId, institution, restore };
      } catch (e) {
        await restore();
        throw e;
      }
    }

    test("rec-23: when recruit's endpoint can't be reached over https Recruit is still made, answering from its sources, and the header reads “Answers questions only…”", async ({
      page,
    }) => {
      const platform = await platformOf(page, org);
      const made = await toolless(page);
      try {
        await expect(main(page).getByText(TOOLS_OFF, { exact: true })).toBeVisible();
        await expect(setupLog(page)).toContainText(NO_TOOLS);
        await expect(setupLog(page)).not.toContainText("Wired the tools to the agent.");
        await expect(tab(page, "Sources")).toHaveAttribute("aria-selected", "true");
        const agent = await platform.agent(made.agentId);
        expect(serverIds(agent.mcp_servers)).toEqual([]);
        expect(agent.tool_slugs ?? []).toEqual([]);
        expect((await settingsOf(crm)).studentMcpServerId).toBeUndefined();
      } finally {
        await made.restore();
      }
    });

    test("rec-16: with its tools not connected Recruit only answers: it points to the page's form and the admissions office and never claims a booking or a save", async ({
      page,
    }) => {
      const platform = await platformOf(page, org);
      const made = await toolless(page);
      try {
        const prompt = String((await platform.agent(made.agentId)).system_prompt ?? "");
        expect(prompt).toBe(studentPrompt(made.institution, "", null));
        expect(prompt).toContain(
          "Here you cannot sign anyone up, save their details or bring in a counselor yourself, so never say that you did",
        );
        expect(prompt).toContain("point the person to the form on the page they are on");
        expect(prompt).toContain("give the admissions office's contact");
        for (const tool of STUDENT_TOOLS) expect(prompt).not.toContain(tool.name);
      } finally {
        await made.restore();
      }
    });
  });

  test("rec-24: with its tools connected the header reads “Answers questions, signs visitors up and hands over to a counselor.”", async ({
    page,
  }) => {
    expect(HTTPS, "the platform connects Recruit's tools only at an https address").toBe(true);
    const platform = await platformOf(page, org);
    const agent = await recruitOf(page, crm, org);
    await visit(page, recruitUrl(org));
    if (!(await settingsOf(crm)).studentMcpServerId) {
      // A Recruit made where its endpoint couldn't be reached: running setup here connects it.
      await main(page).getByRole("button", { name: "Run setup again" }).click();
      await expect(toast(page, "Recruit re-synced")).toBeVisible({ timeout: 180_000 });
    }
    const server = (await settingsOf(crm)).studentMcpServerId;
    expect(serverIds((await platform.agent(agent)).mcp_servers)).toEqual([server]);
    await expect(main(page).getByText(TOOLS_ON, { exact: true })).toBeVisible({ timeout: 30_000 });
  });

  test("rec-25: once set up Recruit is open to anonymous visitors and hidden from Explore, with safety on, no virtual machine, memory or sub-agents, its guardrail, greeting and starters, and its own endpoint as its only tool", async ({
    page,
  }) => {
    const agentId = await recruitOf(page, crm, org);
    const platform = await platformOf(page, org);
    const agent = await platform.agent(agentId);
    expect(agent).toMatchObject({
      allow_anonymous: true,
      mentor_visibility: "viewable_by_anyone",
      show_explore_mentors: false,
      enable_safety_system: true,
      enable_virtual_machine: false,
      enable_memory_component: false,
      capability_subagents: false,
      safety_system_prompt: STUDENT_SAFETY_PROMPT,
      safety_response: STUDENT_SAFETY_RESPONSE,
      starter_prompts: "suggested_prompt",
    });
    expect(String(agent.proactive_response)).toMatch(GREETING);
    expect(await platform.prompts(agentId)).toEqual(expect.arrayContaining(STUDENT_PROMPTS));
    const server = (await settingsOf(crm)).studentMcpServerId;
    expect(serverIds(agent.mcp_servers)).toEqual(server ? [server] : []);
    expect(agent.tool_slugs ?? []).toEqual(server ? ["mcp"] : []);
  });

  test("rec-37: Run setup again, whose tip warns that it gives a new key and puts back recruit's prompt and tools, re-syncs Recruit", async ({
    page,
  }) => {
    const agentId = await recruitOf(page, crm, org);
    const platform = await platformOf(page, org);
    await platform.putAgent(agentId, { system_prompt: `E2E: an edited prompt ${run}` });
    await visit(page, recruitUrl(org));
    const again = main(page).getByRole("button", { name: "Run setup again" });
    await again.hover();
    await expect(
      page.getByText("Gives Recruit a new key and puts back recruit’s prompt and tools"),
    ).toBeVisible();
    await again.click();
    await expect(toast(page, "Recruit re-synced")).toBeVisible({ timeout: 180_000 });
    await expect(setupLog(page).getByRole("listitem").first()).toHaveText(
      `Agent ${agentId} is there: using it.`,
    );
    if (HTTPS)
      await expect(setupLog(page)).toContainText("Made the tools’ key with the CRM User role.");
    const prompt = String((await platform.agent(agentId)).system_prompt ?? "");
    expect(prompt).not.toContain("E2E: an edited prompt");
    expect(prompt).toMatch(/^You are the AI recruitment agent of /);
    expect((await settingsOf(crm)).studentAgentId).toBe(agentId);
  });
});

test.describe("Journey 14: Recruit's page — the tabs", () => {
  async function openTab(page: Page, name: string) {
    await recruitOf(page, crm, org);
    await visit(page, recruitUrl(org));
    await tab(page, name).click();
    await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
  }

  test("rec-26: Recruit's tabs are Sources, Name and voice, AI notice, Guardrails, Model, Spend, Website, Handoffs and Channels, and on a phone they scroll sideways", async ({
    page,
  }) => {
    await openTab(page, "Sources");
    await expect(tabs(page).getByRole("tab")).toHaveText(TABS);
    await page.setViewportSize({ width: 390, height: 844 });
    const strip = tabs(page).locator("xpath=..");
    expect(
      await strip.evaluate(
        (el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX === "auto",
      ),
    ).toBe(true);
    await tab(page, "Channels").click();
    await expect(tab(page, "Channels")).toHaveAttribute("aria-selected", "true");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
  });

  test("rec-27: Sources is the SDK's documents tab, taking files of 50 MB at most", async ({
    page,
  }) => {
    await openTab(page, "Sources");
    await expect(panel(page).getByRole("heading", { name: "Datasets", exact: true })).toBeVisible({
      timeout: 60_000,
    });
    await panel(page).getByRole("button", { name: "Add Resource" }).click();
    await page
      .getByRole("dialog", { name: "Add Resources" })
      .getByRole("button", { name: "TXT", exact: true })
      .click();
    const upload = page.getByRole("dialog").filter({ hasText: "Maximum file size: 50 MB" });
    await expect(upload).toBeVisible();
    await upload.locator('input[type="file"]').setInputFiles({
      name: `e2e-catalog-${run}.txt`,
      mimeType: "text/plain",
      buffer: Buffer.from(`E2E catalog ${run}: a placeholder document for recruit's journeys.`),
    });
    await upload.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(toast(page, "Document has been queued for training")).toBeVisible({
      timeout: 60_000,
    });
  });

  test.describe("a setup that fails", () => {
    test.use({ allowedConsoleErrors: [/\/api\/ai-mentor\//] });

    test("rec-28: saving “How should Recruit sound?” (1,500 characters at most) runs setup again with that voice and the school's name, and says “Saved” or what failed; the SDK's agent settings sit below", async ({
      page,
    }) => {
      const agentId = await recruitOf(page, crm, org);
      const platform = await platformOf(page, org);
      const before = await settingsOf(crm);
      const institution = before.institutionName ?? (await institutionOf(crm, org));
      const voice = `E2E: warm, brief and plain; mention the open house ${run}.`;
      await openTab(page, "Name and voice");
      const field = panel(page).getByLabel("How should Recruit sound?");
      const own = panel(page)
        .locator("section")
        .filter({ has: page.getByLabel("How should Recruit sound?") });
      const save = own.getByRole("button", { name: "Save", exact: true });
      await expect(field).toHaveAttribute("maxlength", "1500");
      await expect(
        own.getByText(
          "A few plain sentences: the tone, what to stress, what to avoid. Saving runs setup again with it.",
        ),
      ).toBeVisible();
      await expect(panel(page).getByRole("heading", { name: "Settings", exact: true })).toBeVisible(
        {
          timeout: 60_000,
        },
      );
      try {
        await field.fill(voice);
        await save.click();
        await expect(saved(page)).toBeVisible({ timeout: 180_000 });
        expect((await settingsOf(crm)).studentVoice).toBe(voice);
        const prompt = String((await platform.agent(agentId)).system_prompt ?? "");
        expect(prompt).toContain(`You are the AI recruitment agent of ${institution}.`);
        expect(prompt.endsWith(`## Voice\n${voice}`)).toBe(true);

        await page.route(AGENT_SETTINGS, (route) =>
          route.request().method() === "PUT"
            ? route.fulfill({ status: 500, json: { detail: "E2E: no voice today." } })
            : route.continue(),
        );
        await field.fill(`${voice} Again.`);
        await save.click();
        await expect(
          main(page).getByRole("alert").filter({ hasText: "Giving it recruit’s prompt" }),
        ).toHaveText("Giving it recruit’s prompt: E2E: no voice today.", { timeout: 60_000 });
      } finally {
        // Put back through the page, so the prompt follows the voice again.
        await page.unroute(AGENT_SETTINGS);
        await field.fill(before.studentVoice ?? "");
        await save.click();
        await expect
          .poll(async () => (await settingsOf(crm)).studentVoice ?? "", { timeout: 180_000 })
          .toBe(before.studentVoice ?? "");
      }
    });
  });

  test.describe("the SDK's spend tab with no cap set", () => {
    // The SDK's spend-cap reads, until its fix: see SPEND_CAPS.
    test.use({ allowedConsoleErrors: [SPEND_CAPS] });

    test("rec-29: AI notice, Guardrails (flagged prompts hidden), Model and Spend are the SDK's own tabs", async ({
      page,
    }) => {
      await openTab(page, "AI notice");
      for (const [ours, sdk] of [
        ["AI notice", "Disclaimers"],
        ["Guardrails", "Safety"],
        ["Model", "LLM Configuration"],
        ["Spend", "Billing"],
      ]) {
        await tab(page, ours).click();
        await expect(
          panel(page).getByRole("heading", { name: sdk, exact: true }),
          ours,
        ).toBeVisible({
          timeout: 60_000,
        });
      }
      await tab(page, "Guardrails").click();
      await expect(panel(page).getByRole("heading", { name: "Safety", exact: true })).toBeVisible();
      await expect(panel(page).getByRole("button", { name: "View Flagged Prompts" })).toHaveCount(
        0,
      );
    });
  });

  test.describe("the agent's grants", () => {
    // The SDK's data layer logs a failed read, and so does RTK Query in a production build.
    test.use({
      allowedConsoleErrors: allowConsole(PERMISSIONS, /iblFetchBaseQuery/, /status:? (of )?500\b/),
    });

    // The frame's own question: it alone asks about the connectors too (components/recruit/agent-frame.tsx).
    const framesAsk = (route: Route) => (route.request().postData() ?? "").includes("/mcpservers/");

    test("rec-30: the SDK tabs' buttons show only with the admin's grants on Recruit, and a grant read that fails says so", async ({
      page,
    }) => {
      // Sources' Add Resource follows these grants; Guardrails' Edit, the agent's own field permissions.
      await openTab(page, "Sources");
      const add = panel(page).getByRole("button", { name: "Add Resource" });
      await expect(add).toBeVisible({ timeout: 60_000 });

      // The platform answers no grant on the agent.
      await page.route(PERMISSIONS, (route) =>
        framesAsk(route) ? route.fulfill({ json: {} }) : route.continue(),
      );
      await page.reload();
      await tab(page, "Sources").click();
      await expect(panel(page).getByRole("heading", { name: "Datasets", exact: true })).toBeVisible(
        {
          timeout: 60_000,
        },
      );
      await expect(add).toHaveCount(0);

      await page.unroute(PERMISSIONS);
      await page.route(PERMISSIONS, (route) =>
        framesAsk(route)
          ? route.fulfill({ status: 500, json: { detail: "E2E: no grants today." } })
          : route.continue(),
      );
      await page.reload();
      await expect(main(page).getByRole("alert")).toHaveText(
        "The agent’s permissions didn’t load, so some of its controls are hidden: E2E: no grants today.",
        { timeout: 60_000 },
      );
    });
  });

  test("rec-31: Website's “Chat page” links to recruit's /chat/<platform>", async ({ page }) => {
    await openTab(page, "Website");
    const chat = `${APP_URL}/chat/${encodeURIComponent(org)}`;
    await expect(panel(page).getByRole("heading", { name: "Chat page" })).toBeVisible();
    const link = panel(page).getByRole("link", { name: chat, exact: true });
    await expect(link).toHaveAttribute("href", chat);
    await expect(link).toHaveAttribute("target", "_blank");
    if (HTTPS) expect(chat).toMatch(/^https:\/\//);
  });

  test("rec-32: a line of “Sites that may show the chat” that isn't a bare https address reads as invalid and holds Save; Save stores the list", async ({
    page,
  }) => {
    const restore = await change(crm, { websiteOrigins: null });
    try {
      await openTab(page, "Website");
      const sites = panel(page).getByLabel("Sites that may show the chat");
      const save = panel(page).getByRole("button", { name: "Save", exact: true });
      await expect(panel(page).getByText(SITES_HINT, { exact: true })).toBeVisible();
      for (const bad of [
        "http://www.e2e-school.example",
        "https://www.e2e-school.example/admissions",
        "www.e2e-school.example",
      ]) {
        await sites.fill(`https://ok.e2e-school.example\n${bad}`);
        await expect(panel(page).getByText(SITES_INVALID, { exact: true })).toBeVisible();
        await expect(save).toBeDisabled();
      }
      const list = ["https://www.e2e-school.example", "https://apply.e2e-school.example"];
      await sites.fill(`${list[0]}/\n${list[1]}`);
      await expect(panel(page).getByText(SITES_HINT, { exact: true })).toBeVisible();
      await save.click();
      await expect(saved(page)).toBeVisible({ timeout: 30_000 });
      expect((await settingsOf(crm)).websiteOrigins).toEqual(list);
    } finally {
      await restore();
    }
  });

  test("rec-33: Website shows the launcher's line to paste before </body>", async ({ page }) => {
    await openTab(page, "Website");
    await expect(
      panel(page).getByRole("heading", { name: "Paste this before </body> on your site" }),
    ).toBeVisible();
    await expect(
      panel(page).getByText(
        `<script src="${APP_URL}/embed.js" data-platform="${org}" async></script>`,
        { exact: true },
      ),
    ).toBeVisible();
  });

  test("rec-34: Handoffs sets “Handoffs go to” (a counselor or “No one in particular”) and By program rows, with Add a program and Save; a program removed or renamed is gone once saved", async ({
    page,
  }) => {
    const program = `e2e nursing ${run}`;
    const renamed = `E2E Biology ${run}`;
    const restore = await change(crm, { handoffCounselorId: null });
    await crm.settings({ counselors: { [program]: crm.userId } });
    try {
      await openTab(page, "Handoffs");
      const { me } = await whoAmI(page);
      const fallback = panel(page).getByRole("button", { name: "Handoffs go to" });
      await expect(fallback).toHaveText("No one in particular");
      await expect(panel(page).getByRole("heading", { name: "By program" })).toBeVisible();
      const programs = panel(page).getByRole("textbox", { name: "Program", exact: true });
      await expect(programs).toHaveCount(1);
      await expect(programs).toHaveValue(program);
      await expect(panel(page).getByRole("button", { name: me, exact: true })).toBeVisible();
      await expect(panel(page).getByRole("button", { name: "Remove", exact: true })).toHaveCount(1);

      await panel(page).getByRole("button", { name: "Add a program" }).click();
      await expect(programs).toHaveCount(2);
      await programs.nth(1).fill(renamed);
      await panel(page).getByRole("button", { name: "Counselor", exact: true }).click();
      await page.getByRole("option", { name: me }).click();
      await panel(page).getByRole("button", { name: "Remove", exact: true }).first().click();
      await expect(programs).toHaveCount(1);
      await expect(programs).toHaveValue(renamed);
      await fallback.click();
      await page.getByRole("option", { name: me }).click();
      await expect(fallback).toHaveText(me);

      await panel(page).getByRole("button", { name: "Save", exact: true }).click();
      await expect(saved(page)).toBeVisible({ timeout: 30_000 });
      const stored = await settingsOf(crm);
      expect(stored.handoffCounselorId).toBe(crm.userId);
      expect(stored.counselors?.[renamed.toLowerCase()]).toBe(crm.userId);
      // Unset: the platform's merge never deletes a key, so a removed one stays as null.
      expect(stored.counselors?.[program] ?? null).toBeNull();
    } finally {
      await crm.settings({ counselors: { [program]: null, [renamed.toLowerCase()]: null } });
      await restore();
    }
  });

  test("rec-35: Channels: Website Connected; Email through the school's connector, one approved message at a time, or Not connected with its hint; Text and Phone not available yet", async ({
    page,
  }) => {
    await recruitOf(page, crm, org);
    const row = (name: string) =>
      panel(page)
        .getByRole("listitem")
        .filter({ has: page.getByText(name, { exact: true }) });
    await seeSettings(page, (recruit) => {
      recruit.mailConnector = { id: 1, name: "E2E Mail" };
    });
    await openTab(page, "Channels");
    await expect(row("Website")).toContainText("Connected");
    await expect(row("Email")).toContainText("Through E2E Mail, one approved message at a time.");
    await expect(row("Text")).toContainText("Not connected · Not available yet.");
    await expect(row("Phone")).toContainText("Not connected · Not available yet.");

    await page.unrouteAll({ behavior: "wait" });
    await seeSettings(page, (recruit) => {
      delete recruit.mailConnector;
    });
    await page.reload();
    await tab(page, "Channels").click();
    await expect(row("Email")).toContainText(
      "Not connected · Choose a mail connector in Settings → Connectors.",
      { timeout: 30_000 },
    );
  });

  test.describe("a save that fails", () => {
    // The SDK's data layer logs a failed write, and so does RTK Query in a production build.
    test.use({
      allowedConsoleErrors: allowConsole(
        METADATA,
        /iblFetchBaseQuery/,
        /status:? (of )?(400|502)\b/,
      ),
    });

    test("rec-36: a save that fails shows the platform's message, else “That didn’t save”", async ({
      page,
    }) => {
      const before = (await settingsOf(crm)).websiteOrigins;
      await openTab(page, "Website");
      const refuse = (body: Parameters<Route["fulfill"]>[0]) =>
        page.route(METADATA, (route) =>
          route.request().method() === "PUT" ? route.fulfill(body) : route.continue(),
        );
      await refuse({ status: 400, json: { detail: "E2E: the platform said no." } });
      await panel(page)
        .getByLabel("Sites that may show the chat")
        .fill("https://www.e2e-school.example");
      const save = panel(page).getByRole("button", { name: "Save", exact: true });
      await save.click();
      await expect(toast(page, "E2E: the platform said no.")).toBeVisible({ timeout: 30_000 });
      await page.unroute(METADATA);
      await refuse({ status: 502, contentType: "text/html", body: "<html>Bad gateway</html>" });
      await save.click();
      await expect(toast(page, "That didn’t save")).toBeVisible({ timeout: 30_000 });
      expect((await settingsOf(crm)).websiteOrigins).toEqual(before);
    });
  });
});
