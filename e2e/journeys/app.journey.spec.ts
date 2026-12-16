/**
 * Journey 5 — Applications and funnels (US4): Set up admissions on a platform with no funnel
 * first (app-44 to app-48), then the board, the table, New application, the record and every move.
 *
 * "No funnel" is arranged before the run: the general sweep removes `E2E` records, then the
 * Admissions funnel and the template's sources an earlier run's setup made are removed, and the
 * run stops loudly when the platform still holds a recruit funnel. Later tests make the Admissions
 * funnel through the platform when they run alone. Records are `E2E`-named and swept after the
 * run, with the setup's own funnel and sources.
 */
import type { Browser, Locator, Page, Request } from "@playwright/test";
import { addDays, format } from "date-fns";
import { test, expect } from "../fixtures/test";
import { sessionOf } from "../fixtures/sign-in";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import { APP_HOST, home, landOnHome, stamp, visit, tabPanel } from "../fixtures/session";
import type { Deal, Organization, Person, Pipeline } from "../../lib/crm/types";

type Row = Record<string, unknown> & { id: string | number };
type List<T> = { count: number; results: T[] };

/** The admissions template as the spec gives it (FR-055). */
const TEMPLATE = [
  ["inquiry", "Inquiry", 10, ""],
  ["engaged", "Engaged", 25, ""],
  ["applied", "Applied", 45, ""],
  ["admitted", "Admitted", 65, ""],
  ["deposited", "Deposited", 90, ""],
  ["enrolled", "Enrolled", 100, "won"],
  ["withdrawn", "Withdrawn", 0, "lost"],
] as const;
const SOURCES = [
  ["college_fair", "College fair"],
  ["school_visit", "School visit"],
  ["campus_tour", "Campus tour"],
  ["common_app", "Common App"],
  ["referral", "Referral"],
  ["web", "Website"],
] as const;
type Code = (typeof TEMPLATE)[number][0];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const re = (s: string) => new RegExp(esc(s));
const main = (page: Page) => page.locator("#main-content");
const toast = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
/** The enroll confirmation's SIS box (spec 003), checked for an admin; unchecked so no invitation goes. */
async function uncheckInvite(dialog: Locator, person: string) {
  const box = dialog.getByRole("checkbox", { name: `Also invite ${person} to the SIS` });
  await expect(box).toBeChecked({ timeout: 20_000 });
  await box.uncheck();
}
const heading = (page: Page) => page.getByRole("heading", { level: 1, name: /^Applications/ });
const column = (page: Page, stage: string) =>
  main(page).getByRole("region", { name: `${stage} stage` });
/** A card on the board: its name starts with its title, where its "Move to…" names it later. */
const card = (scope: Page | Locator, title: string) =>
  ("goto" in scope ? main(scope) : scope).getByRole("button", {
    name: new RegExp(`^${esc(title)}`),
  });
const mover = (page: Page, title: string) =>
  main(page).getByRole("button", { name: `Move “${title}” to another stage` });
const searchBox = (page: Page) =>
  main(page).getByRole("searchbox", { name: "Search applications" });
const picker = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true });
const view = (page: Page, name: "Board" | "Table") =>
  main(page).getByRole("group", { name: "Applications view" }).getByRole("button", { name });
const newDialog = (page: Page) => page.getByRole("dialog", { name: "New application" });
/** A row of the record's fields, by its label. */
const field = (page: Page, label: string) =>
  main(page)
    .locator("dl > div")
    .filter({ has: page.locator("dt").getByText(label, { exact: true }) });
const stepper = (page: Page) => main(page).getByRole("navigation", { name: "Funnel stage" });
const step = (page: Page, stage: string) => stepper(page).getByRole("button", { name: re(stage) });
const day = (days: number) => format(addDays(new Date(), days), "yyyy-MM-dd");
const pageOf = <T>(results: T[], count = results.length, page = 1) => ({
  count,
  next_page: page * 50 < count ? page + 1 : null,
  previous_page: page > 1 ? page - 1 : null,
  results,
});

const run = stamp();
const name = (what: string) => `E2E App ${what} ${run}`;

let crm: Crm;
let org: string;
let funnel: Pipeline;
const stageId = (code: Code) => funnel.stages.find((s) => s.code === code)!.id;

const findAdmissions = async () =>
  (await crm.call<List<Pipeline>>("GET", "/pipelines/?code=admissions&page_size=1")).results[0];

/** The Admissions funnel and its sources as the setup makes them, made through the platform when a test runs alone. */
async function ensureAdmissions(): Promise<Pipeline> {
  const made =
    (await findAdmissions()) ??
    (await crm.call<Pipeline>("POST", "/pipelines/", {
      name: "Admissions",
      code: "admissions",
      rotten_days: 14,
      is_default: true,
    }));
  for (const [i, [code, label, probability, outcome]] of TEMPLATE.entries())
    if (!made.stages?.some((s) => s.code === code))
      await crm.call("POST", `/pipelines/${made.id}/stages/`, {
        code,
        name: label,
        probability,
        sort_order: i,
        is_won: outcome === "won",
        is_lost: outcome === "lost",
      });
  for (const [code, label] of SOURCES)
    if (
      !(await crm.call<List<Row>>("GET", `/lead-sources/?code=${code}&page_size=5`)).results.length
    )
      await crm.call("POST", "/lead-sources/", { code, name: label });
  return (await findAdmissions())!;
}

/** What the setup makes, which no sweep names `E2E`: the Admissions funnel and its sources. */
async function removeAdmissions() {
  const made = await findAdmissions();
  if (made) await crm.call("DELETE", `/pipelines/${made.id}/`);
  for (const [code] of SOURCES) {
    const { results } = await crm.call<List<Row>>("GET", `/lead-sources/?code=${code}&page_size=5`);
    for (const source of results) await crm.call("DELETE", `/lead-sources/${source.id}/`);
  }
}

/** Runs `work` with `crm` as the admin in a context of its own. */
async function asAdmin(browser: Browser, work: () => Promise<void>) {
  const context = await browser.newContext({ storageState: await sessionOf(browser, "admin") });
  try {
    const page = await context.newPage();
    org = await landOnHome(page);
    crm = await crmOf(page, org);
    await work();
  } finally {
    await context.close();
  }
}

test.beforeAll(async ({ browser }) => {
  await sweep(browser);
  await asAdmin(browser, async () => {
    await removeAdmissions();
    const left = await crm.call<List<Pipeline>>("GET", "/pipelines/?page_size=20");
    if (left.count)
      throw new Error(
        `app-44 to app-47 need a platform with no recruit funnel; it holds ${left.results.map((p) => p.name).join(", ")}`,
      );
  });
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
  await asAdmin(browser, removeAdmissions);
});

/** An application in the Admissions funnel, at `stage`. */
const apply = (body: Partial<Deal> & { title: string; person: string }, stage: Code = "inquiry") =>
  crm.call<Deal>("POST", "/deals/", { pipeline: funnel.id, stage: stageId(stage), ...body });

const seeded = {} as {
  school: Organization;
  prospect: Person;
  tags: { id: number; name: string }[];
  /** Inquiry, with program and term, tuition, a deadline ahead, three tags, the admin's. */
  rich: Deal;
  /** Applied, its deadline passed. */
  overdue: Deal;
};

async function openApplications(page: Page) {
  await visit(page, `${APP_HOST}${home(org)}/applications`);
  await expect(heading(page)).toContainText(/\d/, { timeout: 60_000 });
}

/** Narrows the page to what `text` finds, once the platform answered. */
async function searchFor(page: Page, text: string) {
  const asked = page.waitForResponse(
    (r) => /\/api\/crm\/deals\/(board\/)?\?/.test(r.url()) && r.url().includes("search="),
  );
  await searchBox(page).fill(text);
  await asked;
}

/** The applications lists the page asks the platform for, board or table. */
function lists(page: Page) {
  const asked: URL[] = [];
  page.on("request", (r: Request) => {
    if (r.method() === "GET" && /\/api\/crm\/deals\/(board\/)?\?/.test(r.url()))
      asked.push(new URL(r.url()));
  });
  return asked;
}

/** A mouse drag from a card to a column, in the steps dnd-kit needs to see it move. */
async function drag(page: Page, from: Locator, to: Locator) {
  await to.scrollIntoViewIfNeeded();
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + 12);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + 24, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + 80, { steps: 12 });
  await page.mouse.up();
}

const dealOf = (id: number) => crm.call<Deal>("GET", `/deals/${id}/`);

async function pick(page: Page, trigger: Locator, option: string | RegExp) {
  await trigger.click();
  await page.getByRole("option", { name: option }).click();
}

test.describe("Journey 5: Applications — on a platform with no funnel", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeEach(async ({ page }) => {
    org = await landOnHome(page);
    crm = await crmOf(page, org);
  });

  test("app-44: with no funnel, an admin in Admin mode sees “No admissions funnel yet” with Set up admissions", async ({
    page,
  }) => {
    await visit(page, `${APP_HOST}${home(org)}/applications`);
    await expect(main(page).getByRole("heading", { name: "No admissions funnel yet" })).toBeVisible(
      {
        timeout: 60_000,
      },
    );
    await expect(
      main(page).getByText(
        "Set up the stages an application moves through, from inquiry to enrollment, and the sources prospects come from.",
      ),
    ).toBeVisible();
    await expect(main(page).getByRole("button", { name: "Set up admissions" })).toBeEnabled();
  });

  test("app-47: a member, or an admin in User mode, reads that an admin sets the funnel up, and gets no button", async ({
    page,
    pageAs,
  }) => {
    const said = "An admin sets up the admissions funnel before applications can be opened.";
    const member = await pageAs("member");
    await landOnHome(member);
    await visit(member, `${APP_HOST}${home(org)}/applications`);
    await expect(main(member).getByText(said)).toBeVisible({ timeout: 60_000 });
    await expect(main(member).getByRole("button", { name: "Set up admissions" })).toHaveCount(0);
    // An admin in User mode sees what members see.
    await page.evaluate((key) => localStorage.setItem(`recruit:user-mode:${key}`, "1"), org);
    await visit(page, `${APP_HOST}${home(org)}/applications`);
    await expect(main(page).getByText(said)).toBeVisible({ timeout: 60_000 });
    await expect(main(page).getByRole("button", { name: "Set up admissions" })).toHaveCount(0);
    await page.evaluate((key) => localStorage.removeItem(`recruit:user-mode:${key}`), org);
  });

  test("app-45: Set up admissions reads “Setting up…”, makes the default funnel “Admissions”, stale after 14 days, with its seven stages in order and the sources it lacks, and says it is ready", async ({
    page,
  }) => {
    // The platform already has one of the six: the setup makes the five it lacks.
    await crm.call("POST", "/lead-sources/", { code: "referral", name: "Referral" });
    const made: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && /\/api\/crm\/(pipelines|lead-sources)\//.test(r.url()))
        made.push(new URL(r.url()).pathname.split("/api/crm")[1]);
    });
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await page.route(/\/api\/crm\/pipelines\/\?/, async (route) => {
      if (route.request().method() === "POST") await held;
      await route.continue();
    });
    await visit(page, `${APP_HOST}${home(org)}/applications`);
    await main(page).getByRole("button", { name: "Set up admissions" }).click();
    await expect(main(page).getByRole("button", { name: "Setting up…" })).toBeDisabled();
    release();
    await expect(toast(page, "The admissions funnel is ready")).toBeVisible({ timeout: 60_000 });
    await page.unrouteAll({ behavior: "ignoreErrors" });

    const admissions = (await findAdmissions())!;
    expect(admissions).toMatchObject({ name: "Admissions", is_default: true, rotten_days: 14 });
    const stages = [...admissions.stages].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    expect(
      stages.map((s) => [
        s.code,
        s.name,
        s.probability,
        s.is_won ? "won" : s.is_lost ? "lost" : "",
      ]),
    ).toEqual(TEMPLATE.map((row) => [...row]));
    for (const [code, label] of SOURCES)
      expect(
        (await crm.call<List<Row>>("GET", `/lead-sources/?code=${code}`)).results.map(
          (s) => s.name,
        ),
      ).toEqual([label]);
    expect(made.filter((p) => p.startsWith("/lead-sources/"))).toHaveLength(5);
    expect(made.filter((p) => p === "/pipelines/")).toHaveLength(1);
    // The page opens on the new funnel, which holds no applications yet (app-16).
    await expect(picker(page, "Funnel")).toHaveText("Admissions", { timeout: 30_000 });
    await expect(main(page).getByRole("heading", { name: "No applications yet" })).toBeVisible();
  });

  test.describe("a step the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of 400/] });

    test("app-46: a failed step is named with the platform’s message, and pressing again keeps what was made and finishes the rest", async ({
      page,
    }) => {
      await removeAdmissions();
      let refuse = true;
      await page.route(/\/api\/crm\/pipelines\/\d+\/stages\/\?/, async (route) => {
        const asked = route.request();
        if (refuse && asked.method() === "POST" && asked.postDataJSON()?.code === "applied") {
          refuse = false;
          return route.fulfill({ status: 400, json: { detail: "E2E: the stage was refused." } });
        }
        await route.continue();
      });
      await visit(page, `${APP_HOST}${home(org)}/applications`);
      const setUp = main(page).getByRole("button", { name: "Set up admissions" });
      await setUp.click();
      await expect(
        toast(page, "Could not create the Applied stage: E2E: the stage was refused."),
      ).toBeVisible({ timeout: 60_000 });
      // The setup stays on screen with what it made.
      await expect(setUp).toBeEnabled();
      expect((await findAdmissions())!.stages.map((s) => s.code).sort()).toEqual([
        "engaged",
        "inquiry",
      ]);
      const posts: string[] = [];
      page.on("request", (r) => {
        if (r.method() === "POST" && r.url().includes("/api/crm/"))
          posts.push(new URL(r.url()).pathname.split("/api/crm")[1]);
      });
      await setUp.click();
      await expect(toast(page, "The admissions funnel is ready")).toBeVisible({ timeout: 60_000 });
      expect(posts.filter((p) => p === "/pipelines/")).toEqual([]);
      expect(posts.filter((p) => p.endsWith("/stages/"))).toHaveLength(5);
      expect(
        (await crm.call<List<Pipeline>>("GET", "/pipelines/?code=admissions")).results,
      ).toHaveLength(1);
      expect((await findAdmissions())!.stages).toHaveLength(7);
      await page.unrouteAll({ behavior: "ignoreErrors" });
    });
  });

  test.describe("funnels that can’t be read", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("app-48: when the funnels can’t be read, “Applications are unavailable” shows the platform’s message, else “The platform did not return the funnels.”", async ({
      page,
    }) => {
      for (const [answer, said] of [
        [{ status: 500, json: { detail: "E2E: funnels are down." } }, "E2E: funnels are down."],
        [{ status: 500, body: "<html>500</html>" }, "The platform did not return the funnels."],
      ] as const) {
        await page.route(/\/api\/crm\/pipelines\/\?/, (route) => route.fulfill(answer));
        await visit(page, `${APP_HOST}${home(org)}/applications`);
        await expect(
          main(page).getByRole("heading", { name: "Applications are unavailable" }),
        ).toBeVisible({ timeout: 60_000 });
        await expect(main(page).getByText(said)).toBeVisible();
        await expect(main(page).getByText("No admissions funnel yet")).toHaveCount(0);
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
      await main(page).getByRole("button", { name: "Try again" }).click();
      // Read again, the funnel app-46 made opens, with no applications yet (app-16).
      await expect(picker(page, "Funnel")).toHaveText("Admissions", { timeout: 30_000 });
      await expect(main(page).getByRole("heading", { name: "No applications yet" })).toBeVisible();
    });
  });
});

test.describe("Journey 5: Applications — the board", () => {
  test.beforeEach(async ({ page }) => {
    org = await landOnHome(page);
    crm = await crmOf(page, org);
    funnel = await ensureAdmissions();
    if (seeded.rich) return;
    const school = await crm.school(name("School"));
    const tags = [];
    for (const t of ["Alpha", "Beta", "Gamma"]) tags.push(await crm.tag(name(`Tag ${t}`)));
    const prospect = await crm.call<Person>("POST", "/persons/", {
      name: name("Ada"),
      // An address, so enrolling offers the SIS invitation (spec 003).
      primary_email: `e2e-app-${run}-ada@example.com`,
      organization: school.id,
      metadata: { entry_term: "Fall 2027", entry_type: "transfer" },
    });
    const rich = await apply({
      title: name("Rich"),
      person: prospect.id,
      organization: school.id,
      lead_value: "18000",
      currency: "USD",
      expected_close_date: day(30),
      owner: crm.userId,
      metadata: { program: "E2E Nursing", term: "Fall 2027" },
    });
    // Attached last name first: the card shows them by name, whatever order the platform keeps.
    for (const tag of tags.toReversed()) await crm.tagRecord("deals", rich.id, tag.id);
    Object.assign(seeded, {
      school,
      prospect,
      tags: tags.map((t) => ({ id: t.id, name: t.name })),
      rich,
      overdue: await apply(
        { title: name("Overdue"), person: prospect.id, expected_close_date: day(-10) },
        "applied",
      ),
    });
  });

  test("app-01: Applications shows the count, “Every prospect’s application, moving through the stages of your funnel”, a Board / Table switch kept in this browser, and New application", async ({
    page,
  }) => {
    await openApplications(page);
    await expect(
      main(page).getByText(
        "Every prospect’s application, moving through the stages of your funnel",
      ),
    ).toBeVisible();
    await expect(view(page, "Board")).toHaveAttribute("aria-pressed", "true");
    await view(page, "Table").click();
    await expect(view(page, "Table")).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => localStorage.getItem("recruit.applications.view"))).toBe(
      "table",
    );
    await page.reload();
    await expect(view(page, "Table")).toHaveAttribute("aria-pressed", "true", { timeout: 60_000 });
    await expect(main(page).getByRole("table")).toBeVisible({ timeout: 30_000 });
    await expect(main(page).getByRole("button", { name: "New application" })).toBeVisible();
  });

  test("app-02: the Funnel picker preselects the default funnel and searches the platform’s funnels", async ({
    page,
  }) => {
    const other = await crm.call<Pipeline>("POST", "/pipelines/", {
      name: name("Funnel"),
      code: `e2e-app-${run}`,
    });
    const boards = lists(page);
    await openApplications(page);
    await expect(picker(page, "Funnel")).toHaveText("Admissions");
    expect(boards.find((u) => u.pathname.endsWith("/board/"))?.searchParams.get("pipeline")).toBe(
      String(funnel.id),
    );
    const searched = page.waitForRequest(
      (r) => /\/api\/crm\/pipelines\/\?/.test(r.url()) && r.url().includes("search=E2E"),
    );
    await picker(page, "Funnel").click();
    await page.getByPlaceholder("Search funnels…").fill(other.name);
    await searched;
    await page.getByRole("option", { name: other.name }).click();
    await expect(picker(page, "Funnel")).toHaveText(other.name);
    await expect.poll(() => boards.at(-1)?.searchParams.get("pipeline")).toBe(String(other.id));
  });

  test("app-03: each stage is a column in order with its name, probability, count and est. net tuition total as the platform counts them; Enrolled green, Withdrawn rose", async ({
    page,
  }) => {
    await openApplications(page);
    const regions = main(page).getByRole("region", { name: / stage$/ });
    await expect(regions).toHaveCount(7);
    expect(
      await regions.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label"))),
    ).toEqual(TEMPLATE.map(([, label]) => `${label} stage`));
    const inquiry = column(page, "Inquiry");
    await expect(inquiry.locator("header")).toContainText("10%");
    await inquiry.getByRole("button", { name: "What 10% means" }).hover();
    await expect(
      page.getByText("Likelihood of enrolling from this stage — it drives the weighted yield"),
    ).toBeVisible();
    await expect(column(page, "Enrolled").locator("header")).not.toContainText("%");
    // The counts and totals are the platform's own.
    const board = await crm.call<{
      stages: { stage: { name: string }; count: number; total_value: string }[];
    }>("GET", `/deals/board/?pipeline=${funnel.id}&limit=50`);
    for (const s of board.stages) {
      const at = column(page, s.stage.name);
      await expect(at.locator("header")).toContainText(String(s.count));
      await expect(at.locator("p").first()).toHaveText(
        new Intl.NumberFormat("en", {
          style: "currency",
          currency: "USD",
          notation: "compact",
          minimumFractionDigits: 0,
          maximumFractionDigits: 1,
        }).format(Number(s.total_value)),
      );
    }
    const count = board.stages.find((s) => s.stage.name === "Inquiry")!.count;
    await inquiry
      .locator("header")
      .getByRole("button", { name: String(count), exact: true })
      .hover();
    await expect(
      page.getByText(`${count} application${count === 1 ? "" : "s"} in this stage`),
    ).toBeVisible();
    await expect(column(page, "Enrolled")).toHaveAttribute("data-outcome", "won");
    await expect(column(page, "Enrolled").locator("header > span").first()).toHaveClass(/emerald/);
    await expect(column(page, "Withdrawn")).toHaveAttribute("data-outcome", "lost");
    await expect(column(page, "Withdrawn").locator("header > span").first()).toHaveClass(/rose/);
  });

  test("app-04: a card shows the title, program · term, prospect, school, tuition, counselor, deadline badge and two tags; a click opens the application", async ({
    page,
  }) => {
    await openApplications(page);
    await searchFor(page, seeded.rich.title);
    const rich = card(page, seeded.rich.title);
    await expect(rich).toBeVisible({ timeout: 30_000 });
    await expect(rich).toContainText("E2E Nursing · Fall 2027");
    await expect(rich).toContainText(seeded.prospect.name);
    await expect(rich).toContainText(seeded.school.name);
    await expect(rich).toContainText("$18,000");
    await expect(rich).toContainText("(me)");
    await expect(rich).toContainText(format(addDays(new Date(), 30), "MMM d"));
    await expect(rich).toContainText(seeded.tags[0].name);
    await expect(rich).toContainText(seeded.tags[1].name);
    await expect(rich).not.toContainText(seeded.tags[2].name);
    await rich.click();
    await expect(page).toHaveURL(new RegExp(`/applications/${seeded.rich.id}$`), {
      timeout: 30_000,
    });
  });

  test("app-05: a decision deadline reads “MMM d” in grey, or “Overdue · MMM d” in rose when open and past, with its tip", async ({
    page,
  }) => {
    await openApplications(page);
    await searchFor(page, run);
    const ahead = format(addDays(new Date(), 30), "MMM d");
    const badge = card(page, seeded.rich.title).getByText(ahead, { exact: true });
    await expect(badge).toHaveClass(/bg-gray-100/);
    await badge.hover();
    await expect(
      page.getByText(`Decision deadline ${format(addDays(new Date(), 30), "MMM d, yyyy")}`, {
        exact: true,
      }),
    ).toBeVisible();
    const passed = format(addDays(new Date(), -10), "MMM d");
    const overdue = card(page, seeded.overdue.title).getByText(`Overdue · ${passed}`);
    await expect(overdue).toHaveClass(/rose/);
    await overdue.hover();
    await expect(
      page.getByText(
        `Decision deadline ${format(addDays(new Date(), -10), "MMM d, yyyy")} — that date has passed`,
      ),
    ).toBeVisible();
  });

  test("app-06: an application the platform marks stale shows “Stale” with the funnel’s days in its tip", async ({
    page,
  }) => {
    // Fourteen days without a change can't be waited for: the platform's own flag, set on its answer.
    await page.route(/\/api\/crm\/deals\/board\//, async (route) => {
      const response = await route.fetch();
      const board = await response.json();
      for (const s of board.stages) for (const d of s.deals) d.is_stale = d.id === seeded.rich.id;
      await route.fulfill({ response, json: board });
    });
    await openApplications(page);
    await searchFor(page, run);
    const stale = card(page, seeded.rich.title).getByText("Stale", { exact: true });
    await expect(stale).toBeVisible();
    await expect(card(page, seeded.overdue.title).getByText("Stale")).toHaveCount(0);
    await stale.hover();
    await expect(
      page.getByText("No movement for 14 days — the funnel marks applications stale after 14 days"),
    ).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test.describe("a move the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("app-07: a card dragged to another open stage moves at once, and moves back with “Could not move the application” when the platform refuses", async ({
      page,
    }) => {
      const moving = await apply({ title: name(`Drag ${stamp()}`), person: seeded.prospect.id });
      await openApplications(page);
      await searchFor(page, moving.title);
      let release = () => {};
      const held = new Promise<void>((done) => (release = done));
      await page.route(/\/api\/crm\/deals\/\d+\/move-stage\//, async (route) => {
        await held;
        await route.continue();
      });
      await drag(page, card(page, moving.title), column(page, "Engaged"));
      // At once, before the platform answers.
      await expect(card(column(page, "Engaged"), moving.title)).toBeVisible();
      release();
      await expect.poll(async () => (await dealOf(moving.id)).stage).toBe(stageId("engaged"));
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await page.route(/\/api\/crm\/deals\/\d+\/move-stage\//, (route) =>
        route.fulfill({ status: 500, body: "<html>500</html>" }),
      );
      await drag(page, card(page, moving.title), column(page, "Applied"));
      await expect(toast(page, "Could not move the application")).toBeVisible({ timeout: 20_000 });
      await expect(card(column(page, "Engaged"), moving.title)).toBeVisible();
      await expect(card(column(page, "Applied"), moving.title)).toHaveCount(0);
      await page.unrouteAll({ behavior: "ignoreErrors" });
    });
  });

  test("app-08: a drop on Withdrawn asks the reason, on Enrolled confirms and offers the SIS invitation, and out of a closed stage confirms the reopen, before anything moves", async ({
    page,
  }) => {
    const title = name(`Drop ${stamp()}`);
    const moving = await apply({ title, person: seeded.prospect.id }, "deposited");
    await openApplications(page);
    await searchFor(page, title);
    await drag(page, card(page, title), column(page, "Withdrawn"));
    const why = page.getByRole("dialog", { name: "Mark this application withdrawn?" });
    await expect(why).toBeVisible();
    await why.getByRole("button", { name: "Cancel" }).click();
    await expect(why).toBeHidden();
    await expect(card(column(page, "Deposited"), title)).toBeVisible();

    await drag(page, card(page, title), column(page, "Enrolled"));
    const sure = page.getByRole("alertdialog", { name: "Move to Enrolled?" });
    await expect(sure).toContainText(`“${title}” moves to Enrolled and closes as enrolled.`);
    await uncheckInvite(sure, seeded.prospect.name);
    await sure.getByRole("button", { name: "Move", exact: true }).click();
    await expect(card(column(page, "Enrolled"), title)).toBeVisible({ timeout: 20_000 });
    await expect.poll(async () => (await dealOf(moving.id)).status).toBe("won");

    await drag(page, card(page, title), column(page, "Deposited"));
    const reopen = page.getByRole("alertdialog", { name: "Reopen this application?" });
    await expect(reopen).toContainText(
      "The application reopens in “Deposited” and its closing date is cleared.",
    );
    await reopen.getByRole("button", { name: "Reopen" }).click();
    await expect(card(column(page, "Deposited"), title)).toBeVisible({ timeout: 20_000 });
    await expect
      .poll(async () => {
        const d = await dealOf(moving.id);
        return [d.status, d.closed_at];
      })
      .toEqual(["open", null]);

    await drag(page, card(page, title), column(page, "Withdrawn"));
    await why.getByLabel("Reason").fill("E2E Changed plans");
    await why.getByRole("button", { name: "Mark withdrawn" }).click();
    await expect(card(column(page, "Withdrawn"), title)).toBeVisible({ timeout: 20_000 });
    await expect.poll(async () => (await dealOf(moving.id)).lost_reason).toBe("E2E Changed plans");
  });

  test("app-09: a card’s “Move to…” lists the other stages and is reachable by keyboard and on a phone", async ({
    page,
    pageAs,
  }) => {
    const title = name(`Menu ${stamp()}`);
    const moving = await apply({ title, person: seeded.prospect.id });
    await openApplications(page);
    await searchFor(page, title);
    // Shown, not on hover alone.
    await expect(mover(page, title)).toBeVisible();
    await mover(page, title).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem")).toHaveText([
      "Engaged",
      "Applied",
      "Admitted",
      "Deposited",
      "Enrolled",
      "Withdrawn",
    ]);
    // Opened from the keyboard, the menu holds the focus on its first stage.
    await expect(page.getByRole("menuitem", { name: "Engaged" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(card(column(page, "Engaged"), title)).toBeVisible({ timeout: 20_000 });
    await expect.poll(async () => (await dealOf(moving.id)).stage).toBe(stageId("engaged"));

    const phone = await pageAs("admin", {
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await openApplications(phone);
    await searchFor(phone, title);
    await mover(phone, title).tap();
    await expect(phone.getByRole("menuitem", { name: "Inquiry" })).toBeVisible();
  });

  test("app-10: an empty stage reads “Drag an application here to move it to <stage>”; a funnel with no stages says an admin adds them under Settings → Funnels", async ({
    page,
  }) => {
    await openApplications(page);
    await searchFor(page, `${run} matches nothing here`);
    await expect(column(page, "Admitted")).toContainText(
      "Drag an application here to move it to Admitted",
    );
    const bare = await crm.call<Pipeline>("POST", "/pipelines/", {
      name: name(`Bare funnel ${stamp()}`),
      code: `e2e-bare-${stamp()}`,
    });
    await picker(page, "Funnel").click();
    await page.getByPlaceholder("Search funnels…").fill(bare.name);
    await page.getByRole("option", { name: bare.name }).click();
    await expect(
      main(page).getByText(
        "This funnel has no stages yet. An admin can add them under Settings → Funnels.",
      ),
    ).toBeVisible({ timeout: 30_000 });
    await expect(main(page).getByText("No applications yet")).toHaveCount(0);
  });

  test("app-11: the board’s header count is the platform’s count for the funnel and filters, not the cards shown", async ({
    page,
  }) => {
    let total = 0;
    await page.route(/\/api\/crm\/deals\/board\//, async (route) => {
      const response = await route.fetch();
      const board = await response.json();
      // A stage the board cuts short: 200 more than its cards.
      board.stages[0].count += 200;
      board.stages[0].has_more = true;
      total = board.stages.reduce((n: number, s: { count: number }) => n + s.count, 0);
      await route.fulfill({ response, json: board });
    });
    await openApplications(page);
    await expect(column(page, "Inquiry")).toBeVisible();
    await expect(heading(page)).toContainText(new Intl.NumberFormat("en").format(total));
    const shown = await main(page)
      .getByRole("region", { name: / stage$/ })
      .getByRole("button", {
        name: /^Move “/,
      })
      .count();
    expect(shown).toBeLessThan(total);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("app-41: on a phone the board’s columns scroll sideways, a card scrolls with them, and a card moves through its “Move to…” menu", async ({
    pageAs,
  }) => {
    const title = name(`Phone ${stamp()}`);
    const moving = await apply({ title, person: seeded.prospect.id });
    const phone = await pageAs("admin", {
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await openApplications(phone);
    await searchFor(phone, title);
    const board = column(phone, "Inquiry").locator("xpath=..");
    expect(await board.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    // A swipe that starts on a card pans the board: the card lets the browser scroll.
    expect(
      await card(phone, title)
        .locator("xpath=..")
        .evaluate((el) => getComputedStyle(el).touchAction),
    ).toBe("manipulation");
    await board.evaluate((el) => el.scrollBy({ left: 300 }));
    await expect.poll(() => board.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await board.evaluate((el) => el.scrollTo({ left: 0 }));
    await mover(phone, title).tap();
    await phone.getByRole("menuitem", { name: "Engaged" }).tap();
    await expect.poll(async () => (await dealOf(moving.id)).stage).toBe(stageId("engaged"));
  });

  test("app-42: a stage holding more than the board shows offers Show more, which loads the next ones", async ({
    page,
  }) => {
    let stage = 0;
    await page.route(/\/api\/crm\/deals\/board\//, async (route) => {
      const response = await route.fetch();
      const board = await response.json();
      const first = board.stages[0];
      stage = first.stage.id;
      first.count = first.deals.length + 2;
      first.has_more = true;
      await route.fulfill({ response, json: board });
    });
    const more = [1, 2].map((n) => ({
      ...seeded.rich,
      id: 900_000 + n,
      title: name(`More ${n}`),
      tags: [],
      app: "recruit",
    }));
    await page.route(/\/api\/crm\/deals\/\?.*stage=/, (route) =>
      route.fulfill({ json: pageOf(more, 52, 2) }),
    );
    await openApplications(page);
    const listed = page.waitForRequest(
      (r) =>
        /\/api\/crm\/deals\/\?/.test(r.url()) &&
        r.url().includes(`stage=${stage}`) &&
        r.url().includes("page=2") &&
        r.url().includes("page_size=50"),
    );
    await column(page, "Inquiry")
      .getByRole("button", { name: "Show more applications in Inquiry" })
      .click();
    await listed;
    await expect(card(column(page, "Inquiry"), name("More 1"))).toBeVisible();
    await expect(card(column(page, "Inquiry"), name("More 2"))).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

test.describe("Journey 5: Applications — the table and the filters", () => {
  test.beforeEach(async ({ page }) => {
    org = await landOnHome(page);
    crm = await crmOf(page, org);
    funnel = await ensureAdmissions();
  });

  async function openTable(page: Page) {
    await openApplications(page);
    await view(page, "Table").click();
    await expect(main(page).getByRole("table")).toBeVisible({ timeout: 30_000 });
  }

  test("app-12: Table shows 50 rows a page, a Status filter (Open by default, Enrolled, Withdrawn, All statuses) and its columns, with a first one selecting rows and a SIS one after Status under Enrolled and All statuses; each row is reachable by keyboard", async ({
    page,
  }) => {
    const person = await crm.prospect(name(`Table ${stamp()}`));
    const title = name(`Table row ${stamp()}`);
    const row = await apply({ title, person: person.id, expected_close_date: day(-3) }, "applied");
    // An enrolled and a withdrawn one, for the selection and SIS columns (feature 003).
    const enrolled = await apply({ title: `${title} enrolled`, person: person.id }, "applied");
    await crm.call("POST", `/deals/${enrolled.id}/won/`, {});
    const withdrawn = await apply({ title: `${title} withdrawn`, person: person.id }, "applied");
    await crm.call("POST", `/deals/${withdrawn.id}/lost/`, { lost_reason: "E2E withdrawn" });
    const asked = lists(page);
    await openTable(page);
    const columns = [
      "Application",
      "Prospect",
      "School",
      "Program",
      "Term",
      "Stage",
      "Status",
      "Counselor",
      "Deadline",
      "Est. tuition",
    ];
    await expect(main(page).getByRole("columnheader")).toHaveText(columns);
    const tables = asked.filter((u) => !u.pathname.endsWith("/board/"));
    expect(tables.at(-1)?.searchParams.get("page_size")).toBe("50");
    expect(tables.at(-1)?.searchParams.get("status")).toBe("open");
    const status = main(page).getByRole("combobox", { name: "Status" });
    await expect(status).toHaveText("Open");
    await status.click();
    await expect(page.getByRole("option")).toHaveText([
      "Open",
      "Enrolled",
      "Withdrawn",
      "All statuses",
    ]);
    await page.keyboard.press("Escape");
    await searchFor(page, title);
    const line = main(page)
      .getByRole("row")
      .filter({ has: page.getByText(title, { exact: true }) });
    await expect(line).toContainText("Applied");
    await expect(line).toContainText(person.name);
    await expect(line.getByRole("cell").nth(8)).toHaveClass(/rose/);
    await expect(main(page).getByRole("checkbox")).toHaveCount(0);

    // Enrolled and All statuses put a column selecting rows and the page first, and SIS after Status.
    const listed = async (label: string, rows: number) => {
      await status.click();
      await page.getByRole("option", { name: label, exact: true }).click();
      await expect(main(page).getByRole("row").filter({ hasText: title })).toHaveCount(rows, {
        timeout: 30_000,
      });
    };
    await listed("Withdrawn", 1);
    await expect(main(page).getByRole("columnheader")).toHaveText(columns);
    await expect(main(page).getByRole("checkbox")).toHaveCount(0);
    await listed("Enrolled", 1);
    await expect(main(page).getByRole("columnheader")).toHaveText([
      "",
      ...columns.slice(0, 7),
      "SIS",
      ...columns.slice(7),
    ]);
    await expect(
      main(page).getByRole("checkbox", { name: "Select this page’s applications" }),
    ).toBeVisible();
    await expect(
      main(page).getByRole("checkbox", { name: `Select ${title} enrolled` }),
    ).toBeVisible();
    await listed("All statuses", 3);
    await expect(main(page).getByRole("checkbox", { name: /^Select / })).toHaveCount(4);
    await line.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/applications/${row.id}$`), { timeout: 30_000 });
  });

  test("app-13: Counselor (“Any counselor”), Source (“Any source”) and Tag (“Any tag”) are searched and applied by the platform", async ({
    page,
  }) => {
    const person = await crm.prospect(name(`Filtered ${stamp()}`));
    const web = (await crm.call<List<Row>>("GET", "/lead-sources/?code=web")).results[0];
    const tag = await crm.tag(name(`Filter tag ${stamp()}`));
    const hit = await apply({
      title: name(`Filter hit ${stamp()}`),
      person: person.id,
      owner: crm.userId,
      source: Number(web.id),
    });
    await crm.tagRecord("deals", hit.id, tag.id);
    const miss = await apply({ title: name(`Filter miss ${stamp()}`), person: person.id });
    const asked = lists(page);
    await openApplications(page);
    await searchFor(page, run);
    await expect(picker(page, "Counselor")).toHaveText("Any counselor");
    await expect(picker(page, "Source")).toHaveText("Any source");
    await expect(picker(page, "Tag")).toHaveText("Any tag");

    await pick(page, picker(page, "Counselor"), /\(me\)$/);
    await expect.poll(() => asked.at(-1)?.searchParams.get("owner")).toBe(String(crm.userId));
    const sources = page.waitForRequest(
      (r) => /\/api\/crm\/lead-sources\/\?/.test(r.url()) && r.url().includes("search=Web"),
    );
    await picker(page, "Source").click();
    await page.getByPlaceholder("Search sources…").fill("Web");
    await sources;
    await page.getByRole("option", { name: "Website" }).click();
    await expect.poll(() => asked.at(-1)?.searchParams.get("source")).toBe(String(web.id));
    const tags = page.waitForRequest(
      (r) => /\/api\/crm\/tags\/\?/.test(r.url()) && r.url().includes("name=E2E"),
    );
    await picker(page, "Tag").click();
    await page.getByPlaceholder("Search tags…").fill(tag.name);
    await tags;
    await page.getByRole("option", { name: tag.name }).click();
    await expect.poll(() => asked.at(-1)?.searchParams.get("tags")).toBe(String(tag.id));
    await expect(card(page, hit.title)).toBeVisible({ timeout: 20_000 });
    await expect(card(page, miss.title)).toHaveCount(0);
  });

  test("app-14: “Search applications…” has the platform search titles and descriptions, on Board and Table alike", async ({
    page,
  }) => {
    const person = await crm.prospect(name(`Searched ${stamp()}`));
    const word = `e2eword${stamp()}`;
    const described = await apply({
      title: name(`Described ${stamp()}`),
      person: person.id,
      description: `Talked about ${word} at the fair`,
    });
    const asked = lists(page);
    await openApplications(page);
    await expect(searchBox(page)).toHaveAttribute("placeholder", "Search applications…");
    await searchFor(page, word);
    await expect(card(page, described.title)).toBeVisible({ timeout: 20_000 });
    expect(asked.at(-1)?.pathname).toMatch(/\/deals\/board\/$/);
    expect(asked.at(-1)?.searchParams.get("search")).toBe(word);
    await view(page, "Table").click();
    await expect(main(page).getByRole("row").filter({ hasText: described.title })).toBeVisible({
      timeout: 20_000,
    });
    expect(asked.at(-1)?.pathname).toMatch(/\/deals\/$/);
    expect(asked.at(-1)?.searchParams.get("search")).toBe(word);
  });

  test("app-15: Clear resets the search, every filter and the Status; an empty filtered table reads “No applications match these filters.”", async ({
    page,
  }) => {
    await openTable(page);
    await searchFor(page, `${run} matches nothing here`);
    await expect(main(page).getByText("No applications match these filters.")).toBeVisible({
      timeout: 20_000,
    });
    await pick(page, main(page).getByRole("combobox", { name: "Status" }), "Enrolled");
    await pick(page, picker(page, "Counselor"), /\(me\)$/);
    await main(page).getByRole("button", { name: "Clear", exact: true }).click();
    await expect(searchBox(page)).toHaveValue("");
    await expect(main(page).getByRole("combobox", { name: "Status" })).toHaveText("Open");
    await expect(picker(page, "Counselor")).toHaveText("Any counselor");
    await expect(picker(page, "Source")).toHaveText("Any source");
    await expect(picker(page, "Tag")).toHaveText("Any tag");
    await expect(main(page).getByRole("button", { name: "Clear", exact: true })).toHaveCount(0);
  });

  test("app-16: with no applications and no filters, “No applications yet”, its description and New application show", async ({
    page,
  }) => {
    await page.route(/\/api\/crm\/deals\/board\//, async (route) => {
      const response = await route.fetch();
      const board = await response.json();
      for (const s of board.stages) Object.assign(s, { count: 0, deals: [], has_more: false });
      await route.fulfill({ response, json: board });
    });
    await openApplications(page);
    await expect(main(page).getByRole("heading", { name: "No applications yet" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      main(page).getByText(/^Open an application for a prospect — it starts in the first stage/),
    ).toBeVisible();
    await main(page).getByRole("button", { name: "New application" }).last().click();
    await expect(newDialog(page)).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test.describe("a list that fails", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("app-17: while loading the SDK spinner shows alone; a list that fails shows the platform’s message and Try again, never “No applications yet”", async ({
      page,
    }) => {
      let hold = true;
      await page.route(/\/api\/crm\/deals\/board\//, async (route) => {
        if (hold) await new Promise((done) => setTimeout(done, 2_000));
        await route.continue();
      });
      await page.goto(`${APP_HOST}${home(org)}/applications`);
      await expect(main(page).getByRole("status", { name: "Loading applications" })).toBeVisible({
        timeout: 60_000,
      });
      await expect(main(page).getByRole("region", { name: / stage$/ })).toHaveCount(0);
      hold = false;
      await expect(column(page, "Inquiry")).toBeVisible({ timeout: 30_000 });
      await page.unrouteAll({ behavior: "ignoreErrors" });

      await page.route(/\/api\/crm\/deals\/board\//, (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: the board is down." } }),
      );
      await page.reload();
      await expect(main(page).getByText("E2E: the board is down.")).toBeVisible({
        timeout: 60_000,
      });
      await expect(main(page).getByText("No applications yet")).toHaveCount(0);
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await main(page).getByRole("button", { name: "Try again" }).click();
      await expect(column(page, "Inquiry")).toBeVisible({ timeout: 30_000 });
    });
  });
});

test.describe("Journey 5: Applications — New application", () => {
  let prospect: Person;
  let school: Organization;

  test.beforeEach(async ({ page }) => {
    org = await landOnHome(page);
    crm = await crmOf(page, org);
    funnel = await ensureAdmissions();
    if (prospect) return;
    school = await crm.school(name(`Dialog school ${stamp()}`));
    prospect = await crm.call<Person>("POST", "/persons/", {
      name: name(`Dialog prospect ${stamp()}`),
      organization: school.id,
      metadata: { entry_term: "Fall 2027", entry_type: "transfer" },
    });
  });

  async function openDialog(page: Page) {
    await openApplications(page);
    await main(page).getByRole("button", { name: "New application" }).first().click();
    await expect(newDialog(page)).toBeVisible();
    return newDialog(page);
  }

  async function pickProspect(page: Page, who: string) {
    const searched = page.waitForRequest(
      (r) => /\/api\/crm\/persons\/\?/.test(r.url()) && r.url().includes("search=E2E"),
    );
    await newDialog(page).getByRole("button", { name: "Prospect", exact: true }).click();
    await page.getByPlaceholder("Search for a prospect…").fill(who);
    const asked = await searched;
    await page.getByRole("option", { name: re(who) }).click();
    return new URL(asked.url());
  }

  test("app-18: New application explains “One application is one prospect applying to one program for one term…”", async ({
    page,
  }) => {
    const dialog = await openDialog(page);
    await expect(dialog).toContainText(
      "One application is one prospect applying to one program for one term. It starts in the first stage of the funnel.",
    );
  });

  test("app-19: “Search for a prospect…” offers the platform’s active prospects matching the text", async ({
    page,
  }) => {
    await openDialog(page);
    const asked = await pickProspect(page, prospect.name);
    expect(asked.searchParams.get("active")).toBe("true");
    expect(asked.searchParams.get("search")).toBe(prospect.name);
    await expect(newDialog(page).getByRole("button", { name: "Prospect", exact: true })).toHaveText(
      prospect.name,
    );
  });

  test("app-20: picking a prospect fills the school, entry term and entry type from them", async ({
    page,
  }) => {
    const dialog = await openDialog(page);
    await pickProspect(page, prospect.name);
    await expect(dialog.getByRole("button", { name: "School", exact: true })).toHaveText(
      school.name,
    );
    await expect(dialog.getByRole("combobox", { name: "Entry term" })).toHaveText("Fall 2027");
    await expect(dialog.getByRole("combobox", { name: "Entry type" })).toHaveText("Transfer");
  });

  test("app-21: the dialog holds School (searched), Program, Entry term (“No term yet”, then the next eight) and Entry type (“Not set”, then five)", async ({
    page,
  }) => {
    const dialog = await openDialog(page);
    const schools = page.waitForRequest(
      (r) => /\/api\/crm\/organizations\/\?/.test(r.url()) && r.url().includes("name=E2E"),
    );
    await dialog.getByRole("button", { name: "School", exact: true }).click();
    await page.getByPlaceholder("Search schools…").fill(school.name);
    await schools;
    await page.getByRole("option", { name: school.name }).click();
    // The school list leaves the page before the term list is read.
    await expect(page.getByPlaceholder("Search schools…")).toBeHidden();
    await expect(dialog.getByLabel("Program", { exact: true })).toHaveAttribute(
      "placeholder",
      "B.S. Computer Science",
    );
    const term = dialog.getByRole("combobox", { name: "Entry term" });
    await expect(term).toHaveText("No term yet");
    await term.click();
    await expect(page.getByRole("option")).toHaveCount(9);
    const terms = await page.getByRole("option").allTextContents();
    expect(terms[0]).toBe("No term yet");
    expect(terms.slice(1)).toHaveLength(8);
    expect(terms.slice(1).every((t) => /^(Spring|Summer|Fall) \d{4}$/.test(t))).toBe(true);
    await page.keyboard.press("Escape");
    await dialog.getByRole("combobox", { name: "Entry type" }).click();
    await expect(page.getByRole("option")).toHaveText([
      "Not set",
      "First-year",
      "Transfer",
      "Graduate",
      "International",
      "Continuing education",
    ]);
  });

  test("app-22: the Title writes itself as “<Prospect> — <Program> · <Term>”, else “<Prospect> — Application”; typing overrides it and clearing hands it back", async ({
    page,
  }) => {
    const dialog = await openDialog(page);
    const title = dialog.getByLabel("Title", { exact: true });
    await expect(title).toHaveAttribute(
      "placeholder",
      "Pick a prospect and the title writes itself",
    );
    const bare = await crm.prospect(name(`Bare ${stamp()}`));
    await pickProspect(page, bare.name);
    await expect(title).toHaveValue(`${bare.name} — Application`);
    await dialog.getByLabel("Program", { exact: true }).fill("E2E Biology");
    await expect(title).toHaveValue(`${bare.name} — E2E Biology`);
    await dialog.getByRole("combobox", { name: "Entry term" }).click();
    // The next eight terms hold more than one Fall: the soonest.
    await page
      .getByRole("option", { name: /^Fall \d{4}$/ })
      .first()
      .click();
    await expect(title).toHaveValue(new RegExp(`^${esc(bare.name)} — E2E Biology · Fall \\d{4}$`));
    await title.fill(name("Typed title"));
    await dialog.getByLabel("Program", { exact: true }).fill("E2E Chemistry");
    await expect(title).toHaveValue(name("Typed title"));
    await title.fill("");
    await expect(title).toHaveValue(new RegExp(`^${esc(bare.name)} — E2E Chemistry · Fall`));
  });

  test("app-23: Funnel is preset and Stage lists the funnel’s open stages, the first preselected", async ({
    page,
  }) => {
    const dialog = await openDialog(page);
    await expect(dialog.getByRole("button", { name: "Funnel", exact: true })).toHaveText(
      "Admissions",
    );
    const stage = dialog.getByRole("combobox", { name: "Stage" });
    await expect(stage).toHaveText("Inquiry");
    await stage.click();
    await expect(page.getByRole("option")).toHaveText([
      "Inquiry",
      "Engaged",
      "Applied",
      "Admitted",
      "Deposited",
    ]);
  });

  test("app-24: the dialog holds Source (“No source”), Decision deadline, Counselor (me), “Est. net tuition — optional” (0 or more, and a currency) and Notes", async ({
    page,
  }) => {
    const dialog = await openDialog(page);
    await expect(dialog.getByRole("button", { name: "Source", exact: true })).toHaveText(
      "No source",
    );
    await expect(dialog.getByLabel("Decision deadline", { exact: true })).toHaveAttribute(
      "type",
      "date",
    );
    await expect(dialog.getByRole("button", { name: "Counselor", exact: true })).toContainText(
      "(me)",
    );
    const tuition = dialog.getByRole("button", { name: "Est. net tuition — optional" });
    await expect(tuition).toHaveAttribute("aria-expanded", "false");
    await tuition.click();
    await expect(dialog.getByLabel("Est. net tuition", { exact: true })).toHaveAttribute(
      "min",
      "0",
    );
    await expect(dialog.getByRole("combobox", { name: "Currency" })).toHaveText("USD");
    await expect(dialog.getByLabel("Notes", { exact: true })).toBeVisible();
  });

  test("app-25: without a title, prospect, funnel or stage Open application is disabled, and after a try the prospect and title are marked invalid", async ({
    page,
  }) => {
    const dialog = await openDialog(page);
    const open = dialog.getByRole("button", { name: "Open application" });
    await expect(open).toBeDisabled();
    let posted = 0;
    page.on("request", (r) => {
      if (r.method() === "POST" && /\/api\/crm\/deals\/\?/.test(r.url())) posted++;
    });
    await open.click({ force: true });
    await expect(dialog.getByRole("button", { name: "Prospect", exact: true })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(dialog.getByLabel("Title", { exact: true })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(posted).toBe(0);
    await pickProspect(page, prospect.name);
    await expect(open).toBeEnabled();
  });

  test.describe("a create the platform refuses", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("app-26: saving says “Application “<title>” opened” and opens it; “Could not open the application” reports a failure", async ({
      page,
    }) => {
      const dialog = await openDialog(page);
      await pickProspect(page, prospect.name);
      const title = await dialog.getByLabel("Title", { exact: true }).inputValue();
      await page.route(/\/api\/crm\/deals\/\?/, (route) =>
        route.request().method() === "POST"
          ? route.fulfill({ status: 500, body: "<html>500</html>" })
          : route.continue(),
      );
      await dialog.getByRole("button", { name: "Open application" }).click();
      await expect(toast(page, "Could not open the application")).toBeVisible({
        timeout: 20_000,
      });
      await expect(dialog).toBeVisible();
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await dialog.getByRole("button", { name: "Open application" }).click();
      await expect(toast(page, `Application “${title}” opened`)).toBeVisible({ timeout: 20_000 });
      await expect(page).toHaveURL(/\/applications\/\d+$/, { timeout: 30_000 });
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    });
  });

  test("app-27: New application from a prospect’s or a school’s tab is prefilled with that prospect or school", async ({
    page,
  }) => {
    await page.goto(`${APP_HOST}${home(org)}/prospects/${prospect.id}`);
    await page.getByRole("tab", { name: "Applications" }).click();
    await tabPanel(page).getByRole("link", { name: "New application" }).first().click();
    await expect(newDialog(page)).toBeVisible({ timeout: 60_000 });
    await expect(page).toHaveURL(/\/applications$/);
    await expect(newDialog(page).getByRole("button", { name: "Prospect", exact: true })).toHaveText(
      prospect.name,
      { timeout: 20_000 },
    );
    await expect(newDialog(page).getByRole("button", { name: "School", exact: true })).toHaveText(
      school.name,
    );
    await page.goto(`${APP_HOST}${home(org)}/schools/${school.id}`);
    await page.getByRole("tab", { name: "Applications" }).click();
    await tabPanel(page).getByRole("link", { name: "New application" }).first().click();
    await expect(newDialog(page).getByRole("button", { name: "School", exact: true })).toHaveText(
      school.name,
      { timeout: 60_000 },
    );
    await expect(newDialog(page).getByRole("button", { name: "Prospect", exact: true })).toHaveText(
      "No prospect",
    );
  });
});

test.describe("Journey 5: Applications — the record", () => {
  let prospect: Person;
  let school: Organization;

  test.beforeEach(async ({ page }) => {
    org = await landOnHome(page);
    crm = await crmOf(page, org);
    funnel = await ensureAdmissions();
    if (prospect) return;
    school = await crm.school(name(`Record school ${stamp()}`));
    prospect = await crm.call<Person>("POST", "/persons/", {
      name: name(`Record prospect ${stamp()}`),
      // An address, so enrolling offers the SIS invitation (spec 003).
      primary_email: `e2e-app-${run}-record@example.com`,
      organization: school.id,
    });
  });

  /** A fresh application on the record page. */
  async function openRecord(page: Page, body: Partial<Deal> = {}, stage: Code = "inquiry") {
    const made = await apply(
      { title: name(`Record ${stamp()}`), person: prospect.id, organization: school.id, ...body },
      stage,
    );
    await page.goto(`${APP_HOST}${home(org)}/applications/${made.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(made.title, {
      timeout: 60_000,
    });
    return made;
  }

  test("app-28: the record shows its title in place (an empty one keeps it), status, program, tuition, prospect and school links, funnel, and “Decide by” or “Deadline passed ·”", async ({
    page,
  }) => {
    const made = await openRecord(page, {
      lead_value: "21000",
      currency: "USD",
      expected_close_date: day(20),
      metadata: { program: "E2E Law", term: "Fall 2027" },
    });
    const header = main(page).locator("header").first();
    await expect(header).toContainText("Open");
    await expect(header).toContainText("E2E Law · Fall 2027");
    await expect(header).toContainText("$21,000 est. net tuition");
    await expect(header.getByRole("link", { name: prospect.name })).toHaveAttribute(
      "href",
      `${home(org)}/prospects/${prospect.id}`,
    );
    await expect(header.getByRole("link", { name: school.name })).toHaveAttribute(
      "href",
      `${home(org)}/schools/${school.id}`,
    );
    await expect(header).toContainText("Admissions");
    await expect(header).toContainText(
      `Decide by ${format(addDays(new Date(), 20), "MMM d, yyyy")}`,
    );
    const title = page.getByRole("heading", { level: 1 });
    await title.getByRole("button").click();
    await title.getByRole("textbox", { name: "Title" }).fill("");
    await title.getByRole("textbox", { name: "Title" }).press("Enter");
    await expect(title).toHaveText(made.title);
    await title.getByRole("button").click();
    await title.getByRole("textbox", { name: "Title" }).fill(name("Renamed"));
    await title.getByRole("textbox", { name: "Title" }).press("Enter");
    await expect(title).toHaveText(name("Renamed"), { timeout: 20_000 });
    await openRecord(page, { expected_close_date: day(-5) });
    await expect(main(page).locator("header").first()).toContainText(
      `Deadline passed · ${format(addDays(new Date(), -5), "MMM d, yyyy")}`,
    );
  });

  test("app-29: the stepper shows the stages in order, earlier ones ticked, the current one filled, Enrolled and Withdrawn tinted, probabilities on open stages, and a chip once closed", async ({
    page,
  }) => {
    const made = await openRecord(page, {}, "applied");
    await expect(stepper(page).getByRole("button")).toHaveText([
      /^Inquiry10%$/,
      /^Engaged25%$/,
      /^Applied45%$/,
      /^Admitted65%$/,
      /^Deposited90%$/,
      /^Enrolled$/,
      /^Withdrawn$/,
    ]);
    await expect(step(page, "Applied")).toHaveAttribute("aria-current", "step");
    await expect(step(page, "Inquiry").locator("svg")).toBeVisible();
    await expect(step(page, "Admitted").locator("svg")).toHaveCount(0);
    await expect(step(page, "Enrolled")).toHaveClass(/emerald/);
    await expect(step(page, "Withdrawn")).toHaveClass(/rose/);
    await crm.call("POST", `/deals/${made.id}/won/`, {});
    await page.reload();
    await expect(stepper(page)).toContainText("Enrolled", { timeout: 60_000 });
    await expect(step(page, "Enrolled")).toHaveAttribute("aria-current", "step", {
      timeout: 30_000,
    });
    await expect(
      stepper(page)
        .locator("span")
        .filter({ hasText: /^Enrolled$/ })
        .last(),
    ).toBeVisible();
  });

  test("app-30: a click on another open stage moves it and says “Moved to <stage>”", async ({
    page,
  }) => {
    const made = await openRecord(page);
    await step(page, "Admitted").click();
    await expect(toast(page, "Moved to Admitted")).toBeVisible({ timeout: 20_000 });
    await expect(step(page, "Admitted")).toHaveAttribute("aria-current", "step");
    expect((await dealOf(made.id)).stage).toBe(stageId("admitted"));
  });

  test("app-31: a click on Enrolled asks “Move to Enrolled?” and offers the SIS invitation, the application closing as enrolled", async ({
    page,
  }) => {
    const made = await openRecord(page);
    await step(page, "Enrolled").click();
    const sure = page.getByRole("alertdialog", { name: "Move to Enrolled?" });
    await expect(sure).toContainText(`“${made.title}” moves to Enrolled and closes as enrolled.`);
    await uncheckInvite(sure, prospect.name);
    await sure.getByRole("button", { name: "Cancel" }).click();
    expect((await dealOf(made.id)).status).toBe("open");
    await step(page, "Enrolled").click();
    // Checked again on the next open.
    await uncheckInvite(sure, prospect.name);
    await sure.getByRole("button", { name: "Move", exact: true }).click();
    await expect(toast(page, "Moved to Enrolled")).toBeVisible({ timeout: 20_000 });
    await expect.poll(async () => (await dealOf(made.id)).status).toBe("won");
    await expect(step(page, "Enrolled")).toHaveAttribute("aria-current", "step");
  });

  test("app-32: a click on Withdrawn opens the reason dialog for that stage", async ({ page }) => {
    const made = await openRecord(page);
    const asked = page.waitForRequest((r) => r.url().includes(`/deals/${made.id}/lost/`));
    await step(page, "Withdrawn").click();
    const why = page.getByRole("dialog", { name: "Mark this application withdrawn?" });
    await why.getByRole("button", { name: "Changed plans" }).click();
    await why.getByRole("button", { name: "Mark withdrawn" }).click();
    expect((await asked).postDataJSON()).toEqual({
      lost_reason: "Changed plans",
      stage_code: "withdrawn",
    });
    await expect(toast(page, "Application marked withdrawn")).toBeVisible({ timeout: 20_000 });
    await expect(step(page, "Withdrawn")).toHaveAttribute("aria-current", "step");
  });

  test("app-33: a closed application asks “Reopen this application?” for an open stage or Reopen, clears its closing date, says “Application reopened”; Reopen is disabled with no open stage", async ({
    page,
  }) => {
    const made = await openRecord(page);
    await crm.call("POST", `/deals/${made.id}/lost/`, { lost_reason: "E2E Deferred" });
    await page.reload();
    const reopen = main(page).getByRole("button", { name: "Reopen" });
    await expect(reopen).toBeEnabled({ timeout: 60_000 });
    await step(page, "Engaged").click();
    const sure = page.getByRole("alertdialog", { name: "Reopen this application?" });
    await expect(sure).toContainText(
      "The application reopens in “Engaged” and its closing date is cleared.",
    );
    await sure.getByRole("button", { name: "Cancel" }).click();
    await reopen.click();
    await expect(sure).toContainText("“Inquiry”");
    await sure.getByRole("button", { name: "Reopen" }).click();
    await expect(toast(page, "Application reopened")).toBeVisible({ timeout: 20_000 });
    await expect
      .poll(async () => {
        const d = await dealOf(made.id);
        return [d.status, d.closed_at];
      })
      .toEqual(["open", null]);
    // A funnel without an open stage leaves nothing to reopen in.
    await crm.call("POST", `/deals/${made.id}/won/`, {});
    await page.route(new RegExp(`/api/crm/pipelines/${funnel.id}/\\?`), async (route) => {
      const response = await route.fetch();
      const read = await response.json();
      read.stages = read.stages.filter(
        (s: { is_won: boolean; is_lost: boolean }) => s.is_won || s.is_lost,
      );
      await route.fulfill({ response, json: read });
    });
    await page.reload();
    await expect(main(page).getByRole("button", { name: "Reopen" })).toBeDisabled({
      timeout: 60_000,
    });
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("app-34: Mark enrolled asks “Mark this application enrolled?”, naming the tuition and offering the SIS invitation, and says “Application marked enrolled”", async ({
    page,
  }) => {
    const made = await openRecord(page, { lead_value: "24000", currency: "USD" });
    await main(page).getByRole("button", { name: "Mark enrolled" }).click();
    const sure = page.getByRole("alertdialog", { name: "Mark this application enrolled?" });
    await expect(sure).toContainText(
      `“${made.title}” closes as enrolled at $24,000 estimated net tuition.`,
    );
    await uncheckInvite(sure, prospect.name);
    await sure.getByRole("button", { name: "Mark enrolled" }).click();
    await expect(toast(page, "Application marked enrolled")).toBeVisible({ timeout: 20_000 });
    await expect.poll(async () => (await dealOf(made.id)).status).toBe("won");
    await expect(main(page).getByRole("button", { name: "Reopen" })).toBeVisible();
  });

  test("app-35: Mark withdrawn needs a reason of up to 255 characters, offers six suggestions, and says “Application marked withdrawn”", async ({
    page,
  }) => {
    const made = await openRecord(page);
    await main(page).getByRole("button", { name: "Mark withdrawn" }).click();
    const why = page.getByRole("dialog", { name: "Mark this application withdrawn?" });
    const confirm = why.getByRole("button", { name: "Mark withdrawn" });
    await expect(confirm).toBeDisabled();
    await expect(
      why.getByRole("group", { name: "Suggested reasons" }).getByRole("button"),
    ).toHaveText([
      "Enrolled elsewhere",
      "Cost / financial aid",
      "Denied admission",
      "Incomplete application",
      "Changed plans",
      "Deferred a year",
    ]);
    const reason = why.getByLabel("Reason");
    await expect(reason).toHaveAttribute("maxlength", "255");
    await reason.fill("   ");
    await expect(confirm).toBeDisabled();
    await reason.fill("E2E Chose a gap year");
    await confirm.click();
    await expect(toast(page, "Application marked withdrawn")).toBeVisible({ timeout: 20_000 });
    await expect
      .poll(async () => {
        const d = await dealOf(made.id);
        return [d.status, d.lost_reason];
      })
      .toEqual(["lost", "E2E Chose a gap year"]);
    await expect(field(page, "Why")).toContainText("E2E Chose a gap year");
    await expect(field(page, "Withdrawn on")).toContainText(String(new Date().getFullYear()));
  });

  test("app-36: deleting asks “Delete this application?” (the prospect stays), says “Application deleted” and opens Applications", async ({
    page,
  }) => {
    const made = await openRecord(page);
    await main(page).getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Delete application" }).click();
    const sure = page.getByRole("alertdialog", { name: "Delete this application?" });
    await expect(sure).toContainText(
      `“${made.title}” and its activity will be permanently removed. The prospect stays.`,
    );
    await sure.getByRole("button", { name: "Delete" }).click();
    await expect(toast(page, "Application deleted")).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(new RegExp(`${esc(home(org))}/applications$`), {
      timeout: 30_000,
    });
    expect((await crm.call<Person>("GET", `/persons/${prospect.id}/`)).id).toBe(prospect.id);
  });

  test("app-37: the Application fields are Program, Entry term, Entry type, Financial aid requested (Yes, No, Not set) and Scholarship offered", async ({
    page,
  }) => {
    const made = await openRecord(page);
    const fields = main(page).getByRole("region", { name: "Details" }).locator("dl").nth(1);
    await expect(fields.locator("dt")).toHaveText([
      "Program",
      "Entry term",
      "Entry type",
      "Financial aid requested",
      "Scholarship offered",
    ]);
    const aid = field(page, "Financial aid requested").getByRole("combobox");
    await expect(aid).toHaveText("Not set");
    await aid.click();
    await expect(page.getByRole("option")).toHaveText(["Not set", "Yes", "No"]);
    await page.getByRole("option", { name: "Yes" }).click();
    await expect(aid).toHaveText("Yes", { timeout: 20_000 });
    await field(page, "Scholarship offered").locator("dd").getByRole("button").click();
    await field(page, "Scholarship offered").getByRole("textbox").fill("E2E Merit");
    await field(page, "Scholarship offered").getByRole("textbox").press("Enter");
    await expect
      .poll(async () => (await dealOf(made.id)).metadata)
      .toMatchObject({
        financial_aid: true,
        scholarship: "E2E Merit",
      });
  });

  test("app-38: Details holds Prospect, School with Open school, Funnel and Stage, Counselor, Source, Decision deadline, Est. net tuition, Currency, Enrolled or Withdrawn on, Why, Tags, Notes, Created and Updated", async ({
    page,
  }) => {
    const made = await openRecord(page, { lead_value: "15000", currency: "USD" });
    const details = main(page).getByRole("region", { name: "Details" }).locator("dl").first();
    await expect(details.locator("dt")).toHaveText([
      "Prospect",
      "School",
      "Funnel",
      "Stage",
      "Counselor",
      "Source",
      "Decision deadline",
      "Est. net tuition",
      "Currency",
      "Tags",
      "Notes",
      "Created",
      "Updated",
    ]);
    await expect(field(page, "School").getByRole("link", { name: "Open school" })).toHaveAttribute(
      "href",
      `${home(org)}/schools/${school.id}`,
    );
    await expect(field(page, "Funnel")).toContainText("Admissions");
    await expect(field(page, "Stage")).toContainText("Inquiry");
    // The source, searched on the platform.
    const sources = page.waitForRequest(
      (r) => /\/api\/crm\/lead-sources\/\?/.test(r.url()) && r.url().includes("search=Campus"),
    );
    await field(page, "Source").getByRole("button", { name: "No source" }).click();
    await page.getByPlaceholder("Search sources…").fill("Campus");
    await sources;
    await page.getByRole("option", { name: "Campus tour" }).click();
    await expect(field(page, "Source").locator("dd").getByRole("button").first()).toHaveText(
      "Campus tour",
      { timeout: 20_000 },
    );
    // The deadline, saved on leaving it.
    const deadline = field(page, "Decision deadline").getByLabel("Decision deadline", {
      exact: true,
    });
    await deadline.fill(day(12));
    await deadline.blur();
    await expect.poll(async () => (await dealOf(made.id)).expected_close_date).toBe(day(12));
    // Cleared, the estimate is none.
    await expect(field(page, "Est. net tuition")).toContainText("$15,000");
    await field(page, "Est. net tuition")
      .getByRole("button", { name: "Edit Est. net tuition" })
      .click();
    const amount = field(page, "Est. net tuition").getByRole("spinbutton");
    await amount.fill("");
    await amount.press("Enter");
    await expect(field(page, "Est. net tuition")).toContainText("Not estimated", {
      timeout: 20_000,
    });
    await field(page, "Notes").getByRole("button").click();
    await field(page, "Notes").getByRole("textbox").fill("E2E first line\nE2E second line");
    await field(page, "Notes").getByRole("textbox").blur();
    await expect
      .poll(async () => (await dealOf(made.id)).description)
      .toBe("E2E first line\nE2E second line");
    await expect(field(page, "Tags").getByRole("button", { name: "Add tag" })).toBeVisible();
    await expect(field(page, "Updated").locator("dd")).toContainText(/ago|now/);
    // Closed, it says when, and why when withdrawn.
    await crm.call("POST", `/deals/${made.id}/lost/`, { lost_reason: "E2E Too far" });
    await page.reload();
    await expect(field(page, "Withdrawn on")).toBeVisible({ timeout: 60_000 });
    await expect(field(page, "Why")).toContainText("E2E Too far");
  });

  test.describe("a record that can’t be read", () => {
    test.use({ allowedConsoleErrors: [/status of (404|500)/] });

    test("app-39: an application that does not exist here says so; one that can’t be read shows the platform’s message and a way back", async ({
      page,
    }) => {
      const gone = await apply({ title: name(`Gone ${stamp()}`), person: prospect.id });
      await crm.call("DELETE", `/deals/${gone.id}/`);
      await page.goto(`${APP_HOST}${home(org)}/applications/${gone.id}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "Application not found" }),
      ).toBeVisible({ timeout: 60_000 });
      await expect(
        main(page).getByText(
          "This application may have been deleted, or it belongs to another platform.",
        ),
      ).toBeVisible();
      const made = await apply({ title: name(`Unreadable ${stamp()}`), person: prospect.id });
      await page.route(new RegExp(`/api/crm/deals/${made.id}/\\?`), (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: this application can’t be read." } }),
      );
      await page.goto(`${APP_HOST}${home(org)}/applications/${made.id}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "Recruit couldn’t open this application" }),
      ).toBeVisible({ timeout: 60_000 });
      await expect(main(page).getByText("E2E: this application can’t be read.")).toBeVisible();
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await main(page).getByRole("link", { name: "Back to applications" }).click();
      await expect(page).toHaveURL(new RegExp(`${esc(home(org))}/applications$`));
    });
  });

  test("app-43: marking an application enrolled makes its prospect Enrolled too", async ({
    page,
  }) => {
    const who = await crm.call<Person>("POST", "/persons/", {
      name: name(`Enrolling ${stamp()}`),
      primary_email: `e2e-app-${run}-${stamp()}@example.com`,
      lifecycle_stage: "opportunity",
    });
    const made = await apply({ title: name(`Enrolling ${stamp()}`), person: who.id });
    await page.goto(`${APP_HOST}${home(org)}/applications/${made.id}`);
    await main(page).getByRole("button", { name: "Mark enrolled" }).click({ timeout: 60_000 });
    const sure = page.getByRole("alertdialog", { name: "Mark this application enrolled?" });
    await uncheckInvite(sure, who.name);
    await sure.getByRole("button", { name: "Mark enrolled" }).click();
    await expect(toast(page, "Application marked enrolled")).toBeVisible({ timeout: 20_000 });
    await expect
      .poll(async () => (await crm.call<Person>("GET", `/persons/${who.id}/`)).lifecycle_stage)
      .toBe("customer");
  });
});
