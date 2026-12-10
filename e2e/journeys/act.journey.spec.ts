/**
 * Journey 6 — Activities (US5): the Activities page's filters and sections, each a platform
 * query; the row, its actions and the dialog; a record's timeline and its composer. Records are
 * seeded through the platform as the admin, `E2E`-named, and swept after the run. The timeline
 * checkpoints open the prospect's and the application's record pages.
 */
import type { Locator, Page, Request } from "@playwright/test";
import { format, startOfWeek } from "date-fns";
import { test, expect } from "../fixtures/test";
import { crmOf, localAt, sweep, type Crm } from "../fixtures/crm";
import { APP_HOST, home, landOnHome, stamp, visit } from "../fixtures/session";

const main = (page: Page) => page.locator("#main-content");
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const scope = (page: Page) => page.getByRole("group", { name: "Whose activities" });
const status = (page: Page) => page.getByRole("group", { name: "Status" });
const section = (page: Page, name: string) =>
  main(page)
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: new RegExp(`^${name}\\b`) }) });
const row = (where: Locator, title: string) =>
  where.getByRole("listitem").filter({ hasText: title });
const activityDialog = (page: Page) => page.getByRole("dialog", { name: /^(New|Edit) activity$/ });
const doneToggle = (page: Page) => main(page).getByRole("button", { name: /^Done \d/ });

/** The platform's activity lists the page asks for, as they leave the browser. */
function lists(page: Page) {
  const asked: URL[] = [];
  page.on("request", (r: Request) => {
    if (r.method() !== "GET" || !/\/api\/crm\/activities\/\?/.test(r.url())) return;
    const url = new URL(r.url());
    // Not the sidebar's Needs you counts.
    if (!url.searchParams.has("metadata__has_key")) asked.push(url);
  });
  return asked;
}

async function pick(page: Page, combobox: string, option: string) {
  await page.getByRole("combobox", { name: combobox }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

/** Opens Activities on the account's own platform, on Everyone and All when asked. */
async function openActivities(page: Page, org: string, { everyone = false, all = false } = {}) {
  await visit(page, `${APP_HOST}${home(org)}/activities`);
  if (everyone) await scope(page).getByRole("button", { name: "Everyone" }).click();
  if (all) await status(page).getByRole("button", { name: "All", exact: true }).click();
}

/** A record page's timeline, on its Timeline tab where it has one. */
async function openRecord(page: Page, url: string) {
  await page.goto(url);
  const composer = page.getByRole("textbox", { name: "Activity title" });
  const tab = page.getByRole("tab", { name: "Timeline", exact: true });
  await expect(composer.or(tab).first()).toBeVisible({ timeout: 60_000 });
  if (await tab.count()) await tab.click();
  await expect(composer).toBeVisible();
}

const run = stamp();
const name = (what: string) => `E2E Act ${what} ${run}`;

// The admin's records every checkpoint reads; a checkpoint that changes one makes its own.
let crm: Crm;
let org: string;
const seeded = {} as {
  prospect: string;
  application: number;
  overdue: string;
  today: string;
  tomorrow: string;
  upcoming: string;
  done: string;
  call: string;
};

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
  crm = await crmOf(page, org);
  if (seeded.prospect) return;
  const prospect = await crm.prospect(name("Prospect"));
  const application = await crm.application(prospect.id, name("Application"));
  const links = { person: prospect.id, deal: application.id };
  const make = async (what: string, schedule_from: string, extra = {}) =>
    (await crm.activity({ title: name(what), schedule_from, ...links, ...extra })).title;
  Object.assign(seeded, {
    prospect: prospect.id,
    application: application.id,
    overdue: await make("Overdue", localAt(-1, 10), {
      comment: "E2E details",
      location: "E2E Room 1",
    }),
    today: await make("Today", localAt(0, 12)),
    tomorrow: await make("Tomorrow", localAt(1, 9, 30)),
    upcoming: await make("Upcoming", localAt(3, 10)),
    call: await make("Call", localAt(2, 15), { type: "call" }),
  });
  const done = await crm.activity({
    title: name("Done"),
    schedule_from: localAt(-2, 10),
    ...links,
  });
  await crm.done(done.id);
  seeded.done = done.title;
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.describe("Journey 6: Activities — the page", () => {
  test("act-01: Activities shows its count, “Calls, visits, meetings, tasks and notes across every prospect and application”, and New activity", async ({
    page,
  }) => {
    await openActivities(page, org);
    const title = page.getByRole("heading", { level: 1, name: /^Activities/ });
    await expect(title).toContainText(/\d/);
    await expect(
      main(page).getByText(
        "Calls, visits, meetings, tasks and notes across every prospect and application",
      ),
    ).toBeVisible();
    await expect(main(page).getByRole("button", { name: "New activity" }).first()).toBeVisible();
  });

  test("act-02: Mine, the default, and Everyone have the platform filter by counselor", async ({
    page,
  }) => {
    const asked = lists(page);
    await openActivities(page, org);
    await expect(scope(page).getByRole("button", { name: "Mine" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(row(main(page), seeded.today)).toBeVisible();
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((u) => u.searchParams.get("owner") === String(crm.userId))).toBe(true);
    asked.length = 0;
    await scope(page).getByRole("button", { name: "Everyone" }).click();
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    expect(asked.every((u) => !u.searchParams.has("owner"))).toBe(true);
    await expect(row(main(page), seeded.today)).toBeVisible();
  });

  test("act-03: Open, the default, Done and All have the platform filter by state", async ({
    page,
  }) => {
    const asked = lists(page);
    await openActivities(page, org);
    await expect(status(page).getByRole("button", { name: "Open" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(row(main(page), seeded.today)).toBeVisible();
    await expect(row(main(page), seeded.done)).toHaveCount(0);
    expect(asked.every((u) => u.searchParams.get("is_done") === "false")).toBe(true);
    asked.length = 0;
    await status(page).getByRole("button", { name: "Done", exact: true }).click();
    await expect(row(main(page), seeded.done)).toBeVisible();
    await expect(row(main(page), seeded.today)).toHaveCount(0);
    expect(asked.every((u) => u.searchParams.get("is_done") === "true")).toBe(true);
    await status(page).getByRole("button", { name: "All", exact: true }).click();
    await expect(row(main(page), seeded.today)).toBeVisible();
    await doneToggle(page).click();
    await expect(row(main(page), seeded.done)).toBeVisible();
  });

  test("act-04: a type, from All types, Call, Meeting, Email, Note, Task, Visit and Deadline, has the platform filter", async ({
    page,
  }) => {
    const asked = lists(page);
    await openActivities(page, org);
    await page.getByRole("combobox", { name: "Activity type" }).click();
    await expect(page.getByRole("option")).toHaveText([
      "All types",
      "Call",
      "Meeting",
      "Email",
      "Note",
      "Task",
      "Visit",
      "Deadline",
    ]);
    asked.length = 0;
    await page.getByRole("option", { name: "Call", exact: true }).click();
    await expect(row(main(page), seeded.call)).toBeVisible();
    await expect(row(main(page), seeded.today)).toHaveCount(0);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((u) => u.searchParams.get("type") === "call")).toBe(true);
  });

  test("act-05: a range, Overdue, Today, This week from Monday, Next 7 days or All dates by default, has the platform filter by start", async ({
    page,
  }) => {
    const asked = lists(page);
    await openActivities(page, org);
    await expect(page.getByRole("combobox", { name: "Date range" })).toHaveText("All dates");
    await pick(page, "Date range", "Overdue");
    await expect(row(main(page), seeded.overdue)).toBeVisible();
    await expect(row(main(page), seeded.today)).toHaveCount(0);
    await pick(page, "Date range", "Today");
    await expect(row(main(page), seeded.today)).toBeVisible();
    await expect(row(main(page), seeded.overdue)).toHaveCount(0);
    await pick(page, "Date range", "Next 7 days");
    await expect(row(main(page), seeded.upcoming)).toBeVisible();
    await expect(row(main(page), seeded.overdue)).toHaveCount(0);
    asked.length = 0;
    await pick(page, "Date range", "This week");
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    const monday = startOfWeek(new Date(), { weekStartsOn: 1 }).toISOString();
    expect(asked.map((u) => u.searchParams.get("schedule_from__gte"))).toContain(monday);
  });

  test("act-06: Overdue, Today, Upcoming and a folded Done show with their counts, each section its own platform query", async ({
    page,
  }) => {
    const asked = lists(page);
    await openActivities(page, org, { all: true });
    for (const name of ["Overdue", "Today", "Upcoming"]) {
      await expect(
        page.getByRole("heading", { level: 2, name: new RegExp(`^${name}`) }),
      ).toContainText(/\d/);
    }
    await expect(doneToggle(page)).toHaveAttribute("aria-expanded", "false");
    await expect(row(section(page, "Overdue"), seeded.overdue)).toBeVisible();
    await expect(row(section(page, "Today"), seeded.today)).toBeVisible();
    await expect(row(section(page, "Upcoming"), seeded.upcoming)).toBeVisible();
    // Four lists, each ordered by the platform: three open ones by start, Done by last change.
    const sections = asked.map((u) => [
      u.searchParams.get("is_done"),
      u.searchParams.get("ordering"),
      u.searchParams.has("schedule_from__gte"),
      u.searchParams.has("schedule_from__lte"),
    ]);
    expect(sections).toEqual(
      expect.arrayContaining([
        ["false", "schedule_from", false, true],
        ["false", "schedule_from", true, true],
        ["false", "schedule_from", true, false],
        ["true", "-updated_at", false, false],
      ]),
    );
  });

  test("act-07: a refetch says Refreshing…, and each section pages 100 at a time", async ({
    page,
  }) => {
    const asked = lists(page);
    await openActivities(page, org);
    expect(asked.every((u) => u.searchParams.get("page_size") === "100")).toBe(true);
    await page.route(/\/api\/crm\/activities\/\?/, async (route) => {
      await new Promise((done) => setTimeout(done, 1_500));
      await route.continue();
    });
    await scope(page).getByRole("button", { name: "Everyone" }).click();
    await expect(main(page).getByText("Refreshing…")).toBeVisible();
    await expect(main(page).getByText("Refreshing…")).toBeHidden({ timeout: 20_000 });
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

test.describe("Journey 6: Activities — nothing to show, and a failed list", () => {
  test.use({ allowedConsoleErrors: [/\/api\/crm\/activities\//] });

  test("act-08: nothing to show says “Nothing scheduled here” with a hint and New activity; a failed list shows the platform’s message and Try again", async ({
    page,
  }) => {
    const empty = { count: 0, next_page: null, previous_page: null, results: [] };
    await page.route(/\/api\/crm\/activities\/\?/, (route) => route.fulfill({ json: empty }));
    await openActivities(page, org);
    const nothing = main(page).getByRole("heading", { name: "Nothing scheduled here" });
    await expect(nothing).toBeVisible();
    await expect(main(page).getByText(/^Nothing of yours matches these filters/)).toBeVisible();
    await expect(main(page).getByRole("button", { name: "New activity" })).toHaveCount(2);
    await scope(page).getByRole("button", { name: "Everyone" }).click();
    await expect(main(page).getByText(/^Nothing matches these filters/)).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });

    await page.route(/\/api\/crm\/activities\/\?/, (route) =>
      route.fulfill({ status: 500, json: { detail: "E2E: activities are down." } }),
    );
    await page.reload();
    await expect(main(page).getByText("E2E: activities are down.")).toBeVisible({
      timeout: 30_000,
    });
    await expect(nothing).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await main(page).getByRole("button", { name: "Try again" }).click();
    await expect(row(main(page), seeded.today)).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("Journey 6: Activities — a row", () => {
  test("act-09: a row shows its icon, title, type, when, details, location, counselor, when it was logged and its application and prospect", async ({
    page,
  }) => {
    await openActivities(page, org, { all: true });
    const overdue = row(main(page), seeded.overdue);
    await expect(overdue.locator("svg").first()).toBeVisible();
    await expect(overdue).toContainText("Task");
    await expect(overdue).toContainText(`Overdue · ${format(new Date(localAt(-1, 10)), "MMM d")}`);
    await expect(overdue).toContainText("E2E details");
    await expect(overdue).toContainText("E2E Room 1");
    await expect(overdue).toContainText(/\(me\)/);
    await expect(overdue).toContainText(/logged (\d+ \w+ ago|in \d+ \w+)/);
    await expect(
      overdue.getByRole("link", { name: `Application #${seeded.application}` }),
    ).toHaveAttribute("href", `${home(org)}/applications/${seeded.application}`);
    await expect(overdue.getByRole("link", { name: "View prospect" })).toHaveAttribute(
      "href",
      `${home(org)}/prospects/${seeded.prospect}`,
    );
    await expect(row(main(page), seeded.today)).toContainText(
      `Today · ${format(new Date(localAt(0, 12)), "h:mm a")}`,
    );
    await expect(row(main(page), seeded.tomorrow)).toContainText("Tomorrow · 9:30 AM");
    await expect(row(main(page), seeded.upcoming)).toContainText(
      format(new Date(localAt(3, 10)), "MMM d, yyyy"),
    );
    await doneToggle(page).click();
    const done = row(main(page), seeded.done);
    await expect(done).toContainText(/done (\d+ \w+ ago|in \d+ \w+)/);
    await expect(done.getByText(seeded.done, { exact: true })).toHaveCSS(
      "text-decoration-line",
      "line-through",
    );
    // Unscheduled work shows on its record's timeline, the Activities page has no section for it.
    await crm.activity({ title: name("Someday"), person: seeded.prospect });
    await openRecord(page, `${APP_HOST}${home(org)}/prospects/${seeded.prospect}`);
    await expect(row(main(page), name("Someday"))).toContainText("Unscheduled");
  });

  test("act-10: Mark done and Mark not done change the activity’s state", async ({ page }) => {
    const title = name(`Toggle ${stamp()}`);
    await crm.activity({ title, schedule_from: localAt(0, 13), person: seeded.prospect });
    await openActivities(page, org);
    await row(main(page), title).getByRole("button", { name: "Mark done" }).click();
    await expect(row(main(page), title)).toHaveCount(0);
    await status(page).getByRole("button", { name: "Done", exact: true }).click();
    await row(main(page), title).getByRole("button", { name: "Mark not done" }).click();
    await expect(row(main(page), title)).toHaveCount(0);
    await status(page).getByRole("button", { name: "Open" }).click();
    await expect(row(section(page, "Today"), title)).toBeVisible();
  });

  test("act-11: More actions → Delete asks “Delete this activity?” and “Activity deleted” confirms", async ({
    page,
  }) => {
    const title = name(`Delete ${stamp()}`);
    await crm.activity({ title, schedule_from: localAt(0, 14), person: seeded.prospect });
    await openActivities(page, org);
    await row(main(page), title).getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Delete this activity?" });
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(toast(page, "Activity deleted")).toBeVisible({ timeout: 20_000 });
    await expect(row(main(page), title)).toHaveCount(0);
  });

  test("act-12: a row’s Edit shows without hovering, is reached by keyboard and on a phone, and opens “Edit activity”", async ({
    page,
  }) => {
    await openActivities(page, org);
    const today = row(main(page), seeded.today);
    const edit = today.getByRole("button", { name: "Edit", exact: true });
    await expect(edit).toBeVisible();
    await today.getByRole("link").last().focus();
    await page.keyboard.press("Tab");
    await expect(edit).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Edit activity" })).toBeVisible();
    await expect(page.locator("#activity-title")).toHaveValue(seeded.today);
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 390, height: 844 });
    await edit.scrollIntoViewIfNeeded();
    await expect(edit).toBeInViewport();
    await edit.click();
    await expect(page.getByRole("dialog", { name: "Edit activity" })).toBeVisible();
  });
});

test.describe("Journey 6: Activities — New activity and Edit activity", () => {
  test("act-13: New activity, from the button, a ?new=1 link or ⌘K, holds every field, its pickers searched on the platform", async ({
    page,
  }) => {
    await openActivities(page, org);
    await main(page).getByRole("button", { name: "New activity" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New activity" });
    await expect(dialog.getByRole("combobox", { name: "Type" })).toHaveText("Task");
    await expect(dialog.getByRole("button", { name: "Counselor", exact: true })).toContainText(
      "(me)",
    );
    await dialog.getByRole("button", { name: "About the counselor field" }).hover();
    await expect(page.getByText("Whose list this shows up on under “Mine”")).toBeVisible();
    for (const label of ["Title", "Starts", "Ends", "Location / link", "Details"])
      await expect(dialog.getByLabel(label, { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Prospect" })).toHaveText("No prospect");
    await expect(dialog.getByRole("button", { name: "Application" })).toHaveText("No application");
    await expect(dialog.getByRole("switch", { name: "Remind the counselor" })).toBeDisabled();
    await dialog.getByLabel("Starts").fill(format(new Date(localAt(1, 10)), "yyyy-MM-dd'T'HH:mm"));
    await expect(dialog.getByRole("switch", { name: "Remind the counselor" })).toBeEnabled();
    await expect(dialog.getByRole("checkbox", { name: "Already done" })).not.toBeChecked();
    // The prospect is searched on the platform.
    const searched = page.waitForRequest((r) =>
      /\/api\/crm\/persons\/\?.*search=E2E/.test(r.url()),
    );
    await dialog.getByRole("button", { name: "Prospect" }).click();
    await page.getByPlaceholder("Search prospects…").fill(name("Prospect"));
    await searched;
    await expect(page.getByRole("option", { name: new RegExp(name("Prospect")) })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.goto(`${APP_HOST}${home(org)}/activities?new=1`);
    await expect(page.getByRole("dialog", { name: "New activity" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page).toHaveURL(/\/activities$/);
    await page.keyboard.press("Escape");

    await page.keyboard.press("ControlOrMeta+k");
    await page
      .getByRole("dialog", { name: "Search" })
      .getByRole("option", { name: "New activity" })
      .click();
    await expect(page.getByRole("dialog", { name: "New activity" })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("act-14: without a title or a record the dialog says what is missing; otherwise it hints “Pick a prospect, an application, or both.”", async ({
    page,
  }) => {
    await openActivities(page, org);
    await main(page).getByRole("button", { name: "New activity" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New activity" });
    await expect(dialog.getByText("Pick a prospect, an application, or both.")).toBeVisible();
    await dialog.getByRole("button", { name: "Create activity" }).click();
    await expect(dialog.getByText("A title is required.")).toBeVisible();
    await expect(
      dialog.getByText(
        "Link the activity to a prospect or an application — at least one is needed.",
      ),
    ).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test("act-15: with a prospect picked the dialog offers only their applications, and an application picks its prospect", async ({
    page,
  }) => {
    const other = await crm.prospect(name(`Other ${stamp()}`));
    const theirs = await crm.application(other.id, name(`Other application ${stamp()}`));
    await openActivities(page, org);
    await main(page).getByRole("button", { name: "New activity" }).first().click();
    const dialog = activityDialog(page);
    await dialog.getByRole("button", { name: "Prospect" }).click();
    await page.getByPlaceholder("Search prospects…").fill(name("Prospect"));
    await page.getByRole("option", { name: new RegExp(name("Prospect")) }).click();
    const asked = page.waitForRequest(
      (r) => r.url().includes(`/api/crm/deals/?`) && r.url().includes(`person=${seeded.prospect}`),
    );
    await dialog.getByRole("button", { name: "Application" }).click();
    await asked;
    await expect(page.getByRole("option", { name: new RegExp(name("Application")) })).toBeVisible();
    await expect(page.getByRole("option", { name: new RegExp(theirs.title) })).toHaveCount(0);
    await page.keyboard.press("Escape");
    // Another prospect's application brings its prospect with it.
    await dialog.getByRole("button", { name: "Prospect" }).click();
    await page.getByRole("option", { name: "No prospect" }).click();
    await dialog.getByRole("button", { name: "Application" }).click();
    await page.getByPlaceholder("Search applications…").fill(theirs.title);
    await page.getByRole("option", { name: new RegExp(theirs.title) }).click();
    await expect(dialog.getByRole("button", { name: "Prospect" })).toHaveText(other.name);
  });
});

test.describe("Journey 6: Activities — saving, and a refused save", () => {
  test.use({ allowedConsoleErrors: [/\/api\/crm\/activities\//] });

  test("act-16: saving says “Activity created” or “Activity updated”; a refusal shows the permission message or the platform’s", async ({
    page,
    pageAs,
  }) => {
    const title = name(`Created ${stamp()}`);
    await openActivities(page, org, { everyone: true });
    await main(page).getByRole("button", { name: "New activity" }).first().click();
    const dialog = activityDialog(page);
    await dialog.getByLabel("Title", { exact: true }).fill(title);
    await dialog.getByLabel("Starts").fill(format(new Date(localAt(0, 16)), "yyyy-MM-dd'T'HH:mm"));
    await dialog.getByRole("button", { name: "Application" }).click();
    await page.getByPlaceholder("Search applications…").fill(name("Application"));
    await page.getByRole("option", { name: new RegExp(name("Application")) }).click();
    await dialog.getByRole("button", { name: "Create activity" }).click();
    await expect(toast(page, "Activity created")).toBeVisible({ timeout: 20_000 });
    await expect(row(main(page), title)).toBeVisible();
    await row(main(page), title).getByRole("button", { name: "Edit", exact: true }).click();
    await activityDialog(page).getByLabel("Title", { exact: true }).fill(`${title} edited`);
    await activityDialog(page).getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Activity updated")).toBeVisible({ timeout: 20_000 });
    await expect(row(main(page), `${title} edited`)).toBeVisible();

    // A Viewer's save: the platform refuses it.
    const viewer = await pageAs("viewer");
    await openActivities(viewer, await landOnHome(viewer), { everyone: true });
    await row(main(viewer), seeded.today)
      .getByRole("button", { name: "Edit", exact: true })
      .click();
    await activityDialog(viewer).getByRole("button", { name: "Save changes" }).click();
    await expect(toast(viewer, "You don’t have permission to do that")).toBeVisible({
      timeout: 20_000,
    });

    // Any other refusal says the platform's words.
    await page.route(/\/api\/crm\/activities\/\d+\/\?/, (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 400, json: { detail: "E2E: the platform refused this." } })
        : route.continue(),
    );
    await row(main(page), `${title} edited`)
      .getByRole("button", { name: "Edit", exact: true })
      .click();
    await activityDialog(page).getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "E2E: the platform refused this.")).toBeVisible({ timeout: 20_000 });
    await expect(activityDialog(page)).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

test.describe("Journey 6: Activities — a record’s timeline", () => {
  test("act-17: the composer saves a Note by default, as done, and logs any other type; focusing it shows Details, When, Location / link and the reminder", async ({
    page,
  }) => {
    const prospect = await crm.prospect(name(`Composer ${stamp()}`));
    await openRecord(page, `${APP_HOST}${home(org)}/prospects/${prospect.id}`);
    const box = page.getByRole("textbox", { name: "Activity title" });
    await expect(page.getByRole("combobox", { name: "Activity type" })).toHaveText("Note");
    await expect(box).toHaveAttribute("placeholder", "Write a note…");
    await box.focus();
    await expect(main(page).getByRole("textbox", { name: "Details" })).toBeVisible();
    await expect(main(page).getByLabel("When", { exact: true })).toBeVisible();
    await expect(main(page).getByLabel("Location / link", { exact: true })).toBeVisible();
    const remind = main(page).getByRole("checkbox", {
      name: /^Remind the counselor at the scheduled time/,
    });
    await expect(remind).toBeDisabled();
    const note = name(`Note ${stamp()}`);
    await box.fill(note);
    await main(page).getByRole("button", { name: "Add", exact: true }).click();
    await expect(toast(page, "Note added")).toBeVisible({ timeout: 20_000 });
    // A note is saved done: it lands in History.
    const history = main(page)
      .locator("section")
      .filter({ has: page.getByRole("heading", { level: 3, name: /^History · / }) });
    await expect(row(history, note)).toBeVisible();

    await pick(page, "Activity type", "Call");
    await expect(box).toHaveAttribute("placeholder", "Log a call…");
    const call = name(`Call ${stamp()}`);
    await box.fill(call);
    await box.press("Enter");
    await expect(toast(page, "Activity logged")).toBeVisible({ timeout: 20_000 });
    await expect(row(main(page), call)).toBeVisible();
  });

  test("act-18: the timeline shows “Open · N” soonest first and “History · N” newest done first, each the platform’s; with none, it says so", async ({
    page,
  }) => {
    const asked = lists(page);
    const prospect = await crm.prospect(name(`Timeline ${stamp()}`));
    const url = `${APP_HOST}${home(org)}/prospects/${prospect.id}`;
    await openRecord(page, url);
    await expect(
      main(page).getByText("No activity yet. Log a call, schedule a visit, or leave a note above."),
    ).toBeVisible();
    expect(asked.map((u) => u.searchParams.get("ordering"))).toEqual(
      expect.arrayContaining(["schedule_from", "-updated_at"]),
    );
    expect(asked.every((u) => u.searchParams.get("person") === prospect.id)).toBe(true);

    const on = { person: prospect.id };
    const later = await crm.activity({ ...on, title: name("Later"), schedule_from: localAt(2, 9) });
    const sooner = await crm.activity({
      ...on,
      title: name("Sooner"),
      schedule_from: localAt(1, 9),
    });
    const someday = await crm.activity({ ...on, title: name("Unscheduled") });
    const first = await crm.activity({
      ...on,
      title: name("Done first"),
      schedule_from: localAt(-3, 9),
    });
    await crm.done(first.id);
    const second = await crm.activity({
      ...on,
      title: name("Done second"),
      schedule_from: localAt(-4, 9),
    });
    await crm.done(second.id);
    await openRecord(page, url);
    // Each list is its heading's own section, inside the record's column (a section too).
    const open = main(page).getByRole("heading", { level: 3, name: /^Open · 3/ });
    await expect(open).toBeVisible();
    const openRows = open.locator("..").getByRole("listitem");
    await expect(openRows).toHaveCount(3);
    await expect(openRows.nth(0)).toContainText(sooner.title);
    await expect(openRows.nth(1)).toContainText(later.title);
    await expect(openRows.nth(2)).toContainText(someday.title);
    const done = main(page).getByRole("heading", { level: 3, name: /^History · 2/ });
    const doneRows = done.locator("..").getByRole("listitem");
    await expect(doneRows.nth(0)).toContainText(second.title);
    await expect(doneRows.nth(1)).toContainText(first.title);
  });

  test("act-19: a stage move shows the platform’s “Stage changed” note on the application’s and the prospect’s timelines", async ({
    page,
  }) => {
    const prospect = await crm.prospect(name(`Mover ${stamp()}`));
    const application = await crm.application(prospect.id, name(`Moved ${stamp()}`));
    const [from, to] = await crm.moveOn(application.id);
    for (const url of [`/applications/${application.id}`, `/prospects/${prospect.id}`]) {
      await openRecord(page, `${APP_HOST}${home(org)}${url}`);
      const note = row(main(page), "Stage changed");
      await expect(note).toBeVisible();
      await expect(note).toContainText(`${from} → ${to}`);
    }
  });

  test("act-20: an activity logged on an application names its prospect and shows on both timelines", async ({
    page,
  }) => {
    const prospect = await crm.prospect(name(`Both ${stamp()}`));
    const application = await crm.application(prospect.id, name(`Both application ${stamp()}`));
    await openRecord(page, `${APP_HOST}${home(org)}/applications/${application.id}`);
    const title = name(`On the application ${stamp()}`);
    const created = page.waitForRequest(
      (r) => r.method() === "POST" && /\/api\/crm\/activities\/\?/.test(r.url()),
    );
    await page.getByRole("textbox", { name: "Activity title" }).fill(title);
    await page.getByRole("textbox", { name: "Activity title" }).press("Enter");
    expect((await created).postDataJSON()).toMatchObject({
      deal: application.id,
      person: prospect.id,
    });
    await expect(row(main(page), title)).toBeVisible({ timeout: 20_000 });
    await openRecord(page, `${APP_HOST}${home(org)}/prospects/${prospect.id}`);
    await expect(row(main(page), title)).toBeVisible();
    await expect(
      row(main(page), title).getByRole("link", { name: `Application #${application.id}` }),
    ).toBeVisible();
  });
});

test.describe("Journey 6: Activities — on a phone", () => {
  test("act-21: on a phone the toolbar wraps and every row action stays reachable", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openActivities(page, org);
    for (const control of [
      scope(page),
      status(page),
      page.getByRole("combobox", { name: "Activity type" }),
      page.getByRole("combobox", { name: "Date range" }),
    ])
      await expect(control).toBeInViewport();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    const today = row(main(page), seeded.today);
    for (const action of ["Edit", "Mark done", "More actions"]) {
      const button = today.getByRole("button", { name: action, exact: true });
      await button.scrollIntoViewIfNeeded();
      await expect(button).toBeInViewport();
    }
    await today.getByRole("button", { name: "More actions" }).click();
    await expect(page.getByRole("menuitem", { name: "Delete" })).toBeInViewport();
  });
});
