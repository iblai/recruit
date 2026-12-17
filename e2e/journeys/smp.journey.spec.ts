/**
 * Journey 34 — Community sample (US25): the community-only account on `main`, in Admin mode over
 * recruit's sample, answered in the browser (lib/recruit/sample/). Nothing may reach main's own
 * records: every CRM call, any read of recruit's settings there and any write naming `main` is
 * stopped at the network boundary and kept, and a test that sent one fails. What each page should
 * show is the sample itself, built here for the same visitor and day as the page builds it.
 */
import type { Locator, Page, Request } from "@playwright/test";
import { test, expect } from "../fixtures/test";
import type { Account } from "../fixtures/sign-in";
import { APP_HOST, MAIN, MEMBERSHIPS, home, visit } from "../fixtures/session";
import { formatDate, formatNumber } from "../../lib/crm/format";
import type {
  Activity,
  CrmOverview,
  CrmSearch,
  Deal,
  Organization,
  Paginated,
  Person,
  Tag,
  WebForm,
} from "../../lib/crm/types";
import { DEMO_INSTITUTION } from "../../lib/recruit/demo-data";
import { needsYouQueries } from "../../lib/recruit/needs-you-query";
import { SAMPLE_LATENCY_MS, sampleChats } from "../../lib/recruit/sample/chats";
import type { SampleVisitor } from "../../lib/recruit/sample/data";
import { sampleResponse } from "../../lib/recruit/sample/respond";

const NOTICE =
  "This is recruit’s sample on the community platform: the records are made up, and nothing you do here is saved.";
const ADMIN_ROWS = ["Conversations", "Scoreboard", "Recruit", "Settings"];
// What main's real settings would say, were they read.
const REAL = "E2E Main's real settings";
const PROSPECTS = { page: 1, page_size: 50, active: true };

const enc = encodeURIComponent;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const url = (path = "") => `${APP_HOST}${home(MAIN)}${path}`;
const main = (page: Page) => page.locator("#main-content");
const topBar = (page: Page) => page.locator("header").first();
const sidebar = (page: Page) => page.locator('[data-sidebar="sidebar"]').first();
const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });
const title = (page: Page) => page.getByRole("heading", { level: 1 }).first();
const notice = (page: Page) => page.getByRole("status").filter({ hasText: NOTICE });
const upgrade = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: /^(Choose|Change) Your Plan$/ }) });
const toasts = (page: Page) => page.locator("[data-sonner-toast]");
const card = (scope: Locator) => scope.getByRole("region", { name: "Meet your Chief of Staff" });
const composer = (scope: Locator) => scope.getByLabel("Ask anything", { exact: true });
const panel = (page: Page) =>
  page.getByRole("complementary", { name: "Chief of Staff", exact: true });
const rows = (page: Page) => main(page).locator("tbody tr");
const names = (page: Page) => rows(page).locator("td:first-child .font-medium");
const palette = (page: Page) => page.getByRole("dialog", { name: "Search", exact: true });
const group = (page: Page, name: string) => palette(page).getByRole("group", { name });
const tile = (page: Page, label: string) =>
  main(page)
    .locator("dl")
    .filter({ has: page.locator("dt").getByText(label, { exact: true }) })
    .locator("dd")
    .first();
const section = (page: Page, name: string) =>
  main(page)
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name, exact: true }) });

let reached: string[] = [];

/** A request that would reach main's own records: any CRM call, recruit's settings there, any write naming it. */
function reachesMain(request: Request): boolean {
  const { pathname, searchParams } = new URL(request.url());
  if (pathname.includes("/api/crm/")) return true;
  if (pathname.includes(`/api/core/orgs/${enc(MAIN)}/metadata/`)) return true;
  const names =
    pathname.includes(`/orgs/${enc(MAIN)}/`) ||
    pathname.includes(`/platforms/${enc(MAIN)}/`) ||
    searchParams.get("platform_key") === MAIN;
  return names && request.method() !== "GET";
}

/** The community-only account's page; whatever would reach main's records is stopped and kept. */
async function communityPage(pageAs: (account: Account) => Promise<Page>) {
  const visitor = await pageAs("community");
  reached = [];
  await visitor.context().route(
    (address) => address.pathname.includes("/api/"),
    (route) => {
      const request = route.request();
      if (!reachesMain(request)) return route.fallback();
      reached.push(`${request.method()} ${request.url().split("?")[0]}`);
      return route.abort();
    },
  );
  return visitor;
}

test.afterEach(() => {
  expect(reached, "requests that would have reached main's own records").toEqual([]);
});

/** Whom the page builds the sample for (lib/recruit/sample/mode.ts), and how rows name them. */
function whoIs(page: Page): Promise<{ visitor: SampleVisitor; me: string }> {
  return page.evaluate(() => {
    const user = JSON.parse(localStorage.getItem("userData") ?? "{}") as Record<string, unknown>;
    const text = (v: unknown) => String(v ?? "").trim();
    const username = String(user.user_nicename ?? "");
    const shown = String(user.user_fullname || user.user_display_name || username);
    return {
      visitor: {
        id: typeof user.user_id === "number" ? user.user_id : 9101,
        username: username || "you",
        name: [user.user_fullname, user.user_display_name].map(text).find(Boolean),
      },
      me: `${shown || username} (me)`,
    };
  });
}

/** The sample's answer to a read, for this visitor today. */
const sampleOf = <T>(visitor: SampleVisitor, path: string, params: Record<string, unknown> = {}) =>
  sampleResponse("GET", path, params, { now: new Date(), visitor }) as T;

/** The platforms list with `edit` applied to main's entry, as the SDK stores it. */
async function mainSays(page: Page, edit: (metadata: Record<string, unknown>) => void) {
  await page.context().route(MEMBERSHIPS, async (route) => {
    const response = await route.fetch();
    const held = (await response.json()) as { key: string; metadata?: Record<string, unknown> }[];
    for (const entry of held) if (entry.key === MAIN) edit((entry.metadata ??= {}));
    await route.fulfill({ response, json: held });
  });
}

test.describe("Journey 34: the community sample", () => {
  test("smp-01: anyone on `/platform/main` reads, under the top bar, that the data is a sample, with Create Your Platform", async ({
    pageAs,
  }) => {
    const visitor = await communityPage(pageAs);
    await visit(visitor, url());
    await expect(notice(visitor)).toBeVisible();
    await expect(
      notice(visitor).getByRole("button", { name: "Create Your Platform", exact: true }),
    ).toBeVisible();
    const bar = (await topBar(visitor).boundingBox())!;
    expect((await notice(visitor).boundingBox())!.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
  });

  test("smp-02: Create Your Platform opens the upgrade dialog", async ({ pageAs }) => {
    const visitor = await communityPage(pageAs);
    await visit(visitor, url("/tags"));
    await notice(visitor)
      .getByRole("button", { name: "Create Your Platform", exact: true })
      .click();
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
  });

  test("smp-03: Prospects, Schools, Applications, Activities, Tags and Pages list the sample's records, searched, filtered, ordered and paged in the browser as the platform would", async ({
    pageAs,
  }) => {
    test.slow();
    const visitor = await communityPage(pageAs);
    await visit(visitor, url("/prospects"));
    const { visitor: who } = await whoIs(visitor);
    const people = (params: Record<string, unknown> = {}) =>
      sampleOf<Paginated<Person>>(who, "/persons/", { ...PROSPECTS, ...params });
    // Newest first, the platform's default order, one page of 50.
    const all = people();
    await expect(names(visitor)).toHaveText(
      all.results.map((p) => p.name),
      { timeout: 30_000 },
    );
    await expect(title(visitor)).toContainText(formatNumber(all.count));
    const n = formatNumber(all.count);
    await expect(
      main(visitor).getByText(`1–${n} of ${n} prospects`, { exact: true }),
    ).toBeVisible();
    // The platform's search, then a filter.
    const search = main(visitor).getByRole("searchbox", { name: "Search prospects" });
    await search.fill("Chen");
    await expect(names(visitor)).toHaveText(people({ search: "Chen" }).results.map((p) => p.name));
    await search.fill("");
    await expect(names(visitor)).toHaveCount(all.results.length);
    await main(visitor).getByRole("combobox", { name: "Stage" }).click();
    await visitor.getByRole("option", { name: "Applicant", exact: true }).click();
    await expect(names(visitor)).toHaveText(
      people({ lifecycle_stage: "opportunity" }).results.map((p) => p.name),
    );

    // The other lists, each with a record of the sample's.
    const first = <T>(path: string, params: Record<string, unknown> = {}) =>
      sampleOf<Paginated<T>>(who, path, { page_size: 100, ...params });
    const schools = first<Organization>("/organizations/");
    const tags = first<Tag>("/tags/");
    const pages = first<WebForm>("/web-forms/");
    const lists: [string, string, number | null][] = [
      ["/schools", schools.results[0].name, schools.count],
      ["/applications", first<Deal>("/deals/", { status: "open" }).results[0].title, null],
      // Activities opens on the visitor's own.
      [
        "/activities",
        first<Activity>("/activities/", { is_done: false, owner: who.id }).results[0].title,
        null,
      ],
      ["/tags", tags.results[0].name, tags.count],
      ["/landing-pages", pages.results[0].name, pages.count],
    ];
    for (const [path, record, count] of lists) {
      await visit(visitor, url(path));
      await expect(main(visitor).getByText(record, { exact: true }).first(), path).toBeVisible({
        timeout: 30_000,
      });
      if (count !== null) await expect(title(visitor), path).toContainText(formatNumber(count));
    }
  });

  test("smp-04: a sample record opens its page", async ({ pageAs }) => {
    const visitor = await communityPage(pageAs);
    await visit(visitor, url("/prospects"));
    const { visitor: who } = await whoIs(visitor);
    const person = sampleOf<Paginated<Person>>(who, "/persons/", PROSPECTS).results[0];
    await rows(visitor).filter({ hasText: person.name }).click();
    await expect(visitor).toHaveURL(new RegExp(`/prospects/${person.id}$`), { timeout: 30_000 });
    await expect(visitor.getByRole("heading", { level: 1, name: person.name })).toBeVisible({
      timeout: 60_000,
    });
    const school = sampleOf<Paginated<Organization>>(who, "/organizations/").results[0];
    await visit(visitor, url(`/schools/${school.id}`));
    await expect(visitor.getByRole("heading", { level: 1, name: school.name })).toBeVisible();
  });

  test("smp-05: a record the sample does not have is not found, as the platform would answer", async ({
    pageAs,
  }) => {
    const visitor = await communityPage(pageAs);
    for (const [path, says] of [
      ["/prospects/7ec00001-0000-4000-8000-000000000999", "This prospect no longer exists"],
      ["/schools/7ec00002-0000-4000-8000-000000000999", "This school no longer exists"],
      ["/applications/999999", "Application not found"],
    ]) {
      await visit(visitor, url(path));
      await expect(title(visitor), path).toHaveText(says);
    }
  });

  test("smp-06: Funnel's tiles and charts come from the sample", async ({ pageAs }) => {
    const visitor = await communityPage(pageAs);
    await visit(visitor, url("/dashboard"));
    const { visitor: who } = await whoIs(visitor);
    const overview = sampleOf<CrmOverview>(who, "/overview/");
    await expect(tile(visitor, "Open applications")).toHaveText(
      formatNumber(overview.deals?.open_count ?? 0),
      { timeout: 60_000 },
    );
    await expect(section(visitor, "Applications by stage")).toContainText(
      overview.deals?.pipeline?.name ?? "",
    );
  });

  test("smp-07: ⌘K's matches come from the sample", async ({ pageAs }) => {
    const visitor = await communityPage(pageAs);
    await visit(visitor, url("/tags"));
    const { visitor: who } = await whoIs(visitor);
    const found = sampleOf<CrmSearch>(who, "/search/", { q: "Ada", limit: 6 });
    await visitor.keyboard.press("ControlOrMeta+k");
    await palette(visitor).getByPlaceholder("Search prospects, schools, applications…").fill("Ada");
    await expect(group(visitor, "Prospects").getByRole("option")).toHaveCount(
      found.persons?.length ?? 0,
      { timeout: 30_000 },
    );
    for (const person of found.persons ?? [])
      await expect(group(visitor, "Prospects")).toContainText(person.name);
    for (const deal of found.deals ?? [])
      await expect(group(visitor, "Applications")).toContainText(deal.title);
  });

  test("smp-08: saving anything reaches nothing and opens the upgrade dialog, with no error toast", async ({
    pageAs,
  }) => {
    const visitor = await communityPage(pageAs);
    await visit(visitor, url("/prospects"));
    const { visitor: who } = await whoIs(visitor);
    const all = sampleOf<Paginated<Person>>(who, "/persons/", PROSPECTS);
    // A new prospect.
    await main(visitor).getByRole("button", { name: "New prospect", exact: true }).click();
    const dialog = visitor.getByRole("dialog", { name: "New prospect" });
    await dialog.getByLabel("Name", { exact: true }).fill("E2E Sample prospect");
    await dialog.getByRole("button", { name: "Create prospect", exact: true }).click();
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    await expect(toasts(visitor)).toHaveCount(0);
    await visitor.keyboard.press("Escape");
    await visitor.reload();
    await expect(names(visitor)).toHaveCount(all.results.length, { timeout: 60_000 });
    // A record renamed.
    const person = all.results[0];
    await visit(visitor, url(`/prospects/${person.id}`));
    await visitor.getByRole("heading", { level: 1 }).getByRole("button").click();
    await visitor.getByRole("textbox", { name: "Name", exact: true }).fill("E2E Sample rename");
    await visitor.keyboard.press("Enter");
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    await expect(toasts(visitor)).toHaveCount(0);
    await visitor.reload();
    await expect(visitor.getByRole("heading", { level: 1, name: person.name })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("smp-09: anyone on `main` is in Admin mode, with the admin rows and the User / Admin switch", async ({
    pageAs,
  }) => {
    const visitor = await communityPage(pageAs);
    await visit(visitor, url());
    await expect(visitor.getByRole("switch", { name: "Admin mode" })).toBeChecked();
    for (const row of ADMIN_ROWS)
      await expect(mainNav(visitor).getByRole("link", { name: row, exact: true })).toBeVisible();
  });

  test("smp-10: Settings, Conversations, Scoreboard and Recruit open over the sample, and a write opens the upgrade dialog", async ({
    pageAs,
  }) => {
    test.slow();
    const visitor = await communityPage(pageAs);
    await visit(visitor, url("/settings?tab=branding"));
    const name = main(visitor).getByLabel("Institution name", { exact: true });
    await expect(name).toHaveValue(DEMO_INSTITUTION, { timeout: 30_000 });
    await name.fill("E2E Sample school");
    await main(visitor).getByRole("button", { name: "Save branding", exact: true }).click();
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    await expect(toasts(visitor)).toHaveCount(0);

    await visit(visitor, url("/conversations"));
    const chat = sampleChats(new Date())[0];
    await expect(main(visitor).getByRole("link", { name: chat.title, exact: true })).toBeVisible();

    await visit(visitor, url("/scoreboard"));
    await expect(
      main(visitor).getByText(`${SAMPLE_LATENCY_MS / 1000} s`, { exact: true }),
    ).toBeVisible({
      timeout: 30_000,
    });

    await visit(visitor, url("/recruit"));
    const setUp = main(visitor).getByRole("region", { name: "Set up Recruit" });
    await expect(
      setUp.getByText(
        "The community platform can’t host an agent the public talks to. Start a platform of your own to set up Recruit.",
        { exact: true },
      ),
    ).toBeVisible({ timeout: 30_000 });
    await setUp.getByRole("button", { name: "Set up Recruit", exact: true }).click();
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
  });

  test("smp-11: Home and the Chief of Staff panel show “Meet your Chief of Staff” with Create Your Platform and no agent", async ({
    pageAs,
  }) => {
    const visitor = await communityPage(pageAs);
    await visit(visitor, url());
    await expect(
      card(main(visitor)).getByRole("button", { name: "Create Your Platform", exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(composer(main(visitor))).toHaveCount(0);
    await visit(visitor, url("/tags"));
    await topBar(visitor).getByRole("button", { name: "Chief of Staff", exact: true }).click();
    await expect(
      card(panel(visitor)).getByRole("button", { name: "Create Your Platform", exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(composer(panel(visitor))).toHaveCount(0);
  });

  test("smp-12: New conversation opens the upgrade dialog", async ({ pageAs }) => {
    const visitor = await communityPage(pageAs);
    await visit(visitor, url("/tags"));
    await sidebar(visitor).getByRole("button", { name: "New conversation", exact: true }).click();
    await expect(upgrade(visitor)).toBeVisible({ timeout: 30_000 });
    expect(new URL(visitor.url()).pathname).toBe(`${home(MAIN)}/tags`);
  });

  test("smp-13: back the same day, the same records show, dated from today; the visitor owns a quarter and three synthetic counselors the rest", async ({
    pageAs,
  }) => {
    const visitor = await communityPage(pageAs);
    await visit(visitor, url("/prospects"));
    const { visitor: who, me } = await whoIs(visitor);
    const people = sampleOf<Paginated<Person>>(who, "/persons/", PROSPECTS).results;
    const headers = await main(visitor).locator("thead th").allTextContents();
    const column = (name: string) =>
      rows(visitor).locator(`td:nth-child(${headers.indexOf(name) + 1})`);
    const owners = people.map((p) => (p.owner === who.id ? me : `User #${p.owner}`));
    const created = people.map((p) => formatDate(p.created_at));
    const same = async () => {
      await expect(names(visitor)).toHaveText(
        people.map((p) => p.name),
        { timeout: 30_000 },
      );
      await expect(column("Counselor")).toHaveText(owners);
      await expect(column("Created")).toHaveText(created);
    };
    await same();
    // Back again: the same records, the same dates.
    await visitor.reload();
    await same();
    expect(owners.filter((o) => o === me)).toHaveLength(people.length / 4);
    expect(new Set(owners.filter((o) => o !== me)).size).toBe(3);
  });

  test("smp-14: Needs you's count comes from the sample", async ({ pageAs }) => {
    const visitor = await communityPage(pageAs);
    await visit(visitor, url("/tags"));
    const { visitor: who } = await whoIs(visitor);
    const waiting = needsYouQueries({ adminMode: true, userId: who.id }).reduce(
      (n, query) =>
        n +
        (query
          ? sampleOf<Paginated<Activity>>(who, "/activities/", query as Record<string, unknown>)
              .count
          : 0),
      0,
    );
    await expect(
      mainNav(visitor).getByRole("link", {
        name: waiting ? `Needs you, ${formatNumber(waiting)} waiting` : "Needs you",
        exact: true,
      }),
    ).toBeVisible({ timeout: 30_000 });
    if (!waiting) {
      await visit(visitor, url("/needs-you"));
      await expect(main(visitor).getByText("Nothing needs you", { exact: true })).toBeVisible({
        timeout: 30_000,
      });
    }
  });

  test("smp-15: what reads recruit's settings (the breadcrumbs, Home, the panel, Settings) reads the sample's, never main's real ones", async ({
    pageAs,
  }) => {
    const visitor = await communityPage(pageAs);
    // Main's own settings name an agent and an institution; the sample has neither of those.
    await mainSays(visitor, (metadata) => {
      metadata.apps = { recruit: { institutionName: REAL, agentId: "e2e-real-main-agent" } };
    });
    await visit(visitor, url());
    await expect(
      card(main(visitor)).getByRole("button", { name: "Create Your Platform", exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(composer(main(visitor))).toHaveCount(0);
    await expect(visitor.getByRole("navigation", { name: "Breadcrumb" })).not.toContainText(REAL);
    await visit(visitor, url("/tags"));
    await topBar(visitor).getByRole("button", { name: "Chief of Staff", exact: true }).click();
    await expect(card(panel(visitor))).toBeVisible({ timeout: 30_000 });
    await expect(composer(panel(visitor))).toHaveCount(0);
    await visit(visitor, url("/settings?tab=branding"));
    await expect(main(visitor).getByLabel("Institution name", { exact: true })).toHaveValue(
      DEMO_INSTITUTION,
      { timeout: 30_000 },
    );
    await expect(visitor.getByText(REAL)).toHaveCount(0);
  });

  test("smp-16: on `main` no first-run redirect happens", async ({ pageAs }) => {
    const visitor = await communityPage(pageAs);
    // A form that would send a member of any other platform to onboarding.
    await mainSays(visitor, (metadata) => {
      metadata.user_onboarding_form = {
        version: 1,
        enabled: true,
        title: "E2E Welcome",
        sections: [
          {
            key: "e2e-about",
            title: "E2E About you",
            fields: [{ key: "goal", type: "text", label: "E2E What brings you here?" }],
          },
        ],
        agents: [],
        agent: null,
      };
    });
    const went: string[] = [];
    visitor.on("framenavigated", (frame) => {
      if (frame === visitor.mainFrame()) went.push(new URL(frame.url()).pathname);
    });
    for (const path of ["", "/tags"]) {
      await visit(visitor, url(path));
      await expect(visitor).toHaveURL(new RegExp(`${esc(home(MAIN))}${path}$`));
    }
    expect(went.filter((path) => path.includes("/onboarding"))).toEqual([]);
  });
});
