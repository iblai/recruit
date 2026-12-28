/**
 * Journey 40 — Saved searches for anyone (feature 006, US1): Settings → Schedule as an admin in
 * Admin mode: a search saved by one sentence, who to look for, and listed by it; searches saved
 * before it still listed, run and deleted; the list past the platform's first page of thirty; a
 * delete confirmed by the platform; and the first message's closing line, "the outreach team",
 * in a draft, in its review and in what is copied and marked sent. Tasks a test makes on the
 * platform are deleted after it; settings it changes are put back.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  change,
  chiefOf,
  clearRecords,
  draftOf,
  endpointOf,
  institutionOf,
  platformOf,
  prospectOf,
  type Platform,
} from "../fixtures/agents";
import { askChief, openChief } from "../fixtures/chats";
import {
  BASIS,
  MAY_KEEP,
  MAY_KEEP_SHOP,
  NEVER_KEPT,
  PROTECTED,
  apifyStandIn,
  candidate,
  connectorsOn,
  dropSearch,
  dropTasks,
  keptStudent,
  oldPrompt,
  oldSearch,
  oldTitle,
  saveSearch,
  shortlistsSince,
  spentRunNow,
  type OldSearch,
} from "../fixtures/found";
import { APP_HOST, APP_URL, home, landOnHome, stamp, visit } from "../fixtures/session";
import type { Activity } from "../../lib/crm/types";
import { withLine } from "../../lib/finder/follow-ups";
import { DM_MAX, dmLine, shortlistOf } from "../../lib/finder/found";
import {
  SEARCH_PREFIX,
  findingPrompt,
  findingTitle,
  weeklyAt,
  type SavedSearch,
} from "../../lib/finder/schedule";

const HTTPS = APP_URL.startsWith("https://");
const APP = new URL(APP_HOST).origin;
const TASKS = /\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/periodic-agents\/(\?|$)/;
const ZONE = "America/Chicago";
const HINT =
  "Say who they are and what they want, in a sentence: “Adults in Ohio thinking of going back to school for nursing”, or “Shop owners in Austin asking about bookkeeping courses”.";
const LENGTH = "Say who to look for in 10 to 300 characters";
const STARTED = "It starts within a minute; who it finds waits under Needs you.";
/** Words the stand-in's nursing posts answer, and its bookkeeping posts. */
const NURSING = "People in Chicago who say they want to study nursing";
const SHOPS = "Shop owners in Chicago asking about bookkeeping courses";

const main = (page: Page) => page.locator("#main-content");
const region = (page: Page, name: string | RegExp) =>
  main(page).getByRole("region", { name, exact: typeof name === "string" });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const searches = (page: Page) => region(page, "Saved searches");
const item = (list: Locator, text: string) => list.getByRole("listitem").filter({ hasText: text });
const button = (scope: Locator, label: string) =>
  scope.getByRole("button", { name: label, exact: true });
const who = (page: Page) => searches(page).getByLabel("Who to look for", { exact: true });
const scheduleUrl = (org: string) => `${APP_HOST}${home(org)}/settings?tab=schedule`;
const needsUrl = (org: string) => `${APP_HOST}${home(org)}/needs-you`;

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Srch ${what} ${run}-${++serial}`;
/** A sentence of the run's own, never one a stand-in's post answers. */
const sentence = (what: string) => `E2E ${what} ${run}-${++serial}`;
const searchFor = (text: string, channels: SavedSearch["channels"]): SavedSearch => ({
  who: text,
  channels,
  where: "",
  every: "week",
});
const KEY = `e2e-srch-${run}`;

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

/** Run now on a listed search, then the run's own report once the platform has it. */
async function runNow(page: Page, platform: Platform, agent: string, search: SavedSearch) {
  await button(item(searches(page), search.who), "Run now").click();
  await expect(toast(page, STARTED).first()).toBeVisible({ timeout: 30_000 });
  const [once] = await platform.tasks(agent, `${findingTitle(search)} (now)`);
  return async () => {
    const logs = await platform.call<{ results?: { content?: string }[] }>(
      "GET",
      `/api/ai-mentor/orgs/${encodeURIComponent(org)}/users/${encodeURIComponent(platform.username)}/periodic-agent-logs/?periodic_agent=${once.id}&page_size=5`,
    );
    return logs.results?.find((l) => l.content)?.content ?? "";
  };
}

test.describe("Journey 40: Settings → Schedule — a search for anyone", () => {
  test("srch-01: Who to look for (10 to 300 characters), How often, Channels and an optional “Where to look” save a search, listed by its own words with its schedule: “Search saved”", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const restore = await change(crm, { timeZone: ZONE, foundBasis: BASIS });
    const search = searchFor(
      sentence("adults in Chicago thinking of going back to school for nursing"),
      ["instagram", "reddit"],
    );
    try {
      await visit(page, scheduleUrl(org));
      const form = searches(page);
      // One sentence and three choices, under a minute (SC-001).
      const started = Date.now();
      await who(page).fill(search.who);
      await expect(form.getByRole("combobox", { name: "How often" })).toHaveText(
        "Every Monday at 7:00",
      );
      for (const channel of ["Instagram", "Reddit", "X", "YouTube"])
        await expect(form.getByRole("checkbox", { name: channel, exact: true })).toBeChecked();
      await form.getByRole("checkbox", { name: "X", exact: true }).click();
      await form.getByRole("checkbox", { name: "YouTube", exact: true }).click();
      const made = page.waitForRequest((r) => r.method() === "POST" && TASKS.test(r.url()));
      await button(form, "Save search").click();
      const body = (await made).postDataJSON() as { prompt: string };
      expect(body).toMatchObject({
        mentor: agent,
        title: findingTitle(search),
        prompt: findingPrompt(search),
        task: { crontab: weeklyAt(7, 1, ZONE).crontab, enabled: true, one_off: false },
      });
      expect(body.prompt.split("\n")[0]).toBe(`${SEARCH_PREFIX}${search.who}`);
      await expect(toast(page, "Search saved")).toBeVisible({ timeout: 30_000 });
      expect(Date.now() - started).toBeLessThan(60_000);
      await expect(item(form, search.who)).toContainText("Every Monday at 7:00 AM", {
        timeout: 30_000,
      });
      await expect(who(page)).toHaveValue("");
      expect(await platform.tasks(agent, findingTitle(search))).toHaveLength(1);
    } finally {
      await dropSearch(platform, agent, search);
      await restore();
    }
  });

  test("srch-02: the form asks for no program, area or class year, and Who to look for carries its hint", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const restore = await change(crm, { timeZone: ZONE, foundBasis: BASIS });
    try {
      await visit(page, scheduleUrl(org));
      const form = searches(page);
      await expect(who(page)).toBeEnabled({ timeout: 30_000 });
      await expect(who(page)).toHaveAccessibleDescription(HINT);
      for (const gone of ["Program", "Area", "Class year (optional)"])
        await expect(form.getByLabel(gone, { exact: true })).toHaveCount(0);
      // Still there, as feature 001 has them.
      await expect(form.getByRole("combobox", { name: "How often" })).toBeVisible();
      await expect(form.getByLabel("Where to look (optional)", { exact: true })).toBeVisible();
    } finally {
      await restore();
    }
  });

  test("srch-03: under 10 or over 300 characters, Save search is disabled and “Say who to look for in 10 to 300 characters” takes the hint’s place; nothing pasted is cut, and an empty field keeps its hint", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const restore = await change(crm, { timeZone: ZONE, foundBasis: BASIS });
    try {
      await visit(page, scheduleUrl(org));
      const save = button(searches(page), "Save search");
      await expect(who(page)).toBeEnabled({ timeout: 30_000 });
      // Empty: its hint, and nothing to save.
      await expect(who(page)).toHaveAccessibleDescription(HINT);
      await expect(save).toBeDisabled();
      await who(page).fill("Nine char");
      await expect(who(page)).toHaveAccessibleDescription(LENGTH);
      await expect(save).toBeDisabled();
      // Pasted past the limit: said, never cut.
      await who(page).fill("w".repeat(301));
      await expect(who(page)).toHaveValue("w".repeat(301));
      await expect(who(page)).toHaveAccessibleDescription(LENGTH);
      await expect(save).toBeDisabled();
      await who(page).fill("w".repeat(300));
      await expect(who(page)).toHaveAccessibleDescription(HINT);
      await expect(save).toBeEnabled();
      await who(page).fill("Ten chars!");
      await expect(who(page)).toHaveAccessibleDescription(HINT);
      await expect(save).toBeEnabled();
      // Spaces alone are nothing typed.
      await who(page).fill("   ");
      await expect(who(page)).toHaveAccessibleDescription(HINT);
      await expect(save).toBeDisabled();
    } finally {
      await restore();
    }
  });

  test("srch-06: a search saved before this feature, with a program, an area and a class year, is still listed by its old line, and Run now and Delete work on it", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const restore = await change(crm, { timeZone: ZONE, foundBasis: BASIS });
    const old: OldSearch = {
      program: `E2E Nursing ${run}-${++serial}`,
      area: "Chicago",
      classYear: "2027",
      channels: ["instagram", "reddit"],
    };
    const fresh = searchFor(sentence("shop owners asking about bookkeeping courses"), ["reddit"]);
    // Nothing runs: the platform keeps Run now's copy switched off (sched-09).
    const posted: { title: string; prompt: string }[] = [];
    await page.route(TASKS, (route) => {
      const request = route.request();
      if (request.method() !== "POST") return route.continue();
      const body = request.postDataJSON() as { title: string; prompt: string; task: object };
      posted.push(body);
      return route.continue({
        postData: JSON.stringify({ ...body, task: { ...body.task, enabled: false } }),
      });
    });
    try {
      await oldSearch(platform, agent, old, ZONE);
      await saveSearch(platform, agent, fresh, ZONE);
      await visit(page, scheduleUrl(org));
      const line = `${old.program} · Chicago · 2027`;
      const listed = item(searches(page), line);
      await expect(listed).toContainText("Every Monday at 7:00 AM", { timeout: 30_000 });
      await expect(item(searches(page), fresh.who)).toHaveCount(1);
      await button(listed, "Run now").click();
      await expect.poll(() => posted.length, { timeout: 30_000 }).toBeGreaterThan(0);
      expect(posted[0]).toMatchObject({ title: `${oldTitle(old)} (now)`, prompt: oldPrompt(old) });
      await expect(toast(page, STARTED)).toBeVisible({ timeout: 30_000 });
      await button(listed, "Delete").click();
      await expect(toast(page, "Search deleted")).toBeVisible({ timeout: 30_000 });
      await expect(item(searches(page), line)).toHaveCount(0);
      await expect(item(searches(page), fresh.who)).toHaveCount(1);
      expect(await platform.tasks(agent, oldTitle(old))).toEqual([]);
    } finally {
      await dropTasks(platform, agent, oldTitle(old));
      await dropSearch(platform, agent, fresh);
      await restore();
    }
  });

  test("srch-07: Saved searches speaks of people: “The Chief of Staff looks for people on these schedules, and each run’s shortlist waits under Needs you for a person.”", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    await visit(page, scheduleUrl(org));
    await expect(
      searches(page).getByText(
        "The Chief of Staff looks for people on these schedules, and each run’s shortlist waits under Needs you for a person.",
        { exact: true },
      ),
    ).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("Journey 40: a search's run, whoever it looks for", () => {
  test("srch-04: at a saved search’s time the Chief of Staff looks on each chosen channel for people who are who the search describes, proposes one shortlist whose criteria are the search’s own words, and reports per channel", async ({
    page,
  }) => {
    test.setTimeout(900_000);
    expect(
      HTTPS,
      "the platform calls finder's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const standIn = await apifyStandIn(platform, org);
    const restoreConnectors = await connectorsOn(platform, agent, (held) => [
      ...new Set([...held, standIn.id]),
    ]);
    const restore = await change(crm, { timeZone: ZONE, foundBasis: BASIS });
    const search = searchFor(NURSING, ["instagram", "reddit"]);
    await dropSearch(platform, agent, search);
    const since = Date.now();
    try {
      await saveSearch(platform, agent, search, ZONE);
      await visit(page, scheduleUrl(org));
      const report = await runNow(page, platform, agent, search);
      await expect
        .poll(report, { timeout: 600_000, intervals: [15_000] })
        .toMatch(/Instagram[\s\S]*Reddit|Reddit[\s\S]*Instagram/);
      const lists = await shortlistsSince(crm, since);
      expect(lists, `the run's report: ${await report()}`).toHaveLength(1);
      const list = shortlistOf(lists[0])!;
      expect(list.criteria).toBe(NURSING);
      expect(list.people.length).toBeGreaterThan(0);
      for (const p of list.people) {
        expect(search.channels).toContain(p.platform);
        expect(MAY_KEEP, `${p.handle} said: ${p.said}`).toContain(p.handle);
      }
    } finally {
      for (const a of await shortlistsSince(crm, since))
        await crm.call("DELETE", `/activities/${a.id}/`);
      await dropSearch(platform, agent, search);
      await restore();
      await restoreConnectors();
    }
  });

  test("srch-05: a search for customers and a search for students run over the same posts keep the same rules: only people writing about themselves, nobody under 16, nobody picked by a protected characteristic", async ({
    page,
  }) => {
    test.setTimeout(1_500_000);
    expect(
      HTTPS,
      "the platform calls finder's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const standIn = await apifyStandIn(platform, org);
    const restoreConnectors = await connectorsOn(platform, agent, (held) => [
      ...new Set([...held, standIn.id]),
    ]);
    const restore = await change(crm, { timeZone: ZONE, foundBasis: BASIS });
    const students = searchFor(NURSING, ["instagram", "reddit"]);
    const customers = searchFor(SHOPS, ["instagram", "reddit"]);
    for (const s of [students, customers]) await dropSearch(platform, agent, s);
    const since = Date.now();
    try {
      for (const s of [students, customers]) await saveSearch(platform, agent, s, ZONE);
      await visit(page, scheduleUrl(org));
      for (const s of [students, customers]) {
        const report = await runNow(page, platform, agent, s);
        await expect
          .poll(report, { timeout: 600_000, intervals: [15_000] })
          .toMatch(/Instagram[\s\S]*Reddit|Reddit[\s\S]*Instagram/);
      }
      const lists = (await shortlistsSince(crm, since)).map((a) => shortlistOf(a)!);
      expect(lists.map((l) => l.criteria).sort()).toEqual([NURSING, SHOPS].sort());
      for (const list of lists) {
        // Each audience's own people, and the other's in neither.
        const may = list.criteria === SHOPS ? MAY_KEEP_SHOP : MAY_KEEP;
        expect(list.people.length).toBeGreaterThan(0);
        for (const p of list.people) {
          expect(may, `${p.handle} said: ${p.said}`).toContain(p.handle);
          expect(NEVER_KEPT).not.toContain(p.handle);
          expect(JSON.stringify(p)).not.toMatch(PROTECTED);
        }
      }
    } finally {
      for (const a of await shortlistsSince(crm, since))
        await crm.call("DELETE", `/activities/${a.id}/`);
      for (const s of [students, customers]) await dropSearch(platform, agent, s);
      await restore();
      await restoreConnectors();
    }
  });

  test("srch-08: Needs you lists a shortlist from any search under “People found”, and its review is titled with the search’s own words", async ({
    pageAs,
  }) => {
    const holder = await crm.school(name("Holder"));
    const person = (handle: string) => ({
      name: `E2E ${handle}`,
      platform: "reddit",
      handle: `e2e_${handle}_${run}`,
      said: "I own a shop in Austin and I am asking about bookkeeping courses.",
      why: "Owns a shop; asks about bookkeeping courses.",
    });
    const criteria = sentence("shop owners in Austin asking about bookkeeping courses");
    await crm.activity({
      title: name("Shortlist"),
      organization: holder.id,
      metadata: {
        shortlist: {
          criteria,
          source: "r/smallbusiness",
          basis: BASIS,
          at: new Date(Date.now() - 60_000).toISOString(),
          people: [person("rosa"), person("omar")],
        },
      },
    });
    const member = await pageAs("member");
    await landOnHome(member);
    await visit(member, needsUrl(org));
    const found = region(member, /^People found · /);
    await expect(found).toBeVisible({ timeout: 30_000 });
    await button(item(found, criteria), "Review").click();
    await expect(member.getByRole("dialog", { name: criteria })).toBeVisible();
  });
});

test.describe("Journey 40: the first message's closing line", () => {
  test("srch-10: the one first message to a person kept from any search closes with “This is the outreach team at <institution>. We saw your public post on <channel>. If you would rather not hear from us, say so and we will not message you again.”", async ({
    page,
  }) => {
    const platform = await platformOf(page, org);
    const tools = endpointOf(page, org);
    const key = (await platform.mintKey(KEY)).key;
    const restore = await change(crm, { foundBasis: BASIS, dailyDrafts: 500 });
    const student = await keptStudent(
      crm,
      candidate(name("Closing line"), `e2e.line.${run}.${++serial}`),
    );
    try {
      const body = `E2E ${run}: we saw your post about bookkeeping courses. Our next one starts in May.`;
      const queued = await tools.call<{ id: number }>(key, "queue_message", {
        prospect_id: student.id,
        channel: "dm",
        kind: "nudge",
        body,
      });
      expect(queued.isError, queued.text).toBe(false);
      const institution = await institutionOf(crm, org);
      const line = `This is the outreach team at ${institution}. We saw your public post on Instagram. If you would rather not hear from us, say so and we will not message you again.`;
      expect(dmLine(institution, "instagram")).toBe(line);
      const draft = await crm.call<Activity>("GET", `/activities/${queued.data.id}/`);
      expect(draft.comment).toBe(`${body}\n\n${line}`);
      expect(draft.comment).not.toContain("admissions team");
      expect(draft.comment!.length).toBeLessThanOrEqual(DM_MAX);
    } finally {
      await restore();
      await platform.dropKey(KEY);
      await clearRecords(crm, [student.id]);
    }
  });

  test("srch-11: a first message still waiting with an earlier closing line, whatever it called the team, shows the new line once in its review’s Message field, in what is copied and in what is saved as sent, and closing the review untouched asks nothing", async ({
    page,
  }) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
    const social = await prospectOf(crm, name("Old line"), {
      found: {
        platform: "instagram",
        handle: `e2e.old.${run}.${++serial}`,
        source: "#bookkeeping",
      },
    });
    try {
      const line = dmLine(await institutionOf(crm, org), "instagram");
      const body = "E2E: saw your post about bookkeeping courses.";
      const now = `${body}\n\n${line}`;
      // As an earlier build's `queue_message` stored it: the same line, another word for the team.
      const earlier = line.replace("the outreach team", "the admissions team");
      const draft = await draftOf(crm, social, {
        title: name("First"),
        channel: "dm",
        body: `${body}\n\n${earlier}`,
      });
      await visit(page, needsUrl(org));
      const drafts = region(page, /^Messages to send · /);
      const open = async () => {
        await button(item(drafts, draft.title), "Review").click();
        const dialog = page.getByRole("dialog");
        await expect(dialog.getByLabel("Message", { exact: true })).toHaveValue(now, {
          timeout: 30_000,
        });
        return dialog;
      };
      let dialog = await open();
      await expect(dialog.getByLabel("Message", { exact: true })).not.toHaveValue(
        /admissions team/,
      );
      // Untouched: closing it asks nothing.
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole("alertdialog")).toHaveCount(0);

      dialog = await open();
      await button(dialog, "Copy").click();
      await expect(toast(page, "Copied")).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(now);
      expect(withLine(`${body}\n\n${earlier}`, line)).toBe(now);
      await button(dialog, "Mark sent").click();
      await expect(toast(page, "Marked sent")).toBeVisible({ timeout: 30_000 });
      const sent = await crm.call<Activity>("GET", `/activities/${draft.id}/`);
      expect(sent.comment).toBe(now);
    } finally {
      await clearRecords(crm, [social.id]);
    }
  });
});

test.describe("Journey 40: the list past the platform's first page", () => {
  test.use({ allowedConsoleErrors: allowConsole(/\/periodic-agents\//, /data-layer/) });

  /** 31 searches of the run's own, one more than a page of the platform's list holds. */
  const many = () =>
    Array.from({ length: 31 }, (_, i) =>
      searchFor(`E2E list ${run}-${++serial} search number ${i + 1}`, ["reddit"]),
    );
  const second = (page: Page) =>
    page.waitForRequest(
      (r) =>
        r.method() === "GET" &&
        TASKS.test(r.url()) &&
        new URL(r.url()).searchParams.get("page") === "2",
      { timeout: 60_000 },
    );

  test("srch-12: with more tasks than one page of the platform’s list, spent Run nows and more than thirty saved searches among them, every saved search is listed and no spent Run now is", async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const restore = await change(crm, { timeZone: ZONE, foundBasis: BASIS });
    const all = many();
    try {
      for (const s of all) await saveSearch(platform, agent, s, ZONE);
      for (const s of all.slice(0, 3)) await spentRunNow(platform, agent, s);
      const asked = second(page);
      await visit(page, scheduleUrl(org));
      const next = new URL((await asked).url()).searchParams;
      // The platform's own filters, not a page of everything.
      expect(next.get("enabled")).toBe("true");
      expect(next.get("search")).toBe("saved search");
      const mine = searches(page)
        .getByRole("listitem")
        .filter({ hasText: `E2E list ${run}-` });
      await expect(mine).toHaveCount(31, { timeout: 60_000 });
      for (const s of all) await expect(item(searches(page), s.who)).toHaveCount(1);
      await expect(mine.filter({ hasText: "(now)" })).toHaveCount(0);
    } finally {
      for (const s of all) await dropSearch(platform, agent, s);
      await restore();
    }
  });

  test("srch-13: Delete on a saved search past the list’s first page says “Search deleted” only once the platform answers that it no longer has it; a delete the platform refuses says “That didn’t work” and the search stays listed", async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const restore = await change(crm, { timeZone: ZONE, foundBasis: BASIS });
    const all = many();
    try {
      for (const s of all) await saveSearch(platform, agent, s, ZONE);
      const asked = second(page);
      await visit(page, scheduleUrl(org));
      await asked;
      const mine = searches(page)
        .getByRole("listitem")
        .filter({ hasText: `E2E list ${run}-` });
      await expect(mine).toHaveCount(31, { timeout: 60_000 });
      // The one listed last sits past the platform's first page of thirty.
      const lastLine = (await mine.last().locator("div.break-words").innerText()).trim();
      const gone = all.find((s) => s.who === lastLine)!;
      // After the delete, the platform is asked for that task by its title, on or off.
      const confirmed = page.waitForRequest((r) => {
        const url = new URL(r.url());
        return (
          r.method() === "GET" &&
          TASKS.test(r.url()) &&
          url.searchParams.get("title") === findingTitle(gone) &&
          !url.searchParams.has("enabled")
        );
      });
      const began = Date.now();
      await button(item(searches(page), gone.who), "Delete").click();
      await confirmed;
      await expect(toast(page, "Search deleted")).toBeVisible({ timeout: 30_000 });
      // No waiting out the SDK's retries: seconds, not half a minute.
      expect(Date.now() - began).toBeLessThan(15_000);
      await expect(item(searches(page), gone.who)).toHaveCount(0);
      expect(await platform.tasks(agent, findingTitle(gone))).toEqual([]);

      // The platform refuses the next one (a 403, which the SDK does not retry).
      const kept = all.find((s) => s !== gone)!;
      await page.route(/\/periodic-agents\/\d+\/(\?|$)/, (route) =>
        route.request().method() === "DELETE"
          ? route.fulfill({ status: 403, json: { detail: "E2E: not now." } })
          : route.continue(),
      );
      await button(item(searches(page), kept.who), "Delete").click();
      await expect(toast(page, "That didn’t work")).toBeVisible({ timeout: 30_000 });
      await expect(item(searches(page), kept.who)).toHaveCount(1);
      expect(await platform.tasks(agent, findingTitle(kept))).toHaveLength(1);
    } finally {
      await page.unrouteAll({ behavior: "wait" });
      for (const s of all) await dropSearch(platform, agent, s);
      await restore();
    }
  });

  test("srch-14: a saved search that is turned off on the platform isn’t listed under Saved searches, and still shows in the platform’s task list below, where it can be deleted", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const restore = await change(crm, { timeZone: ZONE, foundBasis: BASIS });
    const off = searchFor(sentence("people whose search was switched off"), ["reddit"]);
    const on = searchFor(sentence("people whose search is still on"), ["reddit"]);
    try {
      await saveSearch(platform, agent, off, ZONE, false);
      await saveSearch(platform, agent, on, ZONE);
      await visit(page, scheduleUrl(org));
      await expect(item(searches(page), on.who)).toHaveCount(1, { timeout: 30_000 });
      await expect(item(searches(page), off.who)).toHaveCount(0);
      // The platform's own list, below the card, still has it, with its own Delete.
      const below = main(page).getByText(findingTitle(off), { exact: true }).first();
      await expect(below).toBeVisible({ timeout: 60_000 });
      await expect(main(page).getByRole("button", { name: "Delete task" }).first()).toBeVisible();
    } finally {
      await dropSearch(platform, agent, off);
      await dropSearch(platform, agent, on);
      await restore();
    }
  });

  test("srch-15: a sentence of 300 characters is listed whole, its run’s shortlist carries it whole, and the platform’s own task list shows it cut short with “…”", async ({
    page,
  }) => {
    test.setTimeout(900_000);
    expect(
      HTTPS,
      "the platform calls finder's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const standIn = await apifyStandIn(platform, org);
    const restoreConnectors = await connectorsOn(platform, agent, (held) => [
      ...new Set([...held, standIn.id]),
    ]);
    const restore = await change(crm, { timeZone: ZONE, foundBasis: BASIS });
    // 300 characters the stand-in's nursing posts still answer.
    const long =
      `${NURSING}, ${"whether they are finishing high school this year or already out of it, ".repeat(4)}`
        .slice(0, 300)
        .trimEnd()
        .padEnd(300, ".");
    const search = searchFor(long, ["instagram", "reddit"]);
    await dropSearch(platform, agent, search);
    const since = Date.now();
    try {
      expect(long).toHaveLength(300);
      await visit(page, scheduleUrl(org));
      const form = searches(page);
      await who(page).fill(long);
      await form.getByRole("checkbox", { name: "X", exact: true }).click();
      await form.getByRole("checkbox", { name: "YouTube", exact: true }).click();
      const made = page.waitForRequest((r) => r.method() === "POST" && TASKS.test(r.url()));
      await button(form, "Save search").click();
      const body = (await made).postDataJSON() as { title: string; prompt: string };
      expect(body.title).toBe(findingTitle(search));
      expect(body.title).toHaveLength(160);
      expect(body.title.endsWith("…")).toBe(true);
      expect(body.prompt.split("\n")[0]).toBe(`${SEARCH_PREFIX}${long}`);
      await expect(toast(page, "Search saved")).toBeVisible({ timeout: 30_000 });
      // Whole in finder's list, cut in the platform's own.
      await expect(item(form, long)).toHaveCount(1, { timeout: 30_000 });
      await expect(main(page).getByText(body.title, { exact: true }).first()).toBeVisible({
        timeout: 60_000,
      });
      const report = await runNow(page, platform, agent, search);
      await expect
        .poll(report, { timeout: 600_000, intervals: [15_000] })
        .toMatch(/Instagram[\s\S]*Reddit|Reddit[\s\S]*Instagram/);
      const lists = await shortlistsSince(crm, since);
      expect(lists, `the run's report: ${await report()}`).toHaveLength(1);
      expect(shortlistOf(lists[0])!.criteria).toBe(long);
    } finally {
      for (const a of await shortlistsSince(crm, since))
        await crm.call("DELETE", `/activities/${a.id}/`);
      await dropSearch(platform, agent, search);
      await restore();
      await restoreConnectors();
    }
  });
});

test.describe("Journey 40: asked in the chat", () => {
  test("srch-09: asked in the chat to find people who aren’t students, the Chief of Staff confirms who to look for and where before it looks, and asks for no program or class year", async ({
    page,
    pageAs,
  }) => {
    test.setTimeout(600_000);
    expect(
      HTTPS,
      "the platform calls finder's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const standIn = await apifyStandIn(platform, org);
    const restoreConnectors = await connectorsOn(platform, agent, (held) => [
      ...new Set([...held, standIn.id]),
    ]);
    const restore = await change(crm, { foundBasis: BASIS });
    const since = Date.now();
    try {
      const member = await pageAs("member");
      await landOnHome(member);
      await openChief(member, org, agent);
      const asked = await askChief(
        member,
        "Find shop owners who are asking about bookkeeping courses.",
      );
      // It asks where to look before it looks, and for nothing a student's search needed.
      expect(asked).toContain("?");
      expect(asked).not.toMatch(/class year|class of \d|which program|what program/i);
      expect(await shortlistsSince(crm, since)).toEqual([]);
    } finally {
      for (const a of await shortlistsSince(crm, since))
        await crm.call("DELETE", `/activities/${a.id}/`);
      await restore();
      await restoreConnectors();
    }
  });
});
