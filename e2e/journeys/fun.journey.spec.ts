/**
 * Journey 9 — Funnel dashboard (US7): every tile and panel against the platform's own counts,
 * totals and orders; the empty platform's card; a failed read; the community sample; the phone.
 * Records are seeded through the platform as the admin, `E2E`-named and swept after the run. What
 * the throwaway platform can't hold still for (an empty platform, a known month, a failure) is
 * stood in for at the network boundary.
 */
import type { Page } from "@playwright/test";
import { startOfMonth } from "date-fns";
import { test, expect } from "../fixtures/test";
import { crmOf, localAt, sweep, type Crm } from "../fixtures/crm";
import { APP_HOST, MAIN, home, landOnHome, stamp, visit } from "../fixtures/session";
import type {
  Activity,
  CrmOverview,
  Deal,
  Paginated,
  Person,
  PipelineStage,
} from "../../lib/crm/types";

const OVERVIEW = /\/api\/crm\/overview\/(\?|$)/;
const NONE = { count: 0, next_page: null, previous_page: null, results: [] };
const TILES = [
  "Open applications",
  "Inquiries this month",
  "Est. net tuition",
  "Weighted yield",
  "Enrolled this month",
  "Due today",
];

const main = (page: Page) => page.locator("#main-content");
// A tile: its label (with its tip), the figure and the line under it.
const tile = (page: Page, label: string) =>
  main(page)
    .locator("dl")
    .filter({ has: page.locator("dt").getByText(label, { exact: true }) });
const figure = (page: Page, label: string) => tile(page, label).locator("dd").nth(0);
const line = (page: Page, label: string) => tile(page, label).locator("dd").nth(1);
const panel = (page: Page, title: string) =>
  main(page)
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: title, exact: true }) });

// English formats, written here so a slip in the app's own shows.
const count = (n: number) => new Intl.NumberFormat("en").format(n);
const money = (n: number, currency: string) =>
  new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);
const compact = (n: number, currency: string) =>
  new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    notation: "compact",
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(n);
const month = (key: string) => {
  const [year, m] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(
    Date.UTC(year, m - 1, 1),
  );
};

const run = stamp();
const name = (what: string) => `E2E Fun ${what} ${run}`;

let crm: Crm;
let org: string;
const seeded = {} as { program: Person; email: Person; application: Deal; task: Activity };

const funnelUrl = () => `${APP_HOST}${home(org)}/dashboard`;
const overviewNow = () => crm.call<CrmOverview>("GET", "/overview/");

/** Answers the dashboard's overview as the platform would, changed by `edit`. */
async function editOverview(page: Page, edit: (overview: CrmOverview) => CrmOverview) {
  await page.route(OVERVIEW, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: edit((await response.json()) as CrmOverview) });
  });
}

/** Answers the list read whose `page_size` is `size` with nothing. */
async function emptyList(page: Page, path: string, size: string) {
  await page.route(new RegExp(`/api/crm/${path}/\\?`), (route) =>
    new URL(route.request().url()).searchParams.get("page_size") === size
      ? route.fulfill({ json: NONE })
      : route.continue(),
  );
}

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
  crm = await crmOf(page, org);
  if (seeded.program) return;
  const program = await crm.call<Person>("POST", "/persons/", {
    name: name("Prospect Program"),
    job_title: "B.S. Nursing",
    metadata: { entry_term: "Fall 2027" },
  });
  const email = await crm.call<Person>("POST", "/persons/", {
    name: name("Prospect Email"),
    primary_email: `e2e.fun.${run}@example.edu`,
  });
  const made = await crm.application(program.id, name("Application"));
  const application = await crm.call<Deal>("PATCH", `/deals/${made.id}/`, {
    lead_value: "18000.00",
    currency: "USD",
  });
  // Long overdue, so the soonest of the open activities.
  const task = await crm.activity({
    title: name("Task"),
    person: program.id,
    schedule_from: localAt(-400, 9),
  });
  Object.assign(seeded, { program, email, application, task });
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("Journey 9: Funnel — the page", () => {
  test("fun-01: Funnel reads “Funnel” / “How this cycle is going — inquiries, open applications and enrollments”, with New prospect, Log activity and New application", async ({
    page,
  }) => {
    await visit(page, funnelUrl());
    await expect(page.getByRole("heading", { level: 1, name: "Funnel" })).toBeVisible();
    await expect(
      main(page).getByText(
        "How this cycle is going — inquiries, open applications and enrollments",
      ),
    ).toBeVisible();
    for (const label of ["New prospect", "Log activity", "New application"])
      await expect(main(page).getByRole("link", { name: label, exact: true })).toBeVisible();
  });

  test("fun-02: New prospect, Log activity and New application open their pages with the New dialog open", async ({
    page,
  }) => {
    for (const [label, path, dialog] of [
      ["New prospect", "/prospects", "New prospect"],
      ["Log activity", "/activities", "New activity"],
      ["New application", "/applications", "New application"],
    ]) {
      await visit(page, funnelUrl());
      await main(page).getByRole("link", { name: label, exact: true }).click();
      await page.waitForURL((url) => url.pathname === `${home(org)}${path}`, { timeout: 60_000 });
      await expect(page.getByRole("dialog", { name: dialog })).toBeVisible({ timeout: 60_000 });
    }
  });

  test("fun-03: a platform with no prospects and no applications gets a plain “Your recruitment workspace is ready” card: Add a prospect, Open an application and “Publish a landing page”, in three steps", async ({
    page,
  }) => {
    // The throwaway platform holds records: here it reads as holding none.
    await editOverview(page, (o) => ({ ...o, persons: { count: 0 } }));
    await page.route(/\/api\/crm\/deals\/\?/, (route) => route.fulfill({ json: NONE }));
    await visit(page, funnelUrl());
    const card = main(page)
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Your recruitment workspace is ready" }) });
    await expect(card).toBeVisible({ timeout: 60_000 });
    await expect(card).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(card.getByRole("link", { name: "Add a prospect" })).toHaveAttribute(
      "href",
      `${home(org)}/prospects?new=1`,
    );
    await expect(card.getByRole("link", { name: "Open an application" })).toHaveAttribute(
      "href",
      `${home(org)}/applications?new=1`,
    );
    await expect(card.getByRole("link", { name: "Publish a landing page" })).toHaveAttribute(
      "href",
      `${home(org)}/landing-pages`,
    );
    await expect(card.getByRole("listitem")).toHaveCount(3);
    await expect(card.getByRole("listitem")).toContainText([
      "Add prospects",
      "Open applications",
      "Log activity",
    ]);
    await expect(tile(page, "Open applications")).toHaveCount(0);
  });

  test("fun-04: while the numbers load, the SDK spinner shows alone, and nothing else paints until they are in", async ({
    page,
  }) => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await page.route(OVERVIEW, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(funnelUrl());
    const spinner = main(page).getByRole("status", { name: "Loading…" });
    await expect(spinner).toBeVisible({ timeout: 60_000 });
    await expect(main(page).locator("dl")).toHaveCount(0);
    await expect(main(page).getByRole("heading", { level: 2 })).toHaveCount(0);
    release();
    await expect(tile(page, "Open applications")).toBeVisible({ timeout: 60_000 });
    await expect(spinner).toHaveCount(0);
  });
});

test.describe("Journey 9: Funnel — the tiles", () => {
  test("fun-05: Funnel runs full-bleed on the analytics ground, and Open applications is the platform’s open count across every funnel, with its tip", async ({
    page,
  }) => {
    const overview = await overviewNow();
    await visit(page, funnelUrl());
    await expect(figure(page, "Open applications")).toHaveText(count(overview.deals!.open_count));
    await expect(line(page, "Open applications")).toHaveText("across every funnel");
    await tile(page, "Open applications")
      .getByRole("button", { name: "About Open applications" })
      .hover();
    await expect(
      page.getByText("Applications that are neither enrolled nor withdrawn yet."),
    ).toBeVisible();
    // The analytics ground runs from edge to edge under the header.
    const bleed = await main(page).evaluate((root) => {
      const ground = [...root.querySelectorAll("div")].find(
        (d) => getComputedStyle(d).backgroundColor === "rgb(245, 247, 251)",
      );
      if (!ground) return null;
      const g = ground.getBoundingClientRect();
      const box = root.getBoundingClientRect();
      return {
        left: Math.round(g.left - box.left),
        right: Math.round(box.right - g.right),
        bottom: Math.round(box.bottom - g.bottom),
      };
    });
    expect(bleed).toEqual({ left: 0, right: 0, bottom: 0 });
  });

  test("fun-06: Inquiries this month counts the prospects created since the 1st, with “N prospects on record”", async ({
    page,
  }) => {
    // This machine runs the browser: its 1st is the page's.
    const since = encodeURIComponent(startOfMonth(new Date()).toISOString());
    const inquiries = await crm.call<Paginated<Person>>(
      "GET",
      `/persons/?active=true&created_at__gte=${since}&page_size=1`,
    );
    const { persons } = await overviewNow();
    await visit(page, funnelUrl());
    await expect(figure(page, "Inquiries this month")).toHaveText(count(inquiries.count));
    await expect(line(page, "Inquiries this month")).toHaveText(
      `${count(persons!.count)} ${persons!.count === 1 ? "prospect" : "prospects"} on record`,
    );
  });

  test("fun-07: Est. net tuition shows the open estimates in compact English currency, with “$X in funnel” or “add estimates on applications”", async ({
    page,
  }) => {
    const { deals } = await overviewNow();
    const currency = deals!.currency || "USD";
    const value = Number(deals!.pipeline_value);
    await visit(page, funnelUrl());
    await expect(figure(page, "Est. net tuition")).toHaveText(compact(value, currency));
    await expect(line(page, "Est. net tuition")).toHaveText(
      value ? `${money(value, currency)} in funnel` : "add estimates on applications",
    );
    // None filled in.
    await editOverview(page, (o) => ({ ...o, deals: { ...o.deals!, pipeline_value: "0.00" } }));
    await page.reload();
    await expect(line(page, "Est. net tuition")).toHaveText("add estimates on applications", {
      timeout: 60_000,
    });
  });

  test("fun-08: Weighted yield shows the open estimates times each stage’s probability", async ({
    page,
  }) => {
    const { deals } = await overviewNow();
    await visit(page, funnelUrl());
    await expect(figure(page, "Weighted yield")).toHaveText(
      compact(Number(deals!.weighted_value), deals!.currency || "USD"),
    );
    await expect(line(page, "Weighted yield")).toHaveText("by stage probability");
  });

  test("fun-09: Enrolled this month shows the count with its value, or “since the 1st”", async ({
    page,
  }) => {
    const { deals } = await overviewNow();
    const value = Number(deals!.won_this_month_value);
    await visit(page, funnelUrl());
    await expect(figure(page, "Enrolled this month")).toHaveText(
      count(deals!.won_this_month_count),
    );
    await expect(line(page, "Enrolled this month")).toHaveText(
      value ? money(value, deals!.currency || "USD") : "since the 1st",
    );
    // A month with enrollments.
    await editOverview(page, (o) => ({
      ...o,
      deals: {
        ...o.deals!,
        currency: "USD",
        won_this_month_count: 2,
        won_this_month_value: "36000.00",
      },
    }));
    await page.reload();
    await expect(figure(page, "Enrolled this month")).toHaveText("2", { timeout: 60_000 });
    await expect(line(page, "Enrolled this month")).toHaveText("$36,000");
  });

  test("fun-10: Due today is the platform’s count of open activities due today, with “N overdue items” in amber or “nothing overdue”", async ({
    page,
  }) => {
    const { activities } = await overviewNow();
    await visit(page, funnelUrl());
    await expect(figure(page, "Due today")).toHaveText(count(activities!.due_today));
    // The run's task is long overdue.
    expect(activities!.overdue).toBeGreaterThan(0);
    const overdue = line(page, "Due today").getByText(
      `${count(activities!.overdue)} overdue ${activities!.overdue === 1 ? "item" : "items"}`,
    );
    await expect(overdue).toBeVisible();
    await expect(overdue).toHaveCSS("color", "rgb(180, 83, 9)");
    await editOverview(page, (o) => ({ ...o, activities: { ...o.activities!, overdue: 0 } }));
    await page.reload();
    await expect(line(page, "Due today")).toHaveText("nothing overdue", { timeout: 60_000 });
  });
});

test.describe("Journey 9: Funnel — the panels", () => {
  const stage = (id: number, name: string, extra: Partial<PipelineStage> = {}) =>
    ({ id, name, code: `e2e-${id}`, pipeline: 999, sort_order: id, ...extra }) as PipelineStage;

  test("fun-11: Applications by stage shows the default funnel’s open stages as bars sized by est. net tuition, with compact labels, a tip “N applications · $X”, the funnel’s name and Open board", async ({
    page,
  }) => {
    // The live default funnel names the panel.
    const live = await overviewNow();
    await visit(page, funnelUrl());
    await expect(panel(page, "Applications by stage")).toContainText(
      live.deals!.pipeline?.name ?? "No default funnel yet",
    );
    // A known funnel, to read the bars.
    await editOverview(page, (o) => ({
      ...o,
      deals: {
        ...o.deals!,
        currency: "USD",
        pipeline: { ...o.deals!.pipeline!, id: 999, name: "E2E Funnel Board" },
        by_stage: [
          {
            stage: stage(1, "E2E Inquiry"),
            count: 3,
            total_value: "12500.00",
            weighted_value: "1250.00",
          },
          {
            stage: stage(2, "E2E Applied"),
            count: 1,
            total_value: "4000.00",
            weighted_value: "1800.00",
          },
          {
            stage: stage(3, "E2E Enrolled", { is_won: true }),
            count: 0,
            total_value: "0.00",
            weighted_value: "0.00",
          },
        ],
      },
    }));
    await page.reload();
    const it = panel(page, "Applications by stage");
    await expect(it).toContainText("E2E Funnel Board", { timeout: 60_000 });
    await expect(it.locator(".recharts-yAxis .recharts-cartesian-axis-tick-value")).toHaveText([
      "E2E Inquiry",
      "E2E Applied",
    ]);
    await expect(it.getByText("$12.5K", { exact: true })).toBeVisible();
    await expect(it.getByText("$4K", { exact: true })).toBeVisible();
    const bars = it.locator(".recharts-bar-rectangle path");
    const widths = await bars.evaluateAll((paths) =>
      paths.map((p) => (p as SVGGraphicsElement).getBBox().width),
    );
    expect(widths[0]).toBeGreaterThan(widths[1]);
    await bars.first().hover();
    await expect(it.getByText("3 applications · $12,500")).toBeVisible();
    await expect(it.getByRole("link", { name: "Open board" })).toHaveAttribute(
      "href",
      `${home(org)}/applications`,
    );
  });

  test("fun-12: a funnel with no open applications says “No open applications in this funnel yet.”", async ({
    page,
  }) => {
    await editOverview(page, (o) => ({
      ...o,
      deals: {
        ...o.deals!,
        by_stage: [
          { stage: stage(1, "E2E Inquiry"), count: 0, total_value: "0.00", weighted_value: "0.00" },
        ],
      },
    }));
    await visit(page, funnelUrl());
    await expect(
      panel(page, "Applications by stage").getByText("No open applications in this funnel yet."),
    ).toBeVisible();
  });

  test("fun-13: Enrolled vs withdrawn shows the last six months, labelled in English; with none, “No enrollments or withdrawals in the last six months.”", async ({
    page,
  }) => {
    const live = (await overviewNow()).deals!.won_lost_by_month;
    await visit(page, funnelUrl());
    const it = panel(page, "Enrolled vs withdrawn");
    await expect(it).toContainText("Last 6 months");
    if (live.some((m) => m.won_count || m.lost_count))
      await expect(it.locator(".recharts-xAxis .recharts-cartesian-axis-tick-value")).toHaveText(
        live.map((m) => month(m.month)),
      );
    // Known months, then none.
    const months = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
    const known = (won: number) =>
      months.map((key, i) => ({
        month: key,
        won_count: i === 5 ? won : 0,
        won_value: "0.00",
        lost_count: 0,
        lost_value: "0.00",
      }));
    await editOverview(page, (o) => ({
      ...o,
      deals: { ...o.deals!, won_lost_by_month: known(2) },
    }));
    await page.reload();
    await expect(it.locator(".recharts-xAxis .recharts-cartesian-axis-tick-value")).toHaveText(
      ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      { timeout: 60_000 },
    );
    await expect(it.locator(".recharts-legend-item-text")).toHaveText(["Enrolled", "Withdrawn"]);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await editOverview(page, (o) => ({
      ...o,
      deals: { ...o.deals!, won_lost_by_month: known(0) },
    }));
    await page.reload();
    await expect(it.getByText("No enrollments or withdrawals in the last six months.")).toBeVisible(
      { timeout: 60_000 },
    );
  });

  test("fun-14: Up next lists the six soonest open activities in the platform’s order, with View all; with none, “Nothing scheduled. Your team is all caught up.”", async ({
    page,
  }) => {
    const { results } = await crm.call<Paginated<Activity>>(
      "GET",
      "/activities/?is_done=false&ordering=schedule_from&page_size=6",
    );
    await visit(page, funnelUrl());
    const it = panel(page, "Up next");
    await expect(it.getByRole("listitem")).toHaveCount(results.length);
    for (const [i, activity] of results.entries())
      await expect(it.getByRole("listitem").nth(i)).toContainText(activity.title);
    await expect(it.getByRole("link", { name: "View all" })).toHaveAttribute(
      "href",
      `${home(org)}/activities`,
    );
    await emptyList(page, "activities", "6");
    await page.reload();
    await expect(
      panel(page, "Up next").getByText("Nothing scheduled. Your team is all caught up."),
    ).toBeVisible({ timeout: 60_000 });
  });

  test("fun-15: New prospects lists the five newest with their stage, then program · entry term, else email; with none, “No prospects yet.”", async ({
    page,
  }) => {
    const { results } = await crm.call<Paginated<Person>>(
      "GET",
      "/persons/?active=true&ordering=-created_at&page_size=5",
    );
    await visit(page, funnelUrl());
    const it = panel(page, "New prospects");
    await expect(it.getByRole("listitem")).toHaveCount(results.length);
    for (const [i, person] of results.entries())
      await expect(it.getByRole("listitem").nth(i)).toContainText(person.name);
    const program = it.getByRole("listitem").filter({ hasText: seeded.program.name });
    await expect(program).toContainText("B.S. Nursing · Fall 2027");
    await expect(program).toContainText("Inquiry");
    await expect(it.getByRole("listitem").filter({ hasText: seeded.email.name })).toContainText(
      seeded.email.primary_email!,
    );
    await expect(it.getByRole("link", { name: "View all" })).toHaveAttribute(
      "href",
      `${home(org)}/prospects`,
    );
    await emptyList(page, "persons", "5");
    await page.reload();
    await expect(panel(page, "New prospects").getByText("No prospects yet.")).toBeVisible({
      timeout: 60_000,
    });
  });

  test("fun-16: Recent applications lists the five newest, “<prospect> · added X ago”, est. net tuition and status; with none, “No applications yet.”", async ({
    page,
  }) => {
    const { results } = await crm.call<Paginated<Deal>>(
      "GET",
      "/deals/?ordering=-created_at&page_size=5",
    );
    await visit(page, funnelUrl());
    const it = panel(page, "Recent applications");
    await expect(it.getByRole("listitem")).toHaveCount(results.length);
    for (const [i, deal] of results.entries())
      await expect(it.getByRole("listitem").nth(i)).toContainText(deal.title);
    const ours = it.getByRole("listitem").filter({ hasText: seeded.application.title });
    await expect(ours).toContainText(`${seeded.program.name} · added`);
    await expect(ours).toContainText("$18,000");
    await expect(ours).toContainText("Open");
    await emptyList(page, "deals", "5");
    await page.reload();
    await expect(panel(page, "Recent applications").getByText("No applications yet.")).toBeVisible({
      timeout: 60_000,
    });
  });
});

test.describe("Journey 9: Funnel — failures, the sample and the phone", () => {
  test.describe("a failed read", () => {
    test.use({ allowedConsoleErrors: [/status of 500/] });

    test("fun-17: totals or a list that fail show the platform’s message and Try again where they stood, never a zero or an empty panel", async ({
      page,
    }) => {
      // The visit's first overview is the scope check; the totals' read is the next.
      let overviews = 0;
      await page.route(OVERVIEW, (route) =>
        ++overviews > 1
          ? route.fulfill({ status: 500, json: { detail: "E2E: the totals are down." } })
          : route.continue(),
      );
      await page.route(/\/api\/crm\/activities\/\?.*page_size=6/, (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: the activities are down." } }),
      );
      await visit(page, funnelUrl());
      await expect(
        main(page).getByRole("heading", { name: "Recruit couldn’t load the numbers" }),
      ).toBeVisible();
      await expect(main(page).getByText("E2E: the totals are down.")).toBeVisible();
      await expect(tile(page, "Open applications")).toHaveCount(0);
      const upNext = panel(page, "Up next");
      await expect(
        upNext.getByRole("heading", { name: "Recruit couldn’t load this list" }),
      ).toBeVisible();
      await expect(upNext.getByText("E2E: the activities are down.")).toBeVisible();
      await expect(upNext.getByText("Nothing scheduled")).toHaveCount(0);
      // The panels that answered still show.
      await expect(panel(page, "New prospects").getByRole("listitem").first()).toBeVisible();
      // Try again, once the platform answers.
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await main(page).getByRole("button", { name: "Try again" }).first().click();
      await expect(tile(page, "Open applications")).toBeVisible({ timeout: 60_000 });
      await upNext.getByRole("button", { name: "Try again" }).click();
      await expect(upNext.getByText("E2E: the activities are down.")).toHaveCount(0, {
        timeout: 60_000,
      });
      await expect(upNext.getByRole("listitem").first()).toBeVisible();
    });
  });

  test("fun-18: on the community platform every number is the sample’s, and nothing reaches the platform’s CRM", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    const sent: string[] = [];
    visitor.on("request", (r) => {
      if (r.url().includes("/api/crm/")) sent.push(r.url());
    });
    await visit(visitor, `${APP_HOST}${home(MAIN)}/dashboard`);
    // The sample: the seed's twelve prospects, ten of their applications open, and spec 003's five
    // enrolled students (lib/recruit/sample/data.ts).
    await expect(figure(visitor, "Open applications")).toHaveText("10", { timeout: 60_000 });
    await expect(line(visitor, "Inquiries this month")).toHaveText("17 prospects on record");
    await expect(panel(visitor, "Applications by stage")).toContainText("Admissions Fall 2027");
    await expect(panel(visitor, "New prospects").getByRole("listitem")).toHaveCount(5);
    expect(sent).toEqual([]);
  });

  test("fun-19: the tiles take one column on a phone, then two, three and six as the screen widens, and the panels stack", async ({
    page,
  }) => {
    const tiles = main(page)
      .locator("dl")
      .filter({ has: page.locator("dt").getByText(new RegExp(`^(${TILES.join("|")})$`)) });
    const columns = async () =>
      new Set(
        await tiles.evaluateAll((all) =>
          all.map((t) => Math.round(t.getBoundingClientRect().left)),
        ),
      ).size;
    for (const [width, expected] of [
      [390, 1],
      [700, 2],
      [1100, 3],
      [1600, 6],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, funnelUrl());
      await expect(tiles).toHaveCount(TILES.length);
      await expect.poll(columns).toBe(expected);
    }
    // On a phone the panels stack on one line.
    await page.setViewportSize({ width: 390, height: 844 });
    await visit(page, funnelUrl());
    const lefts = [];
    for (const title of [
      "Applications by stage",
      "Enrolled vs withdrawn",
      "Up next",
      "New prospects",
      "Recent applications",
    ])
      lefts.push(Math.round((await panel(page, title).boundingBox())!.x));
    expect(new Set(lefts).size).toBe(1);
  });
});
