/**
 * Journey 17 — Funnels, sources and scope (US13): who opens Settings, a funnel's editor and its
 * stages, Sources, About, and recruit's own records. Funnels, stages and sources are made through
 * the platform as the admin, `E2E`-named and swept after the run, and the platform's default funnel
 * is put back. What the throwaway platform can't produce (a refusal, an empty list, a platform that
 * can't keep apps apart) is stood in for at the network boundary.
 */
import type { Locator, Page } from "@playwright/test";
import { format } from "date-fns";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  APP,
  APP_HOST,
  MAIN,
  STUB,
  home,
  landOnHome,
  signInApp,
  stamp,
  visit,
} from "../fixtures/session";
import type { Deal, LeadSource, Paginated, Pipeline, PipelineStage } from "../../lib/crm/types";

const FORBIDDEN = "You don’t have permission to do that";
const SCOPE_TITLE = "Recruit can’t open this platform’s CRM";
const NONE = { count: 0, next_page: null, previous_page: null, results: [] };
// The community platform's sample funnel (lib/recruit/sample/data.ts).
const SAMPLE_FUNNEL = "Admissions Fall 2027";

const main = (page: Page) => page.locator("#main-content");
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const tab = (page: Page, name: string) => main(page).getByRole("tab", { name, exact: true });
const listed = (page: Page, funnel: string) =>
  main(page)
    .getByRole("list", { name: "Funnels" })
    .getByRole("listitem")
    .filter({ has: page.getByText(funnel, { exact: true }) });
const editor = (page: Page, funnel: string) =>
  main(page).getByRole("region", { name: funnel, exact: true });
const stageRow = (page: Page, stage: string) =>
  main(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: `Reorder ${stage}`, exact: true }) });
const sourceRow = (page: Page, code: string) =>
  main(page)
    .getByRole("row")
    .filter({ has: page.getByText(code, { exact: true }) });
const adminSwitch = (page: Page) => page.getByRole("switch", { name: "Admin mode" });
const upgrade = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: /^(Choose|Change) Your Plan$/ }) });
const onPath = (path: string) => (url: URL) => url.origin === APP && url.pathname === path;
const settingsUrl = (org: string, query = "") => `${APP_HOST}${home(org)}/settings${query}`;
// The code the dialogs write from a name (components/crm/settings/utils.ts).
const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "-")
    .replace(/^-+|-+$/g, "");

const run = stamp();
let serial = 0;
const unique = () => `${run}-${++serial}`;
const name = (what: string) => `E2E Set ${what} ${unique()}`;

let crm: Crm;
let org: string;

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
  crm = await crmOf(page, org);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

/** A funnel of the run's own with `stages` in order, as the platform made them. */
async function funnelOf(what: string, stages: string[] = []) {
  const made = await crm.call<Pipeline>("POST", "/pipelines/", {
    name: name(`Funnel ${what}`),
    code: `e2e-${unique()}`,
  });
  const out: PipelineStage[] = [];
  for (const [i, stage] of stages.entries())
    out.push(
      await crm.call<PipelineStage>("POST", `/pipelines/${made.id}/stages/`, {
        name: stage,
        code: `e2e-${i}`,
        sort_order: i,
        probability: 10 * (i + 1),
      }),
    );
  return { ...made, stages: out };
}

/** An application of a new prospect's, sitting in `stage` of `funnel`. */
async function applicationIn(funnel: number, stage: number) {
  const person = await crm.prospect(name("Prospect"));
  return crm.call<Deal>("POST", "/deals/", {
    title: name("Application"),
    person: person.id,
    pipeline: funnel,
    stage,
  });
}

const sourceOf = (what: string) =>
  crm.call<LeadSource>("POST", "/lead-sources/", {
    name: name(`Source ${what}`),
    code: `e2e-${unique()}`,
  });

/** The platform's stages of a funnel, in its order. */
const stageNames = async (funnel: number) =>
  (
    await crm.call<Paginated<PipelineStage>>(
      "GET",
      `/pipelines/${funnel}/stages/?ordering=sort_order&page_size=100`,
    )
  ).results.map((s) => s.name);

const defaultFunnel = async () =>
  (await crm.call<Paginated<Pipeline>>("GET", "/pipelines/?is_default=true")).results[0];

/** Opens Settings on Funnels and picks `funnel` in the list. */
async function openFunnel(page: Page, funnel: string) {
  await visit(page, settingsUrl(org, "?tab=pipelines"));
  await listed(page, funnel).getByRole("button").click();
  await expect(editor(page, funnel)).toBeVisible();
}

async function setAdminMode(page: Page, on: boolean) {
  await expect(adminSwitch(page)).toBeVisible({ timeout: 30_000 });
  if ((await adminSwitch(page).isChecked()) !== on) await adminSwitch(page).click();
  await expect(adminSwitch(page)).toHaveAttribute("aria-checked", String(on));
}

/** The stages as the editor shows them, by their handles. */
const shownOrder = (page: Page) =>
  main(page)
    .getByRole("button", { name: /^Reorder / })
    .evaluateAll((handles) =>
      handles.map((h) => h.getAttribute("aria-label")?.replace(/^Reorder /, "")),
    );

/** Picks a stage up by keyboard, moves it `steps` up, and drops it; each key waits for the last one's announcement. */
async function moveUp(page: Page, handle: Locator, steps: number) {
  const stage = ((await handle.getAttribute("aria-label")) ?? "").replace(/^Reorder /, "");
  const from = (await shownOrder(page)).indexOf(stage) + 1;
  const said = page.locator('[id^="DndLiveRegion-"]');
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  // Said once the list is measured: an arrow pressed before that moves nothing.
  await expect(said).toContainText(`${stage} is at position ${from} of`);
  for (let i = 1; i <= steps; i++) {
    await page.keyboard.press("ArrowUp");
    await expect(said).toContainText(`${stage} is at position ${from - i} of`);
  }
  await page.keyboard.press("Space");
}

/** Drags `from` onto `to` with the mouse, past the few pixels that start a drag. */
async function drag(page: Page, from: Locator, to: Locator) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 8, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + 4, { steps: 12 });
  await page.mouse.up();
}

test.describe("Journey 17: Settings — who opens it", () => {
  // Waits on US9, US12, US17 and US21, whose tabs open and close the row: Chief of Staff, the
  // default (T117), Schedule (T130), Connectors (T131, T153) and Branding (T111).
  test("set-01: an admin in Admin mode has Settings in the sidebar, “Settings” / “The Chief of Staff, funnels, sources and branding of this platform” with its seven tabs from Chief of Staff, the default; ?tab= opens a tab and an unknown one Chief of Staff", async ({
    page,
  }) => {
    await visit(page, `${APP_HOST}${home(org)}`);
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Settings", exact: true })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(
      main(page).getByText("The Chief of Staff, funnels, sources and branding of this platform"),
    ).toBeVisible();
    await expect(main(page).getByRole("tab")).toHaveText([
      "Chief of Staff",
      "Schedule",
      "Connectors",
      "Funnels",
      "Sources",
      "Branding",
      "About",
    ]);
    await expect(tab(page, "Chief of Staff")).toHaveAttribute("aria-selected", "true");
    for (const [label, key] of [
      ["Schedule", "schedule"],
      ["Connectors", "connectors"],
      ["Funnels", "pipelines"],
      ["Sources", "sources"],
      ["Branding", "branding"],
      ["About", "about"],
    ]) {
      await page.goto(settingsUrl(org, `?tab=${key}`));
      await expect(tab(page, label)).toHaveAttribute("aria-selected", "true", { timeout: 60_000 });
    }
    await page.goto(settingsUrl(org, "?tab=nope"));
    await expect(tab(page, "Chief of Staff")).toHaveAttribute("aria-selected", "true", {
      timeout: 60_000,
    });
  });

  test.describe("a CRM Inviter among them", () => {
    // Home's lists refuse a CRM Inviter, who reads the permission message there (pro-45).
    test.use({ allowedConsoleErrors: [/status of 403 .*\/api\/crm\/activities\//] });

    test("set-02: a member who is neither an admin nor a CRM Manager, or an admin in User mode, opening Settings goes Home", async ({
      page,
      pageAs,
    }) => {
      for (const account of ["member", "viewer", "inviter"] as const) {
        const who = await pageAs(account);
        const own = await landOnHome(who);
        await who.goto(settingsUrl(own));
        await who.waitForURL(onPath(home(own)), { timeout: 60_000 });
        await expect(main(who).getByRole("tab")).toHaveCount(0);
      }
      await visit(page, `${APP_HOST}${home(org)}`);
      await setAdminMode(page, false);
      await page.goto(settingsUrl(org));
      await page.waitForURL(onPath(home(org)), { timeout: 60_000 });
    });
  });

  test("set-03: an admin on Settings who switches to User mode is taken Home", async ({ page }) => {
    await visit(page, settingsUrl(org));
    await expect(tab(page, "Funnels")).toBeVisible();
    await setAdminMode(page, false);
    await page.waitForURL(onPath(home(org)), { timeout: 30_000 });
  });

  test("set-04: on the community platform Settings opens over the sample in Admin mode, and a write there opens the upgrade dialog", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    const sent: string[] = [];
    visitor.on("request", (r) => {
      if (r.url().includes("/api/crm/")) sent.push(r.url());
    });
    await visit(visitor, settingsUrl(MAIN));
    await expect(adminSwitch(visitor)).toBeChecked();
    // Every tab, the first being the Chief of Staff's.
    await expect(tab(visitor, "Chief of Staff")).toHaveAttribute("aria-selected", "true");
    await tab(visitor, "Funnels").click();
    await expect(editor(visitor, SAMPLE_FUNNEL)).toBeVisible({ timeout: 30_000 });
    await expect(stageRow(visitor, "Inquiry")).toBeVisible();
    await tab(visitor, "Sources").click();
    await expect(sourceRow(visitor, "college_fair")).toBeVisible({ timeout: 30_000 });
    await main(visitor).getByRole("button", { name: "New source" }).first().click();
    const dialog = visitor.getByRole("dialog", { name: "New source" });
    await dialog.getByLabel("Name", { exact: true }).fill("E2E Sample source");
    await dialog.getByRole("button", { name: "Create source" }).click();
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    expect(sent).toEqual([]);
  });

  test("set-05: an admin has “User | Admin” in the top bar with its tip, kept per platform in this browser and reachable on a phone", async ({
    page,
  }) => {
    await visit(page, settingsUrl(org));
    const bar = page.locator("header").filter({ has: adminSwitch(page) });
    await expect(bar.getByText("User", { exact: true })).toBeVisible();
    await expect(bar.getByText("Admin", { exact: true })).toBeVisible();
    await adminSwitch(page).hover();
    await expect(page.getByText(/^Admin mode shows Settings.*Users & roles/)).toBeVisible();
    const stored = () =>
      page.evaluate((key) => localStorage.getItem(`recruit:user-mode:${key}`), org);
    await setAdminMode(page, false);
    expect(await stored()).toBe("1");
    await page.reload();
    await expect(adminSwitch(page)).toHaveAttribute("aria-checked", "false", { timeout: 60_000 });
    await setAdminMode(page, true);
    expect(await stored()).toBeNull();
    // On a phone it is in the profile sheet.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(adminSwitch(page)).toBeHidden();
    await page.getByRole("button", { name: "More options" }).click();
    const picker = page.getByTestId("account-sheet-admin-view");
    await expect(picker.getByRole("button", { name: "Admin", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await picker.getByRole("button", { name: "User", exact: true }).click();
    await expect.poll(stored).toBe("1");
  });

  test("set-22: a CRM Manager who is not an admin has Funnels, Sources and About and nothing else; a CRM User reads funnels and sources but can’t change them", async ({
    pageAs,
  }) => {
    const manager = await pageAs("manager");
    const own = await landOnHome(manager);
    await visit(manager, settingsUrl(own));
    await expect(main(manager).getByRole("tab")).toHaveText(["Funnels", "Sources", "About"]);
    await expect(adminSwitch(manager)).toHaveCount(0);
    await manager.goto(settingsUrl(own, "?tab=agent"));
    await expect(tab(manager, "Funnels")).toHaveAttribute("aria-selected", "true", {
      timeout: 60_000,
    });
    // Their change goes through.
    const source = await sourceOf("Managed");
    await tab(manager, "Sources").click();
    const row = sourceRow(manager, source.code);
    await row.getByRole("button", { name: source.name, exact: true }).click();
    await row.getByRole("textbox", { name: "Source name" }).fill(`${source.name} by a manager`);
    await row.getByRole("textbox", { name: "Source name" }).press("Enter");
    await expect
      .poll(async () => (await crm.call<LeadSource>("GET", `/lead-sources/${source.id}/`)).name)
      .toBe(`${source.name} by a manager`);
    // Users & roles is an admin's: About doesn't offer it.
    await tab(manager, "About").click();
    await expect(main(manager).getByRole("rowheader", { name: "CRM Manager" })).toBeVisible();
    await expect(main(manager).getByRole("link", { name: "Manage roles" })).toHaveCount(0);
    // A CRM User: the platform lists funnels and sources to them, and refuses a change.
    await funnelOf("Read");
    const member = await pageAs("member");
    const theirs = await crmOf(member, await landOnHome(member));
    const funnels = await theirs.call<Paginated<Pipeline>>("GET", "/pipelines/?page_size=1");
    const sources = await theirs.call<Paginated<LeadSource>>("GET", "/lead-sources/?page_size=1");
    expect(funnels.count).toBeGreaterThan(0);
    expect(sources.count).toBeGreaterThan(0);
    await expect(
      theirs.call("PATCH", `/lead-sources/${source.id}/`, { name: `${source.name} by a user` }),
    ).rejects.toThrow(/HTTP 403/);
  });
});

test.describe("Journey 17: Settings — Funnels", () => {
  test("set-06: Funnels lists each funnel with its Default badge, code and stage count, New funnel, and shows the one picked, else the default, else the first; with none, “No funnels yet”", async ({
    page,
  }) => {
    const made = await funnelOf("List", ["One", "Two"]);
    const { results } = await crm.call<Paginated<Pipeline>>("GET", "/pipelines/?page_size=100");
    const preset = results.find((p) => p.is_default);
    await visit(page, settingsUrl(org, "?tab=pipelines"));
    const item = listed(page, made.name);
    await expect(item).toContainText(made.code);
    await expect(item).toContainText("2 stages");
    await expect(main(page).getByRole("button", { name: "New funnel" })).toBeVisible();
    const shown = preset ?? results[0];
    await expect(listed(page, shown.name).getByRole("button")).toHaveAttribute(
      "aria-current",
      "true",
    );
    if (preset)
      await expect(listed(page, preset.name).getByText("Default", { exact: true })).toBeVisible();
    await item.getByRole("button").click();
    await expect(item.getByRole("button")).toHaveAttribute("aria-current", "true");
    await expect(editor(page, made.name)).toBeVisible();

    // No default: the first.
    const list = /\/api\/crm\/pipelines\/\?/;
    await page.route(list, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as Paginated<Pipeline>;
      await route.fulfill({
        response,
        json: { ...body, results: body.results.map((p) => ({ ...p, is_default: false })) },
      });
    });
    await page.reload();
    await expect(listed(page, results[0].name).getByRole("button")).toHaveAttribute(
      "aria-current",
      "true",
      { timeout: 60_000 },
    );
    // None at all.
    await page.unroute(list);
    await page.route(list, (route) => route.fulfill({ json: NONE }));
    await page.reload();
    await expect(main(page).getByRole("heading", { name: "No funnels yet" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(main(page).getByRole("button", { name: "New funnel" })).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("set-07: a funnel’s editor holds its name edited in place, its code read-only, “Default funnel” or Make default, and Delete", async ({
    page,
  }) => {
    const made = await funnelOf("Editor");
    await openFunnel(page, made.name);
    const it = editor(page, made.name);
    await expect(it.getByText(made.code, { exact: true })).toBeVisible();
    await expect(it.getByRole("button", { name: made.code, exact: true })).toHaveCount(0);
    await expect(it.getByRole("button", { name: "Make default" })).toBeVisible();
    await expect(it.getByRole("button", { name: "Delete", exact: true })).toBeVisible();
    const renamed = `${made.name} renamed`;
    await it.getByRole("button", { name: made.name, exact: true }).click();
    const saved = page.waitForResponse(
      (r) => r.request().method() === "PATCH" && r.url().includes(`/api/crm/pipelines/${made.id}/`),
    );
    await it.getByRole("textbox", { name: "Funnel name" }).fill(renamed);
    await it.getByRole("textbox", { name: "Funnel name" }).press("Enter");
    expect((await saved).ok()).toBe(true);
    await expect(listed(page, renamed)).toBeVisible();
    // The default says so, with no Make default.
    const preset = await defaultFunnel();
    if (preset) {
      await listed(page, preset.name).getByRole("button").click();
      await expect(editor(page, preset.name).getByText("Default funnel")).toBeVisible();
      await expect(
        editor(page, preset.name).getByRole("button", { name: "Make default" }),
      ).toHaveCount(0);
    }
  });

  test("set-08: Make default makes the funnel the default and the old one stops being it; “<name>” is now the default funnel", async ({
    page,
  }) => {
    const before = await defaultFunnel();
    const made = await funnelOf("Promoted");
    try {
      await openFunnel(page, made.name);
      await editor(page, made.name).getByRole("button", { name: "Make default" }).click();
      await expect(toast(page, `“${made.name}” is now the default funnel`)).toBeVisible({
        timeout: 20_000,
      });
      await expect(editor(page, made.name).getByText("Default funnel")).toBeVisible();
      await expect(listed(page, made.name).getByText("Default", { exact: true })).toBeVisible();
      const now = await crm.call<Paginated<Pipeline>>("GET", "/pipelines/?is_default=true");
      expect(now.results.map((p) => p.id)).toEqual([made.id]);
      if (before)
        await expect(listed(page, before.name).getByText("Default", { exact: true })).toHaveCount(
          0,
        );
    } finally {
      // The platform's default goes back for the other journeys.
      await crm.call("PATCH", `/pipelines/${made.id}/`, { is_default: false });
      if (before) await crm.call("PATCH", `/pipelines/${before.id}/`, { is_default: true });
    }
  });

  test("set-09: “Stale after N days without movement” takes a whole number of 0 or more, 30 when unset and 0 never stale, beside the stage count", async ({
    page,
  }) => {
    const made = await funnelOf("Stale", ["One", "Two", "Three"]);
    await openFunnel(page, made.name);
    const it = editor(page, made.name);
    const days = it
      .locator("dt", { hasText: "Stale after" })
      .locator("xpath=following-sibling::dd[1]");
    await expect(days).toContainText("days without movement");
    await expect(
      it.locator("dt", { hasText: "Stages" }).locator("xpath=following-sibling::dd[1]"),
    ).toHaveText("3");
    await it.getByRole("button", { name: "About stale days" }).hover();
    await expect(page.getByText(/0 turns it off\.$/)).toBeVisible();
    // The platform's 30 for a funnel made without it.
    await days.getByRole("button", { name: "30", exact: true }).click();
    const box = it.getByRole("spinbutton", {
      name: "Days without movement before an application is stale",
    });
    for (const bad of ["-2", "1.5"]) {
      await box.fill(bad);
      await box.press("Enter");
      await expect(toast(page, "Use a whole number of 0 or more.").first()).toBeVisible();
    }
    await box.fill("0");
    await box.press("Enter");
    await expect
      .poll(async () => (await crm.call<Pipeline>("GET", `/pipelines/${made.id}/`)).rotten_days)
      .toBe(0);
    // Left empty, it is 30 again.
    await days.getByRole("button", { name: "0", exact: true }).click();
    await box.fill("");
    await box.press("Enter");
    await expect
      .poll(async () => (await crm.call<Pipeline>("GET", `/pipelines/${made.id}/`)).rotten_days)
      .toBe(30);
  });

  test("set-12: a stage row has its handle, its name edited in place, its code, a probability from 0 to 100 with its bar and tip, its Outcome and Delete", async ({
    page,
  }) => {
    const made = await funnelOf("Row", ["Alpha"]);
    const stage = () =>
      crm.call<PipelineStage>("GET", `/pipelines/${made.id}/stages/${made.stages[0].id}/`);
    await openFunnel(page, made.name);
    const row = stageRow(page, "Alpha");
    await expect(row.getByText("e2e-0", { exact: true })).toBeVisible();
    await expect(row.getByRole("button", { name: "Delete stage Alpha" })).toBeVisible();
    await row.getByRole("button", { name: "About the probability" }).hover();
    await expect(
      page.getByText("Likelihood of enrolling from this stage — it drives the weighted yield"),
    ).toBeVisible();
    // The probability: a whole number from 0 to 100.
    await row.getByRole("button", { name: "10", exact: true }).click();
    const chance = row.getByRole("spinbutton", { name: "Probability of Alpha" });
    await chance.fill("150");
    await chance.press("Enter");
    await expect(toast(page, "Use a whole number from 0 to 100.")).toBeVisible();
    await chance.fill("35");
    await chance.press("Enter");
    await expect.poll(async () => (await stage()).probability).toBe(35);
    await expect(row.locator('[style*="width: 35%"]')).toHaveCount(1);
    // The outcome.
    const outcome = row.getByRole("combobox", { name: "Outcome of Alpha" });
    await expect(outcome).toHaveText("In progress");
    await outcome.click();
    await expect(page.getByRole("option")).toHaveText(["In progress", "Enrolled", "Withdrawn"]);
    await page.getByRole("option", { name: "Enrolled" }).click();
    await expect.poll(async () => (await stage()).is_won).toBe(true);
    // The name, in place; an empty one isn't saved.
    await row.getByRole("button", { name: "Alpha", exact: true }).click();
    await row.getByRole("textbox", { name: "Stage name" }).fill("");
    await row.getByRole("textbox", { name: "Stage name" }).press("Enter");
    await expect(row.getByRole("button", { name: "Alpha", exact: true })).toBeVisible();
    await row.getByRole("button", { name: "Alpha", exact: true }).click();
    await row.getByRole("textbox", { name: "Stage name" }).fill("Alpha renamed");
    await row.getByRole("textbox", { name: "Stage name" }).press("Enter");
    await expect.poll(async () => (await stage()).name).toBe("Alpha renamed");
  });

  test("set-14: Add stage appends one: Name, Code written from the name, Probability 50 and Outcome, the name and code required; “Stage added”", async ({
    page,
  }) => {
    const made = await funnelOf("Add", ["Alpha"]);
    await openFunnel(page, made.name);
    await editor(page, made.name).getByRole("button", { name: "Add stage" }).click();
    const dialog = page.getByRole("dialog", { name: "Add stage" });
    await expect(dialog).toContainText("It is appended to the end of the funnel");
    await expect(dialog.getByLabel("Probability (%)")).toHaveValue("50");
    await expect(dialog.getByRole("combobox", { name: "Outcome" })).toHaveText("In progress");
    await dialog.getByRole("button", { name: "Add stage" }).click();
    await expect(dialog.getByText("A name is required.")).toBeVisible();
    await expect(dialog.getByText("A code is required.")).toBeVisible();
    await dialog.getByLabel("Name", { exact: true }).fill("Final Review");
    await expect(dialog.getByLabel("Code", { exact: true })).toHaveValue("final-review");
    await dialog.getByRole("button", { name: "Add stage" }).click();
    await expect(toast(page, "Stage added")).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => stageNames(made.id)).toEqual(["Alpha", "Final Review"]);
    await expect.poll(() => shownOrder(page)).toEqual(["Alpha", "Final Review"]);
    const added = await crm.call<Paginated<PipelineStage>>(
      "GET",
      `/pipelines/${made.id}/stages/?code=final-review`,
    );
    expect(added.results[0]).toMatchObject({ probability: 50, is_won: false, is_lost: false });
  });

  test("set-16: a funnel with no stages says “No stages yet. Add the first one — applications need somewhere to sit.”", async ({
    page,
  }) => {
    const made = await funnelOf("Empty");
    await openFunnel(page, made.name);
    await expect(
      editor(page, made.name).getByText(
        "No stages yet. Add the first one — applications need somewhere to sit.",
      ),
    ).toBeVisible();
  });
});

test.describe("Journey 17: Settings — Funnels refused", () => {
  test.use({ allowedConsoleErrors: [/status of (400|403|409)/] });

  test("set-10: deleting a funnel asks first, says “Funnel deleted”, or that applications still sit in it", async ({
    page,
  }) => {
    const free = await funnelOf("Free");
    await openFunnel(page, free.name);
    await editor(page, free.name).getByRole("button", { name: "Delete", exact: true }).click();
    const ask = page.getByRole("alertdialog", { name: `Delete “${free.name}”?` });
    await expect(ask).toContainText(
      "Applications that still sit in this funnel must be moved first.",
    );
    await ask.getByRole("button", { name: "Delete funnel" }).click();
    await expect(toast(page, "Funnel deleted")).toBeVisible({ timeout: 20_000 });
    await expect(listed(page, free.name)).toHaveCount(0);
    // One an application sits in.
    const held = await funnelOf("Held", ["One"]);
    await applicationIn(held.id, held.stages[0].id);
    await openFunnel(page, held.name);
    await editor(page, held.name).getByRole("button", { name: "Delete", exact: true }).click();
    await page
      .getByRole("alertdialog", { name: `Delete “${held.name}”?` })
      .getByRole("button", { name: "Delete funnel" })
      .click();
    await expect(
      toast(page, "Applications still sit in this funnel — move them to another funnel first."),
    ).toBeVisible({ timeout: 20_000 });
    await expect(listed(page, held.name)).toBeVisible();
  });

  test("set-11: stages are dragged by mouse or keyboard into the board’s order, “Stage order saved” confirms, and an order the platform refuses moves back", async ({
    page,
  }) => {
    const made = await funnelOf("Order", ["Alpha", "Beta", "Gamma"]);
    await openFunnel(page, made.name);
    const it = editor(page, made.name);
    await expect(
      it.getByText("Drag to reorder — the order is the board’s column order."),
    ).toBeVisible();
    const handle = (stage: string) =>
      it.getByRole("button", { name: `Reorder ${stage}`, exact: true });
    // By keyboard: Gamma up two places.
    await moveUp(page, handle("Gamma"), 2);
    await expect(toast(page, "Stage order saved")).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => stageNames(made.id)).toEqual(["Gamma", "Alpha", "Beta"]);
    await expect.poll(() => shownOrder(page)).toEqual(["Gamma", "Alpha", "Beta"]);
    // By mouse: Gamma back below Beta.
    await drag(page, handle("Gamma"), handle("Beta"));
    await expect.poll(() => stageNames(made.id)).toEqual(["Alpha", "Beta", "Gamma"]);
    await expect.poll(() => shownOrder(page)).toEqual(["Alpha", "Beta", "Gamma"]);
    // Refused: shown at once, then back where it was, saying why.
    await page.route(/\/stages\/reorder\//, (route) =>
      route.fulfill({
        status: 403,
        json: { detail: "You do not have permission to perform this action." },
      }),
    );
    await drag(page, handle("Alpha"), handle("Gamma"));
    await expect(toast(page, FORBIDDEN)).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => shownOrder(page)).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(await stageNames(made.id)).toEqual(["Alpha", "Beta", "Gamma"]);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("set-13: deleting a stage asks “Delete stage “<name>”?”, says “Stage deleted”, or that applications still sit in it", async ({
    page,
  }) => {
    const made = await funnelOf("Stages", ["Busy", "Idle"]);
    await applicationIn(made.id, made.stages[0].id);
    await openFunnel(page, made.name);
    await stageRow(page, "Idle").getByRole("button", { name: "Delete stage Idle" }).click();
    const ask = page.getByRole("alertdialog", { name: "Delete stage “Idle”?" });
    await expect(ask).toContainText(
      "Applications sitting in this stage have to be moved before it can go.",
    );
    await ask.getByRole("button", { name: "Delete stage" }).click();
    await expect(toast(page, "Stage deleted")).toBeVisible({ timeout: 20_000 });
    await expect(stageRow(page, "Idle")).toHaveCount(0);
    await stageRow(page, "Busy").getByRole("button", { name: "Delete stage Busy" }).click();
    await page
      .getByRole("alertdialog", { name: "Delete stage “Busy”?" })
      .getByRole("button", { name: "Delete stage" })
      .click();
    await expect(
      toast(page, "Applications still sit in this stage — move them first."),
    ).toBeVisible({ timeout: 20_000 });
    await expect(stageRow(page, "Busy")).toBeVisible();
  });

  test("set-15: New funnel asks a Name, a Code fixed once made, Stale after (30) and “Make it the default”; “Funnel “<name>” created”", async ({
    page,
  }) => {
    await visit(page, settingsUrl(org, "?tab=pipelines"));
    await main(page).getByRole("button", { name: "New funnel" }).click();
    const dialog = page.getByRole("dialog", { name: "New funnel" });
    await expect(
      dialog.getByText("The stable identifier used by the API — it cannot be changed later."),
    ).toBeVisible();
    await expect(dialog.getByLabel("Stale after (days)")).toHaveValue("30");
    await expect(dialog.getByRole("switch", { name: "Make it the default" })).not.toBeChecked();
    const title = name("Funnel New");
    await dialog.getByLabel("Name", { exact: true }).fill(title);
    const code = dialog.getByLabel("Code", { exact: true });
    await expect(code).toHaveValue(slug(title));
    // Typed by hand, a code keeps the dash being typed.
    await code.fill("");
    await code.pressSequentially("e2e-typed-");
    await expect(code).toHaveValue("e2e-typed-");
    const own = `e2e-${unique()}`;
    await code.fill(own);
    await dialog.getByRole("button", { name: "Create funnel" }).click();
    await expect(toast(page, `Funnel “${title}” created`)).toBeVisible({ timeout: 20_000 });
    await expect(listed(page, title).getByRole("button")).toHaveAttribute("aria-current", "true");
    const made = await crm.call<Paginated<Pipeline>>("GET", `/pipelines/?code=${own}`);
    expect(made.results[0]).toMatchObject({ name: title, rotten_days: 30, is_default: false });
    // A code another funnel holds.
    await main(page).getByRole("button", { name: "New funnel" }).click();
    await dialog.getByLabel("Name", { exact: true }).fill(name("Funnel Twin"));
    await dialog.getByLabel("Code", { exact: true }).fill(own);
    await dialog.getByRole("button", { name: "Create funnel" }).click();
    await expect(dialog.getByText("Already in use on this platform")).toBeVisible({
      timeout: 20_000,
    });
  });

  test("set-17: a Settings write the platform refuses says “You don’t have permission to do that”, and nothing reads as changed", async ({
    page,
  }) => {
    const made = await funnelOf("Refused", ["Alpha"]);
    // The platform refuses every change to this funnel and its stages.
    await page.route(new RegExp(`/api/crm/pipelines/${made.id}/`), (route) =>
      route.request().method() === "GET"
        ? route.continue()
        : route.fulfill({
            status: 403,
            json: { detail: "You do not have permission to perform this action." },
          }),
    );
    await openFunnel(page, made.name);
    const it = editor(page, made.name);
    await it.getByRole("button", { name: made.name, exact: true }).click();
    await it.getByRole("textbox", { name: "Funnel name" }).fill(`${made.name} refused`);
    await it.getByRole("textbox", { name: "Funnel name" }).press("Enter");
    await expect(toast(page, FORBIDDEN)).toBeVisible({ timeout: 20_000 });
    await expect(it.getByRole("textbox", { name: "Funnel name" })).toBeVisible();
    await it.getByRole("textbox", { name: "Funnel name" }).press("Escape");
    await expect(toast(page, FORBIDDEN)).toHaveCount(0, { timeout: 20_000 });
    // A stage's outcome: the platform's own shows again.
    const outcome = stageRow(page, "Alpha").getByRole("combobox", { name: "Outcome of Alpha" });
    await outcome.click();
    await page.getByRole("option", { name: "Withdrawn" }).click();
    await expect(toast(page, FORBIDDEN)).toBeVisible({ timeout: 20_000 });
    await expect(outcome).toHaveText("In progress");
    const kept = await crm.call<PipelineStage>(
      "GET",
      `/pipelines/${made.id}/stages/${made.stages[0].id}/`,
    );
    expect(kept.is_lost).toBe(false);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

test.describe("Journey 17: Settings — Sources", () => {
  test.use({ allowedConsoleErrors: [/status of 400/] });

  test("set-18: Sources says how prospects find you, with its tip, New source, and the platform’s paged list of Name in place, Code, Created and Delete", async ({
    page,
  }) => {
    const source = await sourceOf("Listed");
    await visit(page, settingsUrl(org, "?tab=sources"));
    await expect(tab(page, "Sources")).toHaveAttribute("aria-selected", "true");
    await expect(
      main(page).getByText(
        "How prospects find you — college fairs, school visits, landing pages, referrals.",
      ),
    ).toBeVisible();
    await main(page).getByRole("button", { name: "About sources" }).hover();
    await expect(
      page.getByText("Set on each application, then filtered on the board and the table"),
    ).toBeVisible();
    await expect(main(page).getByRole("button", { name: "New source" })).toBeVisible();
    await expect(main(page).getByRole("columnheader")).toHaveText([
      "Name",
      "Code",
      "Created",
      "Delete",
    ]);
    const row = sourceRow(page, source.code);
    await expect(row).toContainText(format(new Date(), "MMM d, yyyy"));
    await expect(row.getByRole("button", { name: `Delete source ${source.name}` })).toBeVisible();
    const renamed = `${source.name} renamed`;
    await row.getByRole("button", { name: source.name, exact: true }).click();
    await row.getByRole("textbox", { name: "Source name" }).fill(renamed);
    await row.getByRole("textbox", { name: "Source name" }).press("Enter");
    await expect
      .poll(async () => (await crm.call<LeadSource>("GET", `/lead-sources/${source.id}/`)).name)
      .toBe(renamed);
    // Paged by the platform, a hundred at a time.
    const asked: URL[] = [];
    await page.route(/\/api\/crm\/lead-sources\/\?/, async (route) => {
      const url = new URL(route.request().url());
      asked.push(url);
      const at = Number(url.searchParams.get("page") ?? 1);
      const first = new URL(url);
      first.searchParams.delete("page");
      const response = await route.fetch({ url: first.toString() });
      const body = (await response.json()) as Paginated<LeadSource>;
      await route.fulfill({
        response,
        json: {
          ...body,
          count: 250,
          next_page: at < 3 ? at + 1 : null,
          previous_page: at > 1 ? at - 1 : null,
        },
      });
    });
    await page.reload();
    await expect(main(page).getByText("1–100 of 250 sources")).toBeVisible({ timeout: 60_000 });
    await main(page).getByRole("button", { name: "Next page" }).click();
    await expect.poll(() => asked.at(-1)?.searchParams.get("page")).toBe("2");
    expect(asked.at(-1)?.searchParams.get("page_size")).toBe("100");
    // Back to a page the platform has before its real answers return.
    await main(page).getByRole("button", { name: "Previous page" }).click();
    await expect(main(page).getByText("1–100 of 250 sources")).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("set-19: with no sources, “No sources yet” shows with New source", async ({ page }) => {
    await page.route(/\/api\/crm\/lead-sources\/\?/, (route) => route.fulfill({ json: NONE }));
    await visit(page, settingsUrl(org, "?tab=sources"));
    await expect(main(page).getByRole("heading", { name: "No sources yet" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(main(page).getByRole("button", { name: "New source" })).toHaveCount(2);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("set-20: New source, “A channel prospects and applications come in through.”, asks a name and a code written from it; “Source “<name>” created”", async ({
    page,
  }) => {
    await visit(page, settingsUrl(org, "?tab=sources"));
    await main(page).getByRole("button", { name: "New source" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New source" });
    await expect(dialog).toContainText("A channel prospects and applications come in through.");
    await dialog.getByRole("button", { name: "Create source" }).click();
    await expect(dialog.getByText("A name is required.")).toBeVisible();
    const title = name("Source New");
    await dialog.getByLabel("Name", { exact: true }).fill(title);
    await expect(dialog.getByLabel("Code", { exact: true })).toHaveValue(slug(title));
    // Enter submits.
    await dialog.getByLabel("Name", { exact: true }).press("Enter");
    await expect(toast(page, `Source “${title}” created`)).toBeVisible({ timeout: 20_000 });
    const made = await crm.call<Paginated<LeadSource>>("GET", `/lead-sources/?code=${slug(title)}`);
    expect(made.results[0]?.name).toBe(title);
    // A code another source holds.
    await main(page).getByRole("button", { name: "New source" }).first().click();
    await dialog.getByLabel("Name", { exact: true }).fill(title);
    await dialog.getByRole("button", { name: "Create source" }).click();
    await expect(dialog.getByText("Already in use on this platform")).toBeVisible({
      timeout: 20_000,
    });
  });

  test("set-21: deleting a source asks first, its applications keep their records without it, and “Source deleted” confirms", async ({
    page,
  }) => {
    const source = await sourceOf("Deleted");
    const person = await crm.prospect(name("Prospect"));
    const made = await crm.application(person.id, name("Application"));
    await crm.call("PATCH", `/deals/${made.id}/`, { source: source.id });
    await visit(page, settingsUrl(org, "?tab=sources"));
    const row = sourceRow(page, source.code);
    await row.getByRole("button", { name: `Delete source ${source.name}` }).click();
    const ask = page.getByRole("alertdialog", { name: `Delete “${source.name}”?` });
    await expect(ask).toContainText(
      "Applications that point at this source lose it. The applications themselves are kept.",
    );
    await ask.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(toast(page, "Source deleted")).toBeVisible({ timeout: 20_000 });
    await expect(row).toHaveCount(0);
    expect((await crm.call<Deal>("GET", `/deals/${made.id}/`)).source ?? null).toBeNull();
  });
});

test.describe("Journey 17: Settings — About", () => {
  test("set-23: About shows “This platform”: its name, key, API base and “App … · community platform <main>”, a paragraph, and the docs and Support links", async ({
    page,
  }) => {
    await visit(page, settingsUrl(org, "?tab=about"));
    const card = main(page)
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "This platform" }) });
    for (const label of ["Name", "Platform key", "API base", "App"])
      await expect(card.locator("dt", { hasText: label })).toBeVisible();
    await expect(card.locator("dd").first()).not.toBeEmpty();
    await expect(card.getByText(org, { exact: true })).toBeVisible();
    await expect(card.getByText(/^https?:\/\/.+\/api\/crm\/$/)).toBeVisible();
    await expect(card.getByText(new RegExp(` · community platform ${MAIN}$`))).toBeVisible();
    await expect(
      card.getByText(/^Recruit is the admissions CRM on the ibl\.ai platform\./),
    ).toBeVisible();
    for (const link of ["ibl.ai docs", "Support"]) {
      await expect(card.getByRole("link", { name: link })).toHaveAttribute("target", "_blank");
      await expect(card.getByRole("link", { name: link })).toHaveAttribute("href", /^https?:\/\//);
    }
  });

  test("set-24: Team roles explains the four CRM roles, Manage roles opens Users & roles, and only CRM Managers and platform admins change funnels, stages and sources", async ({
    page,
  }) => {
    await visit(page, settingsUrl(org, "?tab=about"));
    const roles = main(page)
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Team roles" }) });
    await expect(roles.getByRole("rowheader")).toHaveText([
      "CRM Viewer",
      "CRM User",
      "CRM Manager",
      "CRM Inviter",
    ]);
    await expect(roles.getByRole("row").filter({ hasText: "CRM Viewer" })).toContainText(
      "Read-only.",
    );
    await expect(
      roles.getByText(
        /Only CRM Managers and platform admins can change funnels, stages and sources\.$/,
      ),
    ).toBeVisible();
    await roles.getByRole("link", { name: "Manage roles" }).click();
    await page.waitForURL(onPath(`${home(org)}/admin/users`), { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: /^Users & roles/ })).toBeVisible({
      timeout: 60_000,
    });
  });
});

test.describe("Journey 17: recruit’s own records", () => {
  test("set-25: every request asks for recruit’s own records, and the platform confirms it keeps them apart before the visit’s first write", async ({
    page,
  }) => {
    await page.goto("about:blank");
    const asked: { method: string; url: URL }[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/crm/")) asked.push({ method: r.method(), url: new URL(r.url()) });
    });
    await visit(page, settingsUrl(org, "?tab=sources"));
    await main(page).getByRole("button", { name: "New source" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New source" });
    const title = name("Source Scoped");
    await dialog.getByLabel("Name", { exact: true }).fill(title);
    await dialog.getByRole("button", { name: "Create source" }).click();
    await expect(toast(page, `Source “${title}” created`)).toBeVisible({ timeout: 20_000 });
    expect(asked.every(({ url }) => url.searchParams.get("app") === "recruit")).toBe(true);
    expect(asked[0].url.pathname).toMatch(/\/api\/crm\/overview\/$/);
    expect(asked.findIndex(({ method }) => method === "POST")).toBeGreaterThan(0);
  });

  test.describe("a platform that can’t keep apps apart", () => {
    test.use({ allowedConsoleErrors: [/status of 503/] });

    test("set-26: a platform answering another app’s record, or unable to keep apps apart, shows “Recruit can’t open this platform’s CRM” on every page, never an empty list", async ({
      page,
    }) => {
      const list = /\/api\/crm\/pipelines\/\?/;
      await page.route(list, async (route) => {
        const response = await route.fetch();
        const body = (await response.json()) as Paginated<Pipeline>;
        await route.fulfill({
          response,
          json: { ...body, results: [{ ...(body.results[0] ?? { id: 1 }), app: "" }] },
        });
      });
      await page.goto(settingsUrl(org, "?tab=pipelines"));
      await expect(main(page).getByText(SCOPE_TITLE)).toBeVisible({ timeout: 60_000 });
      await expect(
        main(page).getByText(/^This platform’s CRM doesn’t keep apps’ records apart yet/),
      ).toBeVisible();
      await expect(main(page).getByRole("list", { name: "Funnels" })).toHaveCount(0);
      // The rest of the visit too.
      await page
        .getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: "Funnel", exact: true })
        .click();
      await expect(main(page).getByText(SCOPE_TITLE)).toBeVisible({ timeout: 60_000 });
      // A platform that says it can't.
      await page.unroute(list);
      await page.route(/\/api\/crm\/overview\/(\?|$)/, (route) =>
        route.fulfill({
          status: 503,
          json: { code: "app_scope_unavailable", detail: "E2E: this CRM can’t keep apps apart." },
        }),
      );
      await page.goto(`${APP_HOST}${home(org)}/dashboard`);
      await expect(main(page).getByText(SCOPE_TITLE)).toBeVisible({ timeout: 60_000 });
      await expect(main(page).getByText("E2E: this CRM can’t keep apps apart.")).toBeVisible();
      await expect(main(page).getByText("Your recruitment workspace is ready")).toHaveCount(0);
      await page.unrouteAll({ behavior: "ignoreErrors" });
    });
  });

  test.describe("an expired session and a lost connection", () => {
    test.use({ allowedConsoleErrors: allowConsole(/status of 401/, /ERR_INTERNET_DISCONNECTED/) });

    test("set-27: a lost connection reads “Network error — check your connection.”, and an expired session starts sign-in again", async ({
      page,
      context,
    }) => {
      await visit(page, settingsUrl(org, "?tab=sources"));
      await main(page).getByRole("button", { name: "New source" }).first().click();
      const dialog = page.getByRole("dialog", { name: "New source" });
      await dialog.getByLabel("Name", { exact: true }).fill(name("Source Offline"));
      await context.setOffline(true);
      try {
        await dialog.getByRole("button", { name: "Create source" }).click();
        await expect(toast(page, "Network error — check your connection.")).toBeVisible({
          timeout: 20_000,
        });
      } finally {
        await context.setOffline(false);
      }
      await page.route(/\/api\/crm\//, (route) =>
        route.fulfill({ status: 401, json: { detail: "Invalid token." } }),
      );
      await page.route(signInApp("/login"), (route) => route.fulfill(STUB));
      await page.goto(settingsUrl(org));
      // page.url() polled: each refused read navigates to sign-in, and waitForURL (behind
      // toHaveURL's predicate) fails at once when the next navigation aborts the first.
      await expect
        .poll(() => signInApp("/login")(new URL(page.url())), { timeout: 60_000 })
        .toBe(true);
      expect(new URL(page.url()).searchParams.get("logout")).toBe("1");
    });
  });

  test("set-28: on the community platform a write opens the upgrade dialog with no error toast, and nothing changes", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    const sent: string[] = [];
    visitor.on("request", (r) => {
      if (r.url().includes("/api/crm/")) sent.push(`${r.method()} ${r.url()}`);
    });
    await visit(visitor, settingsUrl(MAIN, "?tab=pipelines"));
    const it = editor(visitor, SAMPLE_FUNNEL);
    await expect(it).toBeVisible({ timeout: 30_000 });
    const order = await shownOrder(visitor);
    // A stage moved: the upgrade dialog, and once it is closed the order as it was.
    await moveUp(visitor, it.getByRole("button", { name: "Reorder Engaged", exact: true }), 1);
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    await visitor.keyboard.press("Escape");
    await expect(upgrade(visitor)).toHaveCount(0);
    await expect.poll(() => shownOrder(visitor)).toEqual(order);
    // A rename, on a fresh visit.
    await visitor.reload();
    await editor(visitor, SAMPLE_FUNNEL)
      .getByRole("button", { name: SAMPLE_FUNNEL, exact: true })
      .click({ timeout: 60_000 });
    const field = editor(visitor, SAMPLE_FUNNEL).getByRole("textbox", { name: "Funnel name" });
    await field.fill("E2E Sample rename");
    await field.press("Enter");
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    await expect(visitor.locator("[data-sonner-toast]")).toHaveCount(0);
    expect(sent).toEqual([]);
  });
});
