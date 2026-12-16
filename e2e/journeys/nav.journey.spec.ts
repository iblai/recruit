/**
 * Journey 2 — Shell and navigation (US2): the SDK's sidebar with recruit's rows and the footer as
 * SDK 3.5.0 ships it, the top bar, the breadcrumbs, the profile menu and the User / Admin switch.
 * Each test starts from the saved session, so a switch or a collapse never outlives its test.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";

const APP_HOST = process.env.APP_HOST || "http://localhost:3000";
// The build's one address (FR-017); the journeys' build is made with APP_HOST.
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || APP_HOST).replace(/\/+$/, "");
const MAIN = process.env.NEXT_PUBLIC_MAIN_TENANT_KEY || "main";
const HELP = process.env.NEXT_PUBLIC_HELP_CENTER_URL || "https://ibl.ai/support";
const ROWS = [
  "Home",
  "Funnel",
  "Prospects",
  "Schools",
  "Applications",
  "Activities",
  "Pages",
  "Tags",
];
const ADMIN_ROWS = ["Conversations", "Scoreboard", "Recruit", "Settings"];
const stub = { contentType: "text/html", body: "<title>stub</title>" };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const platformUrl = (org: string, path = "") =>
  `${APP_HOST}/platform/${encodeURIComponent(org)}${path}`;
const at = (org: string, path = "") =>
  new RegExp(`/platform/${esc(encodeURIComponent(org))}${esc(path)}/?(\\?|#|$)`);

const sidebar = (page: Page) => page.locator('[data-sidebar="sidebar"]').first();
const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });
const row = (page: Page, name: string) => mainNav(page).getByRole("link", { name, exact: true });
const needsYou = (page: Page) => mainNav(page).getByRole("link", { name: /^Needs you/ });
const footerRow = (page: Page, name: string) =>
  sidebar(page).getByRole("button", { name, exact: true });
const settings = (page: Page) =>
  page.getByRole("dialog", { name: "Organization settings", exact: true });
const breadcrumb = (page: Page) => page.getByRole("navigation", { name: "Breadcrumb" });
const adminSwitch = (page: Page) => page.getByRole("switch", { name: "Admin mode" });
const heading = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name: new RegExp(`^${esc(name)}\\b`) });

/** Opens recruit and lands on the account's own platform; returns its key. */
async function gotoHome(page: Page): Promise<string> {
  await page.goto(APP_HOST);
  await page.waitForURL((url) => /^\/platform\/[^/]+\/?$/.test(url.pathname), { timeout: 60_000 });
  await expect(mainNav(page)).toBeVisible({ timeout: 60_000 });
  return decodeURIComponent(new URL(page.url()).pathname.split("/")[2]);
}

async function setAdminMode(page: Page, on: boolean) {
  await expect(adminSwitch(page)).toBeVisible({ timeout: 30_000 });
  if ((await adminSwitch(page).isChecked()) !== on) await adminSwitch(page).click();
  await expect(adminSwitch(page)).toHaveAttribute("aria-checked", String(on));
}

/** The name recruit gives the platform: its own, else "Platform <key>" (lib/iblai/platform-name.ts). */
function platformNameOf(page: Page, org: string): Promise<string> {
  return page.evaluate((key) => {
    const all = JSON.parse(localStorage.getItem("tenants") ?? "[]") as Record<string, string>[];
    const t = all.find((e) => e.key === key) ?? { key };
    const hash = (v?: string) =>
      !!v &&
      (/^[0-9a-f]{20,}$/i.test(v) ||
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));
    const own = [t.platform_name, t.name, t.org, t.key].find((c) => c && !hash(c));
    return own ?? `Platform ${hash(key) ? key.slice(0, 8) : key}`;
  }, org);
}

/** Answers Needs you's three counts with `count()` each, and keeps what was asked. */
async function stubNeedsYou(page: Page, count: () => number) {
  const asked: URL[] = [];
  await page.route(/\/api\/crm\/activities\/\?/, (route) => {
    const url = new URL(route.request().url());
    if (!url.searchParams.has("metadata__has_key")) return route.continue();
    asked.push(url);
    return route.fulfill({
      json: { count: count(), next_page: null, previous_page: null, results: [] },
    });
  });
  return asked;
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("Journey 2: Shell and navigation — the sidebar", () => {
  test("nav-01: every page has Search… and the nine rows, its own row highlighted", async ({
    page,
  }) => {
    const org = await gotoHome(page);
    await expect(sidebar(page).getByRole("button", { name: "Search…", exact: true })).toBeVisible();
    const shown = (await mainNav(page).getByRole("link").allInnerTexts()).map((t) =>
      t.replace(/\s*\d+$/, "").trim(),
    );
    expect(shown.slice(0, 9)).toEqual([...ROWS, "Needs you"]);
    await expect(row(page, "Home")).toHaveAttribute("aria-current", "page");
    for (const [name, path] of [
      ["Funnel", "/dashboard"],
      ["Prospects", "/prospects"],
      ["Schools", "/schools"],
      ["Applications", "/applications"],
      ["Activities", "/activities"],
      ["Pages", "/landing-pages"],
      ["Tags", "/tags"],
    ]) {
      await row(page, name).click();
      await expect(page).toHaveURL(at(org, path), { timeout: 30_000 });
      await expect(row(page, name)).toHaveAttribute("aria-current", "page");
      await expect(row(page, "Home")).not.toHaveAttribute("aria-current", "page");
    }
    await needsYou(page).click();
    await expect(page).toHaveURL(at(org, "/needs-you"), { timeout: 30_000 });
    await expect(needsYou(page)).toHaveAttribute("aria-current", "page");
  });

  test("nav-02: Admin mode, and everyone on the community platform, add Conversations, Scoreboard, Recruit and Settings", async ({
    page,
    pageAs,
  }) => {
    await gotoHome(page);
    for (const name of ADMIN_ROWS) await expect(row(page, name)).toBeVisible();
    const visitor = await pageAs("community");
    await visitor.goto(platformUrl(MAIN, "/notifications"));
    for (const name of ADMIN_ROWS)
      await expect(row(visitor, name)).toBeVisible({ timeout: 60_000 });
  });

  test("nav-03: Needs you shows the platform's count of what waits, asked again every minute", async ({
    page,
    pageAs,
  }) => {
    let each = 2;
    const asked = await stubNeedsYou(page, () => each);
    await page.clock.install();
    await gotoHome(page);
    // Three kinds, each counted by the platform: one row a page, never a list counted here.
    await expect(needsYou(page)).toHaveAccessibleName("Needs you, 6 waiting", { timeout: 30_000 });
    await expect(needsYou(page).getByTestId("needs-you-count")).toHaveText("6");
    for (const kind of ["shortlist", "handoff", "follow_up"]) {
      const query = asked.find((u) => u.searchParams.get("metadata__has_key") === kind);
      expect(query?.searchParams.get("is_done"), kind).toBe("false");
      expect(query?.searchParams.get("page_size"), kind).toBe("1");
      expect(query?.searchParams.get("app"), kind).toBe("recruit");
      // An admin in Admin mode counts everyone's.
      expect(query?.searchParams.has("owner"), kind).toBe(false);
    }
    each = 3;
    await page.clock.fastForward("01:00");
    await expect(needsYou(page)).toHaveAccessibleName("Needs you, 9 waiting", { timeout: 30_000 });

    // A counselor counts every shortlist and their own handoffs and drafts (spec Waiting).
    const member = await pageAs("member");
    const memberAsked = await stubNeedsYou(member, () => 1);
    await gotoHome(member);
    await expect(needsYou(member)).toHaveAccessibleName("Needs you, 3 waiting", {
      timeout: 30_000,
    });
    const me = await member.evaluate(() =>
      String(JSON.parse(localStorage.getItem("userData") ?? "{}").user_id),
    );
    const owner = (kind: string) =>
      memberAsked
        .find((u) => u.searchParams.get("metadata__has_key") === kind)
        ?.searchParams.get("owner");
    expect(owner("shortlist")).toBeNull();
    expect(owner("handoff")).toBe(me);
    expect(owner("follow_up")).toBe(me);
  });

  test("nav-04: New conversation opens Home on a fresh Chief of Staff conversation", async ({
    page,
  }) => {
    const org = await gotoHome(page);
    await page.goto(platformUrl(org, "/notifications"));
    // Each press is a conversation of its own.
    const fresh = async (before: string | null) => {
      await sidebar(page).getByRole("button", { name: "New conversation", exact: true }).click();
      await page.waitForURL(
        (url) =>
          at(org).test(url.href) &&
          !!url.searchParams.get("new") &&
          url.searchParams.get("new") !== before,
      );
      return new URL(page.url()).searchParams.get("new");
    };
    const first = await fresh(null);
    await expect(page.getByTestId("welcome-heading")).toHaveText("Chief of Staff", {
      timeout: 60_000,
    });
    await fresh(first);
  });

  test("nav-06: the toggle and ⌘B / Ctrl+B collapse and expand the sidebar, kept for seven days", async ({
    page,
    context,
  }) => {
    const org = await gotoHome(page);
    await page.goto(platformUrl(org, "/notifications"));
    const root = page.locator('[data-slot="sidebar"]').first();
    await expect(root).toHaveAttribute("data-state", "expanded");
    await page.getByRole("button", { name: "Toggle sidebar" }).click();
    await expect(root).toHaveAttribute("data-state", "collapsed");
    const cookie = (await context.cookies()).find((c) => c.name === "sidebar_state");
    expect(cookie?.value).toBe("false");
    const days = ((cookie?.expires ?? 0) * 1000 - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);
    await page.reload();
    await expect(root).toHaveAttribute("data-state", "collapsed", { timeout: 60_000 });
    await page.keyboard.press("ControlOrMeta+b");
    await expect(root).toHaveAttribute("data-state", "expanded");
    await page.keyboard.press("ControlOrMeta+b");
    await expect(root).toHaveAttribute("data-state", "collapsed");
  });

  test("nav-07: collapsed, each icon names itself on hover or focus, search opens the palette, and Needs you keeps its count", async ({
    page,
  }) => {
    await stubNeedsYou(page, () => 1);
    const org = await gotoHome(page);
    await page.goto(platformUrl(org, "/notifications"));
    // The shortcut listens once the app is up: the SDK footer renders only then.
    await expect(sidebar(page).getByRole("button", { name: "Advanced" })).toBeVisible({
      timeout: 60_000,
    });
    await page.keyboard.press("ControlOrMeta+b");
    await expect(page.locator('[data-slot="sidebar"]').first()).toHaveAttribute(
      "data-state",
      "collapsed",
    );
    await row(page, "Prospects").hover();
    await expect(page.getByText("Prospects", { exact: true })).toBeVisible();
    await row(page, "Tags").focus();
    await expect(page.getByText("Tags", { exact: true })).toBeVisible();
    await expect(needsYou(page)).toHaveAccessibleName("Needs you, 3 waiting", { timeout: 30_000 });
    await expect(needsYou(page).getByTestId("needs-you-count")).toHaveText("3");
    await mainNav(page).getByRole("button", { name: "Search…", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Search", exact: true })).toBeVisible();
  });
});

test.describe("Journey 2: Shell and navigation — the logo", () => {
  // The logo the test refuses on purpose.
  test.use({ allowedConsoleErrors: [/\/api\/core\/orgs\/[^/]+\/logo\//] });

  test("nav-05: the platform's logo heads the sidebar and opens Home; without it, the platform's name shows", async ({
    page,
  }) => {
    const org = await gotoHome(page);
    const name = await platformNameOf(page, org);
    await page.goto(platformUrl(org, "/notifications"));
    const logo = sidebar(page).getByRole("link", { name: `${name} — Home`, exact: true });
    await expect(logo.locator("img")).toHaveAttribute(
      "src",
      new RegExp(`/api/core/orgs/${esc(encodeURIComponent(org))}/logo/$`),
    );
    await logo.click();
    await expect(page).toHaveURL(at(org), { timeout: 30_000 });

    // No logo to be had: the name, "Platform <key>" for a platform without one, stands in.
    await page.route(/\/api\/core\/orgs\/[^/]+\/logo\/$/, (route) =>
      route.fulfill({ status: 404 }),
    );
    await page.goto(platformUrl(org, "/notifications"));
    await expect(logo).toHaveText(name, { timeout: 30_000 });
  });
});

test.describe("Journey 2: Shell and navigation — the footer", () => {
  test("nav-08: Notifications in the footer opens the notifications page", async ({ page }) => {
    const org = await gotoHome(page);
    await footerRow(page, "Notifications").click();
    await expect(page).toHaveURL(at(org, "/notifications"), { timeout: 30_000 });
    await expect(heading(page, "Notifications")).toBeVisible({ timeout: 60_000 });
  });

  test("nav-09: in Admin mode the footer is the SDK's, each row opening its dialog in place", async ({
    page,
  }) => {
    const org = await gotoHome(page);
    await page.goto(platformUrl(org, "/notifications"));
    const all = [
      "Notifications",
      "Invites",
      "Management",
      "API",
      "Secrets",
      "Monetization",
      "Advanced",
    ];
    await expect(sidebar(page).getByRole("button", { name: "Advanced" })).toBeVisible({
      timeout: 60_000,
    });
    const shown = await sidebar(page)
      .getByRole("button")
      .evaluateAll(
        (els, names) =>
          els.map((e) => e.textContent?.trim() ?? "").filter((t) => names.includes(t)),
        all,
      );
    // The SDK's order; Invites, API and Monetization follow the platform's rights and sales.
    expect(shown).toEqual(all.filter((n) => shown.includes(n)));
    expect(shown).toEqual(
      expect.arrayContaining(["Notifications", "Management", "Secrets", "Advanced"]),
    );
    await expect(sidebar(page).getByRole("link", { name: "Support", exact: true })).toBeVisible();

    if (shown.includes("Invites")) {
      await footerRow(page, "Invites").click();
      const invite = page.getByRole("dialog", { name: "Invite Users" });
      await expect(invite).toBeVisible({ timeout: 30_000 });
      await page.keyboard.press("Escape");
      await expect(invite).toBeHidden();
    }
    const rail = settings(page).getByRole("navigation", {
      name: "Organization settings",
      exact: true,
    });
    for (const name of shown.filter((n) => !["Notifications", "Invites"].includes(n))) {
      await footerRow(page, name).click();
      await expect(settings(page).getByRole("heading", { name, exact: true })).toBeVisible({
        timeout: 30_000,
      });
      await expect(rail.getByRole("button", { name, exact: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
      // In place: the page under the dialog stays.
      await expect(page).toHaveURL(at(org, "/notifications"));
      await page.keyboard.press("Escape");
      await expect(settings(page)).toBeHidden();
      // A row pressed while the dialog is still leaving opens nothing (measured in the CRM).
      await page.waitForTimeout(750);
    }
  });

  test("nav-10: a member, and an admin in User mode, get Notifications, Support and what their rights grant", async ({
    page,
    pageAs,
  }) => {
    const member = await pageAs("member");
    await gotoHome(member);
    await expect(footerRow(member, "Notifications")).toBeVisible();
    await expect(sidebar(member).getByRole("link", { name: "Support", exact: true })).toBeVisible();
    // Secrets, API and Advanced are never a member's; the others follow their rights.
    for (const name of ["API", "Secrets", "Advanced"])
      await expect(footerRow(member, name)).toHaveCount(0);

    await gotoHome(page);
    await setAdminMode(page, false);
    await expect(footerRow(page, "Notifications")).toBeVisible();
    for (const name of ["Invites", "Management", "API", "Secrets", "Monetization", "Advanced"])
      await expect(footerRow(page, name)).toHaveCount(0);
  });

  test("nav-11: Support opens the help center in a new tab", async ({ page, context }) => {
    await context.route(`${HELP}**`, (route) => route.fulfill(stub));
    await gotoHome(page);
    const support = sidebar(page).getByRole("link", { name: "Support", exact: true });
    await expect(support).toHaveAttribute("href", HELP);
    const [help] = await Promise.all([context.waitForEvent("page"), support.click()]);
    await help.waitForURL((url) => url.href.startsWith(HELP), { waitUntil: "commit" });
    expect(page.url()).toMatch(/\/platform\//);
  });

  test.describe("an onboarding agent the platform doesn't have", () => {
    // The SDK reads the stubbed agent's public settings, which the platform answers 404.
    test.use({ allowedConsoleErrors: [/\/mentors\/e2e-agent\/public-settings\//] });

    test("nav-12: Management › Onboarding's agent link is this site's onboarding address", async ({
      page,
    }) => {
      // The platform's onboarding names an agent; only the read is answered, nothing is saved.
      // Stubbed before the first visit: the SDK reuses the read it cached there.
      await page.route(/\/api\/core\/orgs\/[^/]+\/metadata\//, async (route) => {
        if (route.request().method() !== "GET") return route.continue();
        const response = await route.fetch();
        const body = (await response.json()) as { metadata?: Record<string, unknown> };
        await route.fulfill({
          response,
          json: {
            ...body,
            metadata: {
              ...body.metadata,
              user_onboarding_form: {
                version: 1,
                enabled: true,
                title: "",
                sections: [],
                agents: [{ mentor_unique_id: "e2e-agent", name: "E2E Agent" }],
              },
            },
          },
        });
      });
      const org = await gotoHome(page);
      await footerRow(page, "Management").click();
      await settings(page)
        .getByRole("navigation", { name: "Organization settings", exact: true })
        .getByRole("button", { name: "Onboarding", exact: true })
        .click();
      await expect(settings(page).getByTestId("onboarding-agent-link-e2e-agent")).toHaveText(
        `${APP_URL}/platform/${encodeURIComponent(org)}/onboarding/e2e-agent`,
        { timeout: 30_000 },
      );
    });
  });
});

test.describe("Journey 2: Shell and navigation — the top bar", () => {
  test("nav-13: the breadcrumbs start with the platform's name and name every page, each crumb a page that exists", async ({
    page,
  }) => {
    const org = await gotoHome(page);
    const name = await platformNameOf(page, org);
    for (const [path, label] of [
      ["/dashboard", "Funnel"],
      ["/prospects", "Prospects"],
      ["/schools", "Schools"],
      ["/applications", "Applications"],
      ["/activities", "Activities"],
      ["/landing-pages", "Pages"],
      ["/tags", "Tags"],
      ["/needs-you", "Needs you"],
      ["/conversations", "Conversations"],
      ["/scoreboard", "Scoreboard"],
      ["/recruit", "Recruit"],
      ["/settings", "Settings"],
      ["/notifications", "Notifications"],
      ["/admin/users", "Users & roles"],
      ["/onboarding", "Onboarding"],
    ]) {
      const response = await page.goto(platformUrl(org, path));
      expect(response?.status(), path).toBe(200);
      const root = breadcrumb(page).getByRole("link", { name, exact: true });
      await expect(root).toHaveAttribute("href", `/platform/${encodeURIComponent(org)}`);
      await expect(breadcrumb(page).locator('[aria-current="page"]')).toHaveText(label);
      // Only the platform links out: the page named is this one.
      await expect(breadcrumb(page).getByRole("link")).toHaveCount(1);
    }
  });

  test("nav-14: away from Home, Chief of Staff opens and closes the side panel, remembered here", async ({
    page,
  }) => {
    const org = await gotoHome(page);
    const toggle = page.locator("header").first().getByRole("button", { name: "Chief of Staff" });
    await expect(toggle).toHaveCount(0);
    await page.goto(platformUrl(org, "/notifications"));
    await expect(toggle).toHaveAttribute("aria-pressed", "false", { timeout: 60_000 });
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-pressed", "true", { timeout: 60_000 });
    expect(await page.evaluate(() => localStorage.getItem("recruit.assistant.open"))).toBe("1");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
  });

  test("nav-15: the profile menu has the profile, Account for admins, the platforms, Help, Log Out and the platform's name", async ({
    page,
    pageAs,
  }) => {
    const org = await gotoHome(page);
    const name = await platformNameOf(page, org);
    await page.getByRole("button", { name: "More options" }).click();
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem", { name: "Profile", exact: true })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Account", exact: true })).toBeVisible();
    await expect(menu.getByText(name, { exact: true })).toBeVisible();
    // An unlocked build offers the chooser to everyone (sw-01).
    await expect(menu.getByRole("menuitem", { name: "Organizations", exact: true })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Help" })).toHaveAttribute("target", "_blank");
    await expect(menu.getByRole("menuitem", { name: "Log Out", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");

    const member = await pageAs("member");
    await gotoHome(member);
    await member.getByRole("button", { name: "More options" }).click();
    await expect(member.getByRole("menuitem", { name: "Profile", exact: true })).toBeVisible();
    await expect(member.getByRole("menuitem", { name: "Account", exact: true })).toHaveCount(0);
    await member.keyboard.press("Escape");
  });

  test("nav-16: User / Admin moves the admin rows, is kept per platform, and leaving Admin mode on an admin page goes Home", async ({
    page,
    pageAs,
  }) => {
    const org = await gotoHome(page);
    await page.goto(platformUrl(org, "/admin/users"));
    await expect(heading(page, "Users & roles")).toBeVisible({ timeout: 60_000 });
    await setAdminMode(page, false);
    await expect(page).toHaveURL(at(org), { timeout: 30_000 });
    for (const name of ADMIN_ROWS) await expect(row(page, name)).toHaveCount(0);
    const stored = () =>
      page.evaluate((key) => localStorage.getItem(`recruit:user-mode:${key}`), org);
    expect(await stored()).toBe("1");
    await page.reload();
    await expect(adminSwitch(page)).toHaveAttribute("aria-checked", "false", { timeout: 60_000 });
    await setAdminMode(page, true);
    for (const name of ADMIN_ROWS) await expect(row(page, name)).toBeVisible();
    expect(await stored()).toBeNull();

    // On the community platform anyone flips it.
    const visitor = await pageAs("community");
    await visitor.goto(platformUrl(MAIN, "/notifications"));
    await setAdminMode(visitor, false);
    for (const name of ADMIN_ROWS) await expect(row(visitor, name)).toHaveCount(0);
  });

  test("nav-17: a member, or an admin in User mode, opening an admin page by address goes Home", async ({
    page,
    pageAs,
  }) => {
    const admin = ["/settings", "/recruit", "/scoreboard", "/conversations", "/admin/users"];
    const member = await pageAs("member");
    const org = await gotoHome(member);
    for (const path of admin) {
      await member.goto(platformUrl(org, path));
      await expect(member, path).toHaveURL(at(org), { timeout: 30_000 });
    }
    const own = await gotoHome(page);
    await setAdminMode(page, false);
    for (const path of admin) {
      await page.goto(platformUrl(own, path));
      await expect(page, path).toHaveURL(at(own), { timeout: 30_000 });
    }
  });

  test("nav-18: a conversation's own address opens outside Admin mode; only the list is for admins", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const org = await gotoHome(member);
    // The platform's record of a chat handed to them, which only a visitor's chat with the model
    // writes; it answers an id it doesn't hold 400.
    const session = `/conversations/e2e-nav-${Date.now().toString(36)}`;
    const asked = "E2E: can I visit the campus?";
    await member.route(/\/api\/analytics\/messages\/details\//, (route) =>
      route.fulfill({
        json: {
          summary: { created_at: new Date().toISOString() },
          messages: [{ human: asked, ai: "E2E: yes." }],
        },
      }),
    );
    await member.goto(platformUrl(org, session));
    await expect(member.locator("#main-content").getByText(asked, { exact: true })).toBeVisible({
      timeout: 60_000,
    });
    await expect(member).toHaveURL(at(org, session));
    await member.goto(platformUrl(org, "/conversations"));
    await expect(member).toHaveURL(at(org), { timeout: 30_000 });
  });

  test("nav-19: behind the paywall, an admin in Admin mode has the credit badge: the plan, the credits and their checkouts", async ({
    page,
  }) => {
    // The admin's platform behind the paywall, on a plan with a card: the badge as it ships.
    await page.route(/\/api\/core\/users\/platforms\//, async (route) => {
      const response = await route.fetch();
      const all = (await response.json()) as { key: string }[];
      await route.fulfill({
        response,
        json: all.map((p) => (p.key === MAIN ? p : { ...p, show_paywall: true })),
      });
    });
    await page.route(/\/api\/billing\/account\//, (route) =>
      route.fulfill({
        json: {
          platform_key: new URL(route.request().url()).searchParams.get("platform_key"),
          available_credits: "120",
          plan_key: "pro",
          plan_name: "Pro",
          has_payment_method: true,
        },
      }),
    );
    const org = await gotoHome(page);
    // The badge reads the membership this first load stored.
    await page.goto(platformUrl(org, "/notifications"));
    const badge = page.getByTestId("credit-balance-trigger");
    await expect(badge).toBeVisible({ timeout: 30_000 });
    // The OS's order: the switch, the badge, the bell.
    const bell = page.getByRole("button", { name: /^\d+ Notifications?$/ });
    const lefts = [];
    for (const control of [adminSwitch(page), badge, bell])
      lefts.push((await control.boundingBox())!.x);
    expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
    await badge.click();
    const panel = page.getByTestId("credit-balance-panel");
    await expect(panel.getByTestId("credit-balance-remaining")).toHaveText("120 Credits");
    await expect(panel.getByTestId("credit-balance-plan-badge")).toHaveText("Pro");
    for (const name of ["Change Plan", "Manage Usage", "Add Credits"])
      await expect(panel.getByRole("button", { name, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    // User mode is what members see: no badge.
    await setAdminMode(page, false);
    await expect(badge).toHaveCount(0);
  });

  test("nav-20: a result's toast shows at the bottom right with a close button", async ({
    page,
  }) => {
    const org = await gotoHome(page);
    await page.goto(platformUrl(org, "/tags"));
    const name = `E2E Tag ${Date.now().toString(36)}`;
    await page.getByRole("button", { name: "New tag" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New tag" });
    await dialog.getByLabel("Name").fill(name);
    await dialog.getByRole("button", { name: /^Create/ }).click();
    const toast = page.locator("[data-sonner-toast]").filter({ hasText: name });
    await expect(toast).toBeVisible({ timeout: 30_000 });
    const box = (await toast.boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(box.x).toBeGreaterThan(viewport.width / 2);
    expect(box.y).toBeGreaterThan(viewport.height / 2);
    await expect(toast.getByRole("button", { name: "Close toast" })).toBeVisible();
  });

  test("nav-21: no other site can show a page of the signed-in app in a frame", async ({
    page,
  }) => {
    const org = await gotoHome(page);
    const url = platformUrl(org, "/notifications");
    const response = await page.goto(url);
    expect(response?.headers()["content-security-policy"] ?? "").toContain(
      "frame-ancestors 'none'",
    );
    // Another site framing it: the browser refuses, and says why.
    const other = await page.context().newPage();
    const said: string[] = [];
    other.on("console", (m) => said.push(m.text()));
    await other.setContent(`<iframe src="${url}" title="framed"></iframe>`);
    // Chrome's wording changes ("Refused to frame …", now "Framing … violates …"); the directive doesn't.
    await expect
      .poll(() => said.find((m) => m.includes("frame-ancestors 'none'")), { timeout: 30_000 })
      .toMatch(/blocked|Refused/);
    await expect
      .poll(() => other.frames().some((f) => f.url().startsWith("chrome-error://")))
      .toBe(true);
    await other.close();
  });

  test("nav-22: every response forbids type guessing, sends other sites only the origin and turns off the camera, microphone, location and payment", async ({
    page,
  }) => {
    const org = await gotoHome(page);
    const signedIn = await page.goto(platformUrl(org, "/notifications"));
    const chunk = await page.locator('script[src*="/_next/static/"]').first().getAttribute("src");
    // A public page, a build file, a public file and a tool endpoint; proxy.ts sees only the first.
    const key = encodeURIComponent(org);
    const others = [`/chat/${key}`, chunk!, "/sw.js", `/api/mcp/${key}`];
    const answers = [
      signedIn!,
      ...(await Promise.all(others.map((p) => page.request.get(new URL(p, APP_HOST).href)))),
    ];
    for (const answer of answers) {
      const headers = answer.headers();
      expect(headers, answer.url()).toMatchObject({
        "x-content-type-options": "nosniff",
        "referrer-policy": "strict-origin-when-cross-origin",
        "permissions-policy": "camera=(), geolocation=(), microphone=(), payment=()",
      });
      // Framing stays each page's own rule (nav-21).
      expect(headers["x-frame-options"], answer.url()).toBeUndefined();
    }
  });
});
