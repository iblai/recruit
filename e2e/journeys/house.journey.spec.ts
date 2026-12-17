/**
 * Journey 35 — House journeys and first run (US25): the preview of a platform the user does not
 * belong to (the community-only account on the e2e admin's platform), the setup flow an admin's
 * first visit runs and the form a member answers, the trial on `main` (its footer, the upgrade
 * dialog, the free checkout, the credit badge) and a 402 with a pricing table. The setup flow and
 * the form read stand-ins at the network boundary, and every write they make is answered here and
 * kept, so the platform's records stay as they were. The sign-in app, the checkout, the billing
 * answer and the chat's socket are stood in for where a test only checks what was sent.
 */
import type { BrowserContext, Page } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf } from "../fixtures/crm";
import { chiefOf } from "../fixtures/agents";
import {
  APP,
  APP_HOST,
  APP_URL,
  MAIN,
  MEMBERSHIPS,
  STUB,
  home,
  landOnHome,
  landing,
  sessionPayload,
  signInApp,
  stamp,
} from "../fixtures/session";

const CHECKOUT = "/api/service/stripe/checkout/redirect/credits-free-plan/";
const RECORD = /\/api\/core\/users\/platform-metadata\//;
const PLATFORM_INFO = /\/api\/core\/platform\/(\?|$)/;
const BILLING = /\/api\/billing\/account\/(\?|$)/;
const PRICING = /\/api\/service\/platforms\/[^/]+\/stripe\/pricing-page-session\//;
const CHAT = /\/ws\/langflow\//;
const LOGO = /\/api\/core\/orgs\/[^/]+\/logo\/$/;
const FOOTER = [
  "Notifications",
  "Invites",
  "Management",
  "API",
  "Secrets",
  "Monetization",
  "Advanced",
];
const SECTOR = "higher_education";

const run = stamp();
const NAMED = `E2E Named ${run}`;
const AGENT = { mentor_unique_id: `e2e-guide-${run}`, name: "E2E Guide" };
const QUESTION = "E2E What brings you here?";
/** A platform's onboarding form, as the admin panel's Onboarding tab saves it. */
const FORM = {
  version: 1,
  enabled: true,
  title: "E2E Welcome",
  sections: [
    {
      key: "e2e-about",
      title: "E2E About you",
      fields: [{ key: "goal", type: "text", label: QUESTION }],
    },
  ],
  agents: [],
  agent: null,
};
const WITH_AGENT = { ...FORM, agents: [AGENT], agent: AGENT };

type Entry = { key: string; platform_name?: string; metadata?: Record<string, unknown> };
type Write = { method: string; url: string; body: Record<string, unknown> };

const enc = encodeURIComponent;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const at = (org: string, path = "") => `${APP_HOST}${home(org)}${path}`;
const onPath = (path: string) => (url: URL) => url.origin === APP && url.pathname === path;
const metadataOf = (org: string) => new RegExp(`/api/core/orgs/${esc(enc(org))}/metadata/(\\?|$)`);
const shell = (page: Page) => page.locator('[data-sidebar="sidebar"]');
const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });
const footerRow = (page: Page, name: string) =>
  shell(page).first().getByRole("button", { name, exact: true });
const step = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const progress = (page: Page, name: string) => page.getByRole("progressbar", { name, exact: true });
const homeTitle = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Chief of Staff", exact: true });
const tagsTitle = (page: Page) => page.getByRole("heading", { level: 1, name: /^Tags/ });
const logoOf = (page: Page, org: string) =>
  page.locator(`img[src$="/api/core/orgs/${enc(org)}/logo/"]`);
const upgrade = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: /^(Choose|Change) Your Plan$/ }) });
const freePlan = (page: Page) => upgrade(page).getByTestId("plan-card-free").getByRole("button");
const atCheckout = (url: URL) => url.pathname.endsWith(CHECKOUT);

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

/** The paths the page's main frame goes to, client-side moves included. */
function paths(page: Page) {
  const went: string[] = [];
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) went.push(new URL(frame.url()).pathname);
  });
  return went;
}

const userOf = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem("userData") ?? "{}") as Record<string, string>,
  );

/** The platforms list the SDK reads and stores, with `edit` applied to `org`'s entry. */
async function platformSays(context: BrowserContext, org: string, edit: (entry: Entry) => void) {
  await context.route(MEMBERSHIPS, async (route) => {
    const response = await route.fetch();
    const held = (await response.json()) as Entry[];
    for (const entry of held) if (entry.key === org) edit(entry);
    await route.fulfill({ response, json: held });
  });
}

/** Every write of the setup flow, answered here and kept: none reaches the platform. */
async function keepWrites(context: BrowserContext, org: string) {
  const writes: Write[] = [];
  const metadata = metadataOf(org);
  await context.route(
    (url) => RECORD.test(url.href) || PLATFORM_INFO.test(url.href) || metadata.test(url.href),
    async (route) => {
      const request = route.request();
      if (request.method() === "GET") return route.fallback();
      const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
      writes.push({ method: request.method(), url: request.url(), body });
      await route.fulfill({ json: body });
    },
  );
  return writes;
}

/** The setup the admin's own record holds, once the flow wrote it. */
const setupKept = (writes: Write[]) =>
  (
    writes.find((w) => RECORD.test(w.url))?.body.metadata as
      | { onboarding?: Record<string, unknown> }
      | undefined
  )?.onboarding;

/** The admin's own setup record, as the gate and the wizard read it, holding `now()` as its setup. */
async function recordSays(context: BrowserContext, now: () => unknown) {
  await context.route(RECORD, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    const json = (await response.json()) as { metadata?: Record<string, unknown> };
    const { onboarding: _, ...rest } = json.metadata ?? {};
    const onboarding = now();
    await route.fulfill({
      response,
      json: { ...json, metadata: onboarding ? { ...rest, onboarding } : rest },
    });
  });
}

/**
 * The platform's onboarding form (`null`: none) wherever the SDK reads its metadata, until the
 * member's answers replace it; the answers are kept here, as the platform would keep them.
 */
async function formSays(context: BrowserContext, org: string, form: object | null) {
  const answers: Record<string, unknown>[] = [];
  const shape = (metadata: Record<string, unknown> = {}) => {
    if (answers.length) return answers[answers.length - 1];
    const { user_onboarding_form: _form, user_onboarding_submission: _answers, ...rest } = metadata;
    return form ? { ...rest, user_onboarding_form: form } : rest;
  };
  await platformSays(context, org, (entry) => {
    entry.metadata = shape(entry.metadata);
  });
  await context.route(metadataOf(org), async (route) => {
    const request = route.request();
    if (request.method() !== "GET") {
      const body = (request.postDataJSON() ?? {}) as { metadata?: Record<string, unknown> };
      answers.push(body.metadata ?? {});
      return route.fulfill({ json: body });
    }
    const response = await route.fetch();
    const json = (await response.json()) as { metadata?: Record<string, unknown> };
    await route.fulfill({ response, json: { ...json, metadata: shape(json.metadata) } });
  });
  return answers;
}

/** The billing answer the platform gives a free-trial user on `main`. */
async function trialBilling(page: Page) {
  await page.route(BILLING, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          json: {
            platform_key: MAIN,
            free_trial: true,
            available_credits: "42",
            consumed_credits: "8",
            has_payment_method: false,
          },
        })
      : route.fallback(),
  );
}

/** A way back through the sign-in app to recruit's own address. */
function expectSignInReturn(address: string | null) {
  const back = new URL(address ?? "");
  expect(back.origin, "the sign-in app").not.toBe(APP);
  expect(back.pathname).toBe("/login");
  expect(back.searchParams.get("app")).toBe("mentor");
  expect(back.searchParams.get("redirect-to")).toBe(APP_URL);
}

/** ibl.ai's $0 sign-up for this email, coming back through the sign-in app on success and cancel alike. */
function expectCheckout(address: URL, email: string) {
  expect(address.searchParams.get("email")).toBe(email);
  expect(address.searchParams.get("cancel_url")).toBe(address.searchParams.get("redirect_url"));
  expectSignInReturn(address.searchParams.get("redirect_url"));
}

test.describe("Journey 35: the platform preview", () => {
  let org: string;
  let name: string;

  test.beforeEach(async ({ page }) => {
    org = await landOnHome(page);
    // The preview names the platform as its public read does, else by its key.
    name = (await (await crmOf(page, org)).publicSettings()).platform_name || org;
  });

  /** The community-only account on the admin's platform, once its name shows. */
  async function preview(visitor: Page) {
    await visitor.goto(at(org));
    await expect(step(visitor, name)).toBeVisible({ timeout: 60_000 });
  }

  test("house-12: a signed-in user on a platform they don't belong to sees its logo and name (its key until the name loads) and “You’re not a member of {name} yet…”, with no shell", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    const release = await hold(visitor, metadataOf(org));
    await visitor.goto(at(org));
    const title = visitor.getByRole("heading", { level: 1 });
    await expect(title).toHaveText(org, { timeout: 60_000 });
    release();
    await expect(title).toHaveText(name, { timeout: 30_000 });
    await expect(
      visitor.getByText(
        `You’re not a member of ${name} yet. Join it, or create a platform of your own.`,
        { exact: true },
      ),
    ).toBeVisible();
    await expect(logoOf(visitor, org)).toBeVisible();
    await expect(shell(visitor)).toHaveCount(0);
    await expect(mainNav(visitor)).toHaveCount(0);
  });

  test("house-13: Join {name} opens the sign-in app's join page for that platform, which returns to this address", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await visitor.route(signInApp("/join"), (route) => route.fulfill(STUB));
    await preview(visitor);
    await button(visitor, `Join ${name}`).click();
    await visitor.waitForURL(signInApp("/join"), { timeout: 30_000 });
    const sent = new URL(visitor.url()).searchParams;
    expect(sent.get("tenant")).toBe(org);
    const back = new URL(sent.get("redirect-to") ?? "");
    expect(back.origin).toBe(APP);
    expect(back.pathname).toBe(home(org));
  });

  test("house-14: Create Your Own Platform opens ibl.ai's free sign-up with their email, returning through the sign-in app to recruit", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await visitor.route(atCheckout, (route) => route.fulfill(STUB));
    await preview(visitor);
    const { user_email: email } = await userOf(visitor);
    await button(visitor, "Create Your Own Platform").click();
    await visitor.waitForURL(atCheckout, { timeout: 30_000 });
    expectCheckout(new URL(visitor.url()), email ?? "");
  });

  test("house-15: Back to My Platform opens their own platform's Home", async ({ pageAs }) => {
    const visitor = await pageAs("community");
    await preview(visitor);
    await visitor.getByRole("link", { name: "Back to My Platform", exact: true }).click();
    await visitor.waitForURL(onPath(home(MAIN)), { timeout: 30_000 });
    await expect(homeTitle(visitor)).toBeVisible({ timeout: 60_000 });
  });

  test.describe("a platform with no logo", () => {
    test.use({ allowedConsoleErrors: [/status of 404/] });

    test("house-16: a platform with no logo is previewed without one", async ({ pageAs }) => {
      const visitor = await pageAs("community");
      // No logo to be had: the platform's route says so.
      await visitor.route(LOGO, (route) => route.fulfill({ status: 404 }));
      await preview(visitor);
      await expect(logoOf(visitor, org)).toHaveCount(0);
    });
  });
});

test.describe("Journey 35: the platform preview, signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("house-17: a signed-out user opening a platform they don't belong to signs in first, with no anonymous preview", async ({
    page,
    pageAs,
  }) => {
    const org = await landOnHome(await pageAs("admin"));
    const previewed: string[] = [];
    page.on("request", (r) => {
      if (metadataOf(org).test(r.url())) previewed.push(r.url());
    });
    await page.route(signInApp("/login"), (route) => route.fulfill(STUB));
    await page.goto(at(org));
    await page.waitForURL(signInApp("/login"), { timeout: 60_000 });
    expect(new URL(page.url()).searchParams.get("tenant")).toBe(org);
    expect(previewed, "the preview's read of the platform").toEqual([]);
  });
});

test.describe("Journey 35: first run — the setup flow", () => {
  let org: string;

  test.beforeEach(async ({ page }) => {
    test.slow();
    org = await landOnHome(page);
  });

  test("house-01: an admin who has not finished setup, off `main`, is sent once a session to the setup flow, inside the shell", async ({
    page,
  }) => {
    const context = page.context();
    await keepWrites(context, org);
    await recordSays(context, () => undefined);
    await page.goto(at(org, "/prospects"));
    await page.waitForURL(onPath(`${home(org)}/onboarding`), { timeout: 60_000 });
    expect(new URL(page.url()).searchParams.get("flow")).toBe("admin");
    await expect(page.getByRole("progressbar")).toBeVisible({ timeout: 60_000 });
    await expect(mainNav(page)).toBeVisible();
    // Once a session: the next page opens as asked.
    const went = paths(page);
    await page.goto(at(org, "/tags"));
    await expect(tagsTitle(page)).toBeVisible({ timeout: 60_000 });
    expect(went.filter((path) => path.includes("/onboarding"))).toEqual([]);
  });

  test("house-02: on a platform with a readable key the flow skips the name: the sector, Invite your team, then “You’re All Set”; Complete goes Home, and Home stays Home", async ({
    page,
  }) => {
    expect(org, "the platform's key reads as a name").not.toMatch(/^[a-zA-Z0-9]{32}$/);
    const context = page.context();
    // No name of its own and no sector yet, and an admin who never set it up.
    await platformSays(context, org, (entry) => {
      entry.platform_name = "";
      if (entry.metadata) delete entry.metadata.sector;
    });
    const writes = await keepWrites(context, org);
    await recordSays(context, () => setupKept(writes));
    await page.goto(at(org));
    await page.waitForURL(onPath(`${home(org)}/onboarding`), { timeout: 60_000 });
    await expect(step(page, "What best describes your sector?")).toBeVisible({ timeout: 60_000 });
    await expect(progress(page, "Step 1 of 3")).toBeVisible();
    await expect(page.getByLabel("Organization name")).toHaveCount(0);
    await page.getByRole("radio", { name: "Higher Education" }).click();
    await button(page, "Continue").click();
    await expect(step(page, "Invite your team")).toBeVisible();
    await button(page, "Skip for now").click();
    await expect(step(page, "You’re All Set")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(`${org} is ready. Head in.`, { exact: true })).toBeVisible();
    // What the flow saved, kept here: the platform's sector, and setup done on the admin's record.
    expect(writes.find((w) => w.method === "PUT")?.body).toMatchObject({
      metadata: { sector: SECTOR },
    });
    expect(setupKept(writes)).toMatchObject({ completed: true, sector: SECTOR });
    await button(page, "Complete").click();
    await page.waitForURL(onPath(home(org)), { timeout: 60_000 });
    await expect(homeTitle(page)).toBeVisible({ timeout: 60_000 });
    // Home stays Home: on a reload, and in a new tab now that the record says setup is done.
    await page.reload();
    await expect(homeTitle(page)).toBeVisible({ timeout: 60_000 });
    const fresh = await context.newPage();
    const went = paths(fresh);
    await fresh.goto(at(org));
    await expect(homeTitle(fresh)).toBeVisible({ timeout: 60_000 });
    expect(went.filter((path) => path.includes("/onboarding"))).toEqual([]);
  });

  test("house-03: on a named platform whose sector is set only the team step and the finish remain: Step 1 of 2, no Back", async ({
    page,
  }) => {
    const context = page.context();
    await platformSays(context, org, (entry) => {
      entry.platform_name = NAMED;
      (entry.metadata ??= {}).sector = SECTOR;
    });
    const writes = await keepWrites(context, org);
    await recordSays(context, () => undefined);
    await page.goto(at(org));
    await page.waitForURL(onPath(`${home(org)}/onboarding`), { timeout: 60_000 });
    await expect(step(page, "Invite your team")).toBeVisible({ timeout: 60_000 });
    await expect(progress(page, "Step 1 of 2")).toBeVisible();
    await expect(button(page, "Back")).toHaveCount(0);
    await button(page, "Skip for now").click();
    await expect(step(page, "You’re All Set")).toBeVisible({ timeout: 30_000 });
    await expect(progress(page, "Step 2 of 2")).toBeVisible();
    await expect(page.getByText(`${NAMED} is ready. Head in.`, { exact: true })).toBeVisible();
    // The platform had both: only the admin's own record is written.
    expect(writes.map((w) => w.method)).toEqual(["PATCH"]);
  });

  test("house-04: an admin who finished setup comes back to Home and stays there", async ({
    page,
  }) => {
    // A new tab: nothing of this session's says setup was seen; the record alone decides.
    const fresh = await page.context().newPage();
    const record = fresh.waitForResponse(
      (r) => RECORD.test(r.url()) && r.request().method() === "GET",
      { timeout: 60_000 },
    );
    const went = paths(fresh);
    await fresh.goto(at(org));
    const said = (await (await record).json()) as {
      metadata?: { onboarding?: { completed?: boolean } };
    };
    expect(
      said.metadata?.onboarding?.completed,
      "the admin's first sign-in walked setup once (e2e/fixtures/sign-in.ts)",
    ).toBe(true);
    await expect(homeTitle(fresh)).toBeVisible({ timeout: 60_000 });
    await fresh.reload();
    await expect(homeTitle(fresh)).toBeVisible({ timeout: 60_000 });
    expect(went.filter((path) => path.includes("/onboarding"))).toEqual([]);
  });

  test("house-05: an admin in User mode who has not finished setup is still sent to it", async ({
    page,
  }) => {
    const context = page.context();
    await page.addInitScript((key) => localStorage.setItem(key, "1"), `recruit:user-mode:${org}`);
    await keepWrites(context, org);
    await recordSays(context, () => undefined);
    await page.goto(at(org, "/tags"));
    await page.waitForURL(onPath(`${home(org)}/onboarding`), { timeout: 60_000 });
    expect(new URL(page.url()).searchParams.get("flow")).toBe("admin");
    await expect(page.getByRole("switch", { name: "Admin mode" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  test.describe("a check that fails", () => {
    test.use({
      allowedConsoleErrors: allowConsole(
        /status of 503/,
        /data-layer/,
        RECORD,
        /^\{status: 503, data: /,
      ),
    });

    test("house-11: when the first-run check fails the page says so with Try again, and never lets the admin past", async ({
      page,
    }) => {
      const context = page.context();
      await context.route(RECORD, (route) =>
        route.request().method() === "GET"
          ? route.fulfill({ status: 503, json: { detail: "E2E: the platform is down." } })
          : route.fallback(),
      );
      await page.goto(at(org, "/tags"));
      await expect(
        page.getByRole("heading", {
          name: "Recruit couldn’t check whether this platform is set up",
          exact: true,
        }),
      ).toBeVisible({ timeout: 90_000 });
      await expect(
        page.getByText("The platform didn’t answer. Try again in a moment.", { exact: true }),
      ).toBeVisible();
      await expect(tagsTitle(page)).toHaveCount(0);
      await context.unroute(RECORD);
      await button(page, "Try again").click();
      await expect(tagsTitle(page)).toBeVisible({ timeout: 60_000 });
    });
  });
});

test.describe("Journey 35: first run — the member's form", () => {
  let org: string;

  test.beforeEach(async ({ page }) => {
    test.slow();
    org = await landOnHome(page);
  });

  test("house-06: a member whose platform's form is on and unanswered is sent to it on every visit until they answer; then “You’re All Set”, and Continue goes Home", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const answers = await formSays(member.context(), org, FORM);
    await member.goto(at(org));
    await member.waitForURL(onPath(`${home(org)}/onboarding`), { timeout: 90_000 });
    await expect(step(member, "E2E About you")).toBeVisible({ timeout: 60_000 });
    // Every visit, until they answer.
    await member.goto(at(org, "/tags"));
    await member.waitForURL(onPath(`${home(org)}/onboarding`), { timeout: 60_000 });
    await member.getByLabel(QUESTION).fill("E2E: nursing next fall.");
    await button(member, "Continue").click();
    await expect(step(member, "You’re All Set")).toBeVisible({ timeout: 30_000 });
    await expect(
      member.getByText("Thanks for your answers. Head in.", { exact: true }),
    ).toBeVisible();
    const { user_nicename: username } = await userOf(member);
    expect(answers).toHaveLength(1);
    expect(answers[0]).toMatchObject({
      user_onboarding_submission: {
        [username]: { responses: { "e2e-about": { goal: "E2E: nursing next fall." } } },
      },
    });
    await button(member, "Continue").click();
    await member.waitForURL(onPath(home(org)), { timeout: 60_000 });
    await expect(homeTitle(member)).toBeVisible({ timeout: 60_000 });
    await member.goto(at(org, "/tags"));
    await expect(tagsTitle(member)).toBeVisible({ timeout: 60_000 });
  });

  test("house-07: a member with nothing configured opens onboarding to “Nothing to set up yet”, and Continue goes Home", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    await formSays(member.context(), org, null);
    await member.goto(at(org, "/onboarding"));
    await expect(step(member, "Nothing to set up yet")).toBeVisible({ timeout: 60_000 });
    await button(member, "Continue").click();
    await member.waitForURL(onPath(home(org)), { timeout: 60_000 });
    await expect(homeTitle(member)).toBeVisible({ timeout: 60_000 });
  });

  test("house-08: an admin opening the member flow or an agent link sees the member flow, and their answers are not submitted", async ({
    page,
  }) => {
    const answers = await formSays(page.context(), org, WITH_AGENT);
    for (const path of ["/onboarding?flow=user", `/onboarding/${enc(AGENT.mentor_unique_id)}`]) {
      await page.goto(at(org, path));
      await expect(step(page, "E2E About you"), path).toBeVisible({ timeout: 60_000 });
      await page.getByLabel(QUESTION).fill("E2E: only looking.");
      await button(page, "Continue").click();
      await expect(step(page, `Meet ${AGENT.name}`), path).toBeVisible({ timeout: 30_000 });
    }
    expect(answers, "an admin's answers").toEqual([]);
  });

  test("house-09: a member who completes an agent link meets that agent on the last step, and Continue goes Home", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const answers = await formSays(member.context(), org, WITH_AGENT);
    await member.goto(at(org, `/onboarding/${enc(AGENT.mentor_unique_id)}`));
    await expect(step(member, "E2E About you")).toBeVisible({ timeout: 60_000 });
    await member.getByLabel(QUESTION).fill("E2E: the open house.");
    await button(member, "Continue").click();
    await expect(step(member, `Meet ${AGENT.name}`)).toBeVisible({ timeout: 30_000 });
    await expect(
      member.getByText("Your platform’s agent is ready when you are.", { exact: true }),
    ).toBeVisible();
    const { user_nicename: username } = await userOf(member);
    expect(answers[0]).toMatchObject({
      user_onboarding_submission: { [username]: { agent: AGENT.mentor_unique_id } },
    });
    await button(member, "Continue").click();
    await member.waitForURL(onPath(home(org)), { timeout: 60_000 });
    await expect(homeTitle(member)).toBeVisible({ timeout: 60_000 });
  });

  test("house-10: Back on the last step of either flow returns the step before it", async ({
    page,
    pageAs,
  }) => {
    // The setup flow on a named platform with its sector: the team step comes just before.
    const context = page.context();
    await platformSays(context, org, (entry) => {
      entry.platform_name = NAMED;
      (entry.metadata ??= {}).sector = SECTOR;
    });
    await keepWrites(context, org);
    await recordSays(context, () => undefined);
    await page.goto(at(org, "/onboarding?flow=admin"));
    await expect(step(page, "Invite your team")).toBeVisible({ timeout: 60_000 });
    await button(page, "Skip for now").click();
    await expect(step(page, "You’re All Set")).toBeVisible({ timeout: 30_000 });
    await button(page, "Back").click();
    await expect(step(page, "Invite your team")).toBeVisible();

    // The member's form: its question comes just before.
    const member = await pageAs("member");
    await formSays(member.context(), org, FORM);
    await member.goto(at(org, "/onboarding"));
    await expect(step(member, "E2E About you")).toBeVisible({ timeout: 60_000 });
    await member.getByLabel(QUESTION).fill("E2E: back and forth.");
    await button(member, "Continue").click();
    await expect(step(member, "You’re All Set")).toBeVisible({ timeout: 30_000 });
    await button(member, "Back").click();
    await expect(step(member, "E2E About you")).toBeVisible();
  });
});

test.describe("Journey 35: the trial on the community platform", () => {
  test("house-18: a user holding only the community platform signs in to `/platform/main` in the shell, with the admin footer rows", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await landOnHome(visitor);
    // Signed in again: the sign-in app hands the session back, and nothing else is kept.
    const data = await sessionPayload(visitor);
    await visitor.evaluate(() => localStorage.clear());
    await visitor.goto(landing(data));
    await visitor.waitForURL(onPath(home(MAIN)), { timeout: 90_000 });
    await expect(mainNav(visitor)).toBeVisible({ timeout: 60_000 });
    for (const row of FOOTER.slice(1)) await expect(footerRow(visitor, row), row).toBeVisible();
  });

  test("house-19: on a trial every footer row, Notifications included, opens the upgrade dialog, and Esc closes it", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await visitor.goto(at(MAIN, "/tags"));
    for (const row of FOOTER) {
      await footerRow(visitor, row).click({ timeout: 60_000 });
      await expect(upgrade(visitor), row).toBeVisible({ timeout: 30_000 });
      await visitor.keyboard.press("Escape");
      await expect(upgrade(visitor), row).toBeHidden();
    }
  });

  test("house-20: Upgrade for free opens ibl.ai's free checkout with their email, and success and cancel both return through the sign-in app to recruit", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await visitor.route(atCheckout, (route) => route.fulfill(STUB));
    await visitor.goto(at(MAIN, "/tags"));
    // Settled first: the page loads twice on arrival.
    await expect(footerRow(visitor, "Invites")).toBeVisible({ timeout: 60_000 });
    const { user_email: email } = await userOf(visitor);
    await footerRow(visitor, "Invites").click();
    await expect(freePlan(visitor)).toHaveText("Upgrade for free");
    await freePlan(visitor).click();
    await visitor.waitForURL(atCheckout, { timeout: 30_000 });
    expectCheckout(new URL(visitor.url()), email ?? "");
  });

  test("house-21: a cancelled checkout comes back the same way, still on their old platform", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await visitor.route(atCheckout, (route) => route.fulfill(STUB));
    await visitor.goto(at(MAIN, "/tags"));
    // Settled first: the page loads twice on arrival.
    await expect(footerRow(visitor, "Invites")).toBeVisible({ timeout: 60_000 });
    const data = await sessionPayload(visitor);
    await footerRow(visitor, "Invites").click();
    await freePlan(visitor).click();
    await visitor.waitForURL(atCheckout, { timeout: 30_000 });
    const sent = new URL(visitor.url()).searchParams;
    expect(sent.get("cancel_url")).toBe(sent.get("redirect_url"));
    expectSignInReturn(sent.get("cancel_url"));
    // The sign-in app hands the same session back: no platform was made, so `main` it is.
    await visitor.goto(landing(data));
    await visitor.waitForURL(onPath(home(MAIN)), { timeout: 90_000 });
    await expect(mainNav(visitor)).toBeVisible({ timeout: 60_000 });
  });

  test("house-22: a trial user's credit badge on a desktop shows their credits, and its panel names the plan Trial with Upgrade", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await trialBilling(visitor);
    await visitor.goto(at(MAIN, "/tags"));
    const badge = visitor.getByTestId("credit-balance-trigger");
    await expect(badge).toHaveAccessibleName("42 credits remaining", { timeout: 60_000 });
    await badge.click();
    const panel = visitor.getByTestId("credit-balance-panel");
    await expect(panel.getByTestId("credit-balance-remaining")).toHaveText("42 Credits");
    await expect(panel.getByTestId("credit-balance-plan-badge")).toHaveText("Trial");
    await expect(panel.getByRole("button", { name: "Upgrade", exact: true })).toBeVisible();
  });

  test("house-23: Upgrade opens the plan picker with the community platform's plans, whose checkouts return through the sign-in app to recruit", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await trialBilling(visitor);
    await visitor.goto(at(MAIN, "/tags"));
    await visitor.getByTestId("credit-balance-trigger").click({ timeout: 60_000 });
    const asked = visitor.waitForRequest(PRICING, { timeout: 30_000 });
    await visitor
      .getByTestId("credit-balance-panel")
      .getByRole("button", { name: "Upgrade", exact: true })
      .click();
    const session = new URL((await asked).url());
    expect(session.pathname).toContain(`/platforms/${enc(MAIN)}/stripe/pricing-page-session/`);
    expect(session.searchParams.get("source_platform_key")).toBe(MAIN);
    expectSignInReturn(session.searchParams.get("redirect_url"));
    await expect(upgrade(visitor)).toBeVisible();
    await expect(upgrade(visitor).locator('[data-testid^="plan-card-"]').first()).toBeVisible({
      timeout: 30_000,
    });
  });
});

test.describe("Journey 35: a pricing table (402)", () => {
  // The SDK logs the platform's refusal of the turn.
  test.use({ allowedConsoleErrors: [/\[ws-message\] Error received/] });

  test("house-24: when the platform answers with a pricing table (402), the upgrade dialog opens", async ({
    page,
    pageAs,
  }) => {
    test.slow();
    const org = await landOnHome(page);
    await chiefOf(page, await crmOf(page, org), org);
    const member = await pageAs("member");
    // The platform turns the member's question away: out of credits, with its pricing table.
    await member.routeWebSocket(CHAT, (ws) => {
      ws.onMessage((message) => {
        let sent: { prompt?: string; session_id?: string };
        try {
          sent = JSON.parse(String(message)) as typeof sent;
        } catch {
          return;
        }
        if (!sent.prompt) return;
        ws.send(
          JSON.stringify({
            session_id: sent.session_id,
            status_code: 402,
            error: "E2E: no credits left.",
            pricing_table: {
              pricing_table_id: "prctbl_e2e",
              publishable_key: "pk_test_e2e",
              client_reference_id: "e2e",
            },
          }),
        );
      });
    });
    await member.goto(at(org));
    const ask = member.locator("#main-content").getByLabel("Ask anything", { exact: true });
    await expect(ask).toBeEnabled({ timeout: 90_000 });
    await ask.fill("E2E: who should we write to today?");
    await ask.press("Enter");
    await expect(upgrade(member)).toBeVisible({ timeout: 30_000 });
  });
});
