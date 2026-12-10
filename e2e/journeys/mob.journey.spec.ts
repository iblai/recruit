/**
 * Journey 33 — Phone (US24): the shell at 390 × 844 on the phone project of
 * e2e/playwright.config.ts, as the admin and, for the sample and another platform's preview, as the
 * community-only user: the sidebar as a sheet, the profile sheet's switch and credits, the Chief of
 * Staff toggle and panel, a notched phone's insets (set through Chrome's DevTools protocol), the
 * breadcrumbs, search from the sheet, the sample notice and the onboarding canvas. Layout is
 * measured, never eyed. The one prospect a test seeds is `E2E`-named and swept after the run; the
 * sector the setup flow asks for is hidden at the network boundary, and nothing is answered.
 */
import { devices, type Locator, type Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";
import { crmOf, sweep } from "../fixtures/crm";
import { APP_HOST, MAIN, MEMBERSHIPS, home, landOnHome, stamp, visit } from "../fixtures/session";

const WIDTH = 390;
const HEIGHT = 844;
// The project's phone, for the contexts pageAs opens (they take none of the project's options).
const PHONE = { ...devices["Pixel 7"], viewport: { width: WIDTH, height: HEIGHT } };
// An iPhone's status bar and home indicator.
const NOTCH = { top: 47, bottom: 34 };
const RECORD = /\/api\/core\/users\/platform-metadata\//;

const main = (page: Page) => page.locator("#main-content");
const menuButton = (page: Page) =>
  page.getByRole("button", { name: "Toggle sidebar", exact: true });
const topBar = (page: Page) => page.locator("header").filter({ has: menuButton(page) });
const sheet = (page: Page) => page.getByRole("dialog", { name: "Sidebar", exact: true });
const mainNav = (scope: Page | Locator) =>
  scope.getByRole("navigation", { name: "Main navigation" });
const profileMenu = (page: Page) => page.getByRole("button", { name: /^More options/ });
const account = (page: Page) => page.getByRole("dialog", { name: "Account", exact: true });
const bell = (page: Page) => page.getByRole("button", { name: /^\d+ Notifications?$/ });
const toggle = (page: Page) =>
  topBar(page).getByRole("button", { name: "Chief of Staff", exact: true });
const panel = (page: Page) =>
  page.getByRole("complementary", { name: "Chief of Staff", exact: true });
const palette = (page: Page) => page.getByRole("dialog", { name: "Search", exact: true });
const adminSwitch = (page: Page) => page.getByRole("switch", { name: "Admin mode" });
/** The SDK's onboarding canvas around `inside`: OnboardingShell's outer `min-h-dvh` column. */
const canvasOf = (inside: Locator) =>
  inside.locator("xpath=ancestor::div[contains(concat(' ', @class, ' '), ' min-h-dvh ')][last()]");

/** Where `l` sits on the screen, in whole CSS pixels. */
async function edges(l: Locator) {
  const b = await l.boundingBox();
  if (!b) throw new Error(`${l} is not on the screen`);
  return {
    top: Math.round(b.y),
    bottom: Math.round(b.y + b.height),
    left: Math.round(b.x),
    right: Math.round(b.x + b.width),
  };
}

/** Waits until `l`'s entrance has played: a sliding sheet is measured where it stops. */
const settled = (l: Locator) =>
  l.evaluate((el) =>
    Promise.all(
      el
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  );

const scrollsSideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

/** A notched phone: Chrome reports its insets to `env(safe-area-inset-*)` from now on. */
async function notch(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", {
    insets: {
      top: NOTCH.top,
      topMax: NOTCH.top,
      bottom: NOTCH.bottom,
      bottomMax: NOTCH.bottom,
      left: 0,
      leftMax: 0,
      right: 0,
      rightMax: 0,
    },
  });
  // The body is padded by the insets (app/globals.css): without them every measure would pass at 0.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const body = getComputedStyle(document.body);
        return [body.paddingTop, body.paddingBottom];
      }),
    )
    .toEqual([`${NOTCH.top}px`, `${NOTCH.bottom}px`]);
}

/** The platform and the admin with no sector on record, as the setup flow reads them: it asks for one. */
async function forgetSector(page: Page, org: string) {
  type Sector = { sector?: unknown } | null;
  const edit = <T>(url: RegExp, drop: (json: T) => void) =>
    page.route(url, async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const response = await route.fetch();
      if (!response.ok()) return route.fulfill({ response });
      const json = (await response.json()) as T;
      drop(json);
      await route.fulfill({ response, json });
    });
  // The SDK reads the platform's metadata from the memberships list.
  await edit<{ key: string; metadata?: Sector }[]>(MEMBERSHIPS, (list) => {
    for (const entry of list) if (entry.key === org) delete entry.metadata?.sector;
  });
  await edit<{ metadata?: { onboarding?: Sector } | null }>(
    RECORD,
    (json) => delete json.metadata?.onboarding?.sector,
  );
}

const run = stamp();
let org: string;

test.beforeEach(async ({ page }) => {
  org = await landOnHome(page);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

test.describe("Journey 33: Phone — the shell", () => {
  test("mob-01: the menu button opens the sidebar as a sheet, which closes once a page is picked", async ({
    page,
  }) => {
    await visit(page, `${APP_HOST}${home(org)}`);
    // No column beside the page: the rows wait behind the menu button.
    await expect(mainNav(page)).toBeHidden();
    await expect(menuButton(page).locator("svg.lucide-menu")).toBeVisible();
    await menuButton(page).click();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page)).toHaveAttribute("data-mobile", "true");
    await settled(sheet(page));
    const box = await edges(sheet(page));
    expect([box.left, box.top, box.bottom]).toEqual([0, 0, HEIGHT]);
    expect(box.right).toBeLessThan(WIDTH);
    await mainNav(sheet(page)).getByRole("link", { name: "Prospects", exact: true }).click();
    await page.waitForURL((url) => url.pathname === `${home(org)}/prospects`, {
      timeout: 30_000,
    });
    await expect(sheet(page)).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: /^Prospects/ })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("mob-02: the User / Admin switch and the credit badge are reachable from the profile menu", async ({
    page,
    pageAs,
  }) => {
    await visit(page, `${APP_HOST}${home(org)}`);
    // The top bar has no room for the switch on a phone.
    await expect(adminSwitch(page)).toBeHidden();
    await profileMenu(page).click();
    const picker = account(page).getByRole("group", { name: "User or Admin" });
    const user = picker.getByRole("button", { name: "User", exact: true });
    await expect(picker.getByRole("button", { name: "Admin", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click();
    await expect(user).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(() => page.evaluate((key) => localStorage.getItem(`recruit:user-mode:${key}`), org))
      .toBe("1");

    // The badge shows for a trial user on the community platform; on a phone it is the profile
    // menu's Credits. That platform's switch on a phone waits on the SDK (spec, Waiting: FR-015).
    const visitor = await pageAs("community", PHONE);
    await visit(visitor, `${APP_HOST}${home(MAIN)}`);
    await expect(visitor.getByTestId("credit-balance-trigger")).toHaveCount(0);
    await profileMenu(visitor).click();
    await account(visitor).getByRole("button", { name: "Credits", exact: true }).click();
    await expect(
      visitor
        .getByRole("dialog", { name: "Credits", exact: true })
        .getByTestId("credit-balance-panel"),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("mob-03: narrower than 640 pixels the Chief of Staff toggle is an icon with an accessible name", async ({
    page,
  }) => {
    // Away from Home, which holds the conversation itself and no toggle.
    await visit(page, `${APP_HOST}${home(org)}/tags`);
    for (const width of [WIDTH, 639]) {
      await page.setViewportSize({ width, height: HEIGHT });
      await expect(toggle(page)).toBeVisible();
      await expect(toggle(page)).toHaveText("", { useInnerText: true });
      await expect(toggle(page).locator("svg")).toBeVisible();
    }
    await page.setViewportSize({ width: 640, height: HEIGHT });
    await expect(toggle(page)).toHaveText("Chief of Staff", { useInnerText: true });
  });

  test("mob-04: the Chief of Staff panel covers the page from the right at full height inside the safe area; from 768 pixels it sits beside the page", async ({
    page,
  }) => {
    await visit(page, `${APP_HOST}${home(org)}/tags`);
    await notch(page);
    await toggle(page).click();
    const aside = panel(page);
    await expect(aside).toBeVisible();
    expect(await edges(aside)).toEqual({ top: 0, bottom: HEIGHT, left: 0, right: WIDTH });
    // Over the page: the middle of the screen is the panel's.
    expect(
      await page.evaluate(
        ([x, y]) =>
          !!document.elementFromPoint(x, y)?.closest('aside[aria-label="Chief of Staff"]'),
        [WIDTH / 2, HEIGHT / 2],
      ),
    ).toBe(true);
    // Inside the safe area: its header starts below the status bar, its body ends above the
    // home indicator.
    expect((await edges(aside.locator(":scope > header"))).top).toBe(NOTCH.top);
    expect((await edges(aside.locator(":scope > div"))).bottom).toBe(HEIGHT - NOTCH.bottom);

    await page.setViewportSize({ width: 768, height: HEIGHT });
    const beside = await edges(aside);
    const body = await edges(main(page));
    expect(beside.left).toBeGreaterThanOrEqual(body.right - 1);
    expect(beside.top).toBe(body.top);
  });

  test("mob-05: on a notched phone the shell fills the safe area exactly: nothing under the status bar, nothing cut at the bottom", async ({
    page,
  }) => {
    await visit(page, `${APP_HOST}${home(org)}/tags`);
    await notch(page);
    const safe = { top: NOTCH.top, bottom: HEIGHT - NOTCH.bottom };
    // The inset around the top bar and the page.
    expect(await edges(topBar(page).locator("xpath=.."))).toEqual({
      ...safe,
      left: 0,
      right: WIDTH,
    });
    expect((await edges(topBar(page))).top).toBe(safe.top);
    expect((await edges(main(page))).bottom).toBe(safe.bottom);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
      HEIGHT,
    );

    // The sidebar's sheet keeps its first and last controls clear of them too.
    await menuButton(page).click();
    await settled(sheet(page));
    const reach = sheet(page).locator("a:visible, button:visible");
    expect((await edges(reach.first())).top).toBeGreaterThanOrEqual(safe.top);
    expect((await edges(reach.last())).bottom).toBeLessThanOrEqual(safe.bottom);
  });

  test("mob-06: the breadcrumbs truncate while the bell and the profile menu stay", async ({
    page,
  }) => {
    const crm = await crmOf(page, org);
    const person = await crm.prospect(
      `E2E Mob ${run} prospect with a name far too long to fit beside the bell on a phone`,
    );
    await visit(page, `${APP_HOST}${home(org)}/prospects/${person.id}`);
    const trail = page.getByRole("navigation", { name: "Breadcrumb" });
    const current = trail.locator('[aria-current="page"]');
    await expect(current).toHaveText(person.name, { timeout: 30_000 });
    // An ellipsis: the name runs on past its box.
    expect(await current.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    // Where the trail is seen to end: its last crumb, cut short.
    const end = (await edges(current)).right;
    for (const kept of [bell(page), profileMenu(page)]) {
      await expect(kept).toBeVisible();
      const box = await edges(kept);
      expect(box.left).toBeGreaterThanOrEqual(end);
      expect(box.right).toBeLessThanOrEqual(WIDTH);
    }
    expect(await scrollsSideways(page)).toBe(false);
  });

  test("mob-07: Search… in the sheet opens the palette", async ({ page }) => {
    await visit(page, `${APP_HOST}${home(org)}`);
    await menuButton(page).click();
    await sheet(page).getByRole("button", { name: "Search…", exact: true }).click();
    await expect(palette(page)).toBeVisible();
    const input = palette(page).getByPlaceholder("Search prospects, schools, applications…");
    await expect(input).toBeFocused();
    await input.fill("Tags");
    // Tapped, as on a phone: the palette takes the touch, not the sheet beneath it.
    await palette(page).getByRole("option", { name: "Tags", exact: true }).tap();
    await page.waitForURL((url) => url.pathname === `${home(org)}/tags`, { timeout: 30_000 });
  });
});

test.describe("Journey 33: Phone — the sample and the onboarding", () => {
  test("mob-08: on the community platform the sample notice wraps under the top bar", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community", PHONE);
    await visit(visitor, `${APP_HOST}${home(MAIN)}`);
    const sentence =
      "This is recruit’s sample on the community platform: the records are made up, and nothing you do here is saved.";
    const notice = visitor.getByRole("status").filter({ hasText: sentence });
    await expect(notice).toBeVisible();
    const box = await edges(notice);
    expect(box.top).toBe((await edges(topBar(visitor))).bottom);
    expect([box.left, box.right]).toEqual([0, WIDTH]);
    // Wrapped: the sentence takes more than one line, and nothing runs past the screen.
    const lines = await notice
      .getByText(sentence, { exact: true })
      .evaluate(
        (el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight),
      );
    expect(lines).toBeGreaterThanOrEqual(2);
    const create = await edges(notice.getByRole("button", { name: "Create Your Platform" }));
    expect(create.right).toBeLessThanOrEqual(WIDTH);
    expect(await notice.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await scrollsSideways(visitor)).toBe(false);
  });

  test("mob-09: another platform's preview and the onboarding are the SDK's full-height canvas, and the sector grid fits 390 × 844", async ({
    page,
    pageAs,
  }) => {
    // The preview: the community-only user at this platform's address, which isn't theirs.
    const visitor = await pageAs("community", PHONE);
    await visit(visitor, `${APP_HOST}${home(org)}`);
    const join = visitor.getByRole("button", { name: /^Join / });
    await expect(join).toBeVisible();
    await expect(menuButton(visitor)).toHaveCount(0);
    const preview = await edges(canvasOf(join));
    expect([preview.top, preview.left, preview.right]).toEqual([0, 0, WIDTH]);
    expect(preview.bottom).toBeGreaterThanOrEqual(HEIGHT);
    for (const action of [
      join,
      visitor.getByRole("button", { name: "Create Your Own Platform" }),
      visitor.getByRole("link", { name: "Back to My Platform" }),
    ]) {
      const box = await edges(action);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(WIDTH);
    }
    expect(await scrollsSideways(visitor)).toBe(false);

    // The setup flow inside the shell, with no sector on record, so the grid is asked.
    await forgetSector(page, org);
    await visit(page, `${APP_HOST}${home(org)}/onboarding?flow=admin`);
    const sectors = page.getByRole("radiogroup");
    // A platform whose name is only a hash is asked its name first; nothing is saved before the
    // team step.
    const named = page.getByLabel("Organization name", { exact: true });
    await expect(sectors.or(named)).toBeVisible();
    if (await named.isVisible()) {
      await named.fill(`E2E Mob ${run}`);
      await page.getByRole("button", { name: "Continue", exact: true }).click();
    }
    const radios = sectors.getByRole("radio");
    await expect(radios).toHaveCount(8);
    const onboarding = await edges(canvasOf(sectors));
    expect(onboarding.top).toBe((await edges(topBar(page))).bottom);
    expect([onboarding.left, onboarding.right]).toEqual([0, WIDTH]);
    expect(onboarding.bottom).toBeGreaterThanOrEqual(HEIGHT);
    const grid = await edges(sectors);
    expect(grid.left).toBeGreaterThanOrEqual(0);
    expect(grid.right).toBeLessThanOrEqual(WIDTH);
    expect(grid.top).toBeGreaterThanOrEqual(0);
    expect(grid.bottom).toBeLessThanOrEqual(HEIGHT);
    // Two a row.
    const [first, second] = [await edges(radios.nth(0)), await edges(radios.nth(1))];
    expect(second.top).toBe(first.top);
    expect(second.left).toBeGreaterThan(first.right);
    expect(await scrollsSideways(page)).toBe(false);
  });
});
