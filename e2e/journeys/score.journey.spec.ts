/**
 * Journey 29 — Scoreboard (US19): the eight tiles and “Where students are talking” for an admin in
 * Admin mode, each read against what the platform records, and the community platform's sample.
 * Stage moves and event sign-ups are made through the platform, `E2E`-named and swept after the
 * run; what a throwaway platform can't hold (a model's latency, Recruit's chats, a year of history,
 * found students, a failed read) is stood in for at the network boundary.
 */
import type { Page, Route } from "@playwright/test";
import { test, expect } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import { seeSettings } from "../fixtures/agents";
import { APP_HOST, MAIN, home, landOnHome, stamp, visit } from "../fixtures/session";
import { STAGE_CHANGED } from "../../lib/crm/activities";
import type { Deal, Paginated, Pipeline, PipelineStage } from "../../lib/crm/types";
import { CHANNELS, PLATFORMS } from "../../lib/recruit/found";
import { SAMPLE_LATENCY_MS, sampleChats } from "../../lib/recruit/sample/chats";
import { lastDays, windows } from "../../lib/recruit/scoreboard";

const LLM = /\/api\/analytics\/llm-usage\/\?/;
const TALKS = /\/api\/analytics\/messages\/\?/;
// Matched against a request's address and a console error's bare source alike.
const ACTIVITIES = /\/api\/crm\/activities\//;
const PERSONS = /\/api\/crm\/persons\/\?/;
const OVERVIEW = /\/api\/crm\/overview\/(\?|$)/;
const TILES = [
  "Median model response time",
  "Conversations",
  "Outside office hours",
  "Applications completed",
  "Visits and events booked",
  "Aid forms finished",
  "Deposits",
  "Withdrawn after a deposit",
];
const MOVES = ["Applications completed", "Deposits", "Withdrawn after a deposit"];
const NONE = { count: 0, next_page: null, previous_page: null, results: [] };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const main = (page: Page) => page.locator("#main-content");
const tile = (page: Page, label: string) =>
  main(page)
    .locator("dl > div")
    .filter({ has: page.getByRole("term").filter({ hasText: new RegExp(`^${esc(label)}$`) }) });
const value = (page: Page, label: string) => tile(page, label).getByRole("definition").first();
const note = (page: Page, label: string) => tile(page, label).getByRole("definition").nth(1);
const row = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name, exact: true });
const adminSwitch = (page: Page) => page.getByRole("switch", { name: "Admin mode" });
const at = (org: string, path = "") => `${APP_HOST}${home(org)}${path}`;
const homeOf = (org: string) => new RegExp(`${esc(home(org))}/?(\\?|#|$)`);
const asked = (route: Route) => new URL(route.request().url()).searchParams;

async function setAdminMode(page: Page, on: boolean) {
  await expect(adminSwitch(page)).toBeVisible({ timeout: 30_000 });
  if ((await adminSwitch(page).isChecked()) !== on) await adminSwitch(page).click();
  await expect(adminSwitch(page)).toHaveAttribute("aria-checked", String(on));
}

/** The overview's funnel answered as `stages`: the moves tiles read stage codes from it. */
async function funnelIs(page: Page, stages: PipelineStage[]) {
  await page.route(OVERVIEW, async (route) => {
    const response = await route.fetch();
    const json = (await response.json()) as { deals?: Record<string, unknown> };
    const by_stage = stages.map((stage) => ({
      stage,
      count: 0,
      total_value: "0.00",
      weighted_value: "0.00",
    }));
    await route.fulfill({ response, json: { ...json, deals: { ...json.deals, by_stage } } });
  });
}

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Score ${what} ${run}-${++serial}`;
// Recruit as the page reads it: the scoreboard asks with its id alone, and those reads are stood in.
const AGENT = `e2e-recruit-${run}`;

let crm: Crm;
let org: string;

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
  crm = await crmOf(page, org);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.describe("Journey 29: Scoreboard — the tiles", () => {
  test("score-01: for an admin in Admin mode the Scoreboard shows eight tiles and “Where students are talking”", async ({
    page,
  }) => {
    await visit(page, at(org, "/scoreboard"));
    await expect(main(page).getByRole("term")).toHaveText(TILES);
    await expect(
      main(page).getByRole("heading", { level: 2, name: "Where students are talking" }),
    ).toBeVisible();
  });

  test("score-02: Recruit’s calls in the last 30 days give “Median model response time” in seconds, with “Last 30 days · Per call to the model; one answer takes several. · N last year”", async ({
    page,
  }) => {
    await seeSettings(page, (recruit) => {
      recruit.studentAgentId = AGENT;
    });
    const [now, ago] = windows(new Date());
    const reads: URLSearchParams[] = [];
    // The platform's median latency of the model calls in each window, in milliseconds.
    await page.route(LLM, (route) => {
      const read = asked(route);
      reads.push(read);
      const p50 = read.get("start_date") === now.start_date ? 2340 : 1870;
      return route.fulfill({ json: { data: [{ p50_latency: p50 }] } });
    });
    await page.route(TALKS, (route) => route.fulfill({ json: { ...NONE, summary: {} } }));
    await visit(page, at(org, "/scoreboard"));
    const reply = "Median model response time";
    await expect(value(page, reply)).toHaveText("2.3 s");
    await expect(note(page, reply)).toHaveText(
      "Last 30 days · Per call to the model; one answer takes several. · 1.9 s last year",
    );
    expect(reads.map((r) => [r.get("start_date"), r.get("end_date")]).sort()).toEqual(
      [now, ago].map((w) => [w.start_date, w.end_date]).sort(),
    );
    for (const read of reads)
      expect(Object.fromEntries(read)).toMatchObject({
        resource: "metrics",
        platform_key: org,
        mentor_unique_id: AGENT,
        date_filter: "custom",
        measures: "latency",
        aggregation: "p50",
      });
  });

  test("score-03: “Conversations” shows Recruit’s total and “Outside office hours” counts, of the latest 100, those outside 9 to 5 on weekdays in the school’s time zone", async ({
    page,
  }) => {
    let zone = "America/New_York";
    await seeSettings(page, (recruit) => {
      recruit.studentAgentId = AGENT;
      recruit.timeZone = zone;
    });
    await page.route(LLM, (route) => route.fulfill({ json: { data: [] } }));
    // New York: Wed 10:00 in, Wed 7:30 out, Wed 16:00 in, Sat 10:00 out, Wed 20:00 out.
    // Tokyo: Thu 0:00 out, Wed 21:30 out, Thu 6:00 out, Sun 0:00 out, Thu 10:00 in.
    const started = [
      "2026-11-04T15:00:00.000Z",
      "2026-11-04T12:30:00.000Z",
      "2026-11-04T21:00:00.000Z",
      "2026-11-07T15:00:00.000Z",
      "2026-11-05T01:00:00.000Z",
    ];
    const reads: URLSearchParams[] = [];
    await page.route(TALKS, (route) => {
      reads.push(asked(route));
      return route.fulfill({
        json: {
          summary: { total_conversations: 240 },
          results: started.map((created_at, i) => ({ session_id: `e2e-${i}`, created_at })),
        },
      });
    });
    await visit(page, at(org, "/scoreboard"));
    const outside = "Outside office hours";
    await expect(value(page, "Conversations")).toHaveText("240");
    await expect(value(page, outside)).toHaveText("3");
    await expect(note(page, outside)).toHaveText(
      "Of the latest 5. Outside 9 to 5 on weekdays, by the school’s clock.",
    );
    expect(Object.fromEntries(reads[0])).toMatchObject({
      platform_key: org,
      mentor_unique_id: AGENT,
      page: "1",
      limit: "100",
    });
    zone = "Asia/Tokyo";
    await page.reload();
    await expect(value(page, outside)).toHaveText("4", { timeout: 30_000 });
  });

  test("score-04: recorded stage changes give “Applications completed”, “Deposits” and “Withdrawn after a deposit” with last year’s numbers and “From the stage changes the platform recorded.” or “Of the latest N stage changes.”", async ({
    page,
  }) => {
    // A funnel of the run's own, with the codes the tiles count by: its moves are this test's alone.
    const code = `e2e-${run}-${++serial}`;
    const funnel = await crm.call<Pipeline>("POST", "/pipelines/", {
      name: `E2E Score Funnel ${code}`,
      code,
    });
    const stages: PipelineStage[] = [];
    for (const [i, stage] of [
      { code: "inquiry", label: "Inquiry" },
      { code: "applied", label: "Applied" },
      { code: "deposited", label: "Deposited" },
      { code: "withdrawn", label: "Withdrawn", lost: true },
    ].entries())
      stages.push(
        await crm.call<PipelineStage>("POST", `/pipelines/${funnel.id}/stages/`, {
          name: `E2E ${stage.label} ${code}`,
          code: stage.code,
          sort_order: i,
          probability: 10,
          is_lost: !!stage.lost,
        }),
      );
    const [inquiry, applied, deposited] = stages;
    await funnelIs(page, stages);
    const person = await crm.prospect(name("Mover"));
    const deal = (title: string, stage: PipelineStage) =>
      crm.call<Deal>("POST", "/deals/", {
        title: name(title),
        person: person.id,
        pipeline: funnel.id,
        stage: stage.id,
      });
    // Each move writes the platform's "Stage changed" note; a deal made at a stage writes none.
    const applying = await deal("Applying", inquiry);
    await crm.call("POST", `/deals/${applying.id}/move-stage/`, { stage_id: applied.id });
    const depositing = await deal("Depositing", inquiry);
    await crm.call("POST", `/deals/${depositing.id}/move-stage/`, { stage_id: deposited.id });
    const melting = await deal("Melting", deposited);
    await crm.call("POST", `/deals/${melting.id}/lost/`, {
      lost_reason: "E2E Chose another school",
      stage_code: "withdrawn",
    });

    await visit(page, at(org, "/scoreboard"));
    await expect(value(page, "Applications completed")).toHaveText("2");
    await expect(value(page, "Deposits")).toHaveText("1");
    await expect(value(page, "Withdrawn after a deposit")).toHaveText("1");
    for (const label of MOVES)
      await expect(note(page, label)).toHaveText(
        /^0 last year · (From the stage changes the platform recorded\.|Of the latest \d+ stage changes\.)$/,
      );

    // More changes in the window than the page reads: the latest it read, and it says so.
    const [now] = windows(new Date());
    let read = 0;
    await page.route(ACTIVITIES, async (route) => {
      const q = asked(route);
      if (q.get("search") !== STAGE_CHANGED || q.get("start_date") !== now.start_date)
        return route.continue();
      const response = await route.fetch();
      const json = (await response.json()) as Paginated<unknown>;
      read = json.results.length;
      await route.fulfill({ response, json: { ...json, count: read + 1 } });
    });
    await page.reload();
    await expect(value(page, "Applications completed")).toHaveText("2", { timeout: 30_000 });
    expect(read).toBeGreaterThan(0);
    for (const label of MOVES)
      await expect(note(page, label)).toHaveText(
        `0 last year · Of the latest ${read} stage changes.`,
      );
  });

  test("score-05: event sign-ups give “Visits and events booked” for the last 30 days with last year’s", async ({
    page,
  }) => {
    // A sign-up as an event page files one: an application marked with the event.
    const person = await crm.prospect(name("Visitor"));
    const signUp = await crm.application(person.id, name("Open house sign-up"));
    await crm.call("PATCH", `/deals/${signUp.id}/metadata/`, { event: `e2e-open-house-${run}` });
    const booked = async (w: { start_date: string; end_date: string }) =>
      (
        await crm.call<Paginated<Deal>>(
          "GET",
          `/deals/?metadata__has_key=event&created_at__gte=${w.start_date}T00:00:00&created_at__lte=${w.end_date}T23:59:59.999&page_size=1`,
        )
      ).count;
    const [now, ago] = windows(new Date());
    const current = await booked(now);
    const before = await booked(ago);
    expect(current).toBeGreaterThan(0);
    await visit(page, at(org, "/scoreboard"));
    const label = "Visits and events booked";
    await expect(value(page, label)).toHaveText(String(current));
    await expect(note(page, label)).toHaveText(`Last 30 days · ${before} last year`);
  });

  test("score-06: on any platform “Aid forms finished” reads “Not recorded”", async ({
    page,
    pageAs,
  }) => {
    const label = "Aid forms finished";
    await visit(page, at(org, "/scoreboard"));
    await expect(value(page, label)).toHaveText("Not recorded");
    const visitor = await pageAs("community");
    await visit(visitor, at(MAIN, "/scoreboard"));
    await expect(value(visitor, label)).toHaveText("Not recorded");
  });

  test.describe("refusals", () => {
    test.use({ allowedConsoleErrors: [ACTIVITIES] });

    test("score-07: with no Recruit or no matching stage a tile reads “Not recorded”; a read that fails shows the platform’s message instead", async ({
      page,
    }) => {
      await seeSettings(page, (recruit) => {
        delete recruit.studentAgentId;
      });
      // A funnel with neither Applied nor Deposited.
      await funnelIs(page, [
        {
          id: -1,
          pipeline: -1,
          code: "e2e-only",
          name: `E2E Only ${run}`,
          sort_order: 0,
          created_at: "",
          updated_at: "",
        },
      ]);
      await visit(page, at(org, "/scoreboard"));
      for (const label of [
        "Median model response time",
        "Conversations",
        "Outside office hours",
        ...MOVES,
      ])
        await expect(value(page, label)).toHaveText("Not recorded");

      await page.route(ACTIVITIES, (route) =>
        asked(route).get("search") === STAGE_CHANGED
          ? route.fulfill({ status: 500, json: { detail: "E2E: no notes today." } })
          : route.continue(),
      );
      await page.reload();
      for (const label of MOVES)
        await expect(value(page, label).getByRole("alert")).toHaveText("E2E: no notes today.", {
          timeout: 30_000,
        });
    });
  });
});

test.describe("Journey 29: Scoreboard — where students are talking", () => {
  test("score-08: each channel shows Proposed and Kept, the top eight places looked, “From the latest 100.” when partial, else “No students found in the last 90 days.”", async ({
    page,
  }) => {
    const when = new Date().toISOString();
    const candidate = (platform: string, handle: string) => ({
      name: `E2E ${handle}`,
      platform,
      handle,
      said: "I plan to study nursing next fall.",
      why: "Plans to study nursing.",
    });
    let id = 0;
    const shortlist = (
      source: string,
      list: {
        proposed?: number;
        kept?: number;
        people?: object[];
        passed?: string[];
        open?: boolean;
      },
    ) => ({
      id: ++id,
      app: "recruit",
      type: "task",
      title: `E2E Shortlist ${id}`,
      is_done: !list.open,
      created_at: when,
      metadata: {
        shortlist: {
          criteria: "E2E nursing students",
          source,
          basis: "E2E: students who posted that they plan to study nursing.",
          at: when,
          people: list.people ?? [],
          ...(list.proposed !== undefined && { proposed: list.proposed }),
          ...(list.kept !== undefined && { kept: list.kept }),
        },
        ...(list.passed && { passed: list.passed }),
      },
    });
    const lists = [
      shortlist("Instagram #nursing", {
        proposed: 5,
        kept: 2,
        passed: ["instagram:e2e_a", "instagram:e2e_b", "instagram:e2e_c"],
      }),
      shortlist("r/nursing", {
        people: [candidate("reddit", "e2e_d"), candidate("reddit", "e2e_e")],
        open: true,
      }),
      // The same place, however it is written.
      shortlist("instagram #nursing", { people: [candidate("instagram", "e2e_f")], open: true }),
      // Reviewed lists whose people are counted on their channels already: places only.
      shortlist("r/StudentNurse", { proposed: 9, kept: 4 }),
      shortlist("Instagram #futurenurse", { proposed: 8 }),
      shortlist("YouTube nursing vlogs", { proposed: 7 }),
      shortlist("X #nursingschool", { proposed: 4 }),
      shortlist("r/college", { proposed: 3 }),
      shortlist("Instagram #prenursing", { proposed: 1 }),
      shortlist("E2E the ninth place", { proposed: 0 }),
    ];
    const kept = [
      ["instagram", "e2e_kept_1"],
      ["instagram", "e2e_kept_2"],
      ["x", "e2e_kept_3"],
    ].map(([platform, handle]) => ({
      id: `e2e-${handle}`,
      app: "recruit",
      name: `E2E ${handle}`,
      metadata: { found: { platform, handle, at: when } },
    }));

    let mode: "rows" | "partial" | "none" = "rows";
    const listReads: URLSearchParams[] = [];
    const keptReads: URLSearchParams[] = [];
    await page.route(ACTIVITIES, (route) => {
      const q = asked(route);
      // The scoreboard's read, not Needs you's count.
      if (q.get("metadata__has_key") !== "shortlist" || !q.has("start_date"))
        return route.continue();
      listReads.push(q);
      const results = mode === "none" ? [] : lists;
      return route.fulfill({
        json: { ...NONE, count: mode === "partial" ? 150 : results.length, results },
      });
    });
    await page.route(PERSONS, (route) => {
      const q = asked(route);
      if (q.get("metadata__has_key") !== "found" || !q.has("created_at__gte"))
        return route.continue();
      keptReads.push(q);
      const results = mode === "none" ? [] : kept;
      return route.fulfill({ json: { ...NONE, count: results.length, results } });
    });

    await visit(page, at(org, "/scoreboard"));
    const where = main(page).getByRole("region", { name: "Where students are talking" });
    const table = (head: string) =>
      where.getByRole("table").filter({ has: page.getByRole("columnheader", { name: head }) });
    const expectRows = async (head: string, rows: (string | number)[][]) => {
      await expect(table(head).getByRole("columnheader")).toHaveText([head, "Proposed", "Kept"]);
      const shown = table(head)
        .getByRole("row")
        .filter({ has: page.getByRole("cell") });
      await expect(shown).toHaveCount(rows.length);
      for (const [i, cells] of rows.entries())
        await expect(shown.nth(i).getByRole("cell")).toHaveText(cells.map(String));
    };
    const proposedKept: Record<string, [number, number]> = {
      instagram: [6, 2],
      reddit: [2, 0],
      x: [1, 1],
      youtube: [0, 0],
      web: [0, 0],
    };
    await expectRows(
      "Channel",
      PLATFORMS.map((p) => [CHANNELS[p].label, ...proposedKept[p]]),
    );
    await expectRows("Where it looked", [
      ["r/StudentNurse", 9, 4],
      ["Instagram #futurenurse", 8, 0],
      ["YouTube nursing vlogs", 7, 0],
      ["Instagram #nursing", 6, 2],
      ["X #nursingschool", 4, 0],
      ["r/college", 3, 0],
      ["r/nursing", 2, 0],
      ["Instagram #prenursing", 1, 0],
    ]);
    await expect(where.locator("p").first()).toHaveText("Last 90 days");
    const quarter = lastDays(new Date(), 90);
    expect(Object.fromEntries(listReads[0])).toMatchObject({
      start_date: quarter.start_date,
      end_date: quarter.end_date,
      ordering: "-created_at",
      page_size: "100",
    });
    expect(Object.fromEntries(keptReads[0])).toMatchObject({
      created_at__gte: `${quarter.start_date}T00:00:00`,
      page_size: "100",
    });

    mode = "partial";
    await page.reload();
    await expect(where.locator("p").first()).toHaveText("Last 90 days · From the latest 100.", {
      timeout: 30_000,
    });

    mode = "none";
    await page.reload();
    await expect(
      where.getByText("No students found in the last 90 days.", { exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(where.getByRole("table")).toHaveCount(0);
  });

  test("score-09: for a member or with Admin mode off the Scoreboard row is gone and its address opens Home; on the community platform it opens over the sample", async ({
    page,
    pageAs,
  }) => {
    await setAdminMode(page, false);
    await expect(row(page, "Tags")).toBeVisible();
    await expect(row(page, "Scoreboard")).toHaveCount(0);
    await page.goto(at(org, "/scoreboard"));
    await expect(page).toHaveURL(homeOf(org), { timeout: 30_000 });

    const member = await pageAs("member");
    const own = await landOnHome(member);
    await expect(row(member, "Tags")).toBeVisible({ timeout: 60_000 });
    await expect(row(member, "Scoreboard")).toHaveCount(0);
    await member.goto(at(own, "/scoreboard"));
    await expect(member).toHaveURL(homeOf(own), { timeout: 30_000 });

    // The community platform: the sample's numbers, and nothing asked of the platform.
    const visitor = await pageAs("community");
    const sent: string[] = [];
    visitor.on("request", (r) => {
      if (/\/api\/(analytics\/(llm-usage|messages)|crm)\//.test(r.url()))
        sent.push(r.url().split("?")[0]);
    });
    await visit(visitor, at(MAIN, "/scoreboard"));
    await expect(visitor).toHaveURL(new RegExp(`${esc(home(MAIN))}/scoreboard$`));
    await expect(row(visitor, "Scoreboard")).toHaveAttribute("aria-current", "page");
    await expect(value(visitor, "Median model response time")).toHaveText(
      `${SAMPLE_LATENCY_MS / 1000} s`,
    );
    await expect(value(visitor, "Conversations")).toHaveText(
      String(sampleChats(new Date()).length),
    );
    expect(sent).toEqual([]);
  });
});
