/**
 * Journey 20 — Accessibility (US16): what a keyboard and a screen reader meet in the shell (the
 * current row, the collapsed icons, the top bar, the logo, the skip link), the spinner's live
 * region, one top-level title a page, the palette's title, the notices announced, decorative icons
 * skipped, and axe over every page and the shell's open overlays. The fixture runs axe and watches
 * the console on every page a test leaves; these tests add what axe can't see.
 */
import type { Page } from "@playwright/test";
import { audit, expect, test, allowConsole } from "../fixtures/test";
import {
  ADMIN_PAGES,
  APP_HOST,
  MAIN,
  MEMBERSHIPS,
  PAGES,
  home,
  landOnHome,
  visit,
} from "../fixtures/session";

/** Recruit's rows and their pages, the admin rows last. */
const ROWS = [
  ["Home", ""],
  ["Funnel", "/dashboard"],
  ["Prospects", "/prospects"],
  ["Schools", "/schools"],
  ["Applications", "/applications"],
  ["Activities", "/activities"],
  ["Pages", "/landing-pages"],
  ["Tags", "/tags"],
  ["Needs you", "/needs-you"],
  ["Conversations", "/conversations"],
  ["Scoreboard", "/scoreboard"],
  ["Recruit", "/recruit"],
  ["Settings", "/settings"],
] as const;
const ERRORS = ["/error/400", "/error/403", "/error/404", "/error/500"];
const OVERVIEW = /\/api\/crm\/overview\/(\?|$)/;
const SCOPE_TITLE = "Recruit can’t open this platform’s CRM";
const REFUSAL = {
  status: 503,
  json: {
    code: "app_scope_unavailable",
    detail: "E2E: this platform’s CRM can’t keep apps apart.",
  },
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const url = (org: string, path = "") => `${APP_HOST}${home(org)}${path}`;
const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });
const focused = (page: Page) => page.locator(":focus");
// Recruit's own titles: the SDK chat's welcome heading is an h1 of its own (spec, Waiting).
const h1 = (page: Page) =>
  page
    .getByRole("heading", { level: 1 })
    .and(page.locator(':not([data-testid="welcome-heading"])'));
const palette = (page: Page) => page.getByRole("dialog", { name: "Search", exact: true });
/** Whether the SDK keeps a chat session on the platform for the next load (its `session_id` map). */
const chatKept = (page: Page, org: string) =>
  page.evaluate((key) => (localStorage.getItem("session_id") ?? "").includes(`"${key}:`), org);

/** The account's own platform, on `path` once the shell is drawn; returns the platform. */
async function openShell(page: Page, path = ""): Promise<string> {
  const org = await landOnHome(page);
  if (path) await page.goto(url(org, path));
  await expect(mainNav(page)).toBeVisible({ timeout: 60_000 });
  return org;
}

/** ⌘B / Ctrl+B; the state is kept for the next load (nav-06). */
async function collapse(page: Page) {
  await page.keyboard.press("ControlOrMeta+b");
  await expect(page.locator('[data-slot="sidebar"]').first()).toHaveAttribute(
    "data-state",
    "collapsed",
  );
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

/** Icons and images a screen reader would stop on: neither hidden nor named. */
function exposedIcons(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("svg, img")]
      .filter(
        (el) =>
          el.getClientRects().length > 0 &&
          !el.closest('[aria-hidden="true"], [role="presentation"], [role="none"]'),
      )
      .filter((el) =>
        el.tagName === "IMG"
          ? !el.hasAttribute("alt")
          : !el.getAttribute("aria-label") &&
            !el.getAttribute("aria-labelledby") &&
            !el.querySelector("title"),
      )
      .map((el) => el.outerHTML.slice(0, 160)),
  );
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("Journey 20: Accessibility — the shell", () => {
  test("a11y-01: the sidebar marks the open page's link as the current page, expanded and collapsed", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const org = await openShell(page);
    const current = mainNav(page).locator('[aria-current="page"]');
    for (const [name, path] of ROWS) {
      await page.goto(url(org, path));
      await expect(current, path || "/").toHaveCount(1, { timeout: 60_000 });
      await expect(current).toHaveAccessibleName(new RegExp(`^${esc(name)}\\b`));
    }
    // A page without a row of its own marks none.
    await page.goto(url(org, "/notifications"));
    await expect(mainNav(page)).toBeVisible({ timeout: 60_000 });
    await expect(current).toHaveCount(0);
    await page.goto(url(org, "/tags"));
    await expect(current).toHaveCount(1, { timeout: 60_000 });
    await collapse(page);
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAccessibleName("Tags");
  });

  test("a11y-02: tabbing through the collapsed sidebar, every icon has an accessible name and shows it as a label", async ({
    page,
  }) => {
    await openShell(page, "/notifications");
    await collapse(page);
    await page.reload();
    await expect(mainNav(page)).toBeVisible({ timeout: 60_000 });
    const labels = page.locator("[data-radix-popper-content-wrapper]");
    // The skip link, then into the sidebar until the keyboard leaves it.
    await page.keyboard.press("Tab");
    const named: string[] = [];
    for (let stop = 0; stop < 40; stop++) {
      await page.keyboard.press("Tab");
      const icon = focused(page);
      if (!(await icon.evaluate((el) => !!el.closest('[data-sidebar="sidebar"]')))) break;
      const name = (await icon.getAttribute("aria-label")) ?? "";
      expect(name, await icon.evaluate((el) => el.outerHTML.slice(0, 160))).not.toBe("");
      await expect(icon).toHaveAccessibleName(name);
      // The label shows beside the icon, without Needs you's count.
      const label = name.replace(/, [\d,]+ waiting$/, "");
      await expect(labels.getByText(label, { exact: true })).toBeVisible();
      named.push(label);
    }
    expect(named).toEqual(
      expect.arrayContaining([
        "New conversation",
        "Search…",
        ...ROWS.map(([name]) => name),
        "Notifications",
        "Support",
      ]),
    );
  });

  test("a11y-03: the top bar reads as Toggle sidebar, the Admin mode switch, the Chief of Staff toggle pressed or not, and the Breadcrumb with its current crumb", async ({
    page,
  }) => {
    await openShell(page, "/notifications");
    const bar = page.locator("header").first();
    await expect(bar.getByRole("button", { name: "Toggle sidebar", exact: true })).toBeVisible();
    await expect(bar.getByRole("switch", { name: "Admin mode", exact: true })).toBeChecked();
    const chief = bar.getByRole("button", { name: "Chief of Staff", exact: true });
    await expect(chief).toHaveAttribute("aria-pressed", "false", { timeout: 60_000 });
    await chief.click();
    await expect(chief).toHaveAttribute("aria-pressed", "true");
    await chief.click();
    await expect(chief).toHaveAttribute("aria-pressed", "false");
    const crumbs = bar.getByRole("navigation", { name: "Breadcrumb", exact: true });
    await expect(crumbs.locator('[aria-current="page"]')).toHaveText("Notifications");
  });

  test("a11y-04: the platform's logo, when it takes focus, is named “<platform> — Home”", async ({
    page,
  }) => {
    const org = await openShell(page, "/notifications");
    const name = await platformNameOf(page, org);
    // The skip link, then the logo heading the sidebar.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(focused(page)).toHaveAccessibleName(new RegExp(`^${esc(name)} — home$`, "i"));
    await expect(focused(page)).toHaveAttribute("href", home(org));
  });

  test("a11y-05: while something loads, the SDK spinner alone is a polite live region named “Loading…”", async ({
    page,
  }) => {
    const org = await landOnHome(page);
    // No stored platform list: the memberships are read, held here, before anything renders.
    await page.evaluate(() => localStorage.removeItem("tenants"));
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    await page.route(MEMBERSHIPS, async (route) => {
      await answered;
      await route.continue();
    });
    await page.goto(url(org, "/notifications"));
    const spinner = page.getByRole("status", { name: "Loading…", exact: true });
    await expect(spinner).toBeVisible({ timeout: 30_000 });
    await expect(spinner).toHaveText("");
    await expect(spinner.locator("svg")).toHaveAttribute("aria-hidden", "true");
    await expect(mainNav(page)).toHaveCount(0);
    answer();
    await expect(mainNav(page)).toBeVisible({ timeout: 60_000 });
  });

  test("a11y-07: the palette has a title and a description for screen readers, and focus lands in its input", async ({
    page,
  }) => {
    await openShell(page, "/notifications");
    const title = page.getByRole("heading", { name: "Search", exact: true });
    // Closed, nothing of it stays in the page.
    await expect(title).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+k");
    await expect(palette(page)).toHaveAccessibleDescription(
      "Search prospects, schools and applications, or go to a page.",
    );
    await expect(palette(page).getByRole("heading", { name: "Search", exact: true })).toHaveCount(
      1,
    );
    await expect(
      palette(page).getByPlaceholder("Search prospects, schools, applications…"),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();
    await expect(title).toHaveCount(0);
  });

  test("a11y-13: screen readers skip every decorative icon, expanded, collapsed and with the palette open", async ({
    page,
  }) => {
    await openShell(page, "/notifications");
    expect(await exposedIcons(page), "the expanded shell").toEqual([]);
    await collapse(page);
    expect(await exposedIcons(page), "the collapsed shell").toEqual([]);
    await page.keyboard.press("ControlOrMeta+k");
    await expect(palette(page)).toBeVisible();
    expect(await exposedIcons(page), "the open palette").toEqual([]);
  });
});

test.describe("Journey 20: Accessibility — titles, the skip link and the notices", () => {
  // The unknown addresses' own 404, and the refusal the tests make.
  test.use({ allowedConsoleErrors: allowConsole(/status of 404/, /status of 503/) });

  test("a11y-06: every page has one top-level title, the notices and a refused scope included", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const org = await openShell(page);
    for (const path of [...PAGES, ...ADMIN_PAGES, "/no-such-page"]) {
      await visit(page, url(org, path));
      await expect(h1(page), path || "/").toHaveCount(1);
    }
    for (const path of [...ERRORS, "/no-such-page"]) {
      await visit(page, `${APP_HOST}${path}`);
      await expect(h1(page), path).toHaveCount(1);
    }
    // A refused scope stands in for the page, its title too.
    await page.route(OVERVIEW, (route) => route.fulfill(REFUSAL));
    await page.goto(url(org, "/notifications"));
    await expect(h1(page)).toHaveText(SCOPE_TITLE, { timeout: 60_000 });
  });

  test("a11y-09: on every page “Skip to content” is the keyboard's first stop, and it moves focus to the page", async ({
    page,
  }) => {
    const org = await openShell(page);
    // Home's SDK composer takes focus as it mounts with a kept session, ahead of the skip link (spec, Waiting).
    await expect.poll(() => chatKept(page, org), { timeout: 60_000 }).toBe(true);
    await visit(page, url(org));
    await expect(page.locator("#chat-input-textarea")).toBeFocused();
    for (const path of ["/tags", "/notifications", "/admin/users", "/no-such-page"]) {
      await visit(page, url(org, path));
      await page.keyboard.press("Tab");
      await expect(focused(page), path || "/").toHaveAccessibleName("Skip to content");
      await expect(focused(page)).toBeInViewport();
      await page.keyboard.press("Enter");
      await expect(page.locator("#main-content"), path || "/").toBeFocused();
    }
  });

  test("a11y-11: the scope refusal and the sample notice are announced, the refusal landing in a live region already on the page", async ({
    page,
    pageAs,
  }) => {
    const org = await landOnHome(page);
    let refuse!: () => void;
    const refused = new Promise<void>((resolve) => (refuse = resolve));
    await page.route(OVERVIEW, async (route) => {
      await refused;
      await route.fulfill(REFUSAL);
    });
    await page.goto(url(org, "/notifications"));
    await expect(h1(page)).toHaveText(/^Notifications\b/, { timeout: 60_000 });
    // Marked before the refusal: a region added with its words in would not be read out.
    const main = page.getByRole("main");
    await main
      .getByRole("status")
      .evaluateAll((regions) => regions.forEach((r) => r.setAttribute("data-e2e-before", "")));
    refuse();
    const notice = main.getByRole("status").filter({ hasText: SCOPE_TITLE });
    await expect(notice).toBeVisible({ timeout: 60_000 });
    await expect(notice).toHaveAttribute("data-e2e-before", "");

    const visitor = await pageAs("community");
    await visitor.goto(url(MAIN, "/notifications"));
    await expect(visitor.getByRole("status").filter({ hasText: /sample/i })).toBeVisible({
      timeout: 60_000,
    });
  });
});

test.describe("Journey 20: Accessibility — axe", () => {
  test("a11y-12: axe finds no WCAG 2.1 AA violation on any page, as an admin and as a member, nor on the shell's open menus and dialogs", async ({
    page,
    pageAs,
  }) => {
    test.setTimeout(420_000);
    // The fixture runs axe on each page as the test leaves it, and on the last.
    const org = await openShell(page);
    for (const path of [...PAGES, ...ADMIN_PAGES]) await visit(page, url(org, path));
    for (const path of ERRORS) await visit(page, `${APP_HOST}${path}`);
    const member = await pageAs("member");
    const own = await landOnHome(member);
    for (const path of PAGES) await visit(member, url(own, path));

    // Overlays over a page, each audited as it stands.
    await visit(page, url(org, "/notifications"));
    const found: string[] = [];
    await page.keyboard.press("ControlOrMeta+k");
    await expect(palette(page)).toBeVisible();
    found.push(...(await audit(page)));
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();
    await page.getByRole("button", { name: /^More options/ }).click();
    await expect(page.getByRole("menu")).toBeVisible();
    found.push(...(await audit(page)));
    await page.keyboard.press("Escape");
    await page
      .locator('[data-sidebar="sidebar"]')
      .first()
      .getByRole("button", { name: "Management", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Organization settings", exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    found.push(...(await audit(page)));
    await page.keyboard.press("Escape");
    expect(found, "WCAG 2.1 AA violations on the open overlays").toEqual([]);
  });
});
