/**
 * Journey 11 — Home and the Chief of Staff (US9): Home's conversation with today's brief beside it,
 * the setup card, the side panel beside every other page, and New conversation. The Chief of Staff
 * is set up once through Settings when the platform has none, and kept. A platform without one, a
 * failed or slow read, a refused setup or chat are stood in for at the network boundary. Records
 * are `E2E`-named and swept after the run.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, localAt, sweep, type Crm } from "../fixtures/crm";
import { chiefOf, platformOf, withoutChief } from "../fixtures/agents";
import { APP, APP_HOST, APP_URL, MAIN, home, landOnHome, stamp, visit } from "../fixtures/session";
import { formatNumber } from "../../lib/crm/format";
import type { CrmOverview, Paginated, Person, WebForm } from "../../lib/crm/types";
import { sampleResponse } from "../../lib/finder/sample/respond";

const METADATA = /\/api\/core\/orgs\/[^/]+\/metadata\/(\?|$)/;
const OVERVIEW = /\/api\/crm\/overview\//;
const PERMISSIONS = /\/api\/core\/rbac\/permissions\/check\//;
const SETUP_CALLS =
  /\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/(mentors\/[^/]+\/settings|mentor-with-settings)\//;
const NONE = { count: 0, next_page: null, previous_page: null, results: [] };
const REACHABLE = "The platform can reach finder’s tools over https.";
const UNREACHABLE =
  "The platform can’t reach finder’s tools over https, so the Chief of Staff would get no tools.";
const WIDE = { width: 1440, height: 900 };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const main = (page: Page) => page.locator("#main-content");
const topBar = (page: Page) => page.locator("header").first();
const toggle = (page: Page) =>
  topBar(page).getByRole("button", { name: "Chief of Staff", exact: true });
const panel = (page: Page) =>
  page.getByRole("complementary", { name: "Chief of Staff", exact: true });
const brief = (page: Page) => page.getByRole("complementary", { name: "Today’s brief" });
const part = (page: Page, name: string) => brief(page).getByRole("region", { name, exact: true });
const card = (scope: Locator) => scope.getByRole("region", { name: "Meet your Chief of Staff" });
const setUp = (scope: Locator) =>
  scope.getByRole("button", { name: "Set up the Chief of Staff", exact: true });
const composer = (scope: Locator) => scope.getByLabel("Ask anything", { exact: true });
const spinner = (scope: Locator) => scope.locator('output[aria-label="Loading…"]');
const sidebar = (page: Page) => page.locator('[data-sidebar="sidebar"]').first();
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const upgrade = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: /^(Choose|Change) Your Plan$/ }) });
const homeUrl = (org: string, query = "") => `${APP_HOST}${home(org)}${query}`;
const tagsUrl = (org: string) => `${APP_HOST}${home(org)}/tags`;

/** The conversation the SDK's chat holds for this agent in this browser. */
const sessionOf = (page: Page, org: string, agent: string) =>
  page.evaluate(
    (key) =>
      (JSON.parse(localStorage.getItem("session_id") ?? "{}") as Record<string, string>)[key] ??
      null,
    `${org}:${agent}`,
  );

/** The first name Home greets the signed-in user by. */
const firstName = (page: Page) =>
  page.evaluate(() => {
    const user = JSON.parse(localStorage.getItem("userData") ?? "{}") as Record<string, string>;
    return String(user.user_fullname || user.user_display_name || user.user_nicename || "").split(
      " ",
    )[0];
  });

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

/** Whether a permissions check asks about an agent. */
const asksAboutAgent = (body: unknown) =>
  ((body as { resources?: string[] } | null)?.resources ?? []).find((r) =>
    /^\/mentors\/[^/]+\/$/.test(r),
  );

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Home ${what} ${run}-${++serial}`;

let crm: Crm;
let org: string;

test.beforeEach(async ({ page }) => {
  // The first test to need the Chief of Staff on a platform without one sets it up.
  test.slow();
  org = await landOnHome(page);
  crm = await crmOf(page, org);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

/** The platform's published pages, every page of the list. */
async function publishedPages() {
  let published = 0;
  for (let at = 1; ; at++) {
    const data = await crm.call<Paginated<WebForm>>("GET", `/web-forms/?page_size=100&page=${at}`);
    published += data.results.filter((f) => f.is_published).length;
    if (!data.next_page) return published;
  }
}

/** Answers the brief's overview with `edit` applied to the platform's own. */
async function overviewSays(page: Page, edit: (overview: CrmOverview) => CrmOverview) {
  // The first overview of a visit is the scope check; only the brief's read is changed.
  let asked = 0;
  await page.route(OVERVIEW, async (route) => {
    if (++asked === 1) return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, json: edit((await response.json()) as CrmOverview) });
  });
}

test.describe("Journey 11: Home — the conversation", () => {
  test("home-01: a member on a platform with a Chief of Staff opens Home titled “Chief of Staff”, greeted “Good to see you, <first name> — …”, and the conversation fills it", async ({
    page,
    pageAs,
  }) => {
    await chiefOf(page, crm, org);
    const member = await pageAs("member");
    await landOnHome(member);
    await expect(member.getByRole("heading", { level: 1, name: "Chief of Staff" })).toBeVisible({
      timeout: 60_000,
    });
    const first = await firstName(member);
    await expect(
      main(member).getByText(
        first
          ? `Good to see you, ${first} — ask about prospects, applications, deadlines, or hand off the follow-ups`
          : "Good to see you — ask about prospects, applications, deadlines, or hand off the follow-ups",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(composer(main(member))).toBeVisible({ timeout: 60_000 });
    await expect(card(main(member))).toHaveCount(0);
  });

  test("home-02: while the settings load, Home shows the SDK spinner alone", async ({ page }) => {
    const release = await hold(page, METADATA);
    await page.goto(homeUrl(org));
    await expect(spinner(main(page)).first()).toBeVisible({ timeout: 60_000 });
    await expect(card(main(page))).toHaveCount(0);
    await expect(composer(main(page))).toHaveCount(0);
    release();
    await expect(composer(main(page)).or(card(main(page)))).toBeVisible({ timeout: 60_000 });
  });

  test("home-03: New conversation in the header starts a fresh thread", async ({ page }) => {
    const agent = await chiefOf(page, crm, org);
    await visit(page, homeUrl(org));
    await expect(composer(main(page))).toBeVisible({ timeout: 60_000 });
    await expect.poll(() => sessionOf(page, org, agent), { timeout: 60_000 }).not.toBeNull();
    const before = await sessionOf(page, org, agent);
    await main(page).getByRole("button", { name: "New conversation", exact: true }).click();
    await expect.poll(() => sessionOf(page, org, agent), { timeout: 60_000 }).not.toBe(before);
    expect(new URL(page.url()).pathname).toBe(home(org));
  });

  test("home-04: a link naming an earlier session opens Home on that thread", async ({ page }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const earlier = await platform.session(agent);
    // The chat asks the platform for that conversation, and keeps it as this browser's.
    const resumed = page.waitForRequest(
      (r) => !r.url().startsWith(APP) && r.url().includes(earlier),
      { timeout: 60_000 },
    );
    await page.goto(homeUrl(org, `?session=${encodeURIComponent(earlier)}`));
    await resumed;
    await expect(composer(main(page))).toBeVisible({ timeout: 60_000 });
    expect(await sessionOf(page, org, agent)).toBe(earlier);
  });

  test("home-05: Funnel opens the Funnel dashboard", async ({ page }) => {
    await visit(page, homeUrl(org));
    await main(page).getByRole("link", { name: "Funnel", exact: true }).click();
    await page.waitForURL((url) => url.pathname === `${home(org)}/dashboard`, { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Funnel" })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("home-22: on Home the top bar's Chief of Staff button and the side panel are absent", async ({
    page,
  }) => {
    // The panel was left open on another page.
    await page.addInitScript(() => localStorage.setItem("finder.assistant.open", "1"));
    await visit(page, homeUrl(org));
    await expect(toggle(page)).toHaveCount(0);
    await expect(panel(page)).toHaveCount(0);
  });

  test("home-26: the message box stays disabled until the agent's permissions load", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    await page.route(PERMISSIONS, async (route) => {
      if (asksAboutAgent(route.request().postDataJSON())) await gate;
      await route.continue().catch(() => {});
    });
    const asked = page.waitForRequest(
      (r) => PERMISSIONS.test(r.url()) && !!asksAboutAgent(r.postDataJSON()),
      { timeout: 60_000 },
    );
    await page.goto(homeUrl(org));
    await asked;
    await expect(spinner(main(page)).first()).toBeVisible();
    await expect(composer(main(page)).and(page.locator(":enabled"))).toHaveCount(0);
    release();
    await expect(composer(main(page))).toBeEnabled({ timeout: 60_000 });
  });

  test("home-25: a member the platform doesn't let chat with the Chief of Staff reads “You can’t use the Chief of Staff on this platform” and is never signed out for it", async ({
    page,
    pageAs,
  }) => {
    await chiefOf(page, crm, org);
    const member = await pageAs("member");
    // The platform answers for the agent without the chat grant.
    await member.route(PERMISSIONS, async (route) => {
      const agent = asksAboutAgent(route.request().postDataJSON());
      if (!agent) return route.continue();
      const response = await route.fetch();
      const json = {
        ...((await response.json()) as Record<string, unknown>),
        [agent]: { read: true },
      };
      await route.fulfill({ response, json });
    });
    await landOnHome(member);
    const refused = main(member).getByRole("heading", {
      name: "You can’t use the Chief of Staff on this platform",
    });
    await expect(refused).toBeVisible({ timeout: 60_000 });
    await expect(
      main(member).getByText(
        "The platform doesn’t let your account chat with it. Ask a platform admin for access.",
      ),
    ).toBeVisible();
    await expect(composer(main(member))).toHaveCount(0);
    await member.reload();
    await expect(refused).toBeVisible({ timeout: 60_000 });
    expect(new URL(member.url()).origin).toBe(APP);
    expect(await member.evaluate(() => !!localStorage.getItem("dm_token"))).toBe(true);
  });
});

test.describe("Journey 11: Home — today's brief", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(WIDE);
  });

  test("home-06: on a wide screen Today hides or shows the brief, and the choice is remembered in this browser", async ({
    page,
  }) => {
    await visit(page, homeUrl(org));
    const today = main(page).getByRole("button", { name: "Today", exact: true });
    await expect(brief(page)).toBeVisible();
    await expect(today).toHaveAttribute("aria-pressed", "true");
    await today.click();
    await expect(brief(page)).toBeHidden();
    await expect(today).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => localStorage.getItem("finder.home.brief"))).toBe("0");
    await page.reload();
    await expect(today).toHaveAttribute("aria-pressed", "false", { timeout: 60_000 });
    await expect(brief(page)).toBeHidden();
    await today.click();
    await expect(brief(page)).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("finder.home.brief"))).toBe("1");
  });

  test("home-07: the brief shows Open applications, Due today with “N overdue”, Prospects and Live landing pages, each linking to its list", async ({
    page,
  }) => {
    await crm.page(name("Live"));
    const live = await publishedPages();
    await overviewSays(page, (o) => ({
      ...o,
      persons: { count: 1234 },
      deals: o.deals && { ...o.deals, open_count: 56 },
      activities: { open_count: 12, due_today: 7, overdue: 3 },
    }));
    await visit(page, homeUrl(org));
    const today = part(page, "Today");
    for (const [label, value, path] of [
      ["Open applications", "56", "/applications"],
      ["Due today", "7", "/activities"],
      ["Prospects", formatNumber(1234), "/prospects"],
      ["Live landing pages", formatNumber(live), "/landing-pages"],
    ]) {
      const tile = today.getByRole("link", { name: new RegExp(`^${label}`) });
      await expect(tile).toContainText(value, { timeout: 30_000 });
      await expect(tile).toHaveAttribute("href", `${home(org)}${path}`);
    }
    await expect(today.getByRole("link", { name: /^Due today/ })).toContainText("3 overdue");
  });

  test("home-08: for the default funnel the brief shows each open stage's bar and count, with Full dashboard", async ({
    page,
  }) => {
    const stage = (stageName: string, count: number, won = false) => ({
      stage: { id: count, name: stageName, is_won: won, is_lost: false },
      count,
      total_value: "0",
      weighted_value: "0",
    });
    const funnel = `E2E Funnel ${run}`;
    await overviewSays(page, (o) => ({
      ...o,
      deals:
        o.deals &&
        ({
          ...o.deals,
          pipeline: { ...o.deals.pipeline, name: funnel } as NonNullable<
            CrmOverview["deals"]
          >["pipeline"],
          by_stage: [
            stage("E2E Inquiry", 4),
            stage("E2E Applied", 2),
            stage("E2E Enrolled", 9, true),
          ],
        } as NonNullable<CrmOverview["deals"]>),
    }));
    await visit(page, homeUrl(org));
    const bars = part(page, funnel);
    await expect(bars.getByRole("listitem")).toHaveText(
      [/^E2E Inquiry\s*4$/, /^E2E Applied\s*2$/],
      {
        timeout: 30_000,
      },
    );
    await expect(bars.getByRole("link", { name: "Full dashboard" })).toHaveAttribute(
      "href",
      `${home(org)}/dashboard`,
    );
  });

  test("home-09: “Up next” lists four activities with All activities, and “New prospects” the four newest with Add", async ({
    page,
  }) => {
    const people: Person[] = [];
    for (let i = 0; i < 5; i++) people.push(await crm.prospect(name(`New ${i}`)));
    for (let i = 0; i < 5; i++)
      await crm.activity({
        title: name(`Next ${i}`),
        person: people[0].id,
        schedule_from: localAt(i + 1, 9),
      });
    await visit(page, homeUrl(org));
    const next = part(page, "Up next");
    await expect(next.getByRole("listitem")).toHaveCount(4, { timeout: 30_000 });
    await expect(next.getByRole("link", { name: "All activities" })).toHaveAttribute(
      "href",
      `${home(org)}/activities`,
    );
    const fresh = part(page, "New prospects");
    await expect(fresh.getByRole("listitem")).toHaveText(
      people
        .slice(1)
        .reverse()
        .map((p) => new RegExp(`^${esc(p.name)}`)),
    );
    await expect(fresh.getByRole("link", { name: "Add" })).toHaveAttribute(
      "href",
      `${home(org)}/prospects?new=1`,
    );
  });

  test("home-10: with no prospects the brief reads “No prospects yet — publish a landing page or add one.”", async ({
    page,
  }) => {
    await page.route(/\/api\/crm\/persons\/\?/, (route) => route.fulfill({ json: NONE }));
    await visit(page, homeUrl(org));
    await expect(
      part(page, "New prospects").getByText(
        "No prospects yet — publish a landing page or add one.",
      ),
    ).toBeVisible({ timeout: 30_000 });
  });

  test.describe("a failed read", () => {
    test.use({ allowedConsoleErrors: [/\/api\/crm\/(overview|activities|persons)\//] });

    test("home-11: a part of the brief whose read fails shows the platform's message, never zeros", async ({
      page,
    }) => {
      // The scope check goes through; the brief's own reads fail, each with its words.
      let overviews = 0;
      await page.route(OVERVIEW, (route) =>
        ++overviews === 1
          ? route.continue()
          : route.fulfill({ status: 500, json: { detail: "E2E: the overview is resting." } }),
      );
      await page.route(/\/api\/crm\/activities\/\?/, (route) =>
        new URL(route.request().url()).searchParams.has("metadata__has_key")
          ? route.continue()
          : route.fulfill({ status: 500, json: { detail: "E2E: no activities today." } }),
      );
      await page.route(/\/api\/crm\/persons\/\?/, (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: no prospects today." } }),
      );
      await page.goto(homeUrl(org));
      await expect(part(page, "Today").getByRole("alert")).toHaveText(
        "E2E: the overview is resting.",
        { timeout: 60_000 },
      );
      await expect(part(page, "Today").getByRole("link")).toHaveCount(0);
      await expect(part(page, "Up next").getByRole("alert")).toHaveText(
        "E2E: no activities today.",
      );
      await expect(part(page, "New prospects").getByRole("alert")).toHaveText(
        "E2E: no prospects today.",
      );
    });
  });
});

test.describe("Journey 11: Home — the setup card", () => {
  test("home-12: with no Chief of Staff, a member who is not an admin reads “A platform admin has not set up the Chief of Staff yet. Ask them to open Settings → Chief of Staff.”", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await withoutChief(member);
    await landOnHome(member);
    const meet = card(main(member));
    await expect(meet).toContainText(
      "A platform admin has not set up the Chief of Staff yet. Ask them to open Settings → Chief of Staff.",
      { timeout: 60_000 },
    );
    await expect(setUp(meet)).toHaveCount(0);
  });

  test("home-13: with no Chief of Staff, an admin's card says whether the platform reaches the tool endpoint over https, with “Institution name (how the agent refers to you)”, Set up the Chief of Staff and Settings", async ({
    page,
  }) => {
    await withoutChief(page);
    const reachable =
      APP_URL.startsWith("https://") &&
      (await page.request.get(`${APP_URL}/api/mcp/${encodeURIComponent(org)}`)).status() === 405;
    await visit(page, homeUrl(org));
    const meet = card(main(page));
    await expect(meet.getByText(reachable ? REACHABLE : UNREACHABLE, { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(meet.getByLabel("Institution name (how the agent refers to you)")).toBeEditable();
    await expect(setUp(meet)).toBeEnabled();
    await expect(meet.getByRole("link", { name: "Settings", exact: true })).toHaveAttribute(
      "href",
      `${home(org)}/settings?tab=agent`,
    );
  });

  test("home-14: Set up the Chief of Staff, when it succeeds, says “Chief of Staff is ready”, logs each step, and the conversation replaces the card", async ({
    page,
  }) => {
    await withoutChief(page);
    await visit(page, homeUrl(org));
    const meet = card(main(page));
    await expect(setUp(meet)).toBeEnabled({ timeout: 30_000 });
    // The log's lines as they come: the card leaves once setup is done.
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { e2eSetupLog: string[] }).e2eSetupLog = seen;
      new MutationObserver(() => {
        for (const line of document.querySelectorAll('ol[aria-label="Setup log"] > li')) {
          const text = line.textContent ?? "";
          if (!seen.includes(text)) seen.push(text);
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    // Setup reads the platform's own settings, so an agent already there is reused, not doubled.
    await page.unrouteAll({ behavior: "wait" });
    await setUp(meet).click();
    await expect(toast(page, "Chief of Staff is ready")).toBeVisible({ timeout: 180_000 });
    await expect(composer(main(page))).toBeVisible({ timeout: 60_000 });
    await expect(card(main(page))).toHaveCount(0);
    const log = await page.evaluate(
      () => (window as unknown as { e2eSetupLog: string[] }).e2eSetupLog,
    );
    expect(log[0]).toMatch(/^(Agent \S+ is there: using it\.|Made the agent \S+\.)$/);
    expect(log).toContain("Gave it finder’s prompt and settings.");
    expect(log).toContain(
      APP_URL.startsWith("https://")
        ? "Wired the tools to the agent."
        : "No tools: the platform can’t reach finder’s tools over https.",
    );
    expect(log.at(-1)).toBe("Saved the setup for every member.");
  });

  test.describe("setup refused", () => {
    test.use({ allowedConsoleErrors: [/\/api\/ai-mentor\//] });

    test("home-15: a failed setup shows the platform's message, else “Setup failed”, with the step that failed", async ({
      page,
    }) => {
      // Nothing is made: the first write of the run is refused.
      await withoutChief(page);
      await page.route(SETUP_CALLS, (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: the agents are resting." } }),
      );
      await visit(page, homeUrl(org));
      const meet = card(main(page));
      await setUp(meet).click();
      await expect(meet.getByRole("alert")).toHaveText(
        "Making the agent: E2E: the agents are resting.",
        {
          timeout: 60_000,
        },
      );
      await page.unroute(SETUP_CALLS);
      await page.route(SETUP_CALLS, (route) =>
        route.fulfill({ status: 502, contentType: "text/html", body: "<html>Bad gateway</html>" }),
      );
      await setUp(meet).click();
      await expect(meet.getByRole("alert")).toHaveText("Making the agent: Setup failed", {
        timeout: 60_000,
      });
    });
  });

  test.describe("an unreadable status", () => {
    test.use({ allowedConsoleErrors: allowConsole(METADATA, /data-layer/) });

    test("home-16: when the setup status cannot be read the error shows and Set up stays disabled", async ({
      page,
    }) => {
      await page.route(METADATA, (route) =>
        route.request().method() === "GET"
          ? route.fulfill({ status: 403, json: { detail: "E2E: no settings for you." } })
          : route.continue(),
      );
      await page.goto(homeUrl(org));
      const meet = card(main(page));
      await expect(meet.getByRole("alert")).toHaveText("You don’t have permission to do that", {
        timeout: 60_000,
      });
      await expect(setUp(meet)).toBeDisabled();
    });
  });

  test.describe("an unreachable tool endpoint", () => {
    test.use({ allowedConsoleErrors: [/\/api\/mcp\//] });

    test("home-17: when the tool endpoint can't be reached over https the card warns, in plain words, that the Chief of Staff would get no tools", async ({
      page,
    }) => {
      await withoutChief(page);
      await page.route(new RegExp(`^${esc(APP_URL)}/api/mcp/`), (route) => route.abort());
      await visit(page, homeUrl(org));
      const meet = card(main(page));
      await expect(meet.getByText(UNREACHABLE, { exact: true })).toBeVisible({ timeout: 30_000 });
      // No configuration names, no addresses.
      await expect(meet).not.toContainText(/NEXT_PUBLIC_|APP_URL|\.env\b|\bMCP\b|:\/\//);
    });
  });

  test("home-18: the community platform has no Chief of Staff: Create Your Platform opens the upgrade dialog, and the brief shows the sample's numbers", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await visitor.setViewportSize(WIDE);
    const sent: string[] = [];
    visitor.on("request", (r) => {
      if (r.url().includes("/api/crm/")) sent.push(r.url());
    });
    await visit(visitor, homeUrl(MAIN));
    const sample = sampleResponse(
      "GET",
      "/overview/",
      {},
      { now: new Date(), visitor: { id: 9101, username: "you" } },
    ) as CrmOverview;
    const today = part(visitor, "Today");
    await expect(today.getByRole("link", { name: /^Prospects/ })).toContainText(
      formatNumber(sample.persons?.count ?? 0),
      { timeout: 30_000 },
    );
    await expect(today.getByRole("link", { name: /^Open applications/ })).toContainText(
      formatNumber(sample.deals?.open_count ?? 0),
    );
    await card(main(visitor)).getByRole("button", { name: "Create Your Platform" }).click();
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    expect(sent).toEqual([]);
  });
});

test.describe("Journey 11: Home — the side panel", () => {
  test("home-19: away from Home, Chief of Staff in the top bar opens the panel beside the page and hides it again, open or closed remembered", async ({
    page,
  }) => {
    await visit(page, tagsUrl(org));
    await expect(panel(page)).toHaveCount(0);
    await toggle(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
    const aside = (await panel(page).boundingBox())!;
    const body = (await main(page).boundingBox())!;
    expect(aside.x).toBeGreaterThanOrEqual(body.x + body.width - 1);
    await page.reload();
    await expect(panel(page)).toBeVisible({ timeout: 60_000 });
    await toggle(page).click();
    await expect(panel(page)).toHaveCount(0);
    await page.reload();
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "false", { timeout: 60_000 });
    await expect(panel(page)).toHaveCount(0);
  });

  test("home-20: the panel's New conversation starts a fresh thread without leaving the page", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    await visit(page, tagsUrl(org));
    await toggle(page).click();
    await expect(composer(panel(page))).toBeVisible({ timeout: 60_000 });
    await expect.poll(() => sessionOf(page, org, agent), { timeout: 60_000 }).not.toBeNull();
    const before = await sessionOf(page, org, agent);
    await panel(page).getByRole("button", { name: "New conversation", exact: true }).click();
    await expect.poll(() => sessionOf(page, org, agent), { timeout: 60_000 }).not.toBe(before);
    expect(new URL(page.url()).pathname).toBe(`${home(org)}/tags`);
    await expect(composer(panel(page))).toBeVisible();
  });

  test("home-21: Close closes the panel; on a phone the panel covers the page from the right", async ({
    page,
    pageAs,
  }) => {
    await visit(page, tagsUrl(org));
    await toggle(page).click();
    await panel(page).getByRole("button", { name: "Close", exact: true }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");

    const phone = await pageAs("admin", {
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await visit(phone, tagsUrl(org));
    await toggle(phone).click();
    await expect(panel(phone)).toBeVisible();
    const box = (await panel(phone).boundingBox())!;
    expect(box.x).toBeLessThanOrEqual(1);
    expect(box.x + box.width).toBeGreaterThanOrEqual(389);
    expect(box.y).toBeLessThanOrEqual(1);
    expect(box.height).toBeGreaterThanOrEqual(843);
    await panel(phone).getByRole("button", { name: "Close", exact: true }).click();
    await expect(panel(phone)).toHaveCount(0);
  });

  test("home-23: with no Chief of Staff, or on the community platform, the panel shows the short setup card", async ({
    page,
    pageAs,
  }) => {
    await withoutChief(page);
    await visit(page, tagsUrl(org));
    await toggle(page).click();
    await expect(setUp(card(panel(page)))).toBeVisible({ timeout: 30_000 });
    await expect(composer(panel(page))).toHaveCount(0);

    const visitor = await pageAs("community");
    await visit(visitor, tagsUrl(MAIN));
    await toggle(visitor).click();
    await expect(
      card(panel(visitor)).getByRole("button", { name: "Create Your Platform" }),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("home-24: New conversation in the sidebar opens Home on a fresh thread, and starts one at once when Home is already open; on the community platform it opens the upgrade dialog", async ({
    page,
    pageAs,
  }) => {
    const agent = await chiefOf(page, crm, org);
    await visit(page, tagsUrl(org));
    const before = await sessionOf(page, org, agent);
    await sidebar(page).getByRole("button", { name: "New conversation", exact: true }).click();
    await page.waitForURL((url) => url.pathname === home(org), { timeout: 30_000 });
    await expect(composer(main(page))).toBeVisible({ timeout: 60_000 });
    await expect.poll(() => sessionOf(page, org, agent), { timeout: 60_000 }).not.toBe(before);
    // The address loses its marker once the thread is fresh.
    const settled = (url: URL) => url.pathname === home(org) && !url.searchParams.has("new");
    await page.waitForURL(settled, { timeout: 60_000 });

    // Pressed again on Home itself: the thread changes with nothing typed or sent.
    const second = await sessionOf(page, org, agent);
    await sidebar(page).getByRole("button", { name: "New conversation", exact: true }).click();
    await expect.poll(() => sessionOf(page, org, agent), { timeout: 30_000 }).not.toBe(second);
    await page.waitForURL(settled, { timeout: 30_000 });

    const visitor = await pageAs("community");
    await visit(visitor, tagsUrl(MAIN));
    await sidebar(visitor).getByRole("button", { name: "New conversation", exact: true }).click();
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    expect(new URL(visitor.url()).pathname).toBe(`${home(MAIN)}/tags`);
  });
});
