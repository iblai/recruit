/**
 * Journey 15 — Needs you (US11): shortlists, handoffs, drafts and unpublished pages waiting for a
 * person, as an admin in Admin mode and as a counselor; Done on a handoff; and Recruit handing a
 * visitor over through its own tool endpoint, called as the platform calls it with a key minted
 * as Recruit's setup mints one. Items are seeded through the platform with their markers,
 * `E2E`-named, and swept after the run; what a tool filed under another title is removed with its
 * prospect. A failed or slow list, an empty platform and a minute passing are stood in for.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  change,
  clearRecords,
  draftOf,
  endpointOf,
  platformOf,
  prospectOf,
} from "../fixtures/agents";
import { APP_HOST, MAIN, home, landOnHome, stamp, visit } from "../fixtures/session";
import { formatNumber } from "../../lib/crm/format";
import type { Activity, Paginated, Person, WebForm } from "../../lib/crm/types";

const NONE = { count: 0, next_page: null, previous_page: null, results: [] };
const MARKED = /\/api\/crm\/activities\/\?.*metadata__has_key=/;

const main = (page: Page) => page.locator("#main-content");
const region = (page: Page, name: string | RegExp) =>
  main(page).getByRole("region", { name, exact: typeof name === "string" });
const item = (list: Locator, text: string) => list.getByRole("listitem").filter({ hasText: text });
const spinner = (page: Page) => main(page).locator('output[aria-label="Loading…"]');
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const needsYouRow = (page: Page) =>
  page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: /^Needs you/ });
const adminSwitch = (page: Page) => page.getByRole("switch", { name: "Admin mode" });
const needsUrl = (org: string) => `${APP_HOST}${home(org)}/needs-you`;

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

/** The signed-in user's id and how recruit names them ("<name> (me)"), on a page of the app. */
const whoAmI = (page: Page) =>
  page.evaluate(() => {
    const user = JSON.parse(localStorage.getItem("userData") ?? "{}") as Record<string, unknown>;
    return {
      id: Number(user.user_id),
      me: `${String(user.user_fullname || user.user_display_name || user.user_nicename || "")} (me)`,
    };
  });

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Need ${what} ${run}-${++serial}`;
const mail = (what: string) => `e2e.need.${what}.${run}-${++serial}@example.edu`;
const KEY = `e2e-need-${run}`;
const REASON = "E2E: wants to talk about aid.";
const SUMMARY = "E2E: asked twice about aid for nursing.";

let crm: Crm;
let org: string;

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
  crm = await crmOf(page, org);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

/** A handoff as Recruit files one (lib/mcp/student-tools.ts, request_counselor). */
function handoffFor(
  person: Person,
  { owner = crm.userId, conversation }: { owner?: number | null; conversation?: string } = {},
) {
  return crm.activity({
    title: name("Talk to"),
    comment: `${REASON}\n\n${SUMMARY}\n\nHanded over by Recruit (AI).`,
    person: person.id,
    owner,
    metadata: { handoff: { reason: REASON, ...(conversation && { conversation }) } },
  });
}

/** A shortlist as shortlist_found_students files one, hung off a school of the run's own. */
async function shortlist(criteria = `E2E nursing students in Boston ${run}-${++serial}`) {
  const holder = await crm.school(name("Holder"));
  const candidate = (handle: string) => ({
    name: `E2E ${handle}`,
    platform: "instagram",
    handle: `e2e_${handle}_${run}`,
    said: "I want to study nursing in Boston next fall.",
    why: "Plans to study nursing; lives in Boston.",
  });
  await crm.activity({
    title: name("Shortlist"),
    organization: holder.id,
    metadata: {
      shortlist: {
        criteria,
        source: "Instagram #nursing",
        basis: "E2E: students who posted that they plan to study nursing.",
        at: new Date(Date.now() - 60_000).toISOString(),
        people: [candidate("maya"), candidate("leo")],
      },
    },
  });
  return criteria;
}

/** The platform's unpublished pages, every page of the list. */
async function unpublishedPages() {
  let waiting = 0;
  for (let at = 1; ; at++) {
    const data = await crm.call<Paginated<WebForm>>("GET", `/web-forms/?page_size=100&page=${at}`);
    waiting += data.results.filter((f) => !f.is_published).length;
    if (!data.next_page) return waiting;
  }
}

const open = async (kind: string) =>
  (
    await crm.call<Paginated<Activity>>(
      "GET",
      `/activities/?is_done=false&metadata__has_key=${kind}&page_size=1`,
    )
  ).count;

test.describe("Journey 15: Needs you — the lists", () => {
  test("need-01: Needs you, with its count in the sidebar, lists Students found, Handed to a person, Messages to send and Pages to approve, each with “· N”", async ({
    page,
  }) => {
    const person = await prospectOf(crm, name("Waiting"), {
      email: mail("waiting"),
      consent: true,
    });
    await handoffFor(person);
    await draftOf(crm, person, { title: name("Draft") });
    await shortlist();
    await crm.page(name("Unpublished"), { published: false });
    const [found, handed, drafts, pages] = [
      await open("shortlist"),
      await open("handoff"),
      await open("follow_up"),
      await unpublishedPages(),
    ];
    await visit(page, `${APP_HOST}${home(org)}`);
    await expect(needsYouRow(page)).toHaveAccessibleName(
      `Needs you, ${formatNumber(found + handed + drafts)} waiting`,
      { timeout: 30_000 },
    );
    await needsYouRow(page).click();
    await expect(page.getByRole("heading", { level: 1, name: "Needs you" })).toBeVisible({
      timeout: 60_000,
    });
    for (const [title, count] of [
      ["Students found", found],
      ["Handed to a person", handed],
      ["Messages to send", drafts],
      ["Pages to approve", pages],
    ] as const)
      await expect(
        main(page).getByRole("heading", { level: 2, name: `${title} · ${formatNumber(count)}` }),
      ).toBeVisible({ timeout: 30_000 });
  });

  test("need-02: while the page loads the SDK spinner shows alone", async ({ page }) => {
    const release = await hold(page, MARKED);
    await page.goto(needsUrl(org));
    await expect(spinner(page)).toBeVisible({ timeout: 60_000 });
    await expect(main(page).getByRole("heading", { level: 2 })).toHaveCount(0);
    release();
    await expect(
      main(page)
        .getByRole("heading", { level: 2, name: /^Messages to send · / })
        .or(main(page).getByRole("heading", { name: "Nothing needs you" })),
    ).toBeVisible({ timeout: 60_000 });
    await expect(spinner(page)).toHaveCount(0);
  });

  test.describe("a list that fails", () => {
    test.use({ allowedConsoleErrors: [/\/api\/crm\/(activities|web-forms)\//] });

    test("need-03: a list that fails to load shows the platform's message in its place, the others theirs", async ({
      page,
    }) => {
      await page.route(/\/api\/crm\/activities\/\?/, (route) =>
        new URL(route.request().url()).searchParams.get("metadata__has_key") === "handoff"
          ? route.fulfill({ status: 500, json: { detail: "E2E: no handoffs today." } })
          : route.continue(),
      );
      await page.goto(needsUrl(org));
      await expect(region(page, /^Handed to a person · /).getByRole("alert")).toHaveText(
        "E2E: no handoffs today.",
        { timeout: 60_000 },
      );
      await expect(region(page, /^Students found · /).getByRole("alert")).toHaveCount(0);
      await expect(region(page, /^Messages to send · /).getByRole("alert")).toHaveCount(0);
      await expect(main(page).getByRole("heading", { name: "Nothing needs you" })).toHaveCount(0);
    });

    test("need-04: a pages list that fails to load shows the platform's message in its place", async ({
      page,
    }) => {
      await page.route(/\/api\/crm\/web-forms\/\?/, (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: the pages are resting." } }),
      );
      await page.goto(needsUrl(org));
      await expect(region(page, /^Pages to approve · /).getByRole("alert")).toHaveText(
        "E2E: the pages are resting.",
        { timeout: 60_000 },
      );
      await expect(region(page, /^Messages to send · /).getByRole("alert")).toHaveCount(0);
    });
  });

  test("need-05: with nothing waiting it reads “Nothing needs you” / “Students found, handoffs from Recruit, messages waiting to be sent and pages waiting for approval show here.”", async ({
    page,
  }) => {
    await page.route(/\/api\/crm\/activities\/\?/, (route) =>
      new URL(route.request().url()).searchParams.has("metadata__has_key")
        ? route.fulfill({ json: NONE })
        : route.continue(),
    );
    await page.route(/\/api\/crm\/web-forms\/\?/, (route) => route.fulfill({ json: NONE }));
    await page.goto(needsUrl(org));
    await expect(main(page).getByRole("heading", { name: "Nothing needs you" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(
      main(page).getByText(
        "Students found, handoffs from Recruit, messages waiting to be sent and pages waiting for approval show here.",
      ),
    ).toBeVisible();
  });

  test.fixme("need-06: a counselor sees their own and unassigned items and every shortlist; an admin in Admin mode sees everyone's", async ({
    page,
    pageAs,
  }) => {
    // Waits on the platform: activities filtered by "no counselor" (spec, Waiting: Needs you's
    // "mine or unassigned"). Until then a counselor sees their own handoffs and drafts and every
    // shortlist, and the unassigned ones show to admins in Admin mode; nav-03 proves those reads.
    const member = await pageAs("member");
    await landOnHome(member);
    const { id: counselor } = await whoAmI(member);
    const person = await crm.prospect(name("Owned"));
    const mine = await handoffFor(person, { owner: counselor });
    const theirs = await handoffFor(person, { owner: crm.userId });
    const nobody = await handoffFor(person, { owner: null });
    const criteria = await shortlist();
    await visit(member, needsUrl(org));
    const handed = region(member, /^Handed to a person · /);
    await expect(item(handed, mine.title)).toBeVisible();
    await expect(item(handed, nobody.title)).toBeVisible();
    await expect(item(handed, theirs.title)).toHaveCount(0);
    await expect(item(region(member, /^Students found · /), criteria)).toBeVisible();
    await visit(page, needsUrl(org));
    for (const title of [mine.title, theirs.title, nobody.title])
      await expect(item(region(page, /^Handed to a person · /), title)).toBeVisible();
  });

  test("need-07: in Admin mode unpublished pages show with Review, which opens the editor", async ({
    page,
  }) => {
    const draft = await crm.page(name("Approve me"), { published: false });
    await visit(page, needsUrl(org));
    const row = item(region(page, /^Pages to approve · /), draft.name);
    await row.getByRole("link", { name: "Review", exact: true }).click();
    await page.waitForURL((url) => url.pathname === `${home(org)}/landing-pages/${draft.slug}`, {
      timeout: 30_000,
    });
    await expect(main(page).getByRole("tab", { name: "Content" })).toBeVisible({ timeout: 60_000 });
    // In User mode the pages are an admin's to approve.
    await visit(page, needsUrl(org));
    await setAdminMode(page, false);
    await expect(region(page, /^Pages to approve · /)).toHaveCount(0);
  });

  test("need-08: a minute on, the lists and the sidebar's count are asked again; a list pages through the platform past its first page", async ({
    page,
  }) => {
    let each = 2;
    const asked: URL[] = [];
    const at = new Date().toISOString();
    const row = (n: number) => ({
      id: 900_000 + n,
      app: "recruit",
      type: "email",
      title: `E2E Paged ${run} ${n}`,
      comment: "",
      person: null,
      owner: null,
      is_done: false,
      done_at: null,
      metadata: { follow_up: { channel: "email", kind: "reply" } },
      created_at: at,
      updated_at: at,
    });
    await page.route(/\/api\/crm\/activities\/\?/, (route) => {
      const url = new URL(route.request().url());
      const kind = url.searchParams.get("metadata__has_key");
      if (!kind) return route.continue();
      asked.push(url);
      if (kind !== "follow_up" || url.searchParams.get("page_size") === "1")
        return route.fulfill({ json: { ...NONE, count: each } });
      const number = Number(url.searchParams.get("page") ?? 1);
      return route.fulfill({
        json: {
          count: 25,
          next_page: number === 1 ? 2 : null,
          previous_page: number === 1 ? null : 1,
          results: Array.from({ length: number === 1 ? 20 : 5 }, (_, i) =>
            row((number - 1) * 20 + i + 1),
          ),
        },
      });
    });
    await page.clock.install();
    await page.goto(needsUrl(org));
    await expect(region(page, "Students found · 2")).toBeVisible({ timeout: 60_000 });
    await expect(needsYouRow(page)).toHaveAccessibleName("Needs you, 6 waiting");
    each = 3;
    await page.clock.fastForward("01:00");
    await expect(region(page, "Students found · 3")).toBeVisible({ timeout: 30_000 });
    await expect(region(page, "Handed to a person · 3")).toBeVisible();
    await expect(needsYouRow(page)).toHaveAccessibleName("Needs you, 9 waiting", {
      timeout: 30_000,
    });
    // Twenty a page, and the next page from the platform.
    const drafts = region(page, "Messages to send · 25");
    await expect(drafts.getByRole("listitem")).toHaveCount(20);
    await drafts.getByRole("button", { name: "Next page" }).click();
    await expect(drafts.getByRole("listitem")).toHaveCount(5, { timeout: 30_000 });
    expect(
      asked.some(
        (u) =>
          u.searchParams.get("metadata__has_key") === "follow_up" &&
          u.searchParams.get("page") === "2",
      ),
    ).toBe(true);
  });

  test("need-16: on the community platform Needs you answers from the sample: “Nothing needs you”", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await visit(visitor, needsUrl(MAIN));
    await expect(main(visitor).getByRole("heading", { name: "Nothing needs you" })).toBeVisible({
      timeout: 60_000,
    });
  });
});

test.describe("Journey 15: Needs you — handoffs, drafts and shortlists", () => {
  test("need-09: a handoff shows its title linked to the prospect, the reason and summary, the counselor or “No counselor yet”, Open conversation when there was a chat, and Done", async ({
    page,
  }) => {
    const person = await crm.prospect(name("Handed"));
    const conversation = `e2e-conv-${run}`;
    const theirs = await handoffFor(person, { conversation });
    const nobody = await handoffFor(person, { owner: null });
    await visit(page, needsUrl(org));
    const { me } = await whoAmI(page);
    const handed = region(page, /^Handed to a person · /);
    const row = item(handed, theirs.title);
    await expect(row.getByRole("link", { name: theirs.title })).toHaveAttribute(
      "href",
      `${home(org)}/prospects/${person.id}`,
    );
    await expect(row).toContainText(REASON);
    await expect(row).toContainText(SUMMARY);
    await expect(row).toContainText(me);
    await expect(row.getByRole("link", { name: "Open conversation" })).toHaveAttribute(
      "href",
      `${home(org)}/conversations/${conversation}`,
    );
    await expect(row.getByRole("button", { name: "Done", exact: true })).toBeVisible();
    const loose = item(handed, nobody.title);
    await expect(loose).toContainText("No counselor yet");
    await expect(loose.getByRole("link", { name: "Open conversation" })).toHaveCount(0);
  });

  test.describe("Done refused", () => {
    test.use({ allowedConsoleErrors: [/\/api\/crm\/activities\/\d+\/done\//] });

    test("need-10: Done takes a handoff off the list; a failure reads “That didn’t save”", async ({
      page,
    }) => {
      const person = await crm.prospect(name("Done"));
      const closing = await handoffFor(person);
      const failing = await handoffFor(person);
      await page.route(new RegExp(`/api/crm/activities/${failing.id}/done/`), (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: not today." } }),
      );
      await visit(page, needsUrl(org));
      const handed = region(page, /^Handed to a person · /);
      await item(handed, closing.title).getByRole("button", { name: "Done", exact: true }).click();
      await expect(item(handed, closing.title)).toHaveCount(0, { timeout: 30_000 });
      expect((await crm.call<Activity>("GET", `/activities/${closing.id}/`)).is_done).toBe(true);
      await item(handed, failing.title).getByRole("button", { name: "Done", exact: true }).click();
      await expect(toast(page, "That didn’t save")).toBeVisible();
      await expect(item(handed, failing.title)).toBeVisible();
    });
  });

  test("need-11: when Recruit hands a visitor over, “Talk to <name>” carries the reason, the summary and “Handed over by Recruit (AI)”, and goes to the program's counselor, else the prospect's, else the platform's “Handoffs go to”, else nobody", async ({
    page,
    pageAs,
  }) => {
    // Four live hand-overs, then their records cleared.
    test.slow();
    const member = await pageAs("member");
    await landOnHome(member);
    const { id: counselor } = await whoAmI(member);
    const program = `E2E Nursing ${run}`;
    const platform = await platformOf(page, org);
    // Recruit's key holds the CRM User role only (contracts/tool-endpoints.md).
    const { key } = await platform.mintKey(KEY, { ownerFallback: false });
    const recruit = endpointOf(page, org, "recruit");
    const people: string[] = [];
    const restore = await change(crm, { handoffCounselorId: null });
    const handOver = async (email: string, args: Record<string, unknown> = {}) => {
      const answer = await recruit.call(key, "request_counselor", {
        email,
        reason: REASON,
        summary: SUMMARY,
        ...args,
      });
      expect(answer.isError, answer.text).toBe(false);
      const [person] = (
        await crm.call<Paginated<Person>>(
          "GET",
          `/persons/?primary_email=${encodeURIComponent(email)}&page_size=5`,
        )
      ).results;
      people.push(person.id);
      const [handoff] = (
        await crm.call<Paginated<Activity>>(
          "GET",
          `/activities/?person=${person.id}&metadata__has_key=handoff&page_size=5`,
        )
      ).results;
      return { person, handoff };
    };
    const visitorOf = (who: string) => ({ first_name: "E2E", last_name: `Need ${who} ${run}` });
    try {
      await crm.settings({ counselors: { [program.toLowerCase()]: crm.userId } });
      const byProgram = await handOver(mail("program"), { ...visitorOf("Program"), program });
      expect(byProgram.handoff).toMatchObject({
        title: `Talk to ${byProgram.person.name}`,
        comment: `${REASON}\n\n${SUMMARY}\n\nHanded over by Recruit (AI).`,
        owner: crm.userId,
        is_done: false,
      });

      const email = mail("known");
      const known = await prospectOf(crm, name("Known"), { email, owner: counselor });
      people.push(known.id);
      expect((await handOver(email)).handoff.owner).toBe(counselor);

      await crm.settings({ handoffCounselorId: crm.userId });
      expect((await handOver(mail("default"), visitorOf("Default"))).handoff.owner).toBe(
        crm.userId,
      );

      await crm.settings({ handoffCounselorId: null });
      const nobody = await handOver(mail("nobody"), visitorOf("Nobody"));
      expect(nobody.handoff.owner ?? null).toBeNull();
      await visit(page, needsUrl(org));
      const row = item(region(page, /^Handed to a person · /), `Talk to ${nobody.person.name}`);
      await expect(row).toContainText("Handed over by Recruit (AI).");
      await expect(row).toContainText("No counselor yet");
    } finally {
      await crm.settings({ counselors: { [program.toLowerCase()]: null } });
      await restore();
      await platform.dropKey(KEY);
      await clearRecords(crm, people);
    }
  });

  test("need-12: while a handoff is open, Recruit handing the same person over again makes no second one", async ({
    page,
  }) => {
    const platform = await platformOf(page, org);
    const { key } = await platform.mintKey(KEY, { ownerFallback: false });
    const recruit = endpointOf(page, org, "recruit");
    const email = mail("twice");
    let person: Person | undefined;
    try {
      for (let i = 0; i < 2; i++) {
        const answer = await recruit.call(key, "request_counselor", {
          first_name: "E2E",
          last_name: `Need Twice ${run}`,
          email,
          reason: REASON,
          summary: SUMMARY,
        });
        expect(answer.isError, answer.text).toBe(false);
      }
      [person] = (
        await crm.call<Paginated<Person>>(
          "GET",
          `/persons/?primary_email=${encodeURIComponent(email)}&page_size=5`,
        )
      ).results;
      const handoffs = await crm.call<Paginated<Activity>>(
        "GET",
        `/activities/?person=${person.id}&metadata__has_key=handoff&is_done=false&page_size=5`,
      );
      expect(handoffs.count).toBe(1);
    } finally {
      await platform.dropKey(KEY);
      await clearRecords(crm, [person?.id]);
    }
  });

  test("need-13: a drafted message shows its title, its text and its counselor, with Review", async ({
    page,
  }) => {
    const person = await prospectOf(crm, name("Drafted"), {
      email: mail("drafted"),
      consent: true,
    });
    const draft = await draftOf(crm, person, {
      title: name("Visit day"),
      body: "E2E: come and see the labs on Saturday.",
    });
    await visit(page, needsUrl(org));
    const { me } = await whoAmI(page);
    const row = item(region(page, /^Messages to send · /), draft.title);
    await expect(row.getByRole("link", { name: draft.title })).toHaveAttribute(
      "href",
      `${home(org)}/prospects/${person.id}`,
    );
    await expect(row).toContainText("E2E: come and see the labs on Saturday.");
    await expect(row).toContainText(me);
    await expect(row.getByRole("button", { name: "Review", exact: true })).toBeVisible();
  });

  test("need-14: a shortlist shows what was asked, “<where> · N people · <when>” and Review", async ({
    page,
  }) => {
    const criteria = await shortlist();
    await visit(page, needsUrl(org));
    const row = item(region(page, /^Students found · /), criteria);
    await expect(row).toContainText(/Instagram #nursing · 2 people · \d+ (second|minute)s? ago/);
    await expect(row.getByRole("button", { name: "Review", exact: true })).toBeVisible();
  });

  test("need-15: for an admin in Admin mode with a mail connector and an email waiting, Approve and send all shows", async ({
    page,
  }) => {
    const person = await prospectOf(crm, name("Batch"), { email: mail("batch"), consent: true });
    await draftOf(crm, person, { title: name("Email") });
    const restore = await change(crm, { mailConnector: { id: 1, name: "E2E Mail" } });
    try {
      await visit(page, needsUrl(org));
      const drafts = region(page, /^Messages to send · /);
      const all = drafts.getByRole("button", { name: "Approve and send all", exact: true });
      await expect(all).toBeVisible({ timeout: 30_000 });
      // In User mode sending is not offered.
      await setAdminMode(page, false);
      await expect(all).toHaveCount(0);
    } finally {
      await restore();
    }
  });
});
