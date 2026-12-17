/**
 * Journey 38 — Out of credits (spec 002, US1–US3): every refusal for spent credits reaches one
 * handler, which opens the role's next step once: the admin's plan picker on the page, cred-07's
 * notice where the platform has no paywall, "Choose Your Plan", the contact notice or the Apple
 * notice. Refusals are made by routing the chat socket and the REST answers, and the billing read,
 * the plans and a plan change are answered here: no credits are spent and no plan changes.
 */
import type { Page } from "@playwright/test";
import { allowConsole, expect, test } from "../fixtures/test";
import { crmOf, type Crm } from "../fixtures/crm";
import { change, chiefOf } from "../fixtures/agents";
import { BASIS, candidate, keptStudent } from "../fixtures/found";
import { inShell, openedOutside } from "../fixtures/shell";
import { defaultFunnel, recruitOf, recruitTurns } from "../fixtures/visitor";
import { APP, APP_HOST, MAIN, home, landOnHome } from "../fixtures/session";
import { REPEAT_WINDOW_MS } from "../../lib/iblai/credits";

const CHAT = /\/ws\/langflow\//;
const PLATFORMS = /\/api\/core\/users\/platforms\//;
const BILLING = /\/api\/billing\/account\/(\?|$)/;
const TRANSACTIONS = /\/api\/billing\/transactions\/(\?|$)/;
const PRICING = /\/api\/service\/platforms\/[^/]+\/stripe\/pricing-page-session\//;
const CHANGE = /\/api\/service\/platforms\/[^/]+\/stripe\/plans\/change\//;
const SESSIONS = /\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/sessions\/$/;
const TRAIN = /\/api\/ai-index\/orgs\/[^/]+\/users\/[^/]+\/documents\/train\/$/;
const NO_CREDITS = "E2E: no credits left.";
const SUPPORT = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@ibl.ai";
const ADMIN_TOAST = "You've run out of credits. Add credits to continue.";
const MEMBER_TOAST = "Your organization has run out of credits.";
const TRIAL_TOAST = "You've run out of your free trial credits. Pick a plan to continue.";
const ADVERTISED_TOAST = "Your organization has run out of credits. Pick a plan to continue.";
const RESTRICTED = "This action requires a subscription which happens outside the app";
const PLATFORM_SUPPORT = "e2e-support@example.edu";
const PLAN_FAILED = "Recruit couldn’t read this platform’s plan. Try again in a moment.";

const at = (org: string, path = "") => `${APP_HOST}${home(org)}${path}`;
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const picker = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: /^(Choose|Change) Your Plan$/ }) });
const card = (page: Page, key: string) => picker(page).getByTestId(`plan-card-${key}`);
/** “Choose Your Plan”: a refusal's picker, and the house gate's with “Upgrade for free”. */
const choose = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: "Choose Your Plan", exact: true }) });
const freeCard = (page: Page) => choose(page).getByTestId("plan-card-free").getByRole("button");
const contactNotice = (page: Page) =>
  page.getByRole("dialog", { name: "Your organization has run out of credits" });
const marked = (page: Page) => picker(page).getByRole("button", { name: "Current Plan" });
const addCredits = (page: Page) =>
  picker(page).getByRole("button", { name: "Add One-Time Credits", exact: true });
// An open dialog hides the top bar from the accessibility tree; the switch is still on screen.
const adminSwitch = (page: Page) =>
  page.getByRole("switch", { name: "Admin mode", includeHidden: true });
const account = (page: Page) => page.getByRole("dialog", { name: "Organization settings" });
const badgePlan = async (page: Page) => {
  await page.getByTestId("credit-balance-trigger").click();
  return page.getByTestId("credit-balance-panel").getByTestId("credit-balance-plan-badge");
};

type Billing = {
  plan_key: string | null;
  plan_name?: string;
  free_trial?: boolean;
  platform?: string;
};
const PRO: Billing = { plan_key: "premium", plan_name: "Pro" };
const MAX: Billing = { plan_key: "max", plan_name: "Max" };

/** The admin's platform behind a paywall: the platforms list this context's next load stores says so. */
async function behindPaywall(page: Page) {
  await page.route(PLATFORMS, async (route) => {
    const response = await route.fetch();
    const all = (await response.json()) as { key: string }[];
    await route.fulfill({
      response,
      json: all.map((p) => (p.key === MAIN ? p : { ...p, show_paywall: true })),
    });
  });
}

/** The platform's billing answer, as `now()` gives it when asked; `"fail"` answers 500. */
async function billing(page: Page, now: () => Billing | "fail") {
  // Account › Billing lists the credits bought; the throwaway platform has no credit account.
  await page.route(TRANSACTIONS, (route) => route.fulfill({ json: [] }));
  await page.route(BILLING, (route) => {
    const plan = now();
    if (plan === "fail")
      return route.fulfill({ status: 500, json: { detail: "E2E: billing down." } });
    const key = new URL(route.request().url()).searchParams.get("platform_key");
    return route.fulfill({
      json: {
        platform_key: plan.platform ?? key,
        free_trial: !!plan.free_trial,
        plan_key: plan.plan_key,
        plan_name: plan.plan_name ?? null,
        available_credits: "0",
        has_credits: false,
        has_payment_method: true,
      },
    });
  });
}

/** The main platform's plans, as its pricing session lists them. */
async function plans(page: Page) {
  const plan = (key: string, name: string, price: number) => ({
    key,
    name,
    checkout_url: `https://checkout.stripe.com/c/pay/e2e-${key}`,
    price_amount: price,
    price_currency: "usd",
    price_interval: "month",
    price_interval_count: 1,
  });
  await page.route(PRICING, (route) =>
    route.fulfill({
      json: {
        client_reference_id: "e2e",
        plans: [plan("free", "Free", 0), plan("premium", "Pro", 20), plan("max", "Max", 100)],
      },
    }),
  );
}

/** Every Chief of Staff turn refused for credits, as the platform's socket refuses it. */
async function refuseTurns(page: Page) {
  await page.routeWebSocket(CHAT, (ws) => {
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
        }),
      );
    });
  });
}

/** The platform refuses every new conversation with this 402 body; other calls pass. */
async function refuseConversations(page: Page, body: Record<string, unknown>) {
  await page.route(SESSIONS, (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 402, json: body })
      : route.continue(),
  );
}

let serial = 0;
/** A student kept from a shortlist, whose record offers Enrich from Instagram. */
function foundStudent(crm: Crm) {
  // An Instagram handle: letters, digits and dots.
  const code = `${Date.now().toString(36)}${++serial}`;
  return keptStudent(crm, candidate(`E2E Cred Student ${code}`, `e2e.cred.${code}`));
}

/** Enrich from Instagram on the student's record. */
async function enrichOn(page: Page, org: string, id: string) {
  await page.goto(at(org, `/prospects/${id}`));
  await page
    .locator("#main-content")
    .getByRole("button", { name: "Enrich from Instagram", exact: true })
    .click({ timeout: 60_000 });
}

/** Lands the admin on their platform with its Chief of Staff set up; returns its key. */
async function adminPlatform(page: Page): Promise<string> {
  const org = await landOnHome(page);
  await chiefOf(page, await crmOf(page, org), org);
  return org;
}

/** Asks the Chief of Staff on Home, whose turn the platform refuses. */
async function ask(page: Page, org: string) {
  await page.goto(at(org));
  const box = page.locator("#main-content").getByLabel("Ask anything", { exact: true });
  await expect(box).toBeEnabled({ timeout: 90_000 });
  await box.fill("E2E: who should we write to today?");
  await box.press("Enter");
}

/** Sets the Admin switch; an admin's mode is kept per platform. */
async function setAdminMode(page: Page, on: boolean) {
  await expect(adminSwitch(page)).toBeVisible({ timeout: 30_000 });
  if ((await adminSwitch(page).isChecked()) !== on) await adminSwitch(page).click();
  await expect(adminSwitch(page)).toHaveAttribute("aria-checked", String(on));
}

/** The platform `org` in the platforms list this context's next load stores, changed by `change`. */
async function platformSays(
  page: Page,
  org: string,
  change: (p: Record<string, unknown>) => Record<string, unknown>,
) {
  await page.route(PLATFORMS, async (route) => {
    const response = await route.fetch();
    const all = (await response.json()) as Record<string, unknown>[];
    await route.fulfill({ response, json: all.map((p) => (p.key === org ? change(p) : p)) });
  });
}

/** Opens `path` twice: the second load reads the platforms list the first one stored. */
async function settle(page: Page, url: string) {
  for (let i = 0; i < 2; i++) {
    await page.goto(url);
    await expect(page.locator("#main-content")).toBeVisible({ timeout: 60_000 });
  }
}

/** Another refusal, as recruit's own calls hand one to the page's handler. */
const refuseAgain = (page: Page) =>
  page.evaluate(() =>
    document.dispatchEvent(
      new CustomEvent("creditsexhausted", { detail: { type: "credits.exhausted" } }),
    ),
  );

/** Past the handler's repeat window, which drops a refusal as the echo of the last one let through. */
const pastRepeatWindow = (page: Page) => page.waitForTimeout(REPEAT_WINDOW_MS + 100);

/** The addresses of the tabs and windows the page opens from now on (axe's own page is the context's). */
function opened(page: Page): () => string[] {
  const popups: Page[] = [];
  page.on("popup", (p) => popups.push(p));
  return () => popups.map((p) => p.url());
}

test.describe("Journey 38: Out of credits — an admin behind a paywall (US1)", () => {
  // The SDK logs the platform's refusal of the turn.
  test.use({ allowedConsoleErrors: [/\[ws-message\] Error received/] });

  test("cred-01: an admin on a platform with billing on, refused a Chief of Staff turn for credits, sees the SDK’s toast and the plan picker over the same page, in change mode", async ({
    page,
  }) => {
    await behindPaywall(page);
    await billing(page, () => PRO);
    await plans(page);
    const org = await adminPlatform(page);
    await refuseTurns(page);
    const tabs = opened(page);
    await ask(page, org);
    await expect(toast(page, ADMIN_TOAST)).toBeVisible({ timeout: 30_000 });
    await expect(picker(page)).toBeVisible();
    await expect(picker(page).getByRole("heading", { name: "Change Your Plan" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(home(org));
    expect(tabs(), "no other tab or app").toEqual([]);
  });

  test("cred-02: in change mode the platform’s plan reads “Current Plan”, and a platform on the main platform’s free trial has no card marked", async ({
    page,
  }) => {
    let plan = PRO;
    await behindPaywall(page);
    await billing(page, () => plan);
    await plans(page);
    const org = await adminPlatform(page);
    await refuseTurns(page);
    await ask(page, org);
    await expect(card(page, "premium").getByRole("button", { name: "Current Plan" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(marked(page)).toHaveCount(1);
    // On the main platform's free trial nothing is marked: the SDK's trial picker.
    plan = { plan_key: "free", free_trial: true, platform: MAIN };
    await ask(page, org);
    await expect(picker(page).getByRole("heading", { name: "Choose Your Plan" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(card(page, "max")).toBeVisible();
    await expect(marked(page)).toHaveCount(0);
  });

  test("cred-03: a plan change the platform confirms shows in the credit badge and the picker without a reload", async ({
    page,
  }) => {
    let plan = PRO;
    const changes: { url: string; body: unknown }[] = [];
    await behindPaywall(page);
    await billing(page, () => plan);
    await plans(page);
    // The platform confirms the change; nothing reaches Stripe.
    await page.route(CHANGE, (route) => {
      changes.push({ url: route.request().url(), body: route.request().postDataJSON() });
      plan = MAX;
      return route.fulfill({ json: { status: "updated" } });
    });
    const org = await adminPlatform(page);
    await refuseTurns(page);
    await ask(page, org);
    await page.evaluate(() => Object.assign(window, { e2eSamePage: true }));
    await card(page, "max").getByRole("button").click({ timeout: 30_000 });
    await expect(toast(page, "You're now on the Max plan.")).toBeVisible({ timeout: 30_000 });
    expect(changes).toHaveLength(1);
    expect(new URL(changes[0].url).pathname).toContain(`/platforms/${MAIN}/stripe/plans/change/`);
    expect(changes[0].body).toMatchObject({ plan_key: "max" });
    await expect(picker(page)).toBeHidden();
    await expect(await badgePlan(page)).toHaveText("Max");
    await page.keyboard.press("Escape");
    // The change took under a second: a refusal now would read as the first one's echo.
    await pastRepeatWindow(page);
    await refuseAgain(page);
    await expect(card(page, "max").getByRole("button", { name: "Current Plan" })).toBeVisible({
      timeout: 30_000,
    });
    expect(await page.evaluate(() => "e2eSamePage" in window), "no reload").toBe(true);
  });

  test("cred-04: Add One-Time Credits closes the picker, turns Admin mode on if it was off, and opens Account on Billing", async ({
    page,
  }) => {
    await behindPaywall(page);
    await billing(page, () => PRO);
    await plans(page);
    const org = await adminPlatform(page);
    await refuseTurns(page);
    await ask(page, org);
    await expect(adminSwitch(page)).toBeChecked();
    await addCredits(page).click({ timeout: 30_000 });
    await expect(picker(page)).toBeHidden();
    await expect(account(page)).toBeVisible();
    await expect(
      account(page).getByRole("button", { name: "Billing", exact: true }).first(),
    ).toHaveAttribute("aria-current", "page");
    await expect(adminSwitch(page)).toBeChecked();
  });

  test("cred-05: an admin in User mode gets the same picker and stays in User mode until Add One-Time Credits", async ({
    page,
  }) => {
    await behindPaywall(page);
    await billing(page, () => PRO);
    await plans(page);
    const org = await adminPlatform(page);
    await page.goto(at(org));
    await setAdminMode(page, false);
    await refuseTurns(page);
    try {
      await ask(page, org);
      await expect(card(page, "premium").getByRole("button", { name: "Current Plan" })).toBeVisible(
        {
          timeout: 30_000,
        },
      );
      await expect(adminSwitch(page)).not.toBeChecked();
      await addCredits(page).click();
      await expect(picker(page)).toBeHidden();
      await expect(adminSwitch(page)).toBeChecked();
      await expect(
        account(page).getByRole("button", { name: "Billing", exact: true }).first(),
      ).toHaveAttribute("aria-current", "page");
    } finally {
      // The mode is kept per platform: leave the admin in Admin mode for the journeys after.
      await page.evaluate((key) => localStorage.removeItem(`recruit:user-mode:${key}`), org);
    }
  });

  test.describe("an unreadable plan", () => {
    test.use({
      allowedConsoleErrors: allowConsole(
        /\[ws-message\] Error received/,
        /status of 500 .*\/api\/billing\/account\//,
        /"url":"\/api\/billing\/account\/"/,
        /^\{status: 500, data: /,
      ),
    });

    test("cred-06: when the platform’s plan can’t be read, a message says so and no picker opens", async ({
      page,
    }) => {
      await behindPaywall(page);
      await billing(page, () => "fail");
      await plans(page);
      const org = await adminPlatform(page);
      await refuseTurns(page);
      await ask(page, org);
      await expect(toast(page, PLAN_FAILED)).toBeVisible({ timeout: 30_000 });
      await expect(picker(page)).toHaveCount(0);
    });
  });
});

test.describe("Journey 38: Out of credits — an admin with no paywall (US1)", () => {
  test.use({ allowedConsoleErrors: [/\[ws-message\] Error received/] });

  test("cred-07: an admin on a platform with no paywall gets a notice that ibl.ai adds its credits, with Contact ibl.ai mailing the support address, and no other app opens", async ({
    page,
  }) => {
    // The throwaway platform as it is: no paywall.
    const org = await adminPlatform(page);
    await refuseTurns(page);
    const tabs = opened(page);
    const away: string[] = [];
    page.on("request", (r) => {
      if (r.isNavigationRequest() && new URL(r.url()).origin !== APP) away.push(r.url());
    });
    await ask(page, org);
    const notice = page.getByRole("alertdialog", { name: /is out of credits$/ });
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await expect(notice).toContainText("ibl.ai adds this platform’s credits.");
    const contact = notice.getByRole("link", { name: "Contact ibl.ai", exact: true });
    const mail = new URL((await contact.getAttribute("href")) ?? "");
    expect(mail.protocol).toBe("mailto:");
    expect(mail.pathname).toBe(SUPPORT);
    expect(mail.searchParams.get("subject")).toMatch(/^Out of credits: /);
    expect(mail.searchParams.get("body")).toContain(`(${org})`);
    await expect(picker(page)).toHaveCount(0);
    await notice.getByRole("button", { name: "Close", exact: true }).click();
    await expect(notice).toBeHidden();
    expect(tabs(), "no other tab or app").toEqual([]);
    expect(away, "no other app").toEqual([]);
  });
});

test.describe("Journey 38: Out of credits — refusals outside the chat (US2)", () => {
  test.describe("recruit's own agent calls", () => {
    test.use({ allowedConsoleErrors: [/status of 402 .*\/sessions\//] });

    test("cred-08: a refusal of recruit’s own agent calls (a page draft, an enrichment) keeps its local error and opens the role’s next step once", async ({
      page,
    }) => {
      test.slow();
      await behindPaywall(page);
      await billing(page, () => PRO);
      await plans(page);
      const org = await landOnHome(page);
      const crm = await crmOf(page, org);
      await chiefOf(page, crm, org);
      await recruitOf(page, crm, org);
      await defaultFunnel(crm);
      // Why the school may write: Enrich asks nothing of the platform without it.
      const restoreBasis = await change(crm, { foundBasis: BASIS });
      const student = await foundStudent(crm);
      try {
        // An enrichment: the platform refuses the conversation.
        await refuseConversations(page, { error: NO_CREDITS });
        await enrichOn(page, org, student.id);
        await expect(toast(page, `Not enriched: ${NO_CREDITS}`)).toBeVisible({ timeout: 30_000 });
        await expect(
          card(page, "premium").getByRole("button", { name: "Current Plan" }),
        ).toBeVisible({
          timeout: 30_000,
        });
        await expect(toast(page, ADMIN_TOAST)).toHaveCount(1);
        await page.keyboard.press("Escape");
        await expect(picker(page)).toHaveCount(0);
        await expect(toast(page, ADMIN_TOAST)).toHaveCount(0, { timeout: 15_000 });

        // A page draft: the conversation starts and the socket refuses the turn.
        await page.unroute(SESSIONS);
        await recruitTurns(page, { error: NO_CREDITS, status: 402 });
        await page.goto(at(org, "/landing-pages?new=1"));
        const dialog = page.getByRole("dialog", { name: "New landing page" });
        await dialog
          .getByRole("textbox", { name: "From a brief" })
          .fill("E2E: an open house in March.");
        await dialog.getByRole("button", { name: "Draft the page" }).click({ timeout: 60_000 });
        await expect(
          toast(page, "Recruit could not draft this page. The platform refused the request."),
        ).toBeVisible({ timeout: 60_000 });
        await expect(
          card(page, "premium").getByRole("button", { name: "Current Plan" }),
        ).toBeVisible({
          timeout: 30_000,
        });
        await expect(toast(page, ADMIN_TOAST)).toHaveCount(1);
        await expect(picker(page)).toHaveCount(1);
      } finally {
        await crm.call("DELETE", `/persons/${student.id}/`);
        await restoreBasis();
      }
    });

    test("cred-11: an item paywall’s 402 is not handled as spent credits", async ({ page }) => {
      test.slow();
      const org = await landOnHome(page);
      const crm = await crmOf(page, org);
      await chiefOf(page, crm, org);
      const restoreBasis = await change(crm, { foundBasis: BASIS });
      const student = await foundStudent(crm);
      try {
        await refuseConversations(page, {
          error: "E2E: this agent is paid for.",
          has_access: false,
          item_type: "mentor",
        });
        await enrichOn(page, org, student.id);
        await expect(toast(page, "Not enriched: E2E: this agent is paid for.")).toBeVisible({
          timeout: 30_000,
        });
        await expect(toast(page, ADMIN_TOAST)).toHaveCount(0);
        await expect(picker(page)).toHaveCount(0);
        await expect(page.getByRole("alertdialog")).toHaveCount(0);
        // Off the record before it goes: an open record reads it again.
        await page.goto(at(org, "/tags"));
      } finally {
        await crm.call("DELETE", `/persons/${student.id}/`);
        await restoreBasis();
      }
    });
  });

  test.describe("an SDK settings tab", () => {
    test.use({
      allowedConsoleErrors: allowConsole(
        /status of 402 .*\/documents\/train\//,
        /"url":"\/api\/ai-index\/orgs\/[^/]+\/users\/[^/]+\/documents\/train\/"/,
        /^\{status: 402, data: /,
        /^\[data-layer\] API error: .*"status":402/,
        // The upload's own logs of the same refusal.
        /^\{"status":402,"data":\{"error":"E2E: no credits left\."\}\}/,
        /^\{"tenant":"[^"]+","error":\{"status":402,/,
      ),
    });

    test("cred-09: an admin refused in an SDK settings tab gets the same picker once, and no other app opens", async ({
      page,
    }) => {
      test.slow();
      await behindPaywall(page);
      await billing(page, () => PRO);
      await plans(page);
      const org = await landOnHome(page);
      await recruitOf(page, await crmOf(page, org), org);
      await page.route(TRAIN, (route) =>
        route.request().method() === "POST"
          ? route.fulfill({ status: 402, json: { error: NO_CREDITS } })
          : route.continue(),
      );
      await page.goto(at(org, "/recruit"));
      const main = page.locator("#main-content");
      await main.getByRole("tab", { name: "Sources", exact: true }).click({ timeout: 60_000 });
      await expect(main.getByRole("heading", { name: "Datasets", exact: true })).toBeVisible({
        timeout: 60_000,
      });
      const tabs = opened(page);
      await main.getByRole("button", { name: "Add Resource" }).click();
      await page
        .getByRole("dialog", { name: "Add Resources" })
        .getByRole("button", { name: "TXT", exact: true })
        .click();
      const upload = page.getByRole("dialog").filter({ hasText: "Maximum file size: 50 MB" });
      await upload.locator('input[type="file"]').setInputFiles({
        name: "e2e-cred-refused.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("E2E: a document the platform refuses for credits."),
      });
      await upload.getByRole("button", { name: "Submit", exact: true }).click();
      // The data layer asks five more times before it hands a 402 on (about 31 s).
      await expect(card(page, "premium").getByRole("button", { name: "Current Plan" })).toBeVisible(
        {
          timeout: 90_000,
        },
      );
      await expect(toast(page, ADMIN_TOAST)).toHaveCount(1);
      await expect(picker(page)).toHaveCount(1);
      expect(tabs(), "no other tab or app").toEqual([]);
    });
  });

  test("cred-10: one refusal arriving twice within a second opens the next step once", async ({
    page,
  }) => {
    await behindPaywall(page);
    await billing(page, () => PRO);
    await plans(page);
    const org = await landOnHome(page);
    await page.goto(at(org, "/tags"));
    await expect(adminSwitch(page)).toBeVisible({ timeout: 60_000 });
    await page.evaluate(() => {
      for (let i = 0; i < 2; i++)
        document.dispatchEvent(
          new CustomEvent("creditsexhausted", { detail: { type: "credits.exhausted" } }),
        );
    });
    await expect(card(page, "premium").getByRole("button", { name: "Current Plan" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(toast(page, ADMIN_TOAST)).toHaveCount(1);
    await expect(picker(page)).toHaveCount(1);
  });

  test("cred-12: a refusal while a next step is open stacks no second dialog", async ({
    page,
    pageAs,
  }) => {
    const org = await landOnHome(page);
    const member = await pageAs("member");
    await member.goto(at(org, "/tags"));
    await expect(member.locator("#main-content")).toBeVisible({ timeout: 60_000 });
    const notice = member.getByRole("dialog", { name: "Your organization has run out of credits" });
    await refuseAgain(member);
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await expect(toast(member, MEMBER_TOAST)).toHaveCount(1);
    // Past the repeat window, with the notice still open.
    await pastRepeatWindow(member);
    await refuseAgain(member);
    await member.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    await expect(member.getByRole("dialog")).toHaveCount(1);
    await expect(toast(member, MEMBER_TOAST)).toHaveCount(1);
    // Closed, the next refusal opens it again.
    await notice.getByRole("button", { name: "Close" }).click();
    await expect(notice).toBeHidden();
    await refuseAgain(member);
    await expect(notice).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("Journey 38: Out of credits — members and trial users (US3)", () => {
  test("cred-13: a member out of credits gets the SDK’s contact-your-admin notice, whose Contact Now mails the platform’s support address", async ({
    page,
    pageAs,
  }) => {
    const org = await landOnHome(page);
    const member = await pageAs("member");
    await platformSays(member, org, (p) => ({
      ...p,
      metadata: { ...(p.metadata as object), support_email: PLATFORM_SUPPORT },
    }));
    await settle(member, at(org, "/tags"));
    // The mail client opens through `window.open`: kept here instead.
    await member.evaluate(() => {
      const opened: string[] = [];
      Object.assign(window, { e2eOpened: opened });
      window.open = ((url?: string | URL) => {
        opened.push(String(url));
        return null;
      }) as typeof window.open;
    });
    await refuseAgain(member);
    await expect(contactNotice(member)).toBeVisible({ timeout: 30_000 });
    await expect(toast(member, MEMBER_TOAST)).toHaveCount(1);
    await contactNotice(member)
      .getByRole("button", { name: /^Contact Now/ })
      .click();
    await expect(contactNotice(member)).toBeHidden();
    const sent = await member.evaluate(
      () => (window as unknown as { e2eOpened: string[] }).e2eOpened,
    );
    expect(sent).toHaveLength(1);
    const mail = new URL(sent[0]);
    expect(mail.protocol).toBe("mailto:");
    expect(mail.pathname).toBe(PLATFORM_SUPPORT);
  });

  test.describe("a refusal in the chat", () => {
    // The SDK logs the platform's refusal of the turn.
    test.use({ allowedConsoleErrors: [/\[ws-message\] Error received/] });

    test("cred-14: a refusal carrying a pricing table, or a trial user’s, opens the SDK’s “Choose Your Plan” with the main platform’s cards, not “Upgrade for free”", async ({
      page,
      pageAs,
    }) => {
      test.slow();
      const org = await adminPlatform(page);
      // A member's turn refused with the pricing table the platform sends an account owner.
      const member = await pageAs("member");
      await plans(member);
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
              error: NO_CREDITS,
              pricing_table: {
                pricing_table_id: "prctbl_e2e",
                publishable_key: "pk_test_e2e",
                client_reference_id: "e2e",
              },
            }),
          );
        });
      });
      await ask(member, org);
      await expect(choose(member)).toBeVisible({ timeout: 30_000 });
      await expect(toast(member, TRIAL_TOAST)).toHaveCount(1);
      await expect(choose(member).getByTestId("plan-card-premium")).toBeVisible({
        timeout: 30_000,
      });
      await expect(freeCard(member)).not.toHaveText("Upgrade for free");

      // A trial user on the community platform, refused.
      const visitor = await pageAs("community");
      await plans(visitor);
      await settle(visitor, at(MAIN, "/tags"));
      await refuseAgain(visitor);
      await expect(choose(visitor)).toBeVisible({ timeout: 30_000 });
      await expect(toast(visitor, TRIAL_TOAST)).toHaveCount(1);
      await expect(choose(visitor).getByTestId("plan-card-premium")).toBeVisible({
        timeout: 30_000,
      });
      await expect(freeCard(visitor)).not.toHaveText("Upgrade for free");
    });
  });

  test("cred-15: a member of a platform flagged as advertising gets the same “Choose Your Plan”", async ({
    page,
    pageAs,
  }) => {
    const org = await landOnHome(page);
    const member = await pageAs("member");
    await plans(member);
    // The SDK reads the flag from the platform's metadata in the list.
    await platformSays(member, org, (p) => ({
      ...p,
      metadata: { ...(p.metadata as object), is_advertising: true },
    }));
    await settle(member, at(org, "/tags"));
    await refuseAgain(member);
    await expect(choose(member)).toBeVisible({ timeout: 30_000 });
    await expect(toast(member, ADVERTISED_TOAST)).toHaveCount(1);
    await expect(choose(member).getByTestId("plan-card-premium")).toBeVisible({ timeout: 30_000 });
    await expect(freeCard(member)).not.toHaveText("Upgrade for free");
    await expect(contactNotice(member)).toHaveCount(0);
  });

  test("cred-16: a build that may not sell in the app shows the SDK’s Apple notice instead of any checkout", async ({
    pageAs,
  }) => {
    const ios = await pageAs("community");
    await inShell(ios, { os: "ios" });
    await settle(ios, at(MAIN, "/tags"));
    await refuseAgain(ios);
    const restriction = ios.getByRole("dialog", { name: RESTRICTED });
    await expect(restriction).toBeVisible({ timeout: 30_000 });
    await expect(choose(ios)).toHaveCount(0);
    await restriction.getByRole("button", { name: "OK", exact: true }).click();
    await expect(restriction).toHaveCount(0);
    expect(await openedOutside(ios)).toEqual([]);
  });

  test("cred-17: after a “Choose Your Plan” was closed, a trial user’s footer row or sample write opens “Upgrade for free”", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await plans(visitor);
    await settle(visitor, at(MAIN, "/tags"));
    const invites = visitor
      .locator('[data-sidebar="sidebar"]')
      .first()
      .getByRole("button", { name: "Invites", exact: true });
    await expect(invites).toBeVisible({ timeout: 60_000 });
    await refuseAgain(visitor);
    await expect(choose(visitor)).toBeVisible({ timeout: 30_000 });
    await expect(freeCard(visitor)).not.toHaveText("Upgrade for free", { timeout: 30_000 });
    await visitor.keyboard.press("Escape");
    await expect(choose(visitor)).toHaveCount(0);
    await invites.click();
    await expect(freeCard(visitor)).toHaveText("Upgrade for free", { timeout: 30_000 });
  });
});
