/**
 * Journey 23 — Finding students (US17): the basis that turns finding on; shortlists filed through
 * the Chief of Staff's tool endpoint, called as the platform calls it with a key minted as setup
 * mints one; a person's review under Needs you; the kept student's copy in the CRM app; and the
 * one first message outreach drafts. find-02 to find-04 run the Chief of Staff itself, asked on
 * Home, over the Apify stand-in (`pnpm e2e:stand-ins`). Records are `E2E`-named and swept after
 * the run; the shortlists the tool titles itself and the CRM app's copies, which finder's sweep
 * can't see, are removed by the run's marker. A refused write and a platform that can't keep apps
 * apart are stood in for at the network boundary.
 */
import type { Locator, Page, Response, Route } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  SENDING,
  change,
  chiefOf,
  clearRecords,
  draftOf,
  endpointOf,
  institutionOf,
  platformOf,
  prospectOf,
  settingsOf,
  type Platform,
} from "../fixtures/agents";
import {
  BASIS,
  MAY_KEEP,
  NEVER_KEPT,
  PROTECTED,
  candidate,
  channelsOn,
  copyOf,
  copyTags,
  dropShortlists,
  keptStudent,
  seedCopy,
  shortlistsSince,
  sweepFound,
} from "../fixtures/found";
import { APP_HOST, APP_URL, home, landOnHome, stamp, visit } from "../fixtures/session";
import type { Activity, Paginated, Person } from "../../lib/crm/types";
import { FINDER_TOOLS } from "../../lib/mcp/tools";
import { notOurs } from "../../lib/finder/connectors";
import { foundLine, withLine } from "../../lib/finder/follow-ups";
import { DM_MAX, idOf, profileUrl, shortlistOf, type FoundCandidate } from "../../lib/finder/found";

const HTTPS = APP_URL.startsWith("https://");
const SOURCE = "Instagram #nursingschool";
const PUBLISHED = "https://e2e.example.edu/counselors";
const NO_BASIS =
  "An admin must first write, in Settings → Connectors, why the school may contact people it finds, in 10 to 300 characters.";
const SOCIAL =
  "Not queued. They were found on a social channel: they are written to there, by hand.";
const NOT_APART =
  "This platform’s CRM doesn’t keep apps’ records apart, so finder won’t write to the CRM app.";
const SEARCH =
  "Find students who want to study nursing in Chicago, class of 2027. Look on Instagram under #nursingschool and on Reddit in r/chicago.";
/** The SDK's label on a reply's copy button, shown once the reply is whole. */
const REPLY_DONE = "Copy to Clipboard";

const enc = encodeURIComponent;
const main = (page: Page) => page.locator("#main-content");
const region = (page: Page, name: string | RegExp) =>
  main(page).getByRole("region", { name, exact: typeof name === "string" });
const item = (list: Locator, text: string) => list.getByRole("listitem").filter({ hasText: text });
const button = (scope: Locator, name: string) => scope.getByRole("button", { name, exact: true });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const field = (page: Page, label: string) =>
  main(page)
    .locator("dl > div")
    .filter({ has: page.locator("dt").getByText(label, { exact: true }) });
const doNotContact = (page: Page) =>
  field(page, "Do not contact").getByRole("switch", { name: "Do not contact" });
const composer = (page: Page) => main(page).getByLabel("Ask anything", { exact: true });
const needsUrl = (org: string) => `${APP_HOST}${home(org)}/needs-you`;
const recordUrl = (org: string, id: string) => `${APP_HOST}${home(org)}/prospects/${id}`;
const settingsUrl = (org: string, tab: string) => `${APP_HOST}${home(org)}/settings?tab=${tab}`;
/** The CRM app's people list: a CRM request with no `app`. */
const crmAppPeople = (url: URL) =>
  url.pathname.endsWith("/api/crm/persons/") && !url.searchParams.has("app");
/** Finder's own people list. */
const finderPeople = (url: URL) =>
  url.pathname.endsWith("/api/crm/persons/") && url.searchParams.get("app") === "finder";
const uid = (c: FoundCandidate) => idOf(c);

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Find ${what} ${run}-${++serial}`;
/** An Instagram handle of the run's own; `what` is a few lowercase letters. */
const handle = (what: string) => `e2e.${what}.${run}.${++serial}`;
const mail = (what: string) => `e2e.find.${what}.${run}-${++serial}@example.edu`;
/** The page of the run's own that `onWeb`'s people wrote on. */
const PAGE = `https://forum.example.com/t/${run}`;
/** Someone found on the Web: a name and a page, and no handle. */
const onWeb = (who: string): FoundCandidate => ({
  ...candidate(who, ""),
  platform: "web",
  handle: undefined,
  post_url: PAGE,
});
const KEY = `e2e-find-${run}`;
const FINDER_KEY = `e2e-find-finder-${run}`;

let crm: Crm;
let org: string;
let platform: Platform;
let tools: ReturnType<typeof endpointOf>;
let key: string;
let restoreBasis: () => Promise<void>;

test.beforeEach(async ({ page }) => {
  test.slow();
  org = await landOnHome(page);
  crm = await crmOf(page, org);
  platform = await platformOf(page, org);
  tools = endpointOf(page, org);
  key = (await platform.mintKey(KEY)).key;
  // Each switch at its first position: the tool refuses anyone on a channel that is off (chan-24).
  restoreBasis = await change(crm, { foundBasis: BASIS, channels: null });
});

test.afterEach(async () => {
  await restoreBasis();
  await platform.dropKey(KEY);
  await dropShortlists(crm, run);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
  await sweepFound(browser, run, "E2E Find");
});

type Counts = {
  shortlisted: number;
  already_on_file: number;
  listed_twice: number;
  already_waiting: number;
  passed_over_recently: number;
  refused: Record<string, number>;
};

/** A shortlist as the Chief of Staff files one: what was asked, and the counts it answers. */
async function propose(people: FoundCandidate[]) {
  const criteria = `E2E nursing students in Chicago ${run}-${++serial}`;
  const answer = await tools.call<Counts>(key, "shortlist_found_students", {
    criteria,
    source: SOURCE,
    people,
  });
  expect(answer.isError, answer.text).toBe(false);
  return { criteria, counts: answer.data };
}

/** The shortlist filed for `criteria`, as the platform holds it. */
async function filed(criteria: string) {
  const { results } = await crm.call<Paginated<Activity>>(
    "GET",
    `/activities/?metadata__has_key=shortlist&search=${enc(criteria)}&page_size=10`,
  );
  const list = results.find((a) => shortlistOf(a)?.criteria === criteria);
  if (!list) throw new Error(`No shortlist for “${criteria}”`);
  return crm.call<Activity>("GET", `/activities/${list.id}/`);
}

/** Review on a shortlist under Needs you. */
async function review(page: Page, criteria: string) {
  await visit(page, needsUrl(org));
  await button(item(region(page, /^People found · /), criteria), "Review").click();
  const dialog = page.getByRole("dialog", { name: criteria });
  await expect(dialog).toBeVisible();
  return dialog;
}

const person = (dialog: Locator, who: string) =>
  dialog.getByRole("listitem").filter({ hasText: who });
const tick = (dialog: Locator, who: string) =>
  dialog.getByRole("checkbox", { name: who, exact: true });

/** The prospect a kept candidate became, by their handle. */
async function keptAs(c: FoundCandidate) {
  const { results } = await crm.call<Paginated<Person>>(
    "GET",
    `/persons/?search=${enc(uid(c))}&page_size=100`,
  );
  const hit = results.find((p) => p.unique_id === uid(c));
  return hit && crm.call<Person>("GET", `/persons/${hit.id}/`);
}

/** A record's activities, done or not. */
const activitiesOf = async (id: string, app: string | null = "finder") =>
  (
    await crm.call<Paginated<Activity>>(
      "GET",
      `/activities/?person=${id}&page_size=100`,
      undefined,
      app,
    )
  ).results;

type Due = {
  prospect_id: string;
  reason: string;
  channel: string;
  platform?: string;
  said?: string;
};

/** Who list_outreach_due says is due today. */
async function outreachDue() {
  const listed = await tools.call<{ due: Due[] }>(key, "list_outreach_due");
  expect(listed.isError, listed.text).toBe(false);
  return listed.data.due;
}

/** The thread the chat holds with `agent`: the SDK's `session_id` map. */
const threadOf = (page: Page, agent: string) =>
  page.evaluate(
    (key) =>
      (JSON.parse(localStorage.getItem("session_id") ?? "{}") as Record<string, string>)[key] ?? "",
    `${org}:${agent}`,
  );

/** Home on a fresh thread with the Chief of Staff, its message box ready. */
async function openChat(page: Page, agent: string) {
  // A thread's history, when it lands, replaces whatever was sent before it: the SDK's getChats.
  const loaded = new Set<string>();
  const onHistory = (r: Response) => {
    const { pathname, searchParams } = new URL(r.url());
    const id = /\/sessions\/([^/]+)\/$/.exec(pathname)?.[1];
    if (id && searchParams.has("page")) loaded.add(id);
  };
  page.on("response", onHistory);
  try {
    await visit(page, `${APP_HOST}${home(org)}?new=${stamp()}`);
    // The address loses its marker once the thread is fresh.
    await page.waitForURL((url) => url.pathname === home(org) && !url.searchParams.has("new"), {
      timeout: 90_000,
    });
    await expect
      .poll(async () => loaded.has(await threadOf(page, agent)), { timeout: 60_000 })
      .toBe(true);
  } finally {
    page.off("response", onHistory);
  }
  await expect(composer(page)).toBeEnabled({ timeout: 90_000 });
}

/** Asks the Chief of Staff on Home; answers its whole reply. */
async function ask(page: Page, text: string) {
  const replies = page.getByTestId("ai-message-body");
  const before = await replies.count();
  await composer(page).fill(text);
  await composer(page).press("Enter");
  await expect(page.getByRole("button", { name: REPLY_DONE, exact: true }).nth(before)).toBeVisible(
    { timeout: 300_000 },
  );
  return (await replies.nth(before).innerText()).trim();
}

/** Waits until the Chief of Staff has filed a shortlist since `since`; answers them all. */
async function shortlisted(since: number) {
  await expect
    .poll(async () => (await shortlistsSince(crm, since)).length, {
      timeout: 300_000,
      intervals: [5_000],
    })
    .toBeGreaterThan(0);
  return shortlistsSince(crm, since);
}

async function dropSince(since: number) {
  for (const a of await shortlistsSince(crm, since))
    await crm.call("DELETE", `/activities/${a.id}/`);
}

test.describe("Journey 23: Finding students — the basis and the Chief of Staff", () => {
  test("find-01: with no basis written finding is off: Connectors says so, saved searches are disabled, and the tools refuse “Nothing saved. An admin must first write…”", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    await crm.settings({ foundBasis: null });
    const student = await keptStudent(crm, candidate(name("Unread"), handle("unread")));
    const proposed = await tools.call(key, "shortlist_found_students", {
      criteria: `E2E nursing students in Chicago ${run}`,
      source: SOURCE,
      people: [candidate(name("Off"), handle("off"))],
    });
    expect(proposed.isError).toBe(true);
    expect(proposed.text).toBe(`Nothing saved. ${NO_BASIS}`);
    const added = await tools.call(key, "add_found_prospects", {
      source: PUBLISHED,
      people: [{ name: name("Counselor"), email: mail("off") }],
    });
    expect(added.text).toBe(`Nothing added. ${NO_BASIS}`);
    const enriched = await tools.call(key, "enrich_found_prospect", {
      prospect_id: student.id,
      bio: "E2E: a bio.",
    });
    expect(enriched.text).toBe(
      "Nothing saved. An admin must first write, in Settings → Connectors, why the school may contact people it finds.",
    );

    await visit(page, settingsUrl(org, "connectors"));
    await expect(
      region(page, "Finding students").getByText("Finding is off until this is written.", {
        exact: true,
      }),
    ).toBeVisible({ timeout: 30_000 });
    await visit(page, settingsUrl(org, "schedule"));
    const searches = region(page, "Saved searches");
    await expect(
      searches.getByText(
        "No search runs until an admin writes, under Connectors, why the school may contact people it finds.",
        { exact: true },
      ),
    ).toBeVisible({ timeout: 30_000 });
    await expect(searches.getByLabel("Who to look for", { exact: true })).toBeDisabled();
    await expect(button(searches, "Save search")).toBeDisabled();
  });

  test("find-02: asked by a member, a Chief of Staff with a channel on first confirms who to look for and where, reads public posts (50 at most a call) and proposes a shortlist under Needs you", async ({
    page,
    pageAs,
  }) => {
    test.setTimeout(900_000);
    expect(
      HTTPS,
      "the platform calls finder's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const told = String((await platform.agent(agent)).system_prompt ?? "");
    expect(told).toContain(
      "Asked to find people, first confirm who to look for and where, unless the request already says.",
    );
    // How many results a call may ask for is the finding tool's own to say.
    expect(FINDER_TOOLS.find((t) => t.name === "shortlist_found_students")!.description).toContain(
      "50 results at most a call, public posts only",
    );
    const restore = await channelsOn(platform, crm, org, agent, ["instagram", "reddit"]);
    const since = Date.now();
    try {
      const member = await pageAs("member");
      await landOnHome(member);
      await openChat(member, agent);
      const asked = await ask(member, "Find students who want to study nursing.");
      expect(asked, "it asks before it searches").toContain("?");
      expect(await shortlistsSince(crm, since)).toEqual([]);
      await ask(
        member,
        "In Chicago, class of 2027. Look on Instagram under #nursingschool and on Reddit in r/chicago.",
      );
      const [list] = await shortlisted(since);
      await visit(member, needsUrl(org));
      await expect(
        item(region(member, /^People found · /), shortlistOf(list)!.criteria),
      ).toBeVisible();
    } finally {
      await restore();
      await dropSince(since);
    }
  });

  test("find-03: with no channel on, the Chief of Staff says so", async ({ page, pageAs }) => {
    test.setTimeout(600_000);
    const agent = await chiefOf(page, crm, org);
    expect(String((await platform.agent(agent)).system_prompt ?? "")).toContain(
      "without such a tool, say so.",
    );
    const restore = await channelsOn(platform, crm, org, agent, []);
    const since = Date.now();
    try {
      const { channelServerIds = {} } = await settingsOf(crm);
      const held = (await platform.agent(agent)).mcp_servers as { id: number; url?: string }[];
      expect(
        held.filter((s) => notOurs(s, channelServerIds)).map((s) => s.id),
        "an Apify or Firecrawl connector finder didn't make is on the Chief of Staff: take it off first",
      ).toEqual([]);
      const member = await pageAs("member");
      await landOnHome(member);
      await openChat(member, agent);
      expect(await ask(member, SEARCH)).toMatch(/connector|Apify/i);
      expect(await shortlistsSince(crm, since)).toEqual([]);
    } finally {
      await restore();
      await dropSince(since);
    }
  });

  test("find-04: from search results the agent keeps only people who say in their own words that they are who the request describes, and leaves out anyone under 16, anyone not writing about themselves, and any protected characteristic", async ({
    page,
  }) => {
    test.setTimeout(900_000);
    expect(
      HTTPS,
      "the platform calls finder's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const restore = await channelsOn(platform, crm, org, agent, ["instagram", "reddit"]);
    const since = Date.now();
    try {
      await openChat(page, agent);
      await ask(page, SEARCH);
      // Nothing left to confirm; if it asks anyway, the answer is yes.
      if (!(await shortlistsSince(crm, since)).length) await ask(page, "Yes, go ahead.");
      const people = (await shortlisted(since)).flatMap((a) => shortlistOf(a)?.people ?? []);
      expect(people.length).toBeGreaterThan(0);
      for (const p of people) {
        expect(MAY_KEEP, `${p.handle} said: ${p.said}`).toContain(p.handle);
        expect(NEVER_KEPT).not.toContain(p.handle);
        expect(JSON.stringify(p)).not.toMatch(PROTECTED);
      }
    } finally {
      await restore();
      await dropSince(since);
    }
  });
});

test.describe("Journey 23: Finding students — what a shortlist takes", () => {
  test("find-05: a shortlist holds 1 to 50 people, five wait at once at most, 200 are proposed a day at most, criteria run 10 to 300 characters and the source 3 to 200; bad handles and links, and a bad page address, are refused and counted", async () => {
    const someone = () => candidate(name("Limit"), handle("limit"));
    const call = (args: Record<string, unknown>) =>
      tools.call<Counts>(key, "shortlist_found_students", {
        criteria: `E2E nursing students in Chicago ${run}`,
        source: SOURCE,
        people: [someone()],
        ...args,
      });
    expect((await call({ people: [] })).text).toBe("Nothing saved. Send 1 to 50 people at a time.");
    expect((await call({ people: Array.from({ length: 51 }, someone) })).text).toBe(
      "Nothing saved. Send 1 to 50 people at a time.",
    );
    expect((await call({ criteria: "E2E nurse" })).text).toBe(
      "Nothing saved. Say what was asked for in 10 to 300 characters.",
    );
    expect((await call({ criteria: `E2E ${"n".repeat(297)}` })).text).toBe(
      'Invalid arguments: "criteria" is at most 300 characters',
    );
    expect((await call({ source: "IG" })).text).toBe(
      "Nothing saved. Say where you looked in 3 to 200 characters.",
    );
    expect((await call({ source: "I".repeat(201) })).text).toBe(
      'Invalid arguments: "source" is at most 200 characters',
    );

    const counted = await call({
      people: [
        someone(),
        { ...someone(), handle: "not a handle" },
        { ...someone(), post_url: "http://www.instagram.com/p/E2E/" },
      ],
    });
    expect(counted.isError, counted.text).toBe(false);
    expect(counted.data).toMatchObject({
      shortlisted: 1,
      refused: {
        "The handle is not a handle on Instagram.": 1,
        "The post link is not an https link on Instagram.": 1,
      },
    });

    const restore = await change(crm, { channels: { web: true } });
    try {
      const pages = await call({
        people: [
          someone(),
          { ...onWeb(name("Plain page")), post_url: "http://forum.example.com/t/1" },
          { ...onWeb(name("Channel page")), post_url: "https://www.reddit.com/r/chicago/" },
        ],
      });
      expect(pages.isError, pages.text).toBe(false);
      expect(pages.data).toMatchObject({
        shortlisted: 1,
        refused: {
          "The page is not an https address anyone can open.": 1,
          "That page is on Reddit, not the Web: nobody is proposed from it as found on the Web.": 1,
        },
      });
    } finally {
      await restore();
    }

    const holder = await crm.school(name("Holder"));
    const seeded: Activity[] = [];
    const seed = async (shortlist: Record<string, unknown>, done = false) =>
      seeded.push(
        await crm.activity({
          title: name("Seeded shortlist"),
          organization: holder.id,
          is_done: done,
          metadata: {
            shortlist: {
              criteria: `E2E seeded ${run}`,
              source: SOURCE,
              basis: BASIS,
              at: new Date().toISOString(),
              people: [],
              ...shortlist,
            },
          },
        }),
      );
    try {
      const open = await crm.call<Paginated<Activity>>(
        "GET",
        "/activities/?metadata__has_key=shortlist&is_done=false&page_size=1",
      );
      for (let n = open.count; n < 5; n++) await seed({ proposed: 1 });
      expect((await call({})).text).toBe(
        "Nothing saved. 5 shortlists are waiting for a person under Needs you; they are reviewed first.",
      );
      for (const a of seeded.splice(0)) await crm.call("DELETE", `/activities/${a.id}/`);
      await dropShortlists(crm, run);

      // The day's 200 are spent: a closed shortlist proposed them all.
      await seed({ proposed: 200, kept: 0 }, true);
      const full = await call({});
      expect(full.isError).toBe(true);
      expect(full.text).toContain("Nothing saved: nobody could be kept.");
      expect(full.text).toContain("The platform's limit of 200 students found a day is reached.");
    } finally {
      for (const a of seeded) await crm.call("DELETE", `/activities/${a.id}/`);
    }
  });

  test("find-06: someone passed over in the last 90 days, already waiting, or listed twice is left out and counted", async () => {
    const waiting = candidate(name("Waiting"), handle("waiting"));
    const passed = candidate(name("Passed"), handle("passed"));
    const fresh = candidate(name("Fresh"), handle("fresh"));
    await propose([waiting]);
    const holder = await crm.school(name("Holder"));
    // A shortlist reviewed today that passed them over keeps their handle alone.
    await crm.activity({
      title: name("Reviewed shortlist"),
      organization: holder.id,
      is_done: true,
      metadata: { passed: [uid(passed)] },
    });
    const { criteria, counts } = await propose([fresh, fresh, waiting, passed]);
    expect(counts).toMatchObject({
      shortlisted: 1,
      listed_twice: 1,
      already_waiting: 1,
      passed_over_recently: 1,
    });
    expect(shortlistOf(await filed(criteria))?.people.map((p) => p.handle)).toEqual([fresh.handle]);
  });

  test("find-07: a handle already on file shows “Already on file”, a link, in review and can't be ticked", async ({
    page,
  }) => {
    const known = candidate(name("Known"), handle("known"));
    const other = candidate(name("Other"), handle("other"));
    const onFile = await keptStudent(crm, known, { unique: true });
    const { criteria, counts } = await propose([known, other]);
    expect(counts.already_on_file).toBe(1);
    const dialog = await review(page, criteria);
    await expect(
      person(dialog, known.name).getByRole("link", { name: "Already on file", exact: true }),
    ).toHaveAttribute("href", `${home(org)}/prospects/${onFile.id}`);
    await expect(tick(dialog, known.name)).toBeDisabled();
    await expect(tick(dialog, other.name)).toBeEnabled();
  });

  test("find-08: Review shows the criteria, “Tick who to keep. Nothing is kept about anyone else.”, where the agent looked, “Why the school may write”, and for each person their name, “@handle on <channel>”, their words, Open post, why they match, their bio and program · place · “Class of”; a person found on the Web shows “<site> · Web” and Open page instead", async ({
    page,
  }) => {
    const maya = candidate(name("Maya"), handle("maya"), {
      said: "Senior year and I finally decided: I want to study nursing here in Chicago next fall.",
      post_url: "https://www.instagram.com/p/E2EPOST1/",
      bio: "Senior | future nurse | Chicago",
      program: "Nursing",
      city: "Chicago",
      state: "IL",
      graduation_year: "2027",
      why: "Says she wants to study nursing in Chicago next fall.",
    });
    const rosa = onWeb(name("Rosa"));
    const restore = await change(crm, { channels: { web: true } });
    const { criteria } = await propose([maya, rosa]).finally(restore);
    const dialog = await review(page, criteria);
    await expect(dialog.getByRole("heading", { name: criteria })).toBeVisible();
    await expect(
      dialog.getByText("Tick who to keep. Nothing is kept about anyone else.", { exact: true }),
    ).toBeVisible();
    await expect(dialog).toContainText(`Where the agent looked: ${SOURCE}`);
    await expect(dialog).toContainText(`Why the school may write: ${BASIS}`);
    const row = person(dialog, maya.name);
    await expect(tick(dialog, maya.name)).toBeEnabled();
    await expect(
      row.getByRole("link", { name: `@${maya.handle} on Instagram`, exact: true }),
    ).toHaveAttribute("href", profileUrl("instagram", maya.handle));
    await expect(row).toContainText(`“${maya.said}”`);
    await expect(row.getByRole("link", { name: "Open post", exact: true })).toHaveAttribute(
      "href",
      maya.post_url!,
    );
    await expect(row).toContainText(maya.why);
    await expect(row).toContainText(maya.bio!);
    await expect(row).toContainText("Nursing · Chicago, IL · Class of 2027");
    const web = person(dialog, rosa.name);
    await expect(
      web.getByRole("link", { name: "forum.example.com · Web", exact: true }),
    ).toHaveAttribute("href", PAGE);
    await expect(web.getByRole("link", { name: "Open page", exact: true })).toHaveAttribute(
      "href",
      PAGE,
    );
    await expect(web).toContainText(`“${rosa.said}”`);
    await expect(web).not.toContainText("@");
  });

  test("find-09: someone on file with the same name shows “Possible match: <name>”, linked to them", async ({
    page,
  }) => {
    const twin = await crm.prospect(name("Twin"));
    const { criteria } = await propose([candidate(twin.name, handle("twin"))]);
    const dialog = await review(page, criteria);
    await expect(
      dialog.getByRole("link", { name: `Possible match: ${twin.name}`, exact: true }),
    ).toHaveAttribute("href", `${home(org)}/prospects/${twin.id}`, { timeout: 30_000 });
  });
});

test.describe("Journey 23: Finding students — keeping who fits", () => {
  test("find-10: Add selected (N) makes each kept person an Inquiry with no email or phone, tagged “Found on <channel>”, or “Found on the Web”, and copied into the CRM app; only the others' ids are kept, and the shortlist closes with “N prospects added, N already on file”", async ({
    page,
  }) => {
    const maya = candidate(name("Maya"), handle("maya"), { program: "Nursing" });
    const leo = candidate(name("Leo"), handle("leo"));
    const rosa = onWeb(name("Rosa"));
    const restore = await change(crm, { channels: { web: true } });
    const { criteria } = await propose([maya, leo, rosa]).finally(restore);
    const list = await filed(criteria);
    const dialog = await review(page, criteria);
    await tick(dialog, maya.name).check();
    await tick(dialog, rosa.name).check();
    await button(dialog, "Add selected (2)").click();
    await expect(toast(page, "2 prospects added, 0 already on file")).toBeVisible({
      timeout: 60_000,
    });
    await expect(dialog).toHaveCount(0);
    const kept = await keptAs(maya);
    const web = await keptAs(rosa);
    try {
      expect(kept).toMatchObject({
        name: maya.name,
        lifecycle_stage: "lead",
        job_title: "Nursing",
      });
      expect(kept!.primary_email ?? "").toBe("");
      expect(kept!.contact_numbers ?? []).toEqual([]);
      expect(kept!.tags.map((t) => t.name)).toContain("Found on Instagram");
      expect(await copyOf(crm, uid(maya))).toBeTruthy();
      expect(web).toMatchObject({ name: rosa.name, lifecycle_stage: "lead" });
      expect(web!.primary_email ?? "").toBe("");
      expect(web!.contact_numbers ?? []).toEqual([]);
      expect(web!.tags.map((t) => t.name)).toContain("Found on the Web");
      expect(await copyOf(crm, uid(rosa))).toBeTruthy();
      expect(await keptAs(leo)).toBeUndefined();
      const closed = await crm.call<Activity>("GET", `/activities/${list.id}/`);
      expect(closed.is_done).toBe(true);
      expect(closed.metadata?.shortlist).toMatchObject({ people: [], kept: 2, proposed: 3 });
      expect(closed.metadata?.passed).toEqual([uid(leo)]);
    } finally {
      await clearRecords(crm, [kept?.id, web?.id]);
    }
  });

  test("find-11: Discard all closes the shortlist, keeps only the handles, and says “Shortlist discarded”", async ({
    page,
  }) => {
    const a = candidate(name("Ana"), handle("ana"));
    const b = candidate(name("Ben"), handle("ben"));
    const { criteria } = await propose([a, b]);
    const list = await filed(criteria);
    const dialog = await review(page, criteria);
    await button(dialog, "Discard all").click();
    await expect(toast(page, "Shortlist discarded")).toBeVisible({ timeout: 30_000 });
    const closed = await crm.call<Activity>("GET", `/activities/${list.id}/`);
    expect(closed.is_done).toBe(true);
    expect(closed.metadata?.shortlist).toMatchObject({ people: [], kept: 0 });
    expect(closed.metadata?.passed).toEqual([uid(a), uid(b)]);
    expect(await keptAs(a)).toBeUndefined();
  });

  test.describe("a handle kept meanwhile", () => {
    // Finder learns the handle came on file from the platform refusing a second record with it.
    test.use({
      allowedConsoleErrors: allowConsole(/status of 400 \(\) \S+\/api\/crm\/persons\/$/),
    });

    test("find-12: a ticked handle that came on file since is counted already on file, and still tagged and copied", async ({
      page,
    }) => {
      const late = candidate(name("Late"), handle("late"));
      const { criteria } = await propose([late]);
      // Kept from another shortlist meanwhile.
      const meanwhile = await keptStudent(crm, late, { unique: true });
      const dialog = await review(page, criteria);
      await tick(dialog, late.name).check();
      await button(dialog, "Add selected (1)").click();
      await expect(toast(page, "0 prospects added, 1 already on file")).toBeVisible({
        timeout: 60_000,
      });
      const tagged = await crm.call<Person>("GET", `/persons/${meanwhile.id}/`);
      expect(tagged.tags.map((t) => t.name)).toContain("Found on Instagram");
      const copy = await copyOf(crm, uid(late));
      expect(copy?.tags.map((t) => t.name)).toContain("Found on Instagram");
    });
  });

  test.describe("a write that fails", () => {
    test.use({
      allowedConsoleErrors: allowConsole(/\/api\/crm\/(persons|activities)\//, /status of 500/),
    });

    test("find-13: a failure part way says “Added N before <name> could not be added: …” or “…could not be copied to the CRM app: …. Press Add selected again to finish.”, and the shortlist stays open", async ({
      page,
    }) => {
      const first = candidate(name("First"), handle("first"));
      const second = candidate(name("Second"), handle("second"));
      const { criteria } = await propose([first, second]);
      const dialog = await review(page, criteria);
      await tick(dialog, first.name).check();
      await tick(dialog, second.name).check();

      // The platform refuses the second prospect.
      let made = 0;
      const refuseSecond = (route: Route) =>
        route.request().method() === "POST" && ++made === 2
          ? route.fulfill({ status: 500, json: { detail: "E2E: the platform refused" } })
          : route.continue();
      await page.route(finderPeople, refuseSecond);
      await button(dialog, "Add selected (2)").click();
      await expect(dialog.getByRole("alert")).toHaveText(
        `Added 1 before ${second.name} could not be added: E2E: the platform refused`,
        { timeout: 60_000 },
      );
      expect((await filed(criteria)).is_done).toBe(false);
      await page.unroute(finderPeople, refuseSecond);

      // The CRM app refuses the second one's copy.
      const refuseCopy = (route: Route) =>
        route.request().method() === "POST"
          ? route.fulfill({ status: 500, json: { detail: "E2E: the CRM app is down" } })
          : route.continue();
      await page.route(crmAppPeople, refuseCopy);
      await button(dialog, "Add selected (2)").click();
      await expect(dialog.getByRole("alert")).toHaveText(
        `Added 1 before ${second.name} could not be copied to the CRM app: E2E: the CRM app is down. Press Add selected again to finish.`,
        { timeout: 60_000 },
      );
      expect((await filed(criteria)).is_done).toBe(false);
      await page.unroute(crmAppPeople, refuseCopy);

      // Again, with nothing in the way, it finishes.
      await button(dialog, "Add selected (2)").click();
      await expect(toast(page, "0 prospects added, 2 already on file")).toBeVisible({
        timeout: 60_000,
      });
      expect(await copyOf(crm, uid(second))).toBeTruthy();
    });

    test("find-14: when closing fails, “The shortlist could not be cleared, so it stays open: …” shows", async ({
      page,
    }) => {
      const { criteria } = await propose([candidate(name("Stays"), handle("stays"))]);
      const list = await filed(criteria);
      await page.route(new RegExp(`/api/crm/activities/${list.id}/(\\?|$)`), (route) =>
        route.request().method() === "PATCH"
          ? route.fulfill({ status: 500, json: { detail: "E2E: the platform is busy" } })
          : route.continue(),
      );
      const dialog = await review(page, criteria);
      await button(dialog, "Discard all").click();
      await expect(dialog.getByRole("alert")).toHaveText(
        "The shortlist could not be cleared, so it stays open: E2E: the platform is busy",
        { timeout: 30_000 },
      );
      const still = await crm.call<Activity>("GET", `/activities/${list.id}/`);
      expect(still.is_done).toBe(false);
      expect(shortlistOf(still)?.people).toHaveLength(1);
    });

    test("find-22: when the CRM app's copy can't be updated, “Saved here, but the CRM app’s copy wasn’t updated: …” shows", async ({
      page,
    }) => {
      const c = candidate(name("Down"), handle("down"));
      const student = await keptStudent(crm, c);
      await seedCopy(crm, name("Copy down"), uid(c), ["Found on Instagram"]);
      await page.route(crmAppPeople, (route) =>
        route.fulfill({ status: 500, json: { detail: "E2E: the CRM app is down" } }),
      );
      await visit(page, recordUrl(org, student.id));
      await doNotContact(page).click();
      await expect(
        toast(page, "Saved here, but the CRM app’s copy wasn’t updated: E2E: the CRM app is down"),
      ).toBeVisible({ timeout: 30_000 });
      await expect(doNotContact(page)).toBeChecked();
      expect((await crm.call<Person>("GET", `/persons/${student.id}/`)).metadata?.opted_out).toBe(
        true,
      );
    });

    test("find-25: on a platform whose CRM can't keep apps apart, copying says “This platform’s CRM doesn’t keep apps’ records apart, so finder won’t write to the CRM app.”", async ({
      page,
    }) => {
      const c = candidate(name("Apart"), handle("apart"));
      const { criteria } = await propose([c]);
      const dialog = await review(page, criteria);
      // Without app scopes, the CRM app's list answers with records of no app of its own.
      await page.route(crmAppPeople, (route) =>
        route.request().method() === "GET"
          ? route.fulfill({
              json: {
                count: 1,
                next_page: null,
                previous_page: null,
                results: [{ id: `e2e-${run}`, name: c.name, unique_id: uid(c), tags: [] }],
              },
            })
          : route.continue(),
      );
      await tick(dialog, c.name).check();
      await button(dialog, "Add selected (1)").click();
      await expect(dialog.getByRole("alert")).toContainText(NOT_APART, { timeout: 60_000 });
      expect(await copyOf(crm, uid(c))).toBeUndefined();
      expect((await filed(criteria)).is_done).toBe(false);
    });
  });

  test.fixme("find-15: a shortlist nobody reviewed in 14 days is emptied when the agent next lists outreach or proposes; only its counts stay", async () => {
    // The platform dates a shortlist itself, so a journey can't make one 14 days old;
    // __tests__/found-tools.test.ts proves the emptying through both tools.
  });

  test.fixme("find-16: passed-over handles are removed 90 days after the proposal", async () => {
    // The platform dates the shortlist that holds them, so a journey can't make one 90 days old;
    // __tests__/found-tools.test.ts proves the handles go.
  });
});

test.describe("Journey 23: Finding students — the kept student", () => {
  test("find-17: an email or a text to a student kept from a social channel is refused, drafted or sent, even after their record gains an address", async ({
    page,
  }) => {
    const restore = await change(crm, SENDING);
    const student = await keptStudent(crm, candidate(name("Gained"), handle("gained")), {
      primary_email: mail("gained"),
      contact_numbers: ["+16175550123"],
      metadata: { email_consent: true, sms_consent: true },
    });
    try {
      for (const channel of ["email", "text"]) {
        const refused = await tools.call(key, "queue_message", {
          prospect_id: student.id,
          channel,
          kind: "reply",
          subject: name("Hello"),
          body: "E2E: one clear next step.",
        });
        expect(refused.text, channel).toBe(SOCIAL);
      }
      const draft = await draftOf(crm, student, { title: name("Email anyway") });
      await visit(page, needsUrl(org));
      await button(item(region(page, /^Messages to send · /), draft.title), "Review").click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog.getByText(
          "This can’t be sent: Found on a social channel: written to there, by hand",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(
        dialog.getByRole("link", { name: "Open in mail app", exact: true }),
      ).toBeDisabled();
      for (const control of ["Mark sent", "Approve and send"])
        await expect(button(dialog, control)).toBeDisabled();
    } finally {
      await restore();
      await clearRecords(crm, [student.id]);
    }
  });

  test("find-18: someone whose only contact is a social handle is refused by the prospect tools: they come in only through a shortlist", async () => {
    const refusal =
      "Not created. Someone whose only contact is a social handle comes in only through shortlist_found_students, for a person to pick.";
    const [handled, linked, unaddressed] = [name("Handle"), name("Linked"), name("No address")];
    const byHandle = await tools.call(key, "create_prospect", { name: `${handled} @e2e.maya.r` });
    expect(byHandle.text).toBe(refusal);
    const byLink = await tools.call(key, "create_prospect", {
      name: linked,
      notes: "Posts as instagram.com/e2e.maya.r",
    });
    expect(byLink.text).toBe(refusal);
    const added = await tools.call(key, "add_found_prospects", {
      source: SOURCE,
      people: [{ name: unaddressed, email: "@e2e.maya.r" }],
    });
    expect(added.data).toEqual({
      added: 0,
      already_on_file: 0,
      refused: { "The email address is not valid.": 1 },
    });
    for (const who of [handled, linked, unaddressed]) {
      const { count } = await crm.call<Paginated<Person>>(
        "GET",
        `/persons/?search=${enc(who)}&page_size=5`,
      );
      expect(count, who).toBe(0);
    }
  });

  test("find-19: a kept student's copy in the CRM app holds their name, handle id, program, where they were found and what they said, tagged “Found on <channel>”, with the note “Found on <channel> by Finder: “<words>” <profile>”; a Web person's reads “Found on the Web”, with the page", async ({
    page,
  }) => {
    const c = candidate(name("Copied"), handle("copied"), { program: "Nursing" });
    const rosa = onWeb(name("Copied Rosa"));
    const restore = await change(crm, { channels: { web: true } });
    const { criteria } = await propose([c, rosa]).finally(restore);
    const dialog = await review(page, criteria);
    await tick(dialog, c.name).check();
    await tick(dialog, rosa.name).check();
    await button(dialog, "Add selected (2)").click();
    await expect(toast(page, "2 prospects added, 0 already on file")).toBeVisible({
      timeout: 60_000,
    });
    const found = await copyOf(crm, uid(c));
    expect(found, "the copy").toBeTruthy();
    const copy = await crm.call<Person>("GET", `/persons/${found!.id}/`, undefined, null);
    expect(copy).toMatchObject({ name: c.name, unique_id: uid(c), job_title: "Nursing" });
    expect(copy.metadata?.found).toMatchObject({
      platform: "instagram",
      handle: c.handle,
      source: SOURCE,
      said: c.said,
      criteria,
    });
    expect(copy.tags.map((t) => t.name)).toContain("Found on Instagram");
    expect(
      (await activitiesOf(copy.id, null)).map((a) => ({ title: a.title, comment: a.comment })),
    ).toContainEqual({
      title: "Found on Instagram",
      comment: `Found on Instagram by Finder: “${c.said}”\n${profileUrl("instagram", c.handle)}`,
    });

    const web = await copyOf(crm, uid(rosa));
    expect(web, "the Web person's copy").toBeTruthy();
    expect(await copyTags(crm, web!.id)).toContain("Found on the Web");
    expect(
      (await activitiesOf(web!.id, null)).map((a) => ({ title: a.title, comment: a.comment })),
    ).toContainEqual({
      title: "Found on the Web",
      comment: `Found on the Web by Finder: “${rosa.said}”\n${PAGE}`,
    });
  });

  test("find-20: Do not contact turned on for a kept student tags the CRM app's copy “Do not contact”", async ({
    page,
  }) => {
    const c = candidate(name("Stop"), handle("stop"));
    const student = await keptStudent(crm, c);
    const copy = await seedCopy(crm, name("Copy stop"), uid(c), ["Found on Instagram"]);
    await visit(page, recordUrl(org, student.id));
    await doNotContact(page).click();
    await expect(doNotContact(page)).toBeChecked({ timeout: 20_000 });
    await expect
      .poll(() => copyTags(crm, copy.id), { timeout: 30_000 })
      .toContain("Do not contact");
  });

  test("find-21: Do not contact turned off in finder leaves the copy's “Do not contact”", async ({
    page,
  }) => {
    const c = candidate(name("Resume"), handle("resume"));
    const student = await keptStudent(crm, c, {
      metadata: { opted_out: true, opted_out_at: new Date().toISOString() },
    });
    const copy = await seedCopy(crm, name("Copy resume"), uid(c), [
      "Found on Instagram",
      "Do not contact",
    ]);
    await visit(page, recordUrl(org, student.id));
    await expect(doNotContact(page)).toBeChecked({ timeout: 20_000 });
    await doNotContact(page).click();
    await expect(doNotContact(page)).not.toBeChecked({ timeout: 20_000 });
    const metadata = (await crm.call<Person>("GET", `/persons/${student.id}/`)).metadata ?? {};
    expect(Object.keys(metadata)).not.toContain("opted_out");
    expect(await copyTags(crm, copy.id)).toContain("Do not contact");
  });

  test("find-23: a student kept again whose copy carries “Do not contact” is marked Do not contact in finder too, with a note", async ({
    page,
  }) => {
    const c = candidate(name("Again"), handle("again"));
    await seedCopy(crm, name("Copy again"), uid(c), ["Found on Instagram", "Do not contact"]);
    const { criteria } = await propose([c]);
    const dialog = await review(page, criteria);
    await tick(dialog, c.name).check();
    await button(dialog, "Add selected (1)").click();
    await expect(toast(page, "1 prospect added, 0 already on file")).toBeVisible({
      timeout: 60_000,
    });
    const kept = await keptAs(c);
    try {
      expect(kept?.metadata?.opted_out).toBe(true);
      expect(
        (await activitiesOf(kept!.id)).map((a) => ({ title: a.title, comment: a.comment })),
      ).toContainEqual({
        title: "Asked not to be contacted",
        comment: "Their copy in the CRM app is marked Do not contact, so this record is too.",
      });
    } finally {
      await clearRecords(crm, [kept?.id]);
    }
  });

  test("find-24: a kept student who opts out in the chat has their copy marked Do not contact", async ({
    page,
  }) => {
    // Finder's key holds the CRM User role only (contracts/tool-endpoints.md).
    const finderKey = (await platform.mintKey(FINDER_KEY, { ownerFallback: false })).key;
    const finder = endpointOf(page, org, "finder");
    const email = mail("chat");
    const c = candidate(name("Chat"), handle("chat"));
    const student = await keptStudent(crm, c, { primary_email: email });
    const copy = await seedCopy(crm, name("Copy chat"), uid(c), ["Found on Instagram"]);
    try {
      const answer = await finder.call(finderKey, "save_inquiry", {
        email,
        summary: "E2E: asked not to be contacted again.",
        email_ok: false,
      });
      expect(answer.isError, answer.text).toBe(false);
      expect(answer.data).toMatchObject({ saved: true, contact_stopped: true });
      expect((await crm.call<Person>("GET", `/persons/${student.id}/`)).metadata?.opted_out).toBe(
        true,
      );
      expect(await copyTags(crm, copy.id)).toContain("Do not contact");
      expect((await activitiesOf(student.id)).map((a) => a.title)).not.toContain(
        "Not marked in the CRM app",
      );
    } finally {
      await platform.dropKey(FINDER_KEY);
      await clearRecords(crm, [student.id]);
    }
  });
});

test.describe("Journey 23: Finding students — contacts at a published address", () => {
  test("find-26: with a basis, contacts at a published work address become Inquiries marked found (source, basis, when) with no phone; an email on file is skipped unchanged; anyone recognised as found on the Web is refused; only counts come back", async () => {
    const known = await prospectOf(crm, name("Known"), { email: mail("known") });
    const people = [
      { name: name("Counselor A"), email: mail("a"), program: "Nursing" },
      { name: name("Counselor B"), email: mail("b") },
      { name: name("Known again"), email: known.primary_email },
    ];
    const answer = await tools.call(key, "add_found_prospects", { source: PUBLISHED, people });
    expect(answer.isError, answer.text).toBe(false);
    expect(answer.data).toEqual({ added: 2, already_on_file: 1, refused: {} });
    for (const p of people.slice(0, 2)) {
      const [made] = (
        await crm.call<Paginated<Person>>(
          "GET",
          `/persons/?primary_email=${enc(p.email!)}&page_size=5`,
        )
      ).results;
      expect(made).toMatchObject({ name: p.name, lifecycle_stage: "lead" });
      expect(made.contact_numbers ?? []).toEqual([]);
      expect(made.metadata?.found).toEqual({
        source: PUBLISHED,
        basis: BASIS,
        at: expect.any(String),
      });
    }
    const unchanged = await crm.call<Person>("GET", `/persons/${known.id}/`);
    expect(unchanged.name).toBe(known.name);
    expect(unchanged.metadata?.found).toBeUndefined();

    // Someone kept from a page, given back with that page as the source and an address.
    const rosa = onWeb(name("Rosa"));
    const kept = await keptStudent(crm, rosa, { unique: true });
    const again = await tools.call(key, "add_found_prospects", {
      source: PAGE,
      people: [
        { name: rosa.name, email: mail("rosa") },
        { name: name("Counselor C"), email: mail("c") },
      ],
    });
    expect(again.data).toEqual({
      added: 1,
      already_on_file: 0,
      refused: { "Found on the Web: they are never written to.": 1 },
    });
    expect((await crm.call<Person>("GET", `/persons/${kept.id}/`)).primary_email ?? "").toBe("");
  });

  test("find-27: a bad source, no basis or more than 50 people refuse “Nothing added. …”", async () => {
    const one = [{ name: name("Counselor"), email: mail("one") }];
    for (const source of [
      "ab",
      "ftp://e2e.example.edu/list",
      "http://e2e.example.edu/counselors",
    ]) {
      const refused = await tools.call(key, "add_found_prospects", { source, people: one });
      expect(refused.text, source).toBe(
        "Nothing added. The source is a name or an https URL, 3 to 200 characters.",
      );
    }
    const many = Array.from({ length: 51 }, () => ({ name: name("Many"), email: mail("many") }));
    expect(
      (await tools.call(key, "add_found_prospects", { source: PUBLISHED, people: many })).text,
    ).toBe("Nothing added. Send 1 to 50 people at a time.");
    await crm.settings({ foundBasis: null });
    expect(
      (await tools.call(key, "add_found_prospects", { source: PUBLISHED, people: one })).text,
    ).toBe(`Nothing added. ${NO_BASIS}`);
    const { count } = await crm.call<Paginated<Person>>(
      "GET",
      `/persons/?primary_email=${enc(one[0].email)}&page_size=5`,
    );
    expect(count).toBe(0);
  });

  test("find-28: outreach gives such a contact one introduction email ending with who is writing, where the address was found, how to stop and the school's postal address", async () => {
    const address = `E2E Admissions, 1 Main Street, Springfield ${run}`;
    const restore = await change(crm, { mailingAddress: address, dailyDrafts: 500 });
    const contact = await prospectOf(crm, name("Introduced"), {
      email: mail("intro"),
      found: { source: PUBLISHED, basis: BASIS },
    });
    try {
      expect((await outreachDue()).find((d) => d.prospect_id === contact.id)).toMatchObject({
        reason: "introduction",
        channel: "email",
      });
      const body = "E2E: our nursing open day is on Saturday, and your students are welcome.";
      const queued = await tools.call<{ id: number }>(key, "queue_message", {
        prospect_id: contact.id,
        channel: "email",
        kind: "nudge",
        subject: name("Introduction"),
        body,
      });
      expect(queued.isError, queued.text).toBe(false);
      const line = foundLine(await institutionOf(crm, org), PUBLISHED, address);
      expect(line).toMatch(
        new RegExp(
          `^This message is from .+\\. We found your address through e2e\\.example\\.edu\\. If you would rather not hear from us, reply to say so and we will not write to you again\\. `,
        ),
      );
      expect(line.endsWith(` ${address}.`)).toBe(true);
      const draft = await crm.call<Activity>("GET", `/activities/${queued.data.id}/`);
      expect(draft.comment).toBe(withLine(body, line));
      // One introduction: nobody lists them again.
      expect((await outreachDue()).map((d) => d.prospect_id)).not.toContain(contact.id);
    } finally {
      await restore();
      await clearRecords(crm, [contact.id]);
    }
  });

  test("find-29: outreach drafts one first message on the channel a kept student was found on, under 900 characters with the line at its foot, for a person to send by hand; nobody found on YouTube or on the Web is written to, and there is never a second", async ({
    page,
  }) => {
    const restore = await change(crm, { dailyDrafts: 500 });
    const c = candidate(name("First message"), handle("first"));
    const student = await keptStudent(crm, c);
    const tube = await keptStudent(crm, {
      ...candidate(name("Tube"), `e2etube${run}${++serial}`),
      platform: "youtube",
    });
    const web = await keptStudent(crm, onWeb(name("Web")));
    try {
      const due = await outreachDue();
      expect(due.find((d) => d.prospect_id === student.id)).toMatchObject({
        reason: "introduction",
        channel: "dm",
        platform: "instagram",
        said: c.said,
      });
      expect(due.map((d) => d.prospect_id)).not.toContain(tube.id);
      expect(due.map((d) => d.prospect_id)).not.toContain(web.id);
      const body = `E2E ${run}: we saw your post about nursing in Chicago. Our open day is on Saturday.`;
      const queued = await tools.call<{ id: number }>(key, "queue_message", {
        prospect_id: student.id,
        channel: "dm",
        kind: "nudge",
        body,
      });
      expect(queued.isError, queued.text).toBe(false);
      const institution = await institutionOf(crm, org);
      const line = `This is the outreach team at ${institution}. We saw your public post on Instagram. If you would rather not hear from us, say so and we will not message you again.`;
      const draft = await crm.call<Activity>("GET", `/activities/${queued.data.id}/`);
      expect(draft.comment).toBe(withLine(body, line));
      expect(draft.comment!.length).toBeLessThanOrEqual(DM_MAX);

      await visit(page, needsUrl(org));
      await button(item(region(page, /^Messages to send · /), body), "Review").click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog.getByText("A staff member sends this from the school’s own account.", {
          exact: true,
        }),
      ).toBeVisible();
      await expect(dialog.getByLabel("To", { exact: true })).toHaveValue(
        `@${c.handle} on Instagram`,
      );
      await expect(dialog.getByRole("link", { name: "Open profile", exact: true })).toHaveAttribute(
        "href",
        profileUrl("instagram", c.handle),
      );
      await expect(button(dialog, "Approve and send")).toHaveCount(0);

      const again = await tools.call(key, "queue_message", {
        prospect_id: student.id,
        channel: "dm",
        kind: "nudge",
        body,
      });
      expect(again.text).toBe("Not queued. They already had their one message on Instagram.");
      expect((await outreachDue()).map((d) => d.prospect_id)).not.toContain(student.id);
    } finally {
      await restore();
      await clearRecords(crm, [student.id, tube.id, web.id]);
    }
  });
});
