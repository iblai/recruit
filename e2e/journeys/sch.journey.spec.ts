/**
 * Journey 10 — Schools (US8): the list searched, filtered and paged by the platform; New school;
 * a school's record, its Details, its tabs, its timeline and its delete. Records are seeded
 * through the platform as the admin, `E2E`-named, and swept after the run; a checkpoint that
 * changes or counts a school makes its own.
 */
import type { Locator, Page, Request } from "@playwright/test";
import { format } from "date-fns";
import { test, expect } from "../fixtures/test";
import { crmOf, localAt, sweep, type Crm } from "../fixtures/crm";
import { APP_HOST, home, landOnHome, stamp, visit, tabPanel } from "../fixtures/session";
import type { Activity, Deal, Organization, Person, Tag } from "../../lib/crm/types";

const main = (page: Page) => page.locator("#main-content");
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const row = (where: Locator, text: string) => where.getByRole("row").filter({ hasText: text });
const item = (where: Locator, text: string) =>
  where.getByRole("listitem").filter({ hasText: text });
const searchBox = (page: Page) => page.getByRole("searchbox", { name: "Search schools" });
const newSchool = (page: Page) => page.getByRole("dialog", { name: "New school" });
const timelinePart = (page: Page, name: RegExp) =>
  main(page)
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 3, name }) });
const number = (n: number) => new Intl.NumberFormat("en").format(n);

/** The platform's `path` lists the page asks for, as they leave the browser. */
function lists(page: Page, path = "organizations") {
  const asked: URL[] = [];
  const list = new RegExp(`/api/crm/${path}/\\?`);
  page.on("request", (r: Request) => {
    if (r.method() === "GET" && list.test(r.url())) asked.push(new URL(r.url()));
  });
  return asked;
}

const run = stamp();
const name = (what: string) => `E2E Sch ${what} ${run}`;

// The admin's records the read-only checkpoints share.
let crm: Crm;
let org: string;
const seeded = {} as {
  school: Organization;
  abroad: Organization;
  tag: Tag;
  open: string;
  done: string;
};

const schoolsUrl = () => `${APP_HOST}${home(org)}/schools`;

/** A school of the run's own, as the platform made it. */
const school = (what: string, body: Partial<Organization> = {}) =>
  crm.call<Organization>("POST", "/organizations/", { name: name(`${what} ${stamp()}`), ...body });

/** A prospect from `of`, and with `apply` an application of theirs from there too. */
async function prospectOf(of: Organization, extra: Partial<Person> = {}, apply = false) {
  const person = await crm.call<Person>("POST", "/persons/", {
    name: name(`Prospect ${stamp()}`),
    organization: of.id,
    ...extra,
  });
  if (!apply) return { person };
  const made = await crm.application(person.id, name(`Application ${stamp()}`));
  const deal = await crm.call<Deal>("PATCH", `/deals/${made.id}/`, { organization: of.id });
  return { person, deal };
}

/** Opens a school's record, on `tab` when given. */
async function openRecord(page: Page, id: string, tab?: string) {
  await visit(page, `${schoolsUrl()}/${id}`);
  if (tab) await page.getByRole("tab", { name: tab, exact: true }).click();
}

const reread = (id: string) => crm.call<Organization>("GET", `/organizations/${id}/`);

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
  crm = await crmOf(page, org);
  if (seeded.school) return;
  const tag = await crm.tag(name("Tag"));
  const lincoln = await crm.call<Organization>("POST", "/organizations/", {
    name: name("Lincoln"),
    address: {
      street: "1 E2E Way",
      city: "Austin",
      state: "TX",
      postal_code: "78701",
      country: "United States",
    },
    owner: crm.userId,
    metadata: { school_type: "high_school" },
  });
  await crm.tagRecord("organizations", lincoln.id, tag.id);
  const made = await crm.call<Organization>("POST", "/organizations/", {
    name: name("Abroad"),
    address: { country: "Canada" },
  });
  // The platform makes the caller the owner of a school created with none; only an edit clears it.
  const abroad = await crm.call<Organization>("PATCH", `/organizations/${made.id}/`, {
    owner: null,
  });
  const open = await crm.activity({
    title: name("Visit"),
    organization: lincoln.id,
    schedule_from: localAt(1, 10),
  });
  const done = await crm.activity({
    title: name("Fair"),
    organization: lincoln.id,
    schedule_from: localAt(-3, 10),
  });
  await crm.done(done.id);
  Object.assign(seeded, { school: lincoln, abroad, tag, open: open.title, done: done.title });
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.describe("Journey 10: Schools — the list", () => {
  test("sch-01: Schools & partners shows the platform’s count, its description and 50 rows a page", async ({
    page,
  }) => {
    const asked = lists(page);
    const answered = page.waitForResponse(
      (r) => r.request().method() === "GET" && /\/api\/crm\/organizations\/\?/.test(r.url()),
    );
    await visit(page, schoolsUrl());
    const { count } = (await (await answered).json()) as { count: number };
    await expect(
      page.getByRole("heading", { level: 1, name: /^Schools & partners/ }),
    ).toContainText(number(count));
    await expect(
      main(page).getByText(
        "High schools, colleges, community organizations, agencies and employers your prospects come from",
      ),
    ).toBeVisible();
    expect(asked.length).toBeGreaterThan(0);
    expect(
      asked.every(
        (u) => u.searchParams.get("page") === "1" && u.searchParams.get("page_size") === "50",
      ),
    ).toBe(true);
    await expect(
      main(page).getByText(`1–${number(Math.min(count, 50))} of ${number(count)}`),
    ).toBeVisible();
  });

  test("sch-02: the columns are Name, Type, City / State (else Country), Counselor, Tags and Created; a row click or Enter opens the school", async ({
    page,
  }) => {
    await visit(page, schoolsUrl());
    await searchBox(page).fill(run);
    const lincoln = row(main(page), seeded.school.name);
    await expect(lincoln).toBeVisible({ timeout: 30_000 });
    await expect(main(page).getByRole("columnheader")).toHaveText([
      "Name",
      "Type",
      "City / State",
      "Counselor",
      "Tags",
      "Created",
    ]);
    await expect(lincoln.getByRole("cell")).toHaveText([
      seeded.school.name,
      "High school",
      "Austin, TX",
      /\(me\)$/,
      seeded.tag.name,
      format(new Date(seeded.school.created_at), "MMM d, yyyy"),
    ]);
    await expect(row(main(page), seeded.abroad.name).getByRole("cell")).toHaveText([
      seeded.abroad.name,
      "—",
      "Canada",
      "Unassigned",
      "—",
      format(new Date(seeded.abroad.created_at), "MMM d, yyyy"),
    ]);
    // A click anywhere on the row opens the school.
    await lincoln.getByRole("cell").nth(2).click();
    await page.waitForURL(new RegExp(`/schools/${seeded.school.id}$`), { timeout: 30_000 });
    // Enter on its name does too.
    await visit(page, schoolsUrl());
    await searchBox(page).fill(run);
    await row(main(page), seeded.school.name)
      .getByRole("link", { name: seeded.school.name })
      .focus();
    await page.keyboard.press("Enter");
    await page.waitForURL(new RegExp(`/schools/${seeded.school.id}$`), { timeout: 30_000 });
  });

  test("sch-03: typing in “Search schools by name…” has the platform match names after a short pause", async ({
    page,
  }) => {
    const asked = lists(page);
    await visit(page, schoolsUrl());
    await expect(searchBox(page)).toHaveAttribute("placeholder", "Search schools by name…");
    asked.length = 0;
    await searchBox(page).pressSequentially(seeded.school.name, { delay: 20 });
    await expect(row(main(page), seeded.school.name)).toBeVisible({ timeout: 30_000 });
    await expect(row(main(page), seeded.abroad.name)).toHaveCount(0);
    // One ask once typing paused, never one a keystroke.
    expect(asked.map((u) => u.searchParams.get("name")).filter(Boolean)).toEqual([
      seeded.school.name,
    ]);
  });

  test("sch-04: Counselor and Tag, each searched on the platform, filter the list, and Clear resets them", async ({
    page,
  }) => {
    const asked = lists(page);
    const members = lists(page, "members");
    const tags = lists(page, "tags");
    await visit(page, schoolsUrl());
    // The unfiltered list, which Clear brings back from the cache without asking again.
    await expect(main(page).getByRole("row").nth(1)).toBeVisible({ timeout: 30_000 });
    const unfiltered = await main(page).getByRole("row").count();
    await searchBox(page).fill(run);
    await expect(row(main(page), seeded.abroad.name)).toBeVisible({ timeout: 30_000 });

    const username = await page.evaluate(
      () => JSON.parse(localStorage.getItem("userData") ?? "{}").user_nicename as string,
    );
    await main(page).getByRole("button", { name: "Any counselor" }).click();
    await page.getByPlaceholder("Search counselors…").fill(username);
    await expect
      .poll(() => members.some((u) => u.searchParams.get("query") === username))
      .toBe(true);
    await page.getByRole("option", { name: /\(me\)$/ }).click();
    await expect(row(main(page), seeded.abroad.name)).toHaveCount(0);
    await expect(row(main(page), seeded.school.name)).toBeVisible();
    expect(asked.at(-1)?.searchParams.get("owner")).toBe(String(crm.userId));

    await main(page).getByRole("button", { name: "Any tag" }).click();
    await page.getByPlaceholder("Search tags…").fill(seeded.tag.name);
    await expect
      .poll(() => tags.some((u) => u.searchParams.get("name") === seeded.tag.name))
      .toBe(true);
    await page.getByRole("option", { name: seeded.tag.name }).click();
    await expect.poll(() => asked.at(-1)?.searchParams.get("tags")).toBe(String(seeded.tag.id));
    await expect(row(main(page), seeded.school.name)).toBeVisible();

    await main(page).getByRole("button", { name: "Clear", exact: true }).click();
    await expect(searchBox(page)).toHaveValue("");
    await expect(main(page).getByRole("button", { name: "Any counselor" })).toBeVisible();
    await expect(main(page).getByRole("button", { name: "Any tag" })).toBeVisible();
    await expect(main(page).getByRole("row")).toHaveCount(unfiltered);
  });

  test("sch-05: nothing matching says “No schools match these filters”; no schools at all says “No schools yet” with Add your first school", async ({
    page,
  }) => {
    await visit(page, schoolsUrl());
    await searchBox(page).fill(name(`Nothing ${stamp()}`));
    await expect(
      main(page).getByRole("heading", { name: "No schools match these filters" }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(main(page).getByText("Try a different name, counselor or tag.")).toBeVisible();
    await main(page).getByRole("button", { name: "Clear filters" }).click();
    await expect(searchBox(page)).toHaveValue("");

    const empty = { count: 0, next_page: null, previous_page: null, results: [] };
    await page.route(/\/api\/crm\/organizations\/\?/, (route) => route.fulfill({ json: empty }));
    await page.reload();
    await expect(main(page).getByRole("heading", { name: "No schools yet" })).toBeVisible({
      timeout: 30_000,
    });
    await main(page).getByRole("button", { name: "Add your first school" }).click();
    await expect(newSchool(page)).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

test.describe("Journey 10: Schools — a failed list", () => {
  test.use({ allowedConsoleErrors: [/\/api\/crm\/organizations\//] });

  test("sch-06: a failed list shows the platform’s message and Try again, never “No schools yet”", async ({
    page,
  }) => {
    await page.route(/\/api\/crm\/organizations\/\?/, (route) =>
      route.fulfill({ status: 500, json: { detail: "E2E: schools are down." } }),
    );
    await visit(page, schoolsUrl());
    await expect(main(page).getByText("E2E: schools are down.")).toBeVisible({ timeout: 30_000 });
    await expect(main(page).getByText("No schools yet")).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await main(page).getByRole("button", { name: "Try again" }).click();
    await expect(main(page).getByRole("table")).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("Journey 10: Schools — New school", () => {
  test("sch-07: New school, from the button, a ?new=1 link or ⌘K, holds Name, Type (Not set and seven types), the address and Counselor (me)", async ({
    page,
  }) => {
    await visit(page, schoolsUrl());
    await main(page).getByRole("button", { name: "New school" }).click();
    const dialog = newSchool(page);
    await expect(dialog.getByLabel("Name", { exact: true })).toHaveAttribute("required", "");
    const type = dialog.getByRole("combobox", { name: "Type" });
    await expect(type).toHaveText("Not set");
    await type.click();
    await expect(page.getByRole("option")).toHaveText([
      "Not set",
      "High school",
      "Community college",
      "University",
      "Community organization",
      "Agency",
      "Employer",
      "Other",
    ]);
    await page.keyboard.press("Escape");
    for (const label of ["Street", "City", "State / region", "Postal code", "Country"])
      await expect(dialog.getByLabel(label, { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Counselor", exact: true })).toContainText(
      "(me)",
    );
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.goto(`${schoolsUrl()}?new=1`);
    await expect(newSchool(page)).toBeVisible({ timeout: 30_000 });
    await expect(page).toHaveURL(/\/schools$/);
    await page.keyboard.press("Escape");

    await page.keyboard.press("ControlOrMeta+k");
    await page
      .getByRole("dialog", { name: "Search" })
      .getByRole("option", { name: "New school" })
      .click();
    await expect(newSchool(page)).toBeVisible({ timeout: 30_000 });
  });

  test("sch-08: without a name Create school is disabled; saving says “<name> added” and opens the school", async ({
    page,
  }) => {
    const created = name(`New ${stamp()}`);
    await visit(page, schoolsUrl());
    await main(page).getByRole("button", { name: "New school" }).click();
    const dialog = newSchool(page);
    await expect(dialog.getByRole("button", { name: "Create school" })).toBeDisabled();
    await dialog.getByLabel("Name", { exact: true }).fill(created);
    await dialog.getByRole("combobox", { name: "Type" }).click();
    await page.getByRole("option", { name: "Community organization" }).click();
    await dialog.getByLabel("City", { exact: true }).fill("Portland");
    await dialog.getByLabel("State / region", { exact: true }).fill("OR");
    await dialog.getByRole("button", { name: "Create school" }).click();
    await expect(toast(page, `${created} added`)).toBeVisible({ timeout: 20_000 });
    await page.waitForURL(/\/schools\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(created);
    const id = new URL(page.url()).pathname.split("/").pop()!;
    expect(await reread(id)).toMatchObject({
      name: created,
      owner: crm.userId,
      address: { city: "Portland", state: "OR" },
      metadata: { school_type: "community_organization" },
    });
  });
});

test.describe("Journey 10: Schools — a refused save", () => {
  test.use({ allowedConsoleErrors: [/\/api\/crm\/organizations\//] });

  test("sch-09: a name another school holds says “Already in use on this platform” beside it; any other refusal says the platform’s words, else “Could not create this school”", async ({
    page,
  }) => {
    await visit(page, schoolsUrl());
    await main(page).getByRole("button", { name: "New school" }).click();
    const dialog = newSchool(page);
    const field = dialog.getByLabel("Name", { exact: true });
    await field.fill(seeded.school.name);
    await dialog.getByRole("button", { name: "Create school" }).click();
    await expect(dialog.getByText("Already in use on this platform")).toBeVisible({
      timeout: 20_000,
    });
    await expect(field).toHaveAttribute("aria-invalid", "true");

    const refuse = (fulfill: Parameters<import("@playwright/test").Route["fulfill"]>[0]) =>
      page.route(/\/api\/crm\/organizations\/\?/, (route) =>
        route.request().method() === "POST" ? route.fulfill(fulfill) : route.continue(),
      );
    await refuse({ status: 400, json: { detail: "E2E: the platform refused this." } });
    await field.fill(name(`Refused ${stamp()}`));
    await dialog.getByRole("button", { name: "Create school" }).click();
    await expect(toast(page, "E2E: the platform refused this.")).toBeVisible({ timeout: 20_000 });
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await refuse({ status: 502, contentType: "text/html", body: "<html>502</html>" });
    await dialog.getByRole("button", { name: "Create school" }).click();
    await expect(toast(page, "Could not create this school")).toBeVisible({ timeout: 20_000 });
    await expect(dialog).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("sch-10: the record shows the name, edited in place, “<type> · <City, State> · N prospects”, Add prospect and More actions → Delete school", async ({
    page,
  }) => {
    const austin = await school("Header", {
      address: { city: "Austin", state: "TX" },
      metadata: { school_type: "high_school" },
    });
    await prospectOf(austin);
    await openRecord(page, austin.id);
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveText(austin.name);
    await expect(
      main(page).getByText("High school · Austin, TX · 1 prospect", { exact: true }),
    ).toBeVisible();
    await expect(main(page).getByRole("button", { name: "Add prospect" }).first()).toBeVisible();
    await main(page).getByRole("button", { name: "More actions" }).first().click();
    await expect(page.getByRole("menuitem", { name: "Delete school" })).toBeVisible();
    await page.keyboard.press("Escape");

    // The name is edited in place: Enter saves, and a name another school holds says so.
    await title.getByRole("button").click();
    const box = page.getByRole("textbox", { name: "School name" });
    await box.fill(`${austin.name} renamed`);
    await box.press("Enter");
    await expect(title).toHaveText(`${austin.name} renamed`);
    await title.getByRole("button").click();
    await box.fill(seeded.school.name);
    await box.press("Enter");
    await expect(main(page).getByText("Already in use on this platform")).toBeVisible({
      timeout: 20_000,
    });
    await box.press("Escape");
    await expect(title).toHaveText(`${austin.name} renamed`);
  });
});

test.describe("Journey 10: Schools — a school’s record", () => {
  test("sch-11: Details holds Type, the five address lines, where clearing one removes it, Counselor, Tags, Created and Updated", async ({
    page,
  }) => {
    const detailed = await school("Details", {
      address: {
        street: "1 E2E Way",
        city: "Austin",
        state: "TX",
        postal_code: "78701",
        country: "United States",
      },
      owner: crm.userId,
    });
    await openRecord(page, detailed.id);
    const details = main(page).getByRole("region", { name: "Details" });
    await expect(details.locator("dt")).toHaveText([
      "Type",
      "Street",
      "City",
      "State / region",
      "Postal code",
      "Country",
      "Counselor",
      "Tags",
      "Created",
      "Updated",
    ]);
    await details.getByRole("combobox", { name: "Type" }).click();
    await page.getByRole("option", { name: "Agency" }).click();
    await expect.poll(async () => (await reread(detailed.id)).metadata?.school_type).toBe("agency");
    await details.getByRole("button", { name: "1 E2E Way" }).click();
    const street = page.getByRole("textbox", { name: "Street" });
    await street.fill("");
    await street.press("Enter");
    await expect(details.getByRole("button", { name: "Add a street" })).toBeVisible();
    await expect
      .poll(async () => "street" in ((await reread(detailed.id)).address ?? {}))
      .toBe(false);
    expect((await reread(detailed.id)).address).toMatchObject({
      city: "Austin",
      country: "United States",
    });
    await expect(details.getByRole("button", { name: /\(me\)$/ })).toBeVisible();
    await expect(details.getByRole("button", { name: "Add tag" })).toBeVisible();
    await expect(details.getByText(/^\d+ \w+ ago$/)).toHaveCount(2);
  });

  test("sch-12: Prospects pages the school’s prospects with Intended program, Grad year and Counselor, “N prospects” and Add prospect, which opens the dialog prefilled and stays on the page", async ({
    page,
  }) => {
    const asked = lists(page, "persons");
    const tabbed = await school("Prospects");
    await prospectOf(tabbed, {
      job_title: "E2E Nursing",
      owner: crm.userId,
      metadata: { graduation_year: "2027" },
    });
    await openRecord(page, tabbed.id);
    const panel = tabPanel(main(page));
    await expect(panel.getByRole("columnheader")).toHaveText([
      "Name",
      "Stage",
      "Intended program",
      "Grad year",
      "Counselor",
    ]);
    await expect(row(panel, "E2E Nursing")).toContainText("2027");
    await expect(row(panel, "E2E Nursing")).toContainText("(me)");
    await expect(panel.getByText("1 prospect", { exact: true })).toBeVisible();
    expect(
      asked.some(
        (u) =>
          u.searchParams.get("organization") === tabbed.id &&
          u.searchParams.get("active") === "true" &&
          u.searchParams.get("page") === "1" &&
          u.searchParams.get("page_size") === "50",
      ),
    ).toBe(true);

    await panel.getByRole("button", { name: "Add prospect" }).click();
    const dialog = page.getByRole("dialog", { name: "New prospect" });
    await expect(dialog.getByLabel("School", { exact: true })).toContainText(tabbed.name);
    const added = name(`Added ${stamp()}`);
    await dialog.getByLabel("Name", { exact: true }).fill(added);
    await dialog.getByRole("button", { name: "Create prospect" }).click();
    await expect(dialog).toBeHidden({ timeout: 30_000 });
    await expect(page).toHaveURL(new RegExp(`/schools/${tabbed.id}$`));
    await expect(row(panel, added)).toBeVisible();
    await expect(panel.getByText("2 prospects", { exact: true })).toBeVisible();
  });

  test("sch-13: a school with no prospects says “No prospects from here yet” and “Add the students you are recruiting from <school>…”", async ({
    page,
  }) => {
    const empty = await school("Empty");
    await openRecord(page, empty.id);
    await expect(
      main(page).getByRole("heading", { name: "No prospects from here yet" }),
    ).toBeVisible();
    await expect(
      main(page).getByText(`Add the students you are recruiting from ${empty.name}`),
    ).toBeVisible();
    await expect(tabPanel(main(page)).getByRole("button", { name: "Add prospect" })).toBeVisible();
  });

  test("sch-14: Applications pages the school’s applications with New application prefilled; with none, “No prospect from <school> has started an application yet.”", async ({
    page,
  }) => {
    const asked = lists(page, "deals");
    const applied = await school("Applications");
    await openRecord(page, applied.id, "Applications");
    await expect(
      main(page).getByText(`No prospect from ${applied.name} has started an application yet.`),
    ).toBeVisible();

    const { deal } = await prospectOf(applied, {}, true);
    await openRecord(page, applied.id, "Applications");
    const panel = tabPanel(main(page));
    await expect(row(panel, deal!.title)).toContainText("Open");
    await expect(panel.getByText("1 application", { exact: true })).toBeVisible();
    expect(
      asked.some(
        (u) =>
          u.searchParams.get("organization") === applied.id &&
          u.searchParams.get("page") === "1" &&
          u.searchParams.get("page_size") === "50",
      ),
    ).toBe(true);
    await panel.getByRole("link", { name: "New application" }).click();
    const dialog = page.getByRole("dialog", { name: "New application" });
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expect(dialog.getByLabel("School", { exact: true })).toContainText(applied.name);
  });

  test("sch-15: deleting asks “Delete <name>?”, says “<name> deleted”, opens Schools, and its prospects and applications keep their records", async ({
    page,
  }) => {
    const doomed = await school("Doomed");
    const { person, deal } = await prospectOf(doomed, {}, true);
    await openRecord(page, doomed.id);
    await main(page).getByRole("button", { name: "More actions" }).first().click();
    await page.getByRole("menuitem", { name: "Delete school" }).click();
    const confirm = page.getByRole("alertdialog", { name: `Delete ${doomed.name}?` });
    await expect(confirm).toContainText(
      "The school is removed. Its prospects and applications stay — they simply lose their school.",
    );
    await confirm.getByRole("button", { name: "Delete school" }).click();
    await expect(toast(page, `${doomed.name} deleted`)).toBeVisible({ timeout: 20_000 });
    await page.waitForURL(/\/schools$/, { timeout: 30_000 });
    expect(await crm.call<Person>("GET", `/persons/${person.id}/`)).toMatchObject({
      id: person.id,
      organization: null,
    });
    expect(await crm.call<Deal>("GET", `/deals/${deal!.id}/`)).toMatchObject({
      id: deal!.id,
      organization: null,
    });
  });
});

test.describe("Journey 10: Schools — a school that is gone or can’t be read", () => {
  test.use({ allowedConsoleErrors: [/\/api\/crm\/organizations\//] });

  test("sch-16: a school that no longer exists says so; one that can’t be read shows the platform’s message and a way back", async ({
    page,
  }) => {
    await visit(page, `${schoolsUrl()}/${crypto.randomUUID()}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "This school no longer exists" }),
    ).toBeVisible();
    await expect(
      main(page).getByText("It may have been deleted by someone else on your team."),
    ).toBeVisible();

    await page.route(new RegExp(`/api/crm/organizations/${seeded.school.id}/\\?`), (route) =>
      route.fulfill({ status: 500, json: { detail: "E2E: this school can’t be read." } }),
    );
    await visit(page, `${schoolsUrl()}/${seeded.school.id}`);
    await expect(main(page).getByText("E2E: this school can’t be read.")).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await main(page).getByRole("button", { name: "Back to schools" }).click();
    await page.waitForURL(/\/schools$/, { timeout: 30_000 });
  });
});

test.describe("Journey 10: Schools — on a phone", () => {
  test("sch-17: on a phone the table scrolls sideways and the record stacks into one column", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await visit(page, schoolsUrl());
    const table = main(page).getByRole("table");
    await expect(table).toBeVisible({ timeout: 30_000 });
    expect(
      await table.evaluate((t) => t.parentElement!.scrollWidth > t.parentElement!.clientWidth),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await openRecord(page, seeded.school.id);
    const details = (await main(page).getByRole("region", { name: "Details" }).boundingBox())!;
    const tabs = (await main(page).getByRole("tablist").boundingBox())!;
    expect(tabs.y).toBeGreaterThanOrEqual(details.y + details.height - 1);
    expect(Math.abs(tabs.x - details.x)).toBeLessThanOrEqual(1);
  });
});

test.describe("Journey 10: Schools — a school’s timeline", () => {
  test("sch-18: the Timeline tab shows what is logged on the school, open and history, each paged by the platform", async ({
    page,
  }) => {
    const asked = lists(page, "activities");
    await openRecord(page, seeded.school.id, "Timeline");
    await expect(item(timelinePart(page, /^Open · 1/), seeded.open)).toBeVisible({
      timeout: 30_000,
    });
    await expect(item(timelinePart(page, /^History · 1/), seeded.done)).toBeVisible();
    const parts = asked
      .filter((u) => u.searchParams.get("organization") === seeded.school.id)
      .map((u) => [
        u.searchParams.get("is_done"),
        u.searchParams.get("ordering"),
        u.searchParams.get("page"),
        u.searchParams.get("page_size"),
      ]);
    expect(parts).toEqual(
      expect.arrayContaining([
        ["false", "schedule_from", "1", "100"],
        ["true", "-updated_at", "1", "100"],
      ]),
    );
  });

  test("sch-19: a note logged on the school’s timeline is saved against the school", async ({
    page,
  }) => {
    const noted = await school("Noted");
    await openRecord(page, noted.id, "Timeline");
    const note = name(`Note ${stamp()}`);
    const created = page.waitForRequest(
      (r) => r.method() === "POST" && /\/api\/crm\/activities\/\?/.test(r.url()),
    );
    const box = page.getByRole("textbox", { name: "Activity title" });
    await box.fill(note);
    await box.press("Enter");
    expect((await created).postDataJSON()).toMatchObject({
      organization: noted.id,
      type: "note",
      is_done: true,
    });
    await expect(toast(page, "Note added")).toBeVisible({ timeout: 20_000 });
    await expect(item(timelinePart(page, /^History · 1/), note)).toBeVisible();
    const { results } = await crm.call<{ results: Activity[] }>(
      "GET",
      `/activities/?organization=${noted.id}`,
    );
    expect(results).toMatchObject([
      { title: note, organization: noted.id, person: null, deal: null },
    ]);
  });
});
