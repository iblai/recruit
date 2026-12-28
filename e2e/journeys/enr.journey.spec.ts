/**
 * Journey 24 — Enrichment (US17): a found prospect's Found section and Enrich from <channel>. The
 * Chief of Staff's save goes through its tool endpoint, called as the platform calls it with a key
 * minted as setup mints one. Enrich runs one agent turn from the browser: the refusals before it
 * are proven here, a slow or refused turn is stood in for at the network boundary, and the reads
 * themselves wait on the platform's agent chat taking finder's origin (spec, Waiting). Records are
 * `E2E`-named and swept after the run; settings a test changes are put back.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  change,
  chiefOf,
  clearRecords,
  endpointOf,
  platformOf,
  prospectOf,
  withoutChief,
  type Platform,
} from "../fixtures/agents";
import {
  BASIS,
  KEPT_FROM,
  apifyStandIn,
  candidate,
  connectorsOn,
  keptStudent,
} from "../fixtures/found";
import { APP_HOST, APP_URL, home, landOnHome, stamp, visit } from "../fixtures/session";
import type { Activity, Paginated, Person } from "../../lib/crm/types";
import { foundOf, profileUrl, type FoundCandidate } from "../../lib/finder/found";

const HTTPS = APP_URL.startsWith("https://");
const PUBLISHED = "https://e2e.example.edu/counselors";
const SESSIONS = /\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/sessions\/$/;
const AGO = /^\d+ (second|minute|hour)s? ago$/;

const main = (page: Page) => page.locator("#main-content");
const button = (scope: Locator, name: string) => scope.getByRole("button", { name, exact: true });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
/** The Found section's list of what is known. */
const foundList = (page: Page) =>
  main(page)
    .getByRole("heading", { name: "Found", exact: true })
    .locator("xpath=following-sibling::dl[1]");
const row = (page: Page, label: string) =>
  foundList(page)
    .locator(":scope > div")
    .filter({ has: page.locator("dt").getByText(label, { exact: true }) });
const value = (page: Page, label: string) => row(page, label).locator("dd");
const enrich = (page: Page) => button(main(page), "Enrich from Instagram");
const recordUrl = (org: string, id: string) => `${APP_HOST}${home(org)}/prospects/${id}`;

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Enr ${what} ${run}-${++serial}`;
/** An Instagram handle of the run's own; `what` is a few lowercase letters. */
const handle = (what: string) => `e2e.${what}.${run}.${++serial}`;
const mail = (what: string) => `e2e.enr.${what}.${run}-${++serial}@example.edu`;
/** Someone found on the Web: a name and a page, and no handle. */
const onWeb = (who: string): FoundCandidate => ({
  ...candidate(who, ""),
  platform: "web",
  handle: undefined,
  post_url: `https://forum.example.com/t/${run}`,
});
const KEY = `e2e-enr-${run}`;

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
  restoreBasis = await change(crm, { foundBasis: BASIS });
});

test.afterEach(async () => {
  await restoreBasis();
  await platform.dropKey(KEY);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

/** What enrich_found_prospect answers, as the Chief of Staff saves a read. */
async function save(person: Person, read: Record<string, unknown>) {
  const answer = await tools.call(key, "enrich_found_prospect", {
    prospect_id: person.id,
    ...read,
  });
  expect(answer.isError, answer.text).toBe(false);
  return answer.data;
}

const reread = (person: Person) => crm.call<Person>("GET", `/persons/${person.id}/`);

test.describe("Journey 24: Enrichment — the Found section", () => {
  test("enr-01: a found prospect's record shows Found: the channel's @handle opening the profile, “What they said” with Open post, “What was asked for”, “Where the agent looked”, “Why the school may write” and when; a person found on the Web shows the site, Open page and no Enrich", async ({
    page,
  }) => {
    const c = candidate(name("Maya"), handle("maya"), {
      post_url: "https://www.instagram.com/p/E2EENR1/",
    });
    const student = await keptStudent(crm, c);
    await visit(page, recordUrl(org, student.id));
    await expect(
      value(page, "Instagram").getByRole("link", { name: `@${c.handle}`, exact: true }),
    ).toHaveAttribute("href", profileUrl("instagram", c.handle));
    await expect(value(page, "What they said")).toContainText(`“${c.said}”`);
    await expect(
      value(page, "What they said").getByRole("link", { name: "Open post", exact: true }),
    ).toHaveAttribute("href", c.post_url!);
    await expect(value(page, "What was asked for")).toHaveText(KEPT_FROM.criteria);
    await expect(value(page, "Where the agent looked")).toHaveText(KEPT_FROM.source);
    await expect(value(page, "Why the school may write")).toHaveText(BASIS);
    await expect(value(page, "When")).toHaveText(AGO);

    const rosa = onWeb(name("Rosa"));
    const web = await keptStudent(crm, rosa);
    await visit(page, recordUrl(org, web.id));
    await expect(
      value(page, "Web").getByRole("link", { name: "forum.example.com", exact: true }),
    ).toHaveAttribute("href", rosa.post_url!);
    await expect(value(page, "What they said")).toContainText(`“${rosa.said}”`);
    await expect(
      value(page, "What they said").getByRole("link", { name: "Open page", exact: true }),
    ).toHaveAttribute("href", rosa.post_url!);
    await expect(value(page, "What was asked for")).toHaveText(KEPT_FROM.criteria);
    await expect(row(page, "Profile read")).toHaveCount(0);
    await expect(main(page).getByRole("button", { name: /^Enrich from / })).toHaveCount(0);
  });

  test("enr-11: a contact found at a published address shows Found's source, basis and when only, with no Enrich", async ({
    page,
  }) => {
    const contact = await prospectOf(crm, name("Counselor"), {
      email: mail("counselor"),
      found: { source: PUBLISHED, basis: BASIS },
    });
    await visit(page, recordUrl(org, contact.id));
    await expect(foundList(page).locator(":scope > div")).toHaveCount(3);
    await expect(value(page, "Where the agent looked")).toHaveText(PUBLISHED);
    await expect(value(page, "Why the school may write")).toHaveText(BASIS);
    await expect(value(page, "When")).toHaveText(AGO);
    await expect(main(page).getByRole("button", { name: /^Enrich from / })).toHaveCount(0);
    await expect(
      main(page).getByText("Reading their profile from finder waits on the platform."),
    ).toHaveCount(0);
  });
});

test.describe("Journey 24: Enrichment — what a read saves", () => {
  test("enr-02: Enrich from <channel> shows “Reading their <channel> profile…” while the Chief of Staff reads only that profile and saves the bio, website, school, place, class year, interests and up to three of their own posts; “Profile saved” confirms", async ({
    page,
  }) => {
    // The profile is the Apify stand-in's; the agent saves it with finder's own tool.
    expect(
      HTTPS,
      "the platform calls finder's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const standIn = await apifyStandIn(platform, org);
    const restore = await connectorsOn(platform, agent, (held) => [
      ...new Set([...held, standIn.id]),
    ]);
    const student = await keptStudent(crm, candidate(name("Maya"), "example.maya.r"));
    try {
      await visit(page, recordUrl(org, student.id));
      await enrich(page).click();
      await expect(button(main(page), "Reading their Instagram profile…")).toBeDisabled();
      await expect(toast(page, "Profile saved")).toBeVisible({ timeout: 120_000 });
      const profile = foundOf(await reread(student))?.profile;
      expect(profile).toMatchObject({
        bio: "St. Catherine Academy '27 | future nurse | Chicago, IL",
        website: "https://example.com/maya",
      });
      expect(profile?.posts?.length ?? 0).toBeLessThanOrEqual(3);
      await expect(value(page, "Bio")).toHaveText(profile!.bio!);
    } finally {
      await restore();
      await clearRecords(crm, [student.id]);
    }
  });

  test("enr-03: a new read replaces the last one, and fills program, city, state and class year only where they are empty", async ({
    page,
  }) => {
    const student = await keptStudent(
      crm,
      candidate(name("Reread"), handle("reread"), { program: "Nursing", city: "Chicago" }),
    );
    try {
      await save(student, {
        bio: "E2E: the first bio.",
        school: "E2E Academy",
        program: "Biology",
        city: "Evanston",
        graduation_year: "2027",
        posts: [
          { said: "E2E: the first post.", post_url: "https://www.instagram.com/p/E2EREAD1/" },
        ],
      });
      const first = await reread(student);
      expect(first.job_title).toBe("Nursing");
      expect(first.metadata).toMatchObject({ city: "Chicago", graduation_year: "2027" });

      const filled = await save(student, { bio: "E2E: the second bio.", state: "IL" });
      expect(filled).toMatchObject({ enriched: true, filled_where_empty: ["state"] });
      const second = await reread(student);
      expect(second.metadata).toMatchObject({
        city: "Chicago",
        state: "IL",
        graduation_year: "2027",
      });
      expect(foundOf(second)?.profile).toEqual({
        bio: "E2E: the second bio.",
        state: "IL",
        at: expect.any(String),
      });
      await visit(page, recordUrl(org, student.id));
      await expect(value(page, "Bio")).toHaveText("E2E: the second bio.");
      await expect(row(page, "Their posts")).toHaveCount(0);
      await expect(row(page, "School")).toHaveCount(0);
    } finally {
      await clearRecords(crm, [student.id]);
    }
  });

  test("enr-04: a read puts “Read their public <channel> profile — Saved from their profile: …” on the timeline, and “Profile read <when>” shows", async ({
    page,
  }) => {
    const student = await keptStudent(crm, candidate(name("Timeline"), handle("timeline")));
    try {
      await save(student, { bio: "E2E: a bio.", interests: ["nursing", "volunteering"] });
      await visit(page, recordUrl(org, student.id));
      await expect(
        main(page).getByRole("listitem").filter({ hasText: "Read their public Instagram profile" }),
      ).toContainText("Saved from their profile: bio, interests.", { timeout: 30_000 });
      await expect(value(page, "Profile read")).toHaveText(AGO);
      await expect(value(page, "Interests")).toHaveText("nursing, volunteering");
    } finally {
      await clearRecords(crm, [student.id]);
    }
  });

  test("enr-07: a private or missing profile, or a failed read, says “Not enriched: <the agent’s one sentence>”", async ({
    page,
  }) => {
    // The stand-in's example.private.q is private.
    expect(
      HTTPS,
      "the platform calls finder's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const agent = await chiefOf(page, crm, org);
    const standIn = await apifyStandIn(platform, org);
    const restore = await connectorsOn(platform, agent, (held) => [
      ...new Set([...held, standIn.id]),
    ]);
    const student = await keptStudent(crm, candidate(name("Private"), "example.private.q"));
    try {
      await visit(page, recordUrl(org, student.id));
      await enrich(page).click();
      const said = page.locator("[data-sonner-toast]").filter({ hasText: /^Not enriched: \S/ });
      await expect(said).toBeVisible({ timeout: 120_000 });
      expect(foundOf(await reread(student))?.profile).toBeUndefined();
    } finally {
      await restore();
      await clearRecords(crm, [student.id]);
    }
  });
});

test.describe("Journey 24: Enrichment — when it can't run", () => {
  test("enr-05: for a student who opted out Enrich is disabled, with “They asked not to be contacted, so nothing more is gathered about them.”", async ({
    page,
  }) => {
    const student = await keptStudent(crm, candidate(name("Stopped"), handle("stopped")), {
      metadata: { opted_out: true, opted_out_at: new Date().toISOString() },
    });
    await visit(page, recordUrl(org, student.id));
    await expect(enrich(page)).toBeDisabled({ timeout: 30_000 });
    await expect(enrich(page)).toHaveAccessibleDescription(
      "They asked not to be contacted, so nothing more is gathered about them.",
    );
  });

  test("enr-06: with no basis, a record retired by a merge, or someone not found on a social channel, Enrich says “Not enriched: <why>”; a person found on the Web is never looked up further", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const student = await keptStudent(crm, candidate(name("Unwritten"), handle("unwritten")));
    await crm.settings({ foundBasis: null });
    await visit(page, recordUrl(org, student.id));
    await enrich(page).click();
    await expect(
      toast(
        page,
        "Not enriched: An admin must first write, in Settings → Connectors, why the school may contact people it finds.",
      ),
    ).toBeVisible({ timeout: 30_000 });

    await crm.settings({ foundBasis: BASIS });
    const twin = await keptStudent(crm, candidate(name("Twin"), handle("twin")));
    const kept = await crm.prospect(name("Kept"));
    await crm.call("POST", "/persons/merge/", { primary_id: kept.id, duplicate_ids: [twin.id] });
    await visit(page, recordUrl(org, twin.id));
    await enrich(page).click();
    await expect(toast(page, "Not enriched: This record was retired by a merge.")).toBeVisible({
      timeout: 30_000,
    });

    // A contact found at a published address has no Enrich (enr-11); the tool refuses them too.
    const contact = await prospectOf(crm, name("Contact"), {
      email: mail("contact"),
      found: { source: PUBLISHED },
    });
    const refused = await tools.call(key, "enrich_found_prospect", {
      prospect_id: contact.id,
      bio: "E2E: a bio.",
    });
    expect(refused.text).toBe(
      "Nothing saved. Only a student found on a social channel is enriched, and only from that channel.",
    );

    // Nor has a person found on the Web (enr-01).
    const web = await keptStudent(crm, onWeb(name("Rosa")));
    const never = await tools.call(key, "enrich_found_prospect", {
      prospect_id: web.id,
      bio: "E2E: a bio.",
    });
    expect(never.text).toBe(
      "Nothing saved. A person found on the Web is not looked up beyond the page they wrote on.",
    );
  });

  test("enr-08: with no Chief of Staff, Enrich says “Not enriched: Set the Chief of Staff up first.”", async ({
    page,
  }) => {
    const student = await keptStudent(crm, candidate(name("Chiefless"), handle("chiefless")));
    await withoutChief(page);
    await visit(page, recordUrl(org, student.id));
    await enrich(page).click();
    await expect(toast(page, "Not enriched: Set the Chief of Staff up first.")).toBeVisible({
      timeout: 30_000,
    });
  });

  test("enr-09: a read that takes over a minute says “Still reading after a minute: reload the page shortly to see whether it was saved.”", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await chiefOf(page, crm, org);
    const c = candidate(name("Slow"), handle("slow"));
    const student = await keptStudent(crm, c);
    // The turn opens, and the agent never answers.
    await page.route(SESSIONS, (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ json: { session_id: `e2e-enr-${run}` } })
        : route.continue(),
    );
    const prompts: string[] = [];
    await page.routeWebSocket(/\/ws\/langflow\/?$/, (ws) =>
      ws.onMessage((message) => {
        prompts.push(String((JSON.parse(String(message)) as { prompt?: unknown }).prompt ?? ""));
      }),
    );
    await visit(page, recordUrl(org, student.id));
    await enrich(page).click();
    await expect(button(main(page), "Reading their Instagram profile…")).toBeDisabled();
    await expect(
      toast(
        page,
        "Still reading after a minute: reload the page shortly to see whether it was saved.",
      ),
    ).toBeVisible({ timeout: 90_000 });
    // It asked for that profile, and nothing else.
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain(`prospect id ${student.id}`);
    expect(prompts[0]).toContain(profileUrl("instagram", c.handle));
    expect(prompts[0]).toContain("Read nothing else");
  });

  test.describe("a refused turn", () => {
    test.use({ allowedConsoleErrors: allowConsole(/\/sessions\//, /status of 403/) });

    test("enr-10: for a member the platform does not let chat with the Chief of Staff, Enrich shows the platform's refusal", async ({
      page,
      pageAs,
    }) => {
      await chiefOf(page, crm, org);
      const student = await keptStudent(crm, candidate(name("Refused"), handle("refused")));
      const member = await pageAs("member");
      await landOnHome(member);
      await member.route(SESSIONS, (route) =>
        route.request().method() === "POST"
          ? route.fulfill({
              status: 403,
              json: { detail: "E2E: you can’t chat with this agent on this platform." },
            })
          : route.continue(),
      );
      await visit(member, recordUrl(org, student.id));
      await enrich(member).click();
      await expect(
        toast(member, "Not enriched: E2E: you can’t chat with this agent on this platform."),
      ).toBeVisible({ timeout: 30_000 });
      const notes = await crm.call<Paginated<Activity>>(
        "GET",
        `/activities/?person=${student.id}&page_size=10`,
      );
      expect(notes.results.map((a) => a.title)).not.toContain(
        "Read their public Instagram profile",
      );
    });
  });
});
