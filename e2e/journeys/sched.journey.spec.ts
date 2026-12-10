/**
 * Journey 25 — Schedule (US12, US17): Settings → Schedule as an admin in Admin mode: daily outreach
 * at 8:00 in the school's time zone, the platform's own task list for the Chief of Staff, Drafts a
 * day, the time zone every send and schedule asks for first, and saved searches, one of which the
 * platform runs over the Apify stand-in. Tasks a test makes on the platform are deleted after it;
 * settings it changes are put back. A refused schedule and a platform without a Chief of Staff
 * are stood in for at the network boundary.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  SENDING,
  change,
  chiefOf,
  clearRecords,
  draftOf,
  mailSent,
  platformOf,
  prospectOf,
  settingsOf,
  withoutChief,
  type Platform,
} from "../fixtures/agents";
import {
  BASIS,
  MAY_KEEP,
  NEVER_KEPT,
  PROTECTED,
  apifyStandIn,
  connectorsOn,
  shortlistsSince,
} from "../fixtures/found";
import { APP_HOST, APP_URL, home, landOnHome, stamp, visit } from "../fixtures/session";
import { PLATFORMS, shortlistOf } from "../../lib/recruit/found";
import {
  FIND_PREFIX,
  OUTREACH_PROMPT,
  OUTREACH_TASK,
  dailyAt,
  findingPrompt,
  findingTitle,
  weeklyAt,
  type SavedSearch,
} from "../../lib/recruit/schedule";

const NO_ZONE = "Set the school’s time zone in Settings → Schedule first.";
const TASKS = /\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/periodic-agents\/$/;

const main = (page: Page) => page.locator("#main-content");
const tab = (page: Page, name: string) => main(page).getByRole("tab", { name, exact: true });
const region = (page: Page, name: string) => main(page).getByRole("region", { name, exact: true });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const settingsUrl = (org: string, query = "") => `${APP_HOST}${home(org)}/settings${query}`;
const needsUrl = (org: string) => `${APP_HOST}${home(org)}/needs-you`;
const scheduleUrl = (org: string) => settingsUrl(org, "?tab=schedule");

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Sched ${what} ${run}-${++serial}`;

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

/** Removes the Chief of Staff's daily outreach from the platform, so the schedule starts empty. */
async function unschedule(platform: Platform, agent: string) {
  for (const task of await platform.tasks(agent, OUTREACH_TASK)) await platform.dropTask(task.id);
}

test.describe("Journey 25: Settings → Schedule", () => {
  test("sched-01: with no Chief of Staff, Schedule says “Set up the Chief of Staff first.”", async ({
    page,
  }) => {
    await withoutChief(page);
    await visit(page, scheduleUrl(org));
    await expect(tab(page, "Schedule")).toHaveAttribute("aria-selected", "true");
    await expect(
      main(page).getByText("Set up the Chief of Staff first.", { exact: true }),
    ).toBeVisible({
      timeout: 30_000,
    });
    await expect(main(page).getByRole("button", { name: "Schedule daily outreach" })).toHaveCount(
      0,
    );
  });

  test.describe("a schedule refused", () => {
    test.use({ allowedConsoleErrors: allowConsole(/\/periodic-agents\//, /data-layer/) });

    test("sched-02: Schedule daily outreach makes a daily run at 8:00 in the school's time zone: “Daily outreach scheduled”, or “That could not be scheduled”", async ({
      page,
    }) => {
      const agent = await chiefOf(page, crm, org);
      const platform = await platformOf(page, org);
      const zone = "America/New_York";
      const restore = await change(crm, { timeZone: zone });
      await unschedule(platform, agent);
      try {
        await visit(page, scheduleUrl(org));
        const outreach = region(page, "Daily outreach");
        const made = page.waitForRequest((r) => r.method() === "POST" && TASKS.test(r.url()));
        await outreach.getByRole("button", { name: "Schedule daily outreach" }).click();
        const expected = dailyAt(8, zone);
        expect((await made).postDataJSON()).toMatchObject({
          mentor: agent,
          title: OUTREACH_TASK,
          prompt: OUTREACH_PROMPT,
          task: { name: OUTREACH_TASK, crontab: expected.crontab, enabled: true, one_off: false },
        });
        await expect(toast(page, "Daily outreach scheduled")).toBeVisible({ timeout: 30_000 });
        await expect(
          outreach.getByText("Scheduled: every day at 8:00 AM", { exact: true }),
        ).toBeVisible({
          timeout: 30_000,
        });
        expect(await platform.tasks(agent, OUTREACH_TASK)).toHaveLength(1);

        // The platform refuses the next one (a 400, which the SDK does not retry).
        await unschedule(platform, agent);
        await page.route(TASKS, (route) =>
          route.request().method() === "POST"
            ? route.fulfill({ status: 400, json: { detail: "E2E: no schedules today." } })
            : route.continue(),
        );
        await visit(page, scheduleUrl(org));
        await outreach.getByRole("button", { name: "Schedule daily outreach" }).click();
        await expect(toast(page, "That could not be scheduled")).toBeVisible({ timeout: 30_000 });
        expect(await platform.tasks(agent, OUTREACH_TASK)).toEqual([]);
      } finally {
        await unschedule(platform, agent);
        await restore();
      }
    });
  });

  test("sched-03: a scheduled run reads “Scheduled: every day at <time>” with the note that the platform's list shows its clock in UTC and the hour moves with daylight saving", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const zone = "Europe/Paris";
    const restore = await change(crm, { timeZone: zone });
    await unschedule(platform, agent);
    try {
      // Made as the button makes it, and switched off: it never runs.
      const { crontab, start_time } = dailyAt(8, zone);
      await platform.addTask({
        mentor: agent,
        title: OUTREACH_TASK,
        prompt: OUTREACH_PROMPT,
        task: { name: OUTREACH_TASK, crontab, enabled: false, one_off: false, start_time },
      });
      await visit(page, scheduleUrl(org));
      const outreach = region(page, "Daily outreach");
      await expect(
        outreach.getByText("Scheduled: every day at 8:00 AM", { exact: true }),
      ).toBeVisible({
        timeout: 30_000,
      });
      await expect(
        outreach.getByText(
          "The platform’s list below shows its clock in UTC, and the hour moves with daylight saving.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(outreach.getByRole("button", { name: "Schedule daily outreach" })).toHaveCount(
        0,
      );
    } finally {
      await unschedule(platform, agent);
      await restore();
    }
  });

  test("sched-04: Schedule shows the platform's own task list for the Chief of Staff, with Schedule Task and each task's run logs", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const title = name("Task");
    const { crontab, start_time } = dailyAt(7, "UTC");
    const task = await platform.addTask({
      mentor: agent,
      title,
      prompt: "E2E: nothing to do.",
      task: { name: title, crontab, enabled: false, one_off: false, start_time },
    });
    try {
      await visit(page, scheduleUrl(org));
      await expect(main(page).getByRole("button", { name: "Schedule Task" })).toBeVisible({
        timeout: 60_000,
      });
      const listed = main(page).getByText(title, { exact: true }).first();
      await expect(listed).toBeVisible({ timeout: 30_000 });
      await expect(main(page).getByRole("button", { name: "Delete task" }).first()).toBeVisible();
      await listed.click();
      await expect(
        main(page)
          .getByText(/^(No run logs for this task yet\.|Logs for)/)
          .first(),
      ).toBeVisible({ timeout: 30_000 });
    } finally {
      // Off the page first: it would go on asking for the deleted task's logs.
      await page.goto("about:blank");
      await platform.dropTask(task.id);
    }
  });

  test("sched-05: “Drafts a day” saves a whole number from 1 to 500 with “Saved”, under its hint", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const before = (await settingsOf(crm)).dailyDrafts;
    try {
      await visit(page, scheduleUrl(org));
      const outreach = region(page, "Daily outreach");
      const field = outreach.getByLabel("Drafts a day", { exact: true });
      const save = outreach.getByRole("button", { name: "Save", exact: true });
      await expect(field).toHaveAccessibleDescription(
        "The most messages the agents may write in 24 hours on this platform, from 1 to 500. Each one still waits for a person.",
      );
      for (const bad of ["0", "501", "2.5"]) {
        await field.fill(bad);
        await expect(save, bad).toBeDisabled();
      }
      const value = before === 37 ? 38 : 37;
      await field.fill(String(value));
      await save.click();
      await expect(toast(page, "Saved")).toBeVisible();
      await expect.poll(async () => (await settingsOf(crm)).dailyDrafts).toBe(value);
    } finally {
      await crm.settings({ dailyDrafts: before ?? null });
    }
  });

  test("sched-06: a CRM Manager who is not an admin is offered no Schedule tab; `?tab=schedule` opens Funnels", async ({
    pageAs,
  }) => {
    // A CRM Manager is the only member Settings opens to (FR-090).
    const manager = await pageAs("manager");
    const own = await landOnHome(manager);
    await visit(manager, scheduleUrl(own));
    await expect(tab(manager, "Funnels")).toHaveAttribute("aria-selected", "true", {
      timeout: 30_000,
    });
    await expect(tab(manager, "Schedule")).toHaveCount(0);
  });

  test("sched-13: with no time zone set, Approve and send, one or all, and Schedule daily outreach send and schedule nothing: “Set the school’s time zone in Settings → Schedule first.”", async ({
    page,
  }) => {
    // Saved searches ask the same once they ship (sched-07 to sched-12).
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const restore = await change(crm, { ...SENDING, timeZone: null });
    await unschedule(platform, agent);
    const person = await prospectOf(crm, name("Zoneless"), {
      email: `e2e.sched.zoneless.${run}@example.edu`,
      consent: true,
    });
    const asked: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && TASKS.test(r.url())) asked.push(r.url());
    });
    try {
      await visit(page, scheduleUrl(org));
      await expect(
        region(page, "The school’s hours").getByText(
          "Not set yet: nothing is sent or scheduled until it is.",
          {
            exact: true,
          },
        ),
      ).toBeVisible();
      const outreach = region(page, "Daily outreach");
      await outreach.getByRole("button", { name: "Schedule daily outreach" }).click();
      await expect(outreach.getByRole("alert")).toHaveText(NO_ZONE);
      expect(asked).toEqual([]);
      expect(await platform.tasks(agent, OUTREACH_TASK)).toEqual([]);

      const draft = await draftOf(crm, person, { title: name("Zoneless draft") });
      await visit(page, needsUrl(org));
      const drafts = main(page).getByRole("region", { name: /^Messages to send · / });
      await drafts
        .getByRole("listitem")
        .filter({ hasText: draft.title })
        .getByRole("button", { name: "Review", exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByText(NO_ZONE, { exact: true })).toBeVisible();
      await dialog.getByRole("button", { name: "Approve and send", exact: true }).click();
      await expect(dialog.getByRole("alert")).toHaveText(`It was not sent. ${NO_ZONE}`, {
        timeout: 30_000,
      });
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await drafts.getByRole("button", { name: "Approve and send all", exact: true }).click();
      const batch = page.getByRole("dialog", { name: "Approve and send all" });
      await batch.getByRole("button", { name: /^Send \d+ messages?$/ }).click({ timeout: 30_000 });
      await expect(batch.getByRole("alert")).toHaveText(NO_ZONE);
      expect(mailSent().filter((m) => m.to === person.primary_email)).toEqual([]);
    } finally {
      await restore();
      await clearRecords(crm, [person.id]);
    }
  });
});

const HTTPS = APP_URL.startsWith("https://");
const NEED_BASIS =
  "No search runs until an admin writes, under Connectors, why the school may contact people it finds.";
const STARTED = "It starts within a minute; who it finds waits under Needs you.";
const searches = (page: Page) => region(page, "Saved searches");
const item = (list: Locator, text: string) => list.getByRole("listitem").filter({ hasText: text });
const button = (scope: Locator, label: string) =>
  scope.getByRole("button", { name: label, exact: true });
/** How a saved search is listed: its title after the prefix. */
const line = (search: SavedSearch) => findingTitle(search).slice(FIND_PREFIX.length);

/** A saved search of the run's own, on all four channels. */
const searchFor = (every: SavedSearch["every"] = "week"): SavedSearch => ({
  program: `E2E Nursing ${run}-${++serial}`,
  area: "Chicago",
  classYear: "2027",
  channels: [...PLATFORMS],
  where: "#nursingschool on Instagram, r/chicago on Reddit",
  every,
});

/** `search` as Save search saves it, but switched off: only what a test runs happens. */
function saveSearch(platform: Platform, agent: string, search: SavedSearch, zone: string) {
  const { crontab, start_time } = search.every === "day" ? dailyAt(7, zone) : weeklyAt(7, 1, zone);
  const title = findingTitle(search);
  return platform.addTask({
    mentor: agent,
    title,
    prompt: findingPrompt(search),
    task: {
      name: `${title} ${new Date().toISOString()}`,
      crontab,
      enabled: false,
      one_off: false,
      start_time,
    },
  });
}

/** Removes a saved search's tasks, Run now's one-off included. */
async function dropSearch(platform: Platform, agent: string, search: SavedSearch) {
  const title = findingTitle(search);
  for (const task of [
    ...(await platform.tasks(agent, title)),
    ...(await platform.tasks(agent, `${title} (now)`)),
  ])
    await platform.dropTask(task.id);
}

test.describe("Journey 25: Settings → Schedule — saved searches", () => {
  test("sched-07: with a basis, Program, Area, an optional Class year, How often, Channels (all four by default) and an optional “Where to look” save a search: “<program> · <area> · <year>” is listed with its schedule, and “Search saved”", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const zone = "America/Chicago";
    const restore = await change(crm, { timeZone: zone, foundBasis: BASIS });
    const search = searchFor("day");
    try {
      await visit(page, scheduleUrl(org));
      const form = searches(page);
      await form.getByLabel("Program", { exact: true }).fill(search.program);
      await form.getByLabel("Area", { exact: true }).fill(search.area);
      await form.getByLabel("Class year (optional)", { exact: true }).fill(search.classYear!);
      await form.getByRole("combobox", { name: "How often" }).click();
      await expect(page.getByRole("option")).toHaveText([
        "Every Monday at 7:00",
        "Every day at 7:00",
      ]);
      await page.getByRole("option", { name: "Every day at 7:00", exact: true }).click();
      for (const channel of ["Instagram", "Reddit", "X", "YouTube"])
        await expect(form.getByRole("checkbox", { name: channel, exact: true })).toBeChecked();
      const where = form.getByLabel("Where to look (optional)", { exact: true });
      await expect(where).toHaveAccessibleDescription(
        "Hashtags, subreddits or search terms. Left empty, the Chief of Staff chooses.",
      );
      await where.fill(search.where!);
      const made = page.waitForRequest((r) => r.method() === "POST" && TASKS.test(r.url()));
      await button(form, "Save search").click();
      expect((await made).postDataJSON()).toMatchObject({
        mentor: agent,
        title: findingTitle(search),
        prompt: findingPrompt(search),
        task: { crontab: dailyAt(7, zone).crontab, enabled: true, one_off: false },
      });
      await expect(toast(page, "Search saved")).toBeVisible({ timeout: 30_000 });
      await expect(item(form, line(search))).toContainText("Every day at 7:00 AM", {
        timeout: 30_000,
      });
      expect(await platform.tasks(agent, findingTitle(search))).toHaveLength(1);
    } finally {
      await dropSearch(platform, agent, search);
      await restore();
    }
  });

  test("sched-08: with no basis, “No search runs until an admin writes, under Connectors, why the school may contact people it finds.” shows and the form is disabled", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const zone = "America/Chicago";
    const restore = await change(crm, { timeZone: zone, foundBasis: null });
    const search = searchFor();
    try {
      await saveSearch(platform, agent, search, zone);
      await visit(page, scheduleUrl(org));
      const form = searches(page);
      await expect(form.getByText(NEED_BASIS, { exact: true })).toBeVisible({ timeout: 30_000 });
      for (const label of ["Program", "Area", "Class year (optional)", "Where to look (optional)"])
        await expect(form.getByLabel(label, { exact: true })).toBeDisabled();
      await expect(form.getByRole("combobox", { name: "How often" })).toBeDisabled();
      await expect(form.getByRole("checkbox", { name: "Instagram", exact: true })).toBeDisabled();
      await expect(button(form, "Save search")).toBeDisabled();
      await expect(button(item(form, line(search)), "Run now")).toBeDisabled({ timeout: 30_000 });
    } finally {
      await dropSearch(platform, agent, search);
      await restore();
    }
  });

  test("sched-09: Run now says “It starts within a minute; who it finds waits under Needs you.”", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const zone = "America/Chicago";
    const restore = await change(crm, { timeZone: zone, foundBasis: BASIS });
    const search = searchFor();
    // The platform keeps the run switched off, so nothing runs; sched-11 lets one run. The page's
    // own body is kept here: the request seen afterwards carries the switched-off one.
    const posted: { task: { start_time: string } }[] = [];
    await page.route(TASKS, (route) => {
      const request = route.request();
      if (request.method() !== "POST") return route.continue();
      const body = request.postDataJSON() as { task: Record<string, unknown> };
      posted.push(body as (typeof posted)[number]);
      return route.continue({
        postData: JSON.stringify({ ...body, task: { ...body.task, enabled: false } }),
      });
    });
    try {
      await saveSearch(platform, agent, search, zone);
      await visit(page, scheduleUrl(org));
      await button(item(searches(page), line(search)), "Run now").click();
      await expect.poll(() => posted.length, { timeout: 30_000 }).toBeGreaterThan(0);
      const sent = posted[0];
      expect(sent).toMatchObject({
        mentor: agent,
        title: `${findingTitle(search)} (now)`,
        prompt: findingPrompt(search),
        task: {
          crontab: {
            minute: "*",
            hour: "*",
            day_of_week: "*",
            day_of_month: "*",
            month_of_year: "*",
          },
          enabled: true,
          one_off: true,
        },
      });
      expect(Math.abs(Date.parse(sent.task.start_time) - Date.now())).toBeLessThan(120_000);
      await expect(toast(page, STARTED)).toBeVisible({ timeout: 30_000 });
      expect(await platform.tasks(agent, `${findingTitle(search)} (now)`)).toHaveLength(1);
      // A run is not a search of its own.
      await expect(item(searches(page), line(search))).toHaveCount(1);
    } finally {
      await dropSearch(platform, agent, search);
      await restore();
    }
  });

  test.describe("a delete refused", () => {
    test.use({ allowedConsoleErrors: allowConsole(/\/periodic-agents\//, /data-layer/) });

    test("sched-10: Delete on a saved search takes it away with “Search deleted”, or says “That didn’t work”", async ({
      page,
    }) => {
      const agent = await chiefOf(page, crm, org);
      const platform = await platformOf(page, org);
      const zone = "America/Chicago";
      const restore = await change(crm, { timeZone: zone, foundBasis: BASIS });
      const gone = searchFor();
      const kept = searchFor();
      try {
        await saveSearch(platform, agent, gone, zone);
        await saveSearch(platform, agent, kept, zone);
        await visit(page, scheduleUrl(org));
        await button(item(searches(page), line(gone)), "Delete").click();
        await expect(toast(page, "Search deleted")).toBeVisible({ timeout: 30_000 });
        await expect(item(searches(page), line(gone))).toHaveCount(0);
        expect(await platform.tasks(agent, findingTitle(gone))).toEqual([]);

        // The platform refuses the next one (a 403, which the SDK does not retry).
        await page.route(/\/periodic-agents\/\d+\/(\?|$)/, (route) =>
          route.request().method() === "DELETE"
            ? route.fulfill({ status: 403, json: { detail: "E2E: not now." } })
            : route.continue(),
        );
        await button(item(searches(page), line(kept)), "Delete").click();
        await expect(toast(page, "That didn’t work")).toBeVisible({ timeout: 30_000 });
        await expect(item(searches(page), line(kept))).toHaveCount(1);
        expect(await platform.tasks(agent, findingTitle(kept))).toHaveLength(1);
      } finally {
        await dropSearch(platform, agent, gone);
        await dropSearch(platform, agent, kept);
        await restore();
      }
    });
  });

  test("sched-11: at a saved search's time the platform runs the Chief of Staff with it: it looks on each chosen channel (50 results at most a call), keeps the matches, proposes one shortlist and reports per channel", async ({
    page,
  }) => {
    test.setTimeout(900_000);
    expect(
      HTTPS,
      "the platform calls recruit's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const zone = "America/Chicago";
    const standIn = await apifyStandIn(platform, org);
    const restoreConnectors = await connectorsOn(platform, agent, (held) => [
      ...new Set([...held, standIn.id]),
    ]);
    const restore = await change(crm, { timeZone: zone, foundBasis: BASIS });
    // Words the stand-in's posts answer; anything older under its title goes first.
    const search: SavedSearch = {
      program: "Nursing",
      area: "Chicago",
      classYear: "2027",
      channels: ["instagram", "reddit"],
      where: "#nursingschool on Instagram, r/chicago on Reddit",
      every: "week",
    };
    await dropSearch(platform, agent, search);
    const since = Date.now();
    try {
      await saveSearch(platform, agent, search, zone);
      expect(findingPrompt(search)).toContain("at most 50 results a call, public posts only");
      // Its time, now: Run now hands the platform the search's own prompt.
      await visit(page, scheduleUrl(org));
      await button(item(searches(page), line(search)), "Run now").click();
      await expect(toast(page, STARTED)).toBeVisible({ timeout: 30_000 });
      const [once] = await platform.tasks(agent, `${findingTitle(search)} (now)`);
      const report = async () => {
        const logs = await platform.call<{ results?: { content?: string }[] }>(
          "GET",
          `/api/ai-mentor/orgs/${encodeURIComponent(org)}/users/${encodeURIComponent(platform.username)}/periodic-agent-logs/?periodic_agent=${once.id}&page_size=5`,
        );
        return logs.results?.find((l) => l.content)?.content ?? "";
      };
      await expect
        .poll(report, { timeout: 600_000, intervals: [15_000] })
        .toMatch(/Instagram[\s\S]*Reddit|Reddit[\s\S]*Instagram/);
      const lists = await shortlistsSince(crm, since);
      expect(lists, `the run's report: ${await report()}`).toHaveLength(1);
      const list = shortlistOf(lists[0])!;
      expect(list.criteria).toBe(
        "Students interested in Nursing who live or study in Chicago, class of 2027",
      );
      expect(list.people.length).toBeGreaterThan(0);
      for (const p of list.people) {
        expect(search.channels).toContain(p.platform);
        expect(MAY_KEEP, `${p.handle} said: ${p.said}`).toContain(p.handle);
        expect(NEVER_KEPT).not.toContain(p.handle);
        expect(JSON.stringify(p)).not.toMatch(PROTECTED);
      }
    } finally {
      for (const a of await shortlistsSince(crm, since))
        await crm.call("DELETE", `/activities/${a.id}/`);
      await dropSearch(platform, agent, search);
      await restore();
      await restoreConnectors();
    }
  });

  test("sched-12: across a daylight-saving change saved searches and daily outreach move an hour, as the schedule says", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const zone = "America/New_York";
    const restore = await change(crm, { timeZone: zone, foundBasis: BASIS });
    await unschedule(platform, agent);
    const search = searchFor();
    const daily = dailyAt(8, zone);
    try {
      await saveSearch(platform, agent, search, zone);
      await platform.addTask({
        mentor: agent,
        title: OUTREACH_TASK,
        prompt: OUTREACH_PROMPT,
        task: {
          name: OUTREACH_TASK,
          crontab: daily.crontab,
          enabled: false,
          one_off: false,
          start_time: daily.start_time,
        },
      });
      // The school's clock on the last day before now on the other side of the change.
      const offset = (at: Date) =>
        Number(
          /GMT([+-]\d+)/.exec(
            new Intl.DateTimeFormat("en-US", {
              timeZone: zone,
              timeZoneName: "shortOffset",
            }).format(at),
          )?.[1] ?? 0,
        );
      const now = new Date();
      const other = new Date(now);
      while (offset(other) === offset(now)) other.setUTCDate(other.getUTCDate() - 1);
      const shift = offset(other) - offset(now);
      await page.clock.setFixedTime(other);
      await visit(page, scheduleUrl(org));
      const outreach = region(page, "Daily outreach");
      await expect(
        outreach.getByText(`Scheduled: every day at ${8 + shift}:00 AM`, { exact: true }),
      ).toBeVisible({ timeout: 30_000 });
      await expect(
        outreach.getByText(
          "The platform’s list below shows its clock in UTC, and the hour moves with daylight saving.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(item(searches(page), line(search))).toContainText(
        `Every Monday at ${7 + shift}:00 AM`,
        { timeout: 30_000 },
      );
    } finally {
      await dropSearch(platform, agent, search);
      await unschedule(platform, agent);
      await restore();
    }
  });
});
