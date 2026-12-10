/**
 * Journey 7 — Landing pages (US6): the list, New landing page, and the editor's Content, Form,
 * Routing and Share tabs with the live preview; and a page drafted by Recruit from a brief (US10).
 * Pages, funnels and the prospects they make are seeded through the platform as the admin,
 * `E2E`-named and swept after the run; recruit's settings a test sets are put back. What the
 * throwaway platform can't produce (a failed or slow read, a refusal, an unusable answer from
 * Recruit) is stood in for at the network boundary.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";
import { change, seeSettings } from "../fixtures/agents";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  APP,
  APP_HOST,
  APP_URL,
  MAIN,
  home,
  landOnHome,
  stamp,
  visit,
  tabPanel,
} from "../fixtures/session";
import { recruitOf, recruitTurns, type TurnAnswer } from "../fixtures/visitor";
import type { Paginated, Pipeline, PipelineStage, WebForm } from "../../lib/crm/types";
import { fromWebForm, slugify, wallTime, type PageEvent } from "../../lib/recruit/landing-pages";

const NONE = { count: 0, next_page: null, previous_page: null, results: [] };
const FORMS = /\/api\/crm\/web-forms\/\?/;

const main = (page: Page) => page.locator("#main-content");
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const spinner = (page: Page) => main(page).locator('output[aria-label="Loading…"]');
const row = (page: Page, title: string) =>
  main(page)
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: title, exact: true }) });
const menu = async (page: Page, title: string) => {
  const name = `Actions for ${title}`;
  await row(page, title).getByRole("button", { name }).click();
  // By name: the menu closed just before may still be fading out.
  return page.getByRole("menu", { name });
};
const newDialog = (page: Page) => page.getByRole("dialog", { name: "New landing page" });
const tab = (page: Page, name: string | RegExp) => main(page).getByRole("tab", { name });
const panel = (page: Page) => tabPanel(main(page));
/** The open picker's choices: the live preview's own dropdowns hold options too. */
const choices = (page: Page) => page.getByRole("listbox").getByRole("option");
const preview = (page: Page) => main(page).getByRole("region", { name: "Live preview" });
const problems = (page: Page) => main(page).getByRole("list", { name: "Problems" });
const save = (page: Page) => main(page).getByRole("button", { name: "Save", exact: true });
const published = (page: Page) => main(page).getByRole("switch", { name: "Published" });
const adminSwitch = (page: Page) => page.getByRole("switch", { name: "Admin mode" });
const upgrade = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: /^(Choose|Change) Your Plan$/ }) });
const listUrl = (org: string, query = "") => `${APP_HOST}${home(org)}/landing-pages${query}`;
const publicUrl = (org: string, slug: string) => `${APP_URL}/p/${encodeURIComponent(org)}/${slug}`;

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Page ${what} ${run}-${++serial}`;

let crm: Crm;
let org: string;

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
  crm = await crmOf(page, org);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

async function openList(page: Page) {
  await visit(page, listUrl(org));
}

async function openEditor(page: Page, slug: string) {
  await page.goto(`${APP_HOST}${home(org)}/landing-pages/${slug}`);
  await expect(tab(page, "Content")).toBeVisible({ timeout: 60_000 });
}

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

/** A funnel of the run's own with `stages` in order; `closed` makes them all Enrolled. */
async function funnelOf(stages: string[], closed = false) {
  const code = `e2e-${run}-${++serial}`;
  const made = await crm.call<Pipeline>("POST", "/pipelines/", {
    name: `E2E Page Funnel ${code}`,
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
        is_won: closed,
      }),
    );
  return { ...made, stages: out };
}

/** The platform's default funnel, made for the run when the platform has none. */
async function defaultFunnel() {
  const { results } = await crm.call<Paginated<Pipeline>>("GET", "/pipelines/?is_default=true");
  if (results[0]) return results[0];
  const funnel = await funnelOf(["E2E Inquiry"]);
  return crm.call<Pipeline>("PATCH", `/pipelines/${funnel.id}/`, { is_default: true });
}

test.describe("Journey 7: Landing pages — the list", () => {
  test("page-01: “Landing pages” with its count and description lists each page’s title and address, funnel and stage, submissions, update, published and actions, newest change first, paged by the platform", async ({
    page,
  }) => {
    const older = await crm.page(name("Older"));
    const newer = await crm.page(name("Newer"));
    const asked = page.waitForRequest((r) => FORMS.test(r.url()));
    await openList(page);
    const url = new URL((await asked).url());
    expect(url.searchParams.get("ordering")).toBe("-updated_at");
    expect(url.searchParams.get("page_size")).toBe("50");
    await expect(page.getByRole("heading", { level: 1, name: /^Landing pages/ })).toContainText(
      /\d/,
    );
    await expect(
      main(page).getByText(
        "Public inquiry and event forms — every submission becomes a prospect in your funnel",
      ),
    ).toBeVisible();
    for (const column of ["Page", "Funnel · stage", "Submissions", "Updated", "Published"])
      await expect(main(page).getByRole("columnheader", { name: column })).toBeVisible();
    await expect(main(page).getByRole("columnheader", { name: "Actions" })).toBeAttached();
    await expect(row(page, newer.name)).toContainText(`/p/${org}/${newer.slug}`);
    const titles = await main(page).getByRole("row").allInnerTexts();
    const at = (title: string) => titles.findIndex((text) => text.includes(title));
    expect(at(newer.name)).toBeLessThan(at(older.name));
  });

  test("page-02: while the list loads the SDK spinner shows alone", async ({ page }) => {
    const release = await hold(page, FORMS);
    await page.goto(listUrl(org));
    await expect(spinner(page)).toBeVisible({ timeout: 60_000 });
    await expect(main(page).getByRole("table")).toHaveCount(0);
    release();
    await expect(main(page).getByRole("table")).toBeVisible({ timeout: 30_000 });
  });

  test.describe("refusals", () => {
    test.use({ allowedConsoleErrors: [/\/api\/crm\/web-forms\//] });

    test("page-03: a list the platform refuses or fails says “Landing pages are unavailable” with its reason, else “The platform did not return the pages.”", async ({
      page,
    }) => {
      await page.route(FORMS, (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: the pages are resting." } }),
      );
      await page.goto(listUrl(org));
      await expect(
        main(page).getByRole("heading", { name: "Landing pages are unavailable" }),
      ).toBeVisible({
        timeout: 60_000,
      });
      await expect(main(page).getByText("E2E: the pages are resting.")).toBeVisible();
      await page.unroute(FORMS);
      await page.route(FORMS, (route) =>
        route.fulfill({ status: 502, contentType: "text/html", body: "<html>Bad gateway</html>" }),
      );
      await page.reload();
      await expect(main(page).getByText("The platform did not return the pages.")).toBeVisible({
        timeout: 60_000,
      });
      await expect(main(page).getByRole("button", { name: "Try again" })).toBeVisible();
    });

    test("page-07: Submissions shows each page’s own count, “—” while it loads, and a count that failed says so", async ({
      page,
    }) => {
      const counted = await crm.page(name("Counted"));
      const failing = await crm.page(name("Failing"));
      const counts = new RegExp(`/web-forms/${counted.slug}/submissions/`);
      const release = await hold(page, counts);
      await page.route(new RegExp(`/web-forms/${failing.slug}/submissions/`), (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: no count today." } }),
      );
      await openList(page);
      const cell = (title: string) => row(page, title).getByRole("cell").nth(2);
      await expect(cell(counted.name)).toHaveText("—");
      await expect(cell(failing.name)).toHaveText("Count failed: E2E: no count today.");
      release();
      await expect(cell(counted.name)).toHaveText("0", { timeout: 30_000 });
    });

    test("page-10: publishing a ready page says “<title>” is live, unpublishing “<title>” unpublished, and a refusal gives the platform’s reason, else “Could not save”", async ({
      page,
    }) => {
      const it = await crm.page(name("Toggle"), { published: false });
      await openList(page);
      const toggle = row(page, it.name).getByRole("switch", { name: `Publish ${it.name}` });
      await toggle.click();
      await expect(toast(page, `“${it.name}” is live`)).toBeVisible({ timeout: 20_000 });
      await expect(toggle).toBeChecked();
      await toggle.click();
      await expect(toast(page, `“${it.name}” unpublished`)).toBeVisible({ timeout: 20_000 });
      const write = new RegExp(`/api/crm/web-forms/${it.slug}/`);
      await page.route(write, (route) =>
        route.request().method() === "PATCH"
          ? route.fulfill({ status: 400, json: { detail: "E2E: not today." } })
          : route.continue(),
      );
      await toggle.click();
      await expect(toast(page, "E2E: not today.")).toBeVisible({ timeout: 20_000 });
      await page.unroute(write);
      await page.route(write, (route) =>
        route.request().method() === "PATCH"
          ? route.fulfill({ status: 502, contentType: "text/html", body: "<html></html>" })
          : route.continue(),
      );
      await toggle.click();
      await expect(toast(page, "Could not save")).toBeVisible({ timeout: 20_000 });
      await expect(toggle).not.toBeChecked();
    });
  });

  test("page-04: with no pages “No landing pages yet” explains them, and an admin in Admin mode gets “Create your first page”", async ({
    page,
  }) => {
    await page.route(FORMS, (route) => route.fulfill({ json: NONE }));
    await openList(page);
    await expect(main(page).getByRole("heading", { name: "No landing pages yet" })).toBeVisible();
    await expect(main(page).getByText(/QR code at a college fair/)).toBeVisible();
    await main(page).getByRole("button", { name: "Create your first page" }).click();
    await expect(newDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await setAdminMode(page, false);
    await expect(main(page).getByRole("button", { name: "Create your first page" })).toHaveCount(0);
  });

  test("page-05: anyone but an admin in Admin mode finds New landing page disabled with “Only platform admins can create pages”, and Published, Duplicate and Delete disabled", async ({
    page,
  }) => {
    const it = await crm.page(name("Members"));
    await openList(page);
    await setAdminMode(page, false);
    const add = main(page).getByRole("button", { name: "New landing page" });
    await expect(add).toBeDisabled();
    await add.locator("..").hover();
    await expect(page.getByText("Only platform admins can create pages")).toBeVisible();
    await expect(row(page, it.name).getByRole("switch")).toBeDisabled();
    const items = await menu(page, it.name);
    await expect(items.getByRole("menuitem", { name: "Duplicate" })).toBeDisabled();
    await expect(items.getByRole("menuitem", { name: "Delete" })).toBeDisabled();
    await expect(items.getByRole("menuitem", { name: "Copy link" })).toBeEnabled();
  });

  test("page-06: Funnel · stage shows where a page opens applications, “default · first stage”, or “prospect only”", async ({
    page,
  }) => {
    const funnel = await funnelOf(["E2E Inquiry", "E2E Applied"]);
    const routed = await crm.page(name("Routed"), {
      createApplication: true,
      pipelineCode: funnel.code,
      stageCode: funnel.stages[1].code,
    });
    await defaultFunnel();
    const plain = await crm.page(name("Default"), { createApplication: true });
    const only = await crm.page(name("Only"));
    await openList(page);
    const cell = (title: string) => row(page, title).getByRole("cell").nth(1);
    await expect(cell(routed.name)).toHaveText(`${funnel.code} · e2e-1`);
    await expect(cell(plain.name)).toHaveText("default · first stage");
    await expect(cell(only.name)).toHaveText("prospect only");
  });

  test("page-08: a click on a row outside its switch and menu opens the editor", async ({
    page,
  }) => {
    const it = await crm.page(name("Click"));
    await openList(page);
    await row(page, it.name).getByRole("cell").nth(3).click();
    await page.waitForURL(`**${home(org)}/landing-pages/${it.slug}`);
    await expect(tab(page, "Content")).toBeVisible({ timeout: 60_000 });
  });

  test("page-09: turning Published on for a page missing what publishing needs says “Fix before publishing: <first problem>” and saves nothing", async ({
    page,
  }) => {
    const it = await crm.page(name("Unready"), {
      published: false,
      fields: [{ key: "first_name", label: "First name", type: "text", mapTo: "first_name" }],
    });
    const writes: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "PATCH" && r.url().includes("/web-forms/")) writes.push(r.url());
    });
    await openList(page);
    await row(page, it.name).getByRole("switch").click();
    await expect(
      toast(page, "Fix before publishing: Map one question to Email so prospects can be reached."),
    ).toBeVisible();
    await expect(row(page, it.name).getByRole("switch")).not.toBeChecked();
    expect(writes).toEqual([]);
  });

  test("page-11: the Published switch’s tip reads “Live — accepting submissions” or “Draft — the public link shows “not available””", async ({
    page,
  }) => {
    const live = await crm.page(name("Live"));
    const draft = await crm.page(name("Draft"), { published: false });
    await openList(page);
    await row(page, live.name).getByRole("switch").hover();
    await expect(page.getByText("Live — accepting submissions")).toBeVisible();
    await row(page, draft.name).getByRole("switch").hover();
    await expect(page.getByText("Draft — the public link shows “not available”")).toBeVisible();
  });

  test("page-12: Copy link copies the public link and says “Link copied”", async ({ page }) => {
    const it = await crm.page(name("Copy"));
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
    await openList(page);
    await (await menu(page, it.name)).getByRole("menuitem", { name: "Copy link" }).click();
    await expect(toast(page, "Link copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(publicUrl(org, it.slug));
  });

  test("page-13: Open public page is disabled for a draft and opens a live page in a new tab", async ({
    page,
  }) => {
    const live = await crm.page(name("Open"));
    const draft = await crm.page(name("Closed"), { published: false });
    await openList(page);
    let items = await menu(page, draft.name);
    await expect(items.getByRole("menuitem", { name: "Open public page" })).toBeDisabled();
    await page.keyboard.press("Escape");
    items = await menu(page, live.name);
    const open = items.getByRole("menuitem", { name: "Open public page" });
    await expect(open).toHaveAttribute("href", publicUrl(org, live.slug));
    await expect(open).toHaveAttribute("target", "_blank");
  });

  test("page-14: Duplicate makes a draft “<title> (copy)” at the first free address of <slug>-copy, -copy-2… and says “Page duplicated as a draft”", async ({
    page,
  }) => {
    const it = await crm.page(name("Twin"));
    await openList(page);
    for (const slug of [`${it.slug}-copy`, `${it.slug}-copy-2`]) {
      const made = page.waitForResponse(
        (r) => r.request().method() === "POST" && /\/api\/crm\/web-forms\/\?/.test(r.url()),
      );
      await (await menu(page, it.name)).getByRole("menuitem", { name: "Duplicate" }).click();
      const body = (await (await made).request().postDataJSON()) as WebForm;
      expect(body).toMatchObject({
        slug,
        name: `${it.name} (copy)`,
        is_published: false,
        routing: { lead_source_code: it.routing.lead_source_code },
      });
      await expect(toast(page, "Page duplicated as a draft")).toBeVisible({ timeout: 20_000 });
      await expect(toast(page, "Page duplicated as a draft")).toHaveCount(0, { timeout: 20_000 });
    }
    await expect(main(page).getByRole("link", { name: `${it.name} (copy)` })).toHaveCount(2);
  });

  test("page-15: deleting asks “Delete “<title>”?”, says the link stops at once and prospects stay, and “Page deleted” confirms", async ({
    page,
  }) => {
    const it = await crm.page(name("Gone"));
    await openList(page);
    await (await menu(page, it.name)).getByRole("menuitem", { name: "Delete" }).click();
    const confirm = page.getByRole("alertdialog", { name: `Delete “${it.name}”?` });
    await expect(confirm).toContainText(
      "The public link stops working immediately. Prospects already captured stay in the CRM.",
    );
    await confirm.getByRole("button", { name: "Delete page" }).click();
    await expect(toast(page, "Page deleted")).toBeVisible({ timeout: 20_000 });
    await expect(row(page, it.name)).toHaveCount(0);
  });

  test("page-16: New landing page, ?new=1 and ⌘K open the “New landing page” dialog", async ({
    page,
  }) => {
    await openList(page);
    await main(page).getByRole("button", { name: "New landing page" }).click();
    await expect(newDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await visit(page, listUrl(org, "?new=1"));
    await expect(newDialog(page)).toBeVisible();
    await page.waitForURL(`**${home(org)}/landing-pages`);
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByRole("option", { name: "New landing page" }).click();
    await expect(newDialog(page)).toBeVisible({ timeout: 20_000 });
  });

  test("page-58: on the community platform Pages lists the sample’s published “Request information” page and its sample sign-ups, and a write opens the upgrade dialog", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    const sent: string[] = [];
    visitor.on("request", (r) => {
      if (r.url().includes("/api/crm/")) sent.push(r.url());
    });
    await visit(visitor, listUrl(MAIN));
    const it = row(visitor, "Request information");
    await expect(it).toContainText(`/p/${MAIN}/request-information`);
    await expect(it.getByRole("cell").nth(2)).toHaveText("2");
    await expect(it.getByRole("switch")).toBeChecked();
    await (
      await menu(visitor, "Request information")
    )
      .getByRole("menuitem", { name: "Duplicate" })
      .click();
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    expect(sent).toEqual([]);
  });

  test("page-59: a page the Chief of Staff drafted lists as a draft, which it can’t publish", async ({
    page,
  }) => {
    // What the Chief of Staff's tool leaves: a draft, never a published page.
    const it = await crm.page(name("Drafted"), { published: false });
    await openList(page);
    await expect(row(page, it.name).getByRole("switch")).not.toBeChecked();
    await row(page, it.name).getByRole("switch").hover();
    await expect(page.getByText("Draft — the public link shows “not available”")).toBeVisible();
  });
});

test.describe("Journey 7: Landing pages — New landing page", () => {
  test("page-17: the address follows the title — lowercase, dashes, 60 at most — until it is typed, and the hint shows /p/…/<slug>", async ({
    page,
  }) => {
    await visit(page, listUrl(org, "?new=1"));
    const dialog = newDialog(page);
    const slug = dialog.getByLabel("URL slug");
    await dialog
      .getByLabel("Title", { exact: true })
      .fill(`Fall 2027 Nursing — Open House! ${"x".repeat(60)}`);
    await expect(slug).toHaveValue(`fall-2027-nursing-open-house-${"x".repeat(31)}`);
    await dialog.getByLabel("Title", { exact: true }).fill("Fall Open House");
    await expect(slug).toHaveValue("fall-open-house");
    await expect(dialog.getByText("/p/…/fall-open-house")).toBeVisible();
    await slug.fill("my open day");
    await expect(slug).toHaveValue("my-open-day");
    await dialog.getByLabel("Title", { exact: true }).fill("Something else");
    await expect(slug).toHaveValue("my-open-day");
  });

  test("page-18: an address another page holds, as the platform reports it, says “That slug is already used by another page.” and Create page stays disabled", async ({
    page,
  }) => {
    const it = await crm.page(name("Taken"));
    await visit(page, listUrl(org, "?new=1"));
    const dialog = newDialog(page);
    await dialog.getByLabel("Title", { exact: true }).fill("Anything");
    await dialog.getByLabel("URL slug").fill(it.slug);
    await expect(dialog.getByText("That slug is already used by another page.")).toBeVisible({
      timeout: 20_000,
    });
    await expect(dialog.getByRole("button", { name: "Create page" })).toBeDisabled();
    await dialog.getByLabel("URL slug").fill(`${it.slug}-free`);
    await expect(dialog.getByRole("button", { name: "Create page" })).toBeEnabled({
      timeout: 20_000,
    });
  });

  test("page-19: the dialog offers Program, Entry term (“Any term” or the next eight), the Funnel with the default picked, and the Starting stage (“First stage” or that funnel’s open stages)", async ({
    page,
  }) => {
    const fallback = await defaultFunnel();
    const funnel = await funnelOf(["E2E Inquiry", "E2E Applied"]);
    await visit(page, listUrl(org, "?new=1"));
    const dialog = newDialog(page);
    await expect(dialog.getByLabel("Program (optional)")).toHaveAttribute(
      "placeholder",
      "B.S. Nursing",
    );
    await dialog.getByRole("combobox", { name: "Entry term (optional)" }).click();
    await expect(choices(page)).toHaveCount(9);
    await expect(choices(page).first()).toHaveText("Any term");
    await page.keyboard.press("Escape");
    const pick = dialog.getByRole("button", { name: "Funnel" });
    await expect(pick).toHaveText(fallback.name, { timeout: 20_000 });
    await pick.click();
    await page.getByPlaceholder("Search funnels…").fill(funnel.name);
    await page.getByRole("option", { name: funnel.name }).click();
    await dialog.getByRole("combobox", { name: "Starting stage" }).click();
    await expect(choices(page)).toHaveText(["First stage", "E2E Inquiry", "E2E Applied"]);
  });

  test("page-20: Create page makes a draft with the standard questions and copy, says so and opens the editor", async ({
    page,
  }) => {
    await defaultFunnel();
    const title = name("Created");
    await visit(page, listUrl(org, "?new=1"));
    const dialog = newDialog(page);
    await dialog.getByLabel("Title", { exact: true }).fill(title);
    await dialog.getByLabel("Program (optional)").fill("B.S. Nursing");
    const create = dialog.getByRole("button", { name: "Create page" });
    await expect(create).toBeEnabled({ timeout: 20_000 });
    await create.click();
    await expect(
      toast(page, "Landing page created — it is a draft until you publish it"),
    ).toBeVisible({ timeout: 20_000 });
    await expect(tab(page, "Content")).toBeVisible({ timeout: 60_000 });
    const slug = new URL(page.url()).pathname.split("/").at(-1)!;
    const form = await crm.call<WebForm>("GET", `/web-forms/${slug}/`);
    expect(form).toMatchObject({ name: title, is_published: false });
    expect(form.fields.map((f) => f.key)).toEqual([
      "first_name",
      "last_name",
      "email",
      "phone",
      "school",
      "graduation_year",
      "program",
      "term",
      "message",
      "sms_consent",
      "email_consent",
    ]);
    expect(form.metadata).toMatchObject({ headline: title, ctaLabel: "Request information" });
    expect(form.routing).toMatchObject({ tags: ["Web inquiry"], lifecycle_stage: "lead" });
    expect(form.routing.deal_metadata).toEqual({ program: "B.S. Nursing" });
    expect(form.success_title).toBe("Thanks — we have your request");
  });

  test.describe("refused", () => {
    test.use({ allowedConsoleErrors: [/\/api\/crm\/web-forms\//] });

    test("page-21: a page the platform refuses (a funnel with no open stage) says “Could not create the page” with the reason", async ({
      page,
    }) => {
      const closed = await funnelOf(["E2E Enrolled"], true);
      await visit(page, listUrl(org, "?new=1"));
      const dialog = newDialog(page);
      await dialog.getByLabel("Title", { exact: true }).fill(name("Refused"));
      await dialog.getByRole("button", { name: "Funnel" }).click();
      await page.getByPlaceholder("Search funnels…").fill(closed.name);
      await page.getByRole("option", { name: closed.name }).click();
      await dialog.getByRole("button", { name: "Create page" }).click();
      const said = toast(page, "Could not create the page");
      await expect(said).toBeVisible({ timeout: 20_000 });
      await expect(said).toContainText(/no open stage/);
      await expect(dialog).toBeVisible();
    });
  });

  test("page-60: until Recruit is set up the dialog has no “From a brief” part", async ({
    page,
  }) => {
    // A platform without Recruit, as the page reads it: other journeys set one up.
    await seeSettings(page, (recruit) => {
      delete recruit.studentAgentId;
    });
    await visit(page, listUrl(org, "?new=1"));
    const dialog = newDialog(page);
    await expect(dialog.getByLabel("Title", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("textbox")).toHaveCount(3);
    await expect(dialog.getByRole("button", { name: /Draft the/ })).toHaveCount(0);
  });
});

test.describe("Journey 7: Landing pages — the editor", () => {
  test("page-22: the header shows the title and /p/<platform>/<slug>, Live / Draft, Copy link with the address in its tip, Open (off for a draft) and Save (off until a change), four tabs and the preview", async ({
    page,
  }) => {
    const it = await crm.page(name("Header"), { published: false });
    await openEditor(page, it.slug);
    await expect(page.getByRole("heading", { level: 1, name: it.name })).toBeVisible();
    await expect(main(page).getByText(`/p/${org}/${it.slug}`)).toBeVisible();
    await expect(published(page)).not.toBeChecked();
    await expect(main(page).getByText("Draft", { exact: true })).toBeVisible();
    await main(page).getByRole("button", { name: "Copy link" }).hover();
    await expect(page.getByText(publicUrl(org, it.slug), { exact: true })).toBeVisible();
    await expect(main(page).getByRole("link", { name: "Open the public page" })).toBeDisabled();
    await expect(save(page)).toBeDisabled();
    await expect(main(page).getByRole("tab")).toHaveText([
      "Content",
      "Form (11)",
      "Routing",
      "Share",
    ]);
    await expect(preview(page)).toBeVisible();
  });

  test("page-23: while the editor loads the SDK spinner shows alone", async ({ page }) => {
    const it = await crm.page(name("Slow"));
    const release = await hold(page, new RegExp(`/api/crm/web-forms/${it.slug}/\\?`));
    await page.goto(`${APP_HOST}${home(org)}/landing-pages/${it.slug}`);
    await expect(spinner(page)).toBeVisible({ timeout: 60_000 });
    await expect(tab(page, "Content")).toHaveCount(0);
    release();
    await expect(tab(page, "Content")).toBeVisible({ timeout: 30_000 });
  });

  test.describe("failures", () => {
    test.use({ allowedConsoleErrors: [/\/api\/crm\/web-forms\//] });

    test("page-24: a page that is gone reads “This landing page no longer exists” / “It may have been deleted.”, any other failure “Could not load this page” with the reason, both with Back to landing pages", async ({
      page,
    }) => {
      await page.goto(`${APP_HOST}${home(org)}/landing-pages/e2e-no-such-page-${run}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "This landing page no longer exists" }),
      ).toBeVisible({ timeout: 60_000 });
      await expect(main(page).getByText("It may have been deleted.")).toBeVisible();
      const it = await crm.page(name("Broken"));
      await page.route(new RegExp(`/api/crm/web-forms/${it.slug}/\\?`), (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: the page is resting." } }),
      );
      await page.goto(`${APP_HOST}${home(org)}/landing-pages/${it.slug}`);
      await expect(page.getByRole("heading", { name: "Could not load this page" })).toBeVisible({
        timeout: 60_000,
      });
      await expect(main(page).getByText("E2E: the page is resting.")).toBeVisible();
      await main(page).getByRole("link", { name: "Back to landing pages" }).click();
      await page.waitForURL(`**${home(org)}/landing-pages`);
    });

    test("page-27: Save saves the whole page and says “Page saved”; a refusal gives the reason, else “Could not save”", async ({
      page,
    }) => {
      const it = await crm.page(name("Save"));
      await openEditor(page, it.slug);
      await panel(page).getByLabel("Subheadline").fill("Saved by a journey.");
      await save(page).click();
      await expect(toast(page, "Page saved")).toBeVisible({ timeout: 20_000 });
      expect((await crm.call<WebForm>("GET", `/web-forms/${it.slug}/`)).metadata).toMatchObject({
        subheadline: "Saved by a journey.",
      });
      const write = new RegExp(`/api/crm/web-forms/${it.slug}/`);
      await page.route(write, (route) =>
        route.request().method() === "PATCH"
          ? route.fulfill({ status: 400, json: { detail: "E2E: not saved." } })
          : route.continue(),
      );
      await panel(page).getByLabel("Subheadline").fill("Refused.");
      await save(page).click();
      await expect(toast(page, "E2E: not saved.")).toBeVisible({ timeout: 20_000 });
      await page.unroute(write);
      await page.route(write, (route) =>
        route.request().method() === "PATCH"
          ? route.fulfill({ status: 502, contentType: "text/html", body: "<html></html>" })
          : route.continue(),
      );
      await save(page).click();
      await expect(toast(page, "Could not save")).toBeVisible({ timeout: 20_000 });
    });
  });

  test("page-25: every problem lists plainly above the tabs, on a draft too", async ({ page }) => {
    const it = await crm.page(name("Problems"), { published: false });
    await openEditor(page, it.slug);
    await expect(problems(page)).toHaveCount(0);
    await panel(page).getByLabel("Headline", { exact: true }).fill("");
    await expect(problems(page).getByRole("listitem")).toHaveText(["Write a headline."]);
  });

  test("page-26: a problem the platform would refuse holds Save, and on a live page a publishing problem holds it too", async ({
    page,
  }) => {
    const draft = await crm.page(name("Hold"), { published: false });
    await openEditor(page, draft.slug);
    await panel(page).getByLabel("Headline", { exact: true }).fill("");
    await expect(save(page)).toBeEnabled();
    await tab(page, /^Form/).click();
    await panel(page).getByLabel("Label of question 1", { exact: true }).fill("");
    await expect(problems(page)).toContainText("Every question needs a label.");
    await expect(save(page)).toBeDisabled();
    const live = await crm.page(name("Held"));
    // Away from unsaved changes: the browser asks, and the test leaves.
    page.on("dialog", (d) => void d.accept());
    await openEditor(page, live.slug);
    await panel(page).getByLabel("Headline", { exact: true }).fill("");
    await expect(save(page)).toBeDisabled();
  });

  test("page-28: Published in the editor checks first — “Fix before publishing: …” or “Fix before saving: …” — else saves and says “Page is live” or “Page unpublished”", async ({
    page,
  }) => {
    const it = await crm.page(name("Flip"), { published: false });
    await openEditor(page, it.slug);
    await panel(page).getByLabel("Headline", { exact: true }).fill("");
    await published(page).click();
    await expect(toast(page, "Fix before publishing: Write a headline.")).toBeVisible();
    await panel(page).getByLabel("Headline", { exact: true }).fill("Back again");
    await published(page).click();
    await expect(toast(page, "Page is live")).toBeVisible({ timeout: 20_000 });
    await tab(page, /^Form/).click();
    await panel(page).getByLabel("Label of question 1", { exact: true }).fill("");
    await published(page).click();
    await expect(toast(page, "Fix before saving: Every question needs a label.")).toBeVisible();
    await panel(page).getByLabel("Label of question 1", { exact: true }).fill("First name");
    await published(page).click();
    await expect(toast(page, "Page unpublished")).toBeVisible({ timeout: 20_000 });
    expect((await crm.call<WebForm>("GET", `/web-forms/${it.slug}/`)).is_published).toBe(false);
  });

  test("page-29: for anyone but an admin in Admin mode every field is read-only, and Save and Published are off", async ({
    page,
  }) => {
    const it = await crm.page(name("Read only"));
    await openEditor(page, it.slug);
    await setAdminMode(page, false);
    await expect(panel(page).getByLabel("Title", { exact: true })).toBeDisabled();
    await expect(published(page)).toBeDisabled();
    await expect(save(page)).toBeDisabled();
    await tab(page, /^Form/).click();
    await expect(panel(page).getByLabel("Label of question 1", { exact: true })).toBeDisabled();
    await expect(panel(page).getByRole("button", { name: "Add a question" })).toBeDisabled();
    await tab(page, "Routing").click();
    await expect(panel(page).getByLabel("Source code", { exact: true })).toBeDisabled();
  });

  test("page-30: Content holds Title (“Browser tab and the list; not shown as the headline.”), Headline (“Find your place here.”) and Subheadline", async ({
    page,
  }) => {
    const it = await crm.page(name("Content"));
    await openEditor(page, it.slug);
    await expect(panel(page).getByLabel("Title", { exact: true })).toHaveValue(it.name);
    await panel(page).getByRole("button", { name: "About the title" }).hover();
    await expect(
      page.getByText("Browser tab and the list; not shown as the headline."),
    ).toBeVisible();
    await expect(panel(page).getByLabel("Headline", { exact: true })).toHaveAttribute(
      "placeholder",
      "Find your place here.",
    );
    await expect(panel(page).getByLabel("Subheadline")).toBeVisible();
  });

  test("page-31: Highlights and Paragraphs one a line show as a checklist and paragraphs, and typed line breaks survive a save", async ({
    page,
  }) => {
    const it = await crm.page(name("Lines"));
    await openEditor(page, it.slug);
    const highlights = panel(page).getByLabel("Highlights", { exact: true });
    await highlights.fill("");
    await highlights.pressSequentially("A counselor\nA tour, and lunch");
    const body = panel(page).getByLabel("Paragraphs", { exact: true });
    await body.pressSequentially("First paragraph.\nSecond paragraph.");
    await expect(preview(page).getByRole("listitem")).toHaveText([
      "A counselor",
      "A tour, and lunch",
    ]);
    await expect(preview(page).getByText("Second paragraph.")).toBeVisible();
    await save(page).click();
    await expect(toast(page, "Page saved")).toBeVisible({ timeout: 20_000 });
    await page.reload();
    await expect(panel(page).getByLabel("Highlights", { exact: true })).toHaveValue(
      "A counselor\nA tour, and lunch",
      {
        timeout: 60_000,
      },
    );
    await expect(panel(page).getByLabel("Paragraphs", { exact: true })).toHaveValue(
      "First paragraph.\nSecond paragraph.",
    );
  });

  test("page-32: Content also holds the hero image (https only), the button label and the thank-you title and message", async ({
    page,
  }) => {
    const it = await crm.page(name("Hero"));
    await openEditor(page, it.slug);
    await panel(page).getByLabel("Hero image URL").fill("http://example.edu/campus.jpg");
    await expect(problems(page)).toContainText("The hero image needs an https address.");
    await expect(save(page)).toBeDisabled();
    await panel(page).getByLabel("Hero image URL").fill("https://example.edu/campus.jpg");
    await expect(problems(page)).toHaveCount(0);
    await expect(panel(page).getByLabel("Button label")).toHaveValue("Request information");
    await expect(panel(page).getByLabel("Thank-you title")).toHaveValue(
      "Thanks — we have your request",
    );
    await expect(panel(page).getByLabel("Thank-you message")).toHaveValue(/two business days/);
  });

  test.describe("events (US18)", () => {
    // The editor's own zone, which an event never takes.
    test.use({ timezoneId: "America/Chicago" });

    // Saturday, March 16, 2030, 10:00 in Tokyo.
    const event: PageEvent = { startsAt: "2030-03-16T01:00:00.000Z", timeZone: "Asia/Tokyo" };
    const toggle = (page: Page) => panel(page).getByRole("switch", { name: "Event" });
    const field = (page: Page, label: string) => panel(page).getByLabel(label, { exact: true });
    const storedEvent = async (slug: string) =>
      (await crm.call<WebForm>("GET", `/web-forms/${slug}/`)).metadata.event as PageEvent;
    /** The calendar day a week from today in `zone`, as a date field writes it. */
    const weekOn = (zone: string) => {
      const part = Object.fromEntries(
        new Intl.DateTimeFormat("en-US", {
          timeZone: zone,
          year: "numeric",
          month: "numeric",
          day: "numeric",
        })
          .formatToParts(new Date())
          .map((p) => [p.type, Number(p.value)]),
      );
      return new Date(Date.UTC(part.year, part.month - 1, part.day + 7)).toISOString().slice(0, 10);
    };

    test("page-33: turning Event on sets Starts to 10:00 a week from today in the chosen time zone, and “Times are in <zone>.” shows", async ({
      page,
    }) => {
      // Away from unsaved changes: the browser asks, and the test leaves.
      page.on("dialog", (d) => void d.accept());
      const it = await crm.page(name("Event on"));
      // Without the school's zone, the browser's; the school's own is put back after.
      const restore = await change(crm, { timeZone: null });
      try {
        await openEditor(page, it.slug);
        await expect(field(page, "Starts")).toHaveCount(0);
        await toggle(page).click();
        await expect(field(page, "Starts")).toHaveValue(`${weekOn("America/Chicago")}T10:00`);
        await expect(panel(page).getByText("Times are in America/Chicago.")).toBeVisible();
        await expect(preview(page).getByText(/ · 10:00 AM$/)).toBeVisible();
        await crm.settings({ timeZone: "Asia/Tokyo" });
        const other = await crm.page(name("School zone"));
        await openEditor(page, other.slug);
        await toggle(page).click();
        await expect(field(page, "Starts")).toHaveValue(`${weekOn("Asia/Tokyo")}T10:00`);
        await expect(panel(page).getByText("Times are in Asia/Tokyo.")).toBeVisible();
      } finally {
        await restore();
      }
    });

    test("page-34: with Event on, Starts, Ends, Sign up by and Place can be set, and its sign-ups are marked with the event", async ({
      page,
    }) => {
      const it = await crm.page(name("Event dates"), { event });
      await openEditor(page, it.slug);
      const starts = field(page, "Starts");
      await expect(starts).toHaveValue("2030-03-16T10:00");
      // Typed as a person types it: the year digit by digit.
      await starts.focus();
      await page.keyboard.type("03232030");
      await page.keyboard.press("Tab");
      await page.keyboard.type("0930AM");
      await expect(starts).toHaveValue("2030-03-23T09:30");
      await field(page, "Ends").fill("2030-03-23T12:00");
      await field(page, "Sign up by").fill("2030-03-20T23:59");
      await field(page, "Place").fill("Simulation Lab, Harper Hall");
      await expect(
        preview(page).getByText("Saturday, March 23 · 9:30 AM – 12:00 PM"),
      ).toBeVisible();
      await expect(preview(page).getByText("Simulation Lab, Harper Hall")).toBeVisible();
      await save(page).click();
      await expect(toast(page, "Page saved")).toBeVisible({ timeout: 20_000 });
      const form = await crm.call<WebForm>("GET", `/web-forms/${it.slug}/`);
      expect(form.metadata.event).toEqual({
        startsAt: "2030-03-23T00:30:00.000Z",
        endsAt: "2030-03-23T03:00:00.000Z",
        signUpBy: "2030-03-20T14:59:00.000Z",
        timeZone: "Asia/Tokyo",
        place: "Simulation Lab, Harper Hall",
      });
      expect(form.routing.deal_metadata).toMatchObject({ event: it.slug });
    });

    test("page-35: bad event dates read as problems", async ({ page }) => {
      page.on("dialog", (d) => void d.accept());
      const it = await crm.page(name("Bad dates"), { published: false, event });
      await openEditor(page, it.slug);
      await expect(problems(page)).toHaveCount(0);
      await field(page, "Ends").fill("2030-03-16T09:00");
      await expect(problems(page)).toContainText("The event ends after it starts.");
      await field(page, "Sign up by").fill("2030-03-17T09:00");
      await expect(problems(page)).toContainText("Sign-ups close before the event starts.");
      await field(page, "Place").fill("x".repeat(201));
      await expect(problems(page)).toContainText("Keep the place under 200 characters.");
      await field(page, "Starts").fill("");
      await expect(problems(page)).toContainText("Give the event a date and time.");
      // An event stored without its zone says so.
      const zoneless = await crm.page(name("No zone"), {
        published: false,
        event: { ...event, timeZone: "" },
      });
      await openEditor(page, zoneless.slug);
      await expect(problems(page).getByRole("listitem")).toHaveText([
        "The event needs a time zone.",
      ]);
    });

    test("page-36: turning Event off and saving makes the page no longer an event", async ({
      page,
    }) => {
      const it = await crm.page(name("Event off"), { event });
      expect(it.routing.deal_metadata).toMatchObject({ event: it.slug });
      await openEditor(page, it.slug);
      await expect(toggle(page)).toBeChecked();
      await toggle(page).click();
      await expect(field(page, "Starts")).toHaveCount(0);
      await save(page).click();
      await expect(toast(page, "Page saved")).toBeVisible({ timeout: 20_000 });
      const form = await crm.call<WebForm>("GET", `/web-forms/${it.slug}/`);
      expect(form.metadata).not.toHaveProperty("event");
      expect(form.routing.deal_metadata).not.toHaveProperty("event");
    });

    test("page-67: a Time zone picker sets the event’s zone, and editing a date keeps that zone rather than the editor’s own", async ({
      page,
    }) => {
      const it = await crm.page(name("Zone"), { event });
      await openEditor(page, it.slug);
      const zone = panel(page).getByRole("button", { name: "Time zone" });
      await expect(zone).toHaveText("Asia/Tokyo");
      await zone.click();
      await page.getByPlaceholder("Search time zones…").fill("paris");
      await page.getByRole("option", { name: "Europe/Paris" }).click();
      await expect(zone).toHaveText("Europe/Paris");
      await expect(panel(page).getByText("Times are in Europe/Paris.")).toBeVisible();
      // The wall clock stays: 10:00, now in Paris.
      await expect(field(page, "Starts")).toHaveValue("2030-03-16T10:00");
      await field(page, "Starts").fill("2030-03-16T14:30");
      await expect(panel(page).getByText("Times are in Europe/Paris.")).toBeVisible();
      await save(page).click();
      await expect(toast(page, "Page saved")).toBeVisible({ timeout: 20_000 });
      // 14:30 in Paris, not in the editor's Chicago.
      expect(await storedEvent(it.slug)).toEqual({
        startsAt: "2030-03-16T13:30:00.000Z",
        timeZone: "Europe/Paris",
      });
    });
  });

  test("page-37: Form (n) says each question names where its answer lands and that an email and a name are required", async ({
    page,
  }) => {
    const it = await crm.page(name("Form"));
    await openEditor(page, it.slug);
    await tab(page, "Form (11)").click();
    await expect(
      panel(page).getByText(
        "Each question says where its answer lands. An email and a name are required, so a prospect can be made.",
      ),
    ).toBeVisible();
    await expect(panel(page).getByText("Email consent")).toBeVisible();
  });

  test("page-38: a question sets its label, type, where it is stored, placeholder and Required, and moves up, down or out", async ({
    page,
  }) => {
    const it = await crm.page(name("Question"));
    await openEditor(page, it.slug);
    await tab(page, /^Form/).click();
    await panel(page).getByRole("combobox", { name: "Type of question 4" }).click();
    await expect(choices(page)).toHaveText([
      "Text",
      "Email",
      "Phone",
      "Number",
      "Date",
      "Dropdown",
      "Paragraph",
      "Checkbox",
    ]);
    await page.keyboard.press("Escape");
    await panel(page)
      .getByRole("combobox", { name: "Where the answer to question 4 is stored" })
      .click();
    await expect(choices(page)).toHaveText([
      "Keep as extra field",
      "First name",
      "Last name",
      "Full name",
      "Email",
      "Phone",
      "School (find or create)",
      "Program of interest",
      "Entry term",
      "Graduation year",
      "Entry type",
      "Residency",
      "City",
      "State / region",
      "Country",
      "Parent / guardian name",
      "Parent email",
      "SMS consent",
      "Message → application notes",
    ]);
    await page.keyboard.press("Escape");
    await panel(page).getByLabel("Placeholder of question 4").fill("+1 555 0100");
    await panel(page).getByRole("switch", { name: "Question 4 is required" }).click();
    await panel(page).getByRole("button", { name: "Move up" }).nth(3).click();
    await expect(panel(page).getByLabel("Label of question 3", { exact: true })).toHaveValue(
      "Mobile phone",
    );
    await panel(page).getByRole("button", { name: "Move down" }).nth(2).click();
    await expect(panel(page).getByLabel("Label of question 4", { exact: true })).toHaveValue(
      "Mobile phone",
    );
    await panel(page).getByRole("button", { name: "Remove" }).nth(3).click();
    await expect(tab(page, "Form (10)")).toBeVisible();
    await expect(panel(page).getByLabel("Label of question 4", { exact: true })).toHaveValue(
      "Current high school or college",
    );
  });

  test("page-39: typing a new question’s label writes its key, “key <key>”", async ({ page }) => {
    const it = await crm.page(name("Key"));
    await openEditor(page, it.slug);
    await tab(page, /^Form/).click();
    await panel(page).getByRole("button", { name: "Add a question" }).click();
    await expect(panel(page).getByText("key question", { exact: true })).toBeVisible();
    await panel(page)
      .getByLabel("Label of question 11", { exact: true })
      .fill("How did you hear about us?");
    await expect(
      panel(page).getByText("key how_did_you_hear_about_us", { exact: true }),
    ).toBeVisible();
  });

  test("page-40: a question made a Dropdown gets “Option 1, Option 2”, edited comma-separated", async ({
    page,
  }) => {
    const it = await crm.page(name("Dropdown"));
    await openEditor(page, it.slug);
    await tab(page, /^Form/).click();
    await panel(page).getByRole("combobox", { name: "Type of question 5" }).click();
    await page.getByRole("option", { name: "Dropdown" }).click();
    const options = panel(page).getByLabel("Options of question 5");
    await expect(options).toHaveValue("Option 1, Option 2");
    await options.fill("");
    await options.pressSequentially("Public, Private, Home school");
    await expect(
      preview(page).getByRole("combobox", { name: /high school or college/ }),
    ).toContainText("Home school");
  });

  test("page-41: Add a question adds “New question”, keyed question, then question_2, as an extra field", async ({
    page,
  }) => {
    const it = await crm.page(name("Add"));
    await openEditor(page, it.slug);
    await tab(page, /^Form/).click();
    const add = panel(page).getByRole("button", { name: "Add a question" });
    await add.click();
    await add.click();
    await expect(panel(page).getByLabel("Label of question 11", { exact: true })).toHaveValue(
      "New question",
    );
    await expect(panel(page).getByText("key question_2", { exact: true })).toBeVisible();
    await expect(
      panel(page).getByRole("combobox", { name: "Where the answer to question 12 is stored" }),
    ).toHaveText("Keep as extra field");
  });

  test("page-42: bad questions read as problems: no label, a key twice, Email on a non-email question, two saving to one place", async ({
    page,
  }) => {
    const it = await crm.page(name("Bad"));
    await openEditor(page, it.slug);
    await tab(page, /^Form/).click();
    await panel(page).getByLabel("Label of question 2", { exact: true }).fill("");
    await panel(page)
      .getByRole("combobox", { name: "Where the answer to question 4 is stored" })
      .click();
    await page.getByRole("option", { name: "Email", exact: true }).click();
    await expect(problems(page)).toContainText("Every question needs a label.");
    await expect(problems(page)).toContainText(
      "“Mobile phone” maps to Email, so it must be an Email question.",
    );
    await expect(problems(page)).toContainText(
      "“Email” and “Mobile phone” save to the same place.",
    );
  });

  test("page-43: publishing needs a headline, a question, an Email and a Name or First name", async ({
    page,
  }) => {
    const it = await crm.page(name("Needs"), { published: false });
    await openEditor(page, it.slug);
    await tab(page, /^Form/).click();
    await panel(page).getByRole("button", { name: "Remove" }).nth(2).click();
    await panel(page).getByRole("button", { name: "Remove" }).nth(0).click();
    await expect(problems(page).getByRole("listitem")).toHaveText([
      "Map one question to Email so prospects can be reached.",
      "Map a question to Name or First name.",
    ]);
  });

  test("page-44: with “Open an application for each submission” off (“Off = create the prospect and a note only.”) Funnel and Starting stage are off", async ({
    page,
  }) => {
    const it = await crm.page(name("Routing"));
    await openEditor(page, it.slug);
    await tab(page, "Routing").click();
    await expect(panel(page).getByText("Off = create the prospect and a note only.")).toBeVisible();
    const routed = panel(page).getByRole("switch", {
      name: "Open an application for each submission",
    });
    await expect(routed).not.toBeChecked();
    await expect(panel(page).getByRole("button", { name: "Funnel" })).toBeDisabled();
    await expect(panel(page).getByRole("combobox", { name: "Starting stage" })).toBeDisabled();
    await routed.click();
    await expect(panel(page).getByRole("button", { name: "Funnel" })).toBeEnabled();
  });

  test("page-45: picking a Funnel (“Default funnel”) resets the stage, and Starting stage (“First stage”) lists that funnel’s open stages", async ({
    page,
  }) => {
    const funnel = await funnelOf(["E2E Inquiry", "E2E Applied"]);
    const it = await crm.page(name("Funnel"), {
      createApplication: true,
      pipelineCode: funnel.code,
      stageCode: funnel.stages[1].code,
    });
    await openEditor(page, it.slug);
    await tab(page, "Routing").click();
    const stage = panel(page).getByRole("combobox", { name: "Starting stage" });
    await expect(stage).toHaveText("E2E Applied", { timeout: 20_000 });
    await stage.click();
    await expect(choices(page)).toHaveText(["First stage", "E2E Inquiry", "E2E Applied"]);
    await page.keyboard.press("Escape");
    await panel(page).getByRole("button", { name: "Funnel" }).click();
    await page.getByRole("option", { name: "Default funnel" }).click();
    await expect(stage).toHaveText("First stage");
  });

  test("page-46: Routing holds Default program (“Used when the form has no program question.”) and Default entry term (“Any term”)", async ({
    page,
  }) => {
    const it = await crm.page(name("Defaults"));
    await openEditor(page, it.slug);
    await tab(page, "Routing").click();
    await panel(page).getByRole("button", { name: "About the default program" }).hover();
    await expect(page.getByText("Used when the form has no program question.")).toBeVisible();
    await expect(panel(page).getByRole("combobox", { name: "Default entry term" })).toHaveText(
      "Any term",
    );
  });

  test("page-47: a typed Source code is lowercased with other characters made “-”, and a bad one is a problem", async ({
    page,
  }) => {
    const it = await crm.page(name("Source"));
    await openEditor(page, it.slug);
    await tab(page, "Routing").click();
    const source = panel(page).getByLabel("Source code", { exact: true });
    await source.fill("Fall Fair 2027!");
    await expect(source).toHaveValue("fall-fair-2027-");
    await source.fill("a".repeat(65));
    await expect(problems(page)).toContainText(
      "Source codes use letters, numbers, - and _ (at most 64).",
    );
  });

  test("page-48: Tags, comma-separated, take at most 20 of 1 to 64 characters, no repeats, each refused with its own message", async ({
    page,
  }) => {
    const it = await crm.page(name("Tags"));
    await openEditor(page, it.slug);
    await tab(page, "Routing").click();
    const tags = panel(page).getByLabel("Tags", { exact: true });
    await expect(tags).toHaveValue("Web inquiry");
    await tags.fill(Array.from({ length: 21 }, (_, i) => `Tag ${i}`).join(", "));
    await expect(problems(page)).toContainText("Use at most 20 tags.");
    await tags.fill(`Fall, fall, ${"x".repeat(65)}`);
    await expect(problems(page)).toContainText("Each tag can be listed once.");
    await expect(problems(page)).toContainText("Tag names are 1 to 64 characters.");
  });

  test("page-49: Prospect stage offers Inquiry, Engaged and Applicant", async ({ page }) => {
    const it = await crm.page(name("Stage"));
    await openEditor(page, it.slug);
    await tab(page, "Routing").click();
    await panel(page).getByRole("combobox", { name: "Prospect stage" }).click();
    await expect(choices(page)).toHaveText(["Inquiry", "Engaged", "Applicant"]);
  });

  test("page-50: “Counselor who owns submissions” searches the platform’s members, or Unassigned", async ({
    page,
  }) => {
    const it = await crm.page(name("Counselor"));
    await openEditor(page, it.slug);
    await tab(page, "Routing").click();
    const owner = panel(page).getByRole("button", { name: "Counselor who owns submissions" });
    await expect(owner).toHaveText("Unassigned");
    const asked = page.waitForRequest((r) => /\/api\/crm\/members\/\?.*query=e2e/.test(r.url()));
    await owner.click();
    await page.getByPlaceholder("Search counselors…").fill("e2e");
    await asked;
    await expect(page.getByRole("option", { name: "Unassigned" })).toBeVisible();
  });

  test("page-51: Share shows the public link with Copy (“Link copied”) and how utm tags track inquiries", async ({
    page,
  }) => {
    const it = await crm.page(name("Share"));
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
    await openEditor(page, it.slug);
    await tab(page, "Share").click();
    await expect(panel(page).getByLabel("Public link")).toHaveValue(publicUrl(org, it.slug));
    await panel(page).getByRole("button", { name: "Copy", exact: true }).click();
    await expect(toast(page, "Link copied")).toBeVisible();
    await expect(
      panel(page).getByText(
        "Add ?utm_source=…&utm_campaign=… to track where inquiries come from; they are stored with each submission.",
      ),
    ).toBeVisible();
  });

  test("page-52: Share’s “Embed on your website” is the snippet: full width, 900 pixels tall at least, lazy", async ({
    page,
  }) => {
    const it = await crm.page(name("Embed"));
    await openEditor(page, it.slug);
    await tab(page, "Share").click();
    await expect(panel(page).getByLabel("Embed on your website")).toHaveValue(
      `<iframe src="${publicUrl(org, it.slug)}" title="${it.name}" style="width:100%;min-height:900px;border:0" loading="lazy"></iframe>`,
    );
  });

  test("page-53: Share counts the sign-ups so far and links to Prospects", async ({ page }) => {
    const it = await crm.page(name("Count"));
    await openEditor(page, it.slug);
    await tab(page, "Share").click();
    await expect(panel(page).getByText("0 so far")).toBeVisible({ timeout: 20_000 });
    await panel(page).getByRole("link", { name: "see prospects" }).click();
    await page.waitForURL(`**${home(org)}/prospects`);
  });

  test("page-54: the preview shows the page as visitors see it, branded, following each keystroke, beside the tabs on wide screens and below them otherwise", async ({
    page,
  }) => {
    const it = await crm.page(name("Preview"));
    await page.setViewportSize({ width: 1440, height: 900 });
    await openEditor(page, it.slug);
    await panel(page).getByLabel("Headline", { exact: true }).fill("Typed just now");
    await expect(preview(page).getByRole("heading", { name: "Typed just now" })).toBeVisible();
    await expect(preview(page).getByText("Admissions", { exact: true })).toBeVisible();
    await expect(preview(page).getByText("Branding from Settings → Branding")).toBeVisible();
    const box = async () => (await preview(page).boundingBox())!;
    const tabs = async () => (await main(page).getByRole("tablist").boundingBox())!;
    expect((await box()).x).toBeGreaterThan((await tabs()).x + (await tabs()).width);
    await page.setViewportSize({ width: 1024, height: 900 });
    await expect.poll(async () => (await box()).y).toBeGreaterThan((await tabs()).y + 40);
  });

  test("page-55: once Recruit is set up the preview shows “Ask a question / Our AI agent answers in seconds, at any hour.” where the chat goes", async ({
    page,
  }) => {
    const it = await crm.page(name("Chat"));
    // Put back as it was: a Recruit set up by another journey stays the platform's.
    const restore = await change(crm, { studentAgentId: `e2e-${run}` });
    try {
      await openEditor(page, it.slug);
      await expect(preview(page).getByText("Ask a question")).toBeVisible({ timeout: 30_000 });
      await expect(
        preview(page).getByText("Our AI agent answers in seconds, at any hour."),
      ).toBeVisible();
      await expect(preview(page).locator("iframe")).toHaveCount(0);
    } finally {
      await restore();
    }
  });

  test("page-56: the preview’s form sends nothing and shows the thank-you with “Back to the form (preview)”", async ({
    page,
  }) => {
    const it = await crm.page(name("Send"));
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/submissions/") && r.method() === "POST") sent.push(r.url());
    });
    await openEditor(page, it.slug);
    await preview(page).getByRole("button", { name: "Request information" }).click();
    await expect(preview(page).getByText("Thanks — we have your request")).toBeVisible();
    await preview(page).getByRole("button", { name: "Back to the form (preview)" }).click();
    await expect(preview(page).getByRole("button", { name: "Request information" })).toBeVisible();
    expect(sent).toEqual([]);
  });

  test("page-57: with ad tags set the preview never loads them", async ({ page }) => {
    const it = await crm.page(name("Tags off"));
    const tags: string[] = [];
    page.on("request", (r) => {
      if (/googletagmanager|facebook\.net/.test(r.url())) tags.push(r.url());
    });
    await crm.settings({ googleTagId: "G-E2ETEST1", metaPixelId: "1234567890" });
    try {
      await openEditor(page, it.slug);
      await expect(
        preview(page).getByRole("button", { name: "Request information" }),
      ).toBeVisible();
      await page.waitForLoadState("networkidle").catch(() => {});
      expect(tags).toEqual([]);
    } finally {
      await crm.settings({ googleTagId: null, metaPixelId: null });
    }
  });

  test("page-66: leaving the editor with unsaved changes asks first", async ({ page }) => {
    const it = await crm.page(name("Leave"));
    await openEditor(page, it.slug);
    await panel(page).getByLabel("Subheadline").fill("Not saved yet.");
    const away = page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", {
      name: "Prospects",
      exact: true,
    });
    await away.click();
    const ask = page.getByRole("alertdialog", { name: "Leave without saving?" });
    await expect(ask).toContainText("Your changes to this page are not saved.");
    await ask.getByRole("button", { name: "Cancel" }).click();
    await expect(page).toHaveURL(new RegExp(`/landing-pages/${it.slug}$`));
    await away.click();
    await ask.getByRole("button", { name: "Leave" }).click();
    await page.waitForURL(`**${home(org)}/prospects`);
  });
});

test.describe("Journey 7: Landing pages — a page drafted from a brief (US10)", () => {
  const CREATED = "Landing page created — it is a draft until you publish it";
  const brief = (dialog: Locator) => dialog.getByRole("textbox", { name: "From a brief" });
  const failed = (page: Page, reason: string) =>
    toast(page, `Recruit could not draft this page. ${reason}`);
  const formsCount = async () =>
    (await crm.call<Paginated<WebForm>>("GET", "/web-forms/?page_size=1")).count;

  test.beforeEach(async ({ page }) => {
    // A turn with Recruit takes up to a minute, and Recruit is set up first where there is none.
    test.slow();
    await recruitOf(page, crm, org);
    await defaultFunnel();
  });

  /** The address the editor opened on after a draft; a draft refused says why. */
  async function draftedSlug(page: Page) {
    const said = toast(page, /Landing page created|Recruit could not draft|Could not create/);
    await expect(said.first()).toBeVisible({ timeout: 120_000 });
    await expect(said.first()).toContainText(CREATED);
    await expect(tab(page, "Content")).toBeVisible({ timeout: 60_000 });
    return new URL(page.url()).pathname.split("/").at(-1)!;
  }

  test("page-61: Draft the page reads “Drafting…”, then Recruit's title, headline, subheadline, highlights and button save as a draft with the dialog's funnel, stage, program and term, and the editor opens", async ({
    page,
  }) => {
    const funnel = await funnelOf(["E2E Inquiry", "E2E Evening"]);
    await visit(page, listUrl(org, "?new=1"));
    const dialog = newDialog(page);
    await expect(dialog.getByRole("radio", { name: "A page" })).toBeChecked();
    await expect(brief(dialog)).toHaveAttribute("maxlength", "2000");
    await brief(dialog).fill(
      `An information evening for nursing applicants with a tour of the simulation lab. List three highlights. Title it “E2E Page Drafted ${run}”.`,
    );
    await dialog.getByLabel("Program (optional)").fill("E2E Nursing");
    await dialog.getByRole("combobox", { name: "Entry term (optional)" }).click();
    const term = choices(page).nth(1);
    const termName = (await term.innerText()).trim();
    await term.click();
    await dialog.getByRole("button", { name: "Funnel" }).click();
    await page.getByPlaceholder("Search funnels…").fill(funnel.name);
    await page.getByRole("option", { name: funnel.name }).click();
    await dialog.getByRole("combobox", { name: "Starting stage" }).click();
    await page.getByRole("option", { name: "E2E Evening" }).click();
    await dialog.getByRole("button", { name: "Draft the page" }).click();
    await expect(dialog.getByRole("button", { name: "Drafting…" })).toBeDisabled();
    const slug = await draftedSlug(page);
    try {
      const drafted = fromWebForm(await crm.call<WebForm>("GET", `/web-forms/${slug}/`));
      expect(drafted).toMatchObject({
        published: false,
        program: "E2E Nursing",
        term: termName,
        pipelineCode: funnel.code,
        stageCode: funnel.stages[1].code,
      });
      for (const field of ["title", "headline", "subheadline", "ctaLabel"] as const)
        expect(drafted[field], field).not.toBe("");
      expect(drafted.highlights.length).toBeGreaterThan(0);
      await expect(page.getByRole("heading", { level: 1, name: drafted.title })).toBeVisible();
    } finally {
      // Recruit names the page, so the sweep may not know it.
      await crm.call("DELETE", `/web-forms/${slug}/`);
    }
  });

  test("page-62: a brief naming an event drafts its start, end, place and sign-up deadline in the school's zone, a date with no year the next one", async ({
    page,
  }) => {
    const zone = "Asia/Tokyo";
    const restore = await change(crm, { timeZone: zone });
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const year = Number(today.slice(0, 4)) + (today.slice(5) > "03-13" ? 1 : 0);
    let slug = "";
    try {
      await visit(page, listUrl(org, "?new=1"));
      const dialog = newDialog(page);
      await brief(dialog).fill(
        `An open house for nursing applicants on March 13 from 10 AM to 1 PM in the Health Sciences building, room 101. Sign-ups close on March 10 at 5 PM. Title it “E2E Page Open house ${run}”.`,
      );
      await dialog.getByRole("button", { name: "Draft the page" }).click();
      slug = await draftedSlug(page);
      const event = fromWebForm(await crm.call<WebForm>("GET", `/web-forms/${slug}/`)).event;
      expect(event?.timeZone).toBe(zone);
      expect(wallTime(event?.startsAt, zone)).toBe(`${year}-03-13T10:00`);
      expect(wallTime(event?.endsAt, zone)).toBe(`${year}-03-13T13:00`);
      expect(wallTime(event?.signUpBy, zone)).toBe(`${year}-03-10T17:00`);
      expect(event?.place).toMatch(/Health Sciences/);
    } finally {
      if (slug) await crm.call("DELETE", `/web-forms/${slug}/`);
      await restore();
    }
  });

  test("page-63: a drafted address the platform already holds takes -2, -3… until the platform reports it free", async ({
    page,
  }) => {
    const title = name("Taken");
    const slug = slugify(title);
    await crm.page(title);
    await crm.page(`${title} second`, { slug: `${slug}-2` });
    await recruitTurns(
      page,
      JSON.stringify({
        title,
        headline: "E2E: a headline",
        subheadline: "E2E: a subheadline.",
        highlights: [],
        program: "",
        term: "",
        cta_label: "",
        event: null,
      }),
    );
    await visit(page, listUrl(org, "?new=1"));
    const dialog = newDialog(page);
    await brief(dialog).fill("E2E: any brief; Recruit's answer is stood in for.");
    await dialog.getByRole("button", { name: "Draft the page" }).click();
    expect(await draftedSlug(page)).toBe(`${slug}-3`);
    expect(await crm.call<WebForm>("GET", `/web-forms/${slug}-3/`)).toMatchObject({
      name: title,
      is_published: false,
    });
  });

  test("page-64: an answer that can't be a page — not one, no title, over a minute, refused — reads “Recruit could not draft this page. <reason>” and nothing is saved", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const turns = await recruitTurns(page, null);
    const before = await formsCount();
    await visit(page, listUrl(org, "?new=1"));
    const dialog = newDialog(page);
    await brief(dialog).fill("E2E: an open house in March.");
    const draft = dialog.getByRole("button", { name: "Draft the page" });
    const answers: [TurnAnswer, string, number][] = [
      ["E2E: some prose about an open house, and no page.", "Its answer was not a page.", 30_000],
      [
        JSON.stringify({ headline: "", subheadline: "E2E: no title here." }),
        "Its answer had no title.",
        30_000,
      ],
      [{ error: "E2E: not for you.", status: 403 }, "The platform refused the request.", 30_000],
      // The turn's limit is a minute.
      [null, "It took over a minute.", 120_000],
    ];
    for (const [answer, reason, timeout] of answers) {
      turns.answer = answer;
      await draft.click();
      await expect(failed(page, reason)).toBeVisible({ timeout });
      await expect(dialog).toBeVisible();
      await expect(draft).toBeEnabled();
    }
    expect(await formsCount()).toBe(before);
  });

  test("page-65: Draft is disabled without a brief (a page) or a program (a taster course), while drafting, and until the funnels load", async ({
    page,
  }) => {
    // Held: the drafting here never ends.
    const turns = await recruitTurns(page, null);
    const release = await hold(page, /\/api\/crm\/pipelines\/\?(.*&)?is_default=true/);
    await page.goto(listUrl(org, "?new=1"));
    const dialog = newDialog(page);
    const draftPage = dialog.getByRole("button", { name: "Draft the page" });
    await brief(dialog).fill("E2E: an open house in March.");
    await expect(draftPage).toBeDisabled();
    release();
    await expect(draftPage).toBeEnabled({ timeout: 30_000 });
    await brief(dialog).fill("   ");
    await expect(draftPage).toBeDisabled();
    await dialog.getByRole("radio", { name: "A taster course" }).check();
    const draftCourse = dialog.getByRole("button", { name: "Draft the course" });
    await expect(draftCourse).toBeDisabled();
    await dialog.getByLabel("Program", { exact: true }).fill("E2E Nursing");
    await expect(draftCourse).toBeEnabled();
    await draftCourse.click();
    await expect(dialog.getByRole("button", { name: "Drafting…" })).toBeDisabled();
    await expect.poll(() => turns.sent.length, { timeout: 30_000 }).toBe(1);
  });
});
