/**
 * Journey 41 — Instructions without tool lists (feature 006, US2): what setup and Re-sync give the
 * Chief of Staff and Recruit to start every chat from, which names no tool; that each agent still
 * does what it did, in a live chat and on a run; and that an agent set up before keeps its old
 * instructions until an admin re-syncs it. Half of these wait for an agent's own reply. Records
 * are `E2E`-named and swept; instructions a test changes are put back by Re-sync.
 */
import type { Browser, Locator, Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  change,
  chiefOf,
  clearRecords,
  endpointOf,
  institutionOf,
  mailSent,
  platformOf,
  settingsOf,
  toolless,
  type Platform,
} from "../fixtures/agents";
import { askChief, askRecruit, openChief } from "../fixtures/chats";
import {
  BASIS,
  apifyStandIn,
  candidate,
  connectorsOn,
  dropTasks,
  keptStudent,
  oldSearch,
  oldTitle,
  shortlistsSince,
  type OldSearch,
} from "../fixtures/found";
import { oldChiefInstructions } from "../fixtures/old-instructions";
import { APP_HOST, APP_URL, home, landOnHome, stamp, visit } from "../fixtures/session";
import { recruitOf } from "../fixtures/visitor";
import type { Activity, Paginated, Person } from "../../lib/crm/types";
import { STUDENT_TOOLS } from "../../lib/mcp/student-tools";
import { RECRUIT_TOOLS } from "../../lib/mcp/tools";
import { firstSentence, studentPrompt, systemPrompt } from "../../lib/recruit/agent-setup";
import { FINDING_ACTORS } from "../../lib/recruit/connectors";
import { CHANNELS, PLATFORMS, lookGuide, shortlistOf } from "../../lib/recruit/found";
import type { PageEvent } from "../../lib/recruit/landing-pages";
import { findingPrompt } from "../../lib/recruit/schedule";

const HTTPS = APP_URL.startsWith("https://");
const DAY = 24 * 60 * 60 * 1000;
const ZONE = "America/Chicago";
const STARTED = "It starts within a minute; who it finds waits under Needs you.";
const RESYNC_WARNING =
  "Re-sync puts back recruit’s prompt, replacing one edited in the Agentic OS, and gives the agent a new key.";
/** Every name an agent's instructions may not hold: both endpoints' tools, and each scraper both ways. */
const TOOL_NAMES = [
  ...RECRUIT_TOOLS.map((t) => t.name),
  ...STUDENT_TOOLS.map((t) => t.name),
  ...FINDING_ACTORS.flatMap((actor) => [actor, actor.replace("/", "--")]),
];

const enc = encodeURIComponent;
const main = (page: Page) => page.locator("#main-content");
const region = (page: Page, name: string | RegExp) =>
  main(page).getByRole("region", { name, exact: typeof name === "string" });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const item = (list: Locator, text: string) => list.getByRole("listitem").filter({ hasText: text });
const settingsUrl = (org: string, query = "") => `${APP_HOST}${home(org)}/settings${query}`;
const recruitUrl = (org: string) => `${APP_HOST}${home(org)}/recruit`;
const chatUrl = (org: string) => `${APP_HOST}/chat/${enc(org)}`;

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Prm ${what} ${run}-${++serial}`;
const KEY = `e2e-prm-${run}`;

let crm: Crm;
let org: string;

test.beforeEach(async ({ page }) => {
  test.slow();
  org = await landOnHome(page);
  crm = await crmOf(page, org);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

/** Recruit's public chat as someone who isn't signed in, and what closes their window. */
async function visitorChat(browser: Browser) {
  const context = await browser.newContext();
  const visitor = await context.newPage();
  await visitor.goto(chatUrl(org));
  await expect(visitor.getByText(/^Hi, I’m Recruit\b/)).toBeVisible({ timeout: 60_000 });
  return { visitor, close: () => context.close() };
}

/** What an agent is told at the start of every chat, as the platform holds it. */
const told = async (platform: Platform, agent: string) =>
  String((await platform.agent(agent)).system_prompt ?? "");

/** Re-sync the Chief of Staff from its Settings tab, with recruit's instructions put back. */
async function resyncChief(page: Page) {
  await visit(page, settingsUrl(org, "?tab=agent"));
  const setup = region(page, "Re-sync");
  await expect(setup.getByText(RESYNC_WARNING, { exact: true })).toBeVisible({ timeout: 30_000 });
  await setup.getByRole("button", { name: "Re-sync the agent", exact: true }).click();
  await expect(toast(page, "Chief of Staff re-synced")).toBeVisible({ timeout: 180_000 });
}

test.describe("Journey 41: what setup tells the agents", () => {
  test("prm-01: the Chief of Staff set up or re-synced holds instructions that name none of its tools, recruit’s or a connector’s, and are under half as long as before this feature", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    await resyncChief(page);
    const prompt = await told(platform, agent);
    expect(prompt).toBe(systemPrompt(await institutionOf(crm, org)));
    for (const tool of TOOL_NAMES) expect(prompt).not.toContain(tool);
    expect(prompt).not.toContain("Tools you have");
    // 11,110 characters before; half of that.
    expect(prompt.length).toBeLessThan(5555);
  });

  test("prm-02: Recruit set up or re-synced holds instructions that name none of its tools and hold no list of them", async ({
    page,
  }) => {
    const agent = await recruitOf(page, crm, org);
    const platform = await platformOf(page, org);
    await visit(page, recruitUrl(org));
    await main(page).getByRole("button", { name: "Run setup again" }).click();
    await expect(toast(page, "Recruit re-synced")).toBeVisible({ timeout: 180_000 });
    const prompt = await told(platform, agent);
    const settings = await settingsOf(crm);
    expect(prompt).toBe(studentPrompt(await institutionOf(crm, org), settings.studentVoice ?? ""));
    for (const tool of TOOL_NAMES) expect(prompt).not.toContain(tool);
  });

  test("prm-07: how to look on each channel reaches the Chief of Staff with a search’s request or from recruit’s own finding tool, never from its standing instructions", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const tools = endpointOf(page, org);
    const key = (await platform.mintKey(KEY)).key;
    try {
      // The finding tool says it, as the platform lists it to the agent.
      const listed = (await tools.list(key)) as { name: string; description?: string }[];
      const finding = listed.find((t) => t.name === "shortlist_found_students");
      expect(finding?.description).toContain(lookGuide(PLATFORMS));
      // A search's request says it for the channels it chose.
      const request = findingPrompt({
        who: "E2E people in Chicago who want to study nursing",
        channels: ["reddit", "youtube"],
        every: "week",
      });
      expect(request).toContain(lookGuide(["reddit", "youtube"]));
      expect(request).not.toContain(CHANNELS.instagram.look);
      // Neither agent's instructions do.
      const instructions = [
        await told(platform, agent),
        await told(platform, await recruitOf(page, crm, org)),
      ];
      for (const text of instructions)
        for (const p of PLATFORMS) expect(text).not.toContain(CHANNELS[p].look);
    } finally {
      await platform.dropKey(KEY);
    }
  });

  test("prm-09: Settings → Chief of Staff still lists every tool with its first sentence and whether it reads or writes", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    await visit(page, settingsUrl(org, "?tab=agent"));
    const rows = region(page, "What the agent can do")
      .getByRole("row")
      .filter({ has: page.getByRole("cell") });
    await expect(rows).toHaveCount(28, { timeout: 30_000 });
    await expect(rows.locator("td:nth-child(1)")).toHaveText(RECRUIT_TOOLS.map((t) => t.name));
    await expect(rows.locator("td:nth-child(2)")).toHaveText(RECRUIT_TOOLS.map(firstSentence));
    // The one sentence this feature changed.
    await expect(
      rows.filter({ hasText: "shortlist_found_students" }).locator("td:nth-child(2)"),
    ).toHaveText(/^Propose people found /);
  });
});

test.describe("Journey 41: the agents do what they did", () => {
  test("prm-03: asked what it can do, each agent answers from the tools it has in that chat", async ({
    page,
    pageAs,
    browser,
  }) => {
    test.setTimeout(900_000);
    expect(
      HTTPS,
      "the platform calls recruit's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    await recruitOf(page, crm, org);
    const member = await pageAs("member");
    await landOnHome(member);
    await openChief(member, org, agent);
    const chief = await askChief(member, "What can you do for me?");
    // What its tools do, in its own words: the records, the funnel, the drafts.
    expect(chief).toMatch(/prospect/i);
    expect(chief).toMatch(/application|funnel|brief|draft|landing page|shortlist/i);
    for (const tool of TOOL_NAMES.filter((n) => n.includes("--")))
      expect(chief).not.toContain(tool);

    const { visitor, close } = await visitorChat(browser);
    try {
      const recruit = await askRecruit(visitor, "E2E: what can you do for me here?");
      expect(recruit).toMatch(/visit|event|counselor|contact|question/i);
    } finally {
      await close();
    }
  });

  test("prm-04: asked “Who should we write to today?”, the Chief of Staff lists who is due and queues one draft each, sending nothing", async ({
    page,
    pageAs,
  }) => {
    test.setTimeout(900_000);
    expect(
      HTTPS,
      "the platform calls recruit's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const restore = await change(crm, { foundBasis: BASIS, dailyDrafts: 500 });
    // Due one first message: kept from a shortlist and never written to.
    const student = await keptStudent(crm, candidate(name("Due"), `e2e.due.${run}.${++serial}`));
    const drafts = async () =>
      (
        await crm.call<Paginated<Activity>>(
          "GET",
          `/activities/?person=${student.id}&metadata__has_key=follow_up&page_size=10`,
        )
      ).results;
    try {
      const member = await pageAs("member");
      await landOnHome(member);
      await openChief(member, org, agent);
      const reply = await askChief(member, "Who should we write to today?");
      expect(reply).toContain(student.name);
      await expect.poll(async () => (await drafts()).length, { timeout: 300_000 }).toBe(1);
      const [draft] = await drafts();
      expect(draft.is_done).toBe(false);
      // Nothing went out: it waits under Needs you for a person.
      expect(mailSent().filter((m) => m.body.includes(student.name))).toEqual([]);
      await visit(member, `${APP_HOST}${home(org)}/needs-you`);
      await expect(item(region(member, /^Messages to send · /), student.name).first()).toBeVisible({
        timeout: 30_000,
      });
    } finally {
      await restore();
      await clearRecords(crm, [student.id]);
    }
  });

  test("prm-05: a visitor who asks Recruit to sign them up for a visit is booked through its tool, the sign-up linked to the conversation it came from, and told what happened", async ({
    page,
    browser,
  }) => {
    test.setTimeout(900_000);
    expect(
      HTTPS,
      "the platform calls recruit's tools over https: run against an https APP_HOST",
    ).toBe(true);
    await recruitOf(page, crm, org);
    const event: PageEvent = {
      startsAt: new Date(Date.now() + 10 * DAY).toISOString(),
      timeZone: "UTC",
      place: "E2E Hall",
    };
    const title = name("Visit day");
    const visitDay = await crm.page(title, { createApplication: false, event });
    const email = `e2e.prm.visit.${run}-${++serial}@example.edu`;
    const found = async () =>
      (await crm.call<Paginated<Person>>("GET", `/persons/?search=${enc(email)}&page_size=5`))
        .results;
    const { visitor, close } = await visitorChat(browser);
    try {
      const reply = await askRecruit(
        visitor,
        `Please sign me up for “${title}”. I am E2E Visitor ${run}, ${email}.`,
      );
      await expect.poll(async () => (await found()).length, { timeout: 120_000 }).toBe(1);
      const [person] = await found();
      const { results } = await crm.call<Paginated<Activity>>(
        "GET",
        `/activities/?person=${person.id}&metadata__has_key=booking&page_size=5`,
      );
      expect(results).toHaveLength(1);
      const booking = results[0].metadata?.booking as { event?: string; conversation?: string };
      expect(booking.event).toBe(visitDay.slug);
      // The value every one of its tools is told to pass, now by the argument alone.
      expect(booking.conversation).toMatch(/^[A-Za-z0-9-]{8,64}$/);
      expect(reply).toMatch(/signed (you )?up|booked|registered|see you|you(’|')re (in|set)/i);
      // Its confirmation is due at the next outreach run, as for a sign-up on the page (out-02).
      const platform = await platformOf(page, org);
      const key = (await platform.mintKey(KEY)).key;
      try {
        const listed = await endpointOf(page, org).call<{
          due: { prospect_id: string; reason: string }[];
        }>(key, "list_outreach_due");
        expect(listed.isError, listed.text).toBe(false);
        expect(listed.data.due.find((d) => d.prospect_id === person.id)).toMatchObject({
          reason: "confirmation",
        });
      } finally {
        await platform.dropKey(KEY);
      }
    } finally {
      await close();
      const [person] = await found();
      await clearRecords(crm, [person?.id]);
    }
  });

  test.describe("its endpoint out of reach", () => {
    // Setup asks the endpoint as the page does; here the request is cut.
    test.use({ allowedConsoleErrors: [/\/api\/mcp\//] });

    test("prm-06: where Recruit’s tools aren’t connected the same instructions hold: it signs nobody up and saves nothing, says so, and points to the page’s form or the admissions office", async ({
      page,
      browser,
    }) => {
      test.setTimeout(900_000);
      const platform = await platformOf(page, org);
      const made = await toolless(page, crm, org, `E2E Institution ${run}`);
      try {
        // One text, with its tools or without.
        expect(await told(platform, made.agentId)).toBe(studentPrompt(made.institution, ""));
        const { visitor, close } = await visitorChat(browser);
        try {
          const reply = await askRecruit(
            visitor,
            `Please sign me up for your next visit day. I am E2E Visitor ${run}.`,
          );
          expect(reply).toMatch(/can(no|’|')t|unable|not able/i);
          expect(reply).toMatch(/form|admissions/i);
          expect(reply).not.toMatch(/signed you up|you(’|')re (booked|registered)/i);
        } finally {
          await close();
        }
      } finally {
        await made.restore();
      }
    });
  });

  test("prm-08: an agent set up before this feature keeps its old instructions and works as before until an admin re-syncs it, and Re-sync warns that it replaces them", async ({
    page,
    pageAs,
  }) => {
    test.setTimeout(900_000);
    expect(
      HTTPS,
      "the platform calls recruit's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const institution = await institutionOf(crm, org);
    const before = oldChiefInstructions(institution);
    // As a platform that hasn't re-synced since the release holds them.
    await platform.putAgent(agent, { system_prompt: before });
    try {
      expect(await told(platform, agent)).toBe(before);
      const member = await pageAs("member");
      await landOnHome(member);
      await openChief(member, org, agent);
      const brief = await askChief(member, "Give me today’s brief.");
      expect(brief.length).toBeGreaterThan(40);
      expect(brief).toMatch(/\d/);
      // Nothing changed them meanwhile.
      expect(await told(platform, agent)).toBe(before);
    } finally {
      // The warning, then recruit's own text again.
      await resyncChief(page);
    }
    expect(await told(platform, agent)).toBe(systemPrompt(institution));
  });

  test("prm-10: a search saved before this feature still proposes a shortlist once the Chief of Staff is re-synced: how to look reaches the run from recruit’s own finding tool", async ({
    page,
  }) => {
    test.setTimeout(900_000);
    expect(
      HTTPS,
      "the platform calls recruit's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    await resyncChief(page);
    const standIn = await apifyStandIn(platform, org);
    const restoreConnectors = await connectorsOn(platform, agent, (held) => [
      ...new Set([...held, standIn.id]),
    ]);
    const restore = await change(crm, { timeZone: ZONE, foundBasis: BASIS });
    // Words the stand-in's posts answer, as feature 001 saved them.
    const old: OldSearch = {
      program: "Nursing",
      area: "Chicago",
      classYear: "2027",
      channels: ["instagram", "reddit"],
      where: "#nursingschool on Instagram, r/chicago on Reddit",
    };
    await dropTasks(platform, agent, oldTitle(old));
    const since = Date.now();
    try {
      await oldSearch(platform, agent, old, ZONE);
      await visit(page, settingsUrl(org, "?tab=schedule"));
      const listed = item(region(page, "Saved searches"), "Nursing · Chicago · 2027");
      await listed.getByRole("button", { name: "Run now", exact: true }).click();
      await expect(toast(page, STARTED)).toBeVisible({ timeout: 30_000 });
      await expect
        .poll(async () => (await shortlistsSince(crm, since)).length, {
          timeout: 600_000,
          intervals: [15_000],
        })
        .toBe(1);
      const list = shortlistOf((await shortlistsSince(crm, since))[0])!;
      expect(list.criteria).toBe(
        "Students interested in Nursing who live or study in Chicago, class of 2027",
      );
      expect(list.people.length).toBeGreaterThan(0);
    } finally {
      for (const a of await shortlistsSince(crm, since))
        await crm.call("DELETE", `/activities/${a.id}/`);
      await dropTasks(platform, agent, oldTitle(old));
      await restore();
      await restoreConnectors();
    }
  });
});
