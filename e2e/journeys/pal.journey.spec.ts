/**
 * Journey 3 — Command palette (US22): ⌘K and Search…, the platform's search, the New and Go to
 * entries, a failed search and a slow one. The search's answers are served at the network
 * boundary where a test needs them exact; pal-03 opens a real record of the community sample.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";

const APP_HOST = process.env.APP_HOST || "http://localhost:3000";
const MAIN = process.env.NEXT_PUBLIC_MAIN_TENANT_KEY || "main";
const GO_TO = [
  ["Home", ""],
  ["Funnel", "/dashboard"],
  ["Prospects", "/prospects"],
  ["Schools", "/schools"],
  ["Applications", "/applications"],
  ["Activities", "/activities"],
  ["Landing pages", "/landing-pages"],
  ["Tags", "/tags"],
  ["Needs you", "/needs-you"],
] as const;
const ADMIN_GO_TO = [
  ["Conversations", "/conversations"],
  ["Scoreboard", "/scoreboard"],
  ["Recruit", "/recruit"],
  ["Settings", "/settings"],
] as const;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const platformUrl = (org: string, path = "") =>
  `${APP_HOST}/platform/${encodeURIComponent(org)}${path}`;
const at = (org: string, path = "") =>
  new RegExp(`/platform/${esc(encodeURIComponent(org))}${esc(path)}/?(\\?|#|$)`);

const palette = (page: Page) => page.getByRole("dialog", { name: "Search", exact: true });
const input = (page: Page) =>
  palette(page).getByPlaceholder("Search prospects, schools, applications…");
const option = (page: Page, name: string | RegExp) =>
  palette(page).getByRole("option", { name, exact: typeof name === "string" });

/** Opens recruit on the account's own platform, on a page of the shell; returns the platform. */
async function gotoShell(page: Page): Promise<string> {
  await page.goto(APP_HOST);
  await page.waitForURL((url) => /^\/platform\/[^/]+\/?$/.test(url.pathname), { timeout: 60_000 });
  const org = decodeURIComponent(new URL(page.url()).pathname.split("/")[2]);
  await page.goto(platformUrl(org, "/notifications"));
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible({
    timeout: 60_000,
  });
  return org;
}

async function openPalette(page: Page) {
  // The last one gone first: its close hands focus back to where it opened.
  await expect(palette(page)).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+k");
  await expect(input(page)).toBeFocused();
}

/** Answers the platform's search with `answer(q)`, after `delay(q)` ms; keeps what was asked. */
async function stubSearch(
  page: Page,
  answer: (q: string) => Record<string, unknown>,
  delay: (q: string) => number = () => 0,
) {
  const asked: URL[] = [];
  await page.route(/\/api\/crm\/search\/\?/, async (route) => {
    const url = new URL(route.request().url());
    asked.push(url);
    const q = url.searchParams.get("q") ?? "";
    await new Promise((done) => setTimeout(done, delay(q)));
    await route.fulfill({ json: { q, persons: [], organizations: [], deals: [], ...answer(q) } });
  });
  return asked;
}

const six = <T>(make: (i: number) => T) => Array.from({ length: 6 }, (_, i) => make(i));

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("Journey 3: Command palette", () => {
  test("pal-01: ⌘K / Ctrl+K and Search… open the palette, and the shortcut closes it", async ({
    page,
  }) => {
    await gotoShell(page);
    await openPalette(page);
    await page.keyboard.press("ControlOrMeta+k");
    await expect(palette(page)).toBeHidden();
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button", { name: "Search…", exact: true })
      .click();
    await expect(input(page)).toBeFocused();
  });

  test("pal-02: after a short pause the platform's search lists up to six prospects with email, schools and applications with est. net tuition", async ({
    page,
  }) => {
    const asked = await stubSearch(page, () => ({
      persons: six((i) => ({
        id: `e2e-person-${i}`,
        name: `E2E Pal Person ${i}`,
        primary_email: `e2e-pal-${i}@example.edu`,
        app: "recruit",
      })),
      organizations: six((i) => ({
        id: `e2e-school-${i}`,
        name: `E2E Pal School ${i}`,
        app: "recruit",
      })),
      deals: six((i) => ({
        id: 9000 + i,
        title: `E2E Pal Application ${i}`,
        status: "open",
        lead_value: "18500.00",
        currency: "USD",
        app: "recruit",
      })),
    }));
    await gotoShell(page);
    await openPalette(page);
    // Typed faster than the pause: one request, for the whole text.
    await input(page).pressSequentially("E2E Pal", { delay: 40 });
    await expect(option(page, /E2E Pal Person 5/)).toBeVisible({ timeout: 15_000 });
    expect(asked.map((u) => u.searchParams.get("q"))).toEqual(["E2E Pal"]);
    expect(asked[0].searchParams.get("limit")).toBe("6");
    expect(asked[0].searchParams.get("app")).toBe("recruit");
    const group = (name: string) => palette(page).getByRole("group", { name });
    await expect(group("Prospects").getByRole("option")).toHaveCount(6);
    await expect(group("Schools").getByRole("option")).toHaveCount(6);
    await expect(group("Applications").getByRole("option")).toHaveCount(6);
    await expect(option(page, /E2E Pal Person 0/)).toContainText("e2e-pal-0@example.edu");
    await expect(option(page, /E2E Pal Application 0/)).toContainText("$18,500");
  });

  test("pal-03: picking a result opens its record", async ({ pageAs }) => {
    // The community platform answers from its sample: a real record behind the result.
    const visitor = await pageAs("community");
    await visitor.goto(platformUrl(MAIN, "/notifications"));
    await expect(visitor.getByRole("navigation", { name: "Main navigation" })).toBeVisible({
      timeout: 60_000,
    });
    await openPalette(visitor);
    await input(visitor).fill("Ada Lovelace");
    await option(visitor, /Ada Lovelace/)
      .first()
      .click();
    await expect(visitor).toHaveURL(new RegExp(`/platform/${esc(MAIN)}/prospects/[^/?#]+$`), {
      timeout: 30_000,
    });
    await expect(visitor.getByRole("heading", { level: 1, name: /Ada Lovelace/ })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("pal-04: each New entry opens its page with its New dialog", async ({ page }) => {
    const org = await gotoShell(page);
    for (const [name, path] of [
      ["New prospect", "/prospects"],
      ["New school", "/schools"],
      ["New application", "/applications"],
      ["New activity", "/activities"],
      ["New landing page", "/landing-pages"],
    ]) {
      await openPalette(page);
      await option(page, name).click();
      // The page opens its dialog once and drops `?new=1` from the address.
      await expect(page).toHaveURL(new RegExp(`${esc(path)}(\\?new=1)?$`), { timeout: 30_000 });
      expect(page.url()).toContain(`/platform/${encodeURIComponent(org)}/`);
      await expect(palette(page)).toBeHidden();
      await expect(page.getByRole("dialog")).toBeVisible({ timeout: 60_000 });
      await page.keyboard.press("Escape");
      // The palette and the New dialog may still be fading out together.
      await expect(page.locator('[role="dialog"]:not([data-closed])')).toHaveCount(0);
    }
  });

  test("pal-05: the Go to entries open every page everyone may open", async ({ pageAs }) => {
    const member = await pageAs("member");
    const org = await gotoShell(member);
    for (const [name, path] of GO_TO) {
      await openPalette(member);
      await option(member, name).click();
      await expect(member, name).toHaveURL(at(org, path), { timeout: 30_000 });
    }
  });

  test("pal-06: Conversations, Scoreboard, Recruit and Settings are offered only to those who may open them", async ({
    page,
    pageAs,
  }) => {
    const org = await gotoShell(page);
    for (const [name, path] of ADMIN_GO_TO) {
      await openPalette(page);
      await option(page, name).click();
      await expect(page, name).toHaveURL(at(org, path), { timeout: 30_000 });
    }
    // An admin in User mode and a member see what members see.
    await page.goto(platformUrl(org, "/notifications"));
    await page.getByRole("switch", { name: "Admin mode" }).click();
    await expect(page.getByRole("switch", { name: "Admin mode" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    const member = await pageAs("member");
    await gotoShell(member);
    for (const viewer of [page, member]) {
      await openPalette(viewer);
      await expect(option(viewer, "Tags")).toBeVisible();
      for (const [name] of ADMIN_GO_TO) await expect(option(viewer, name)).toHaveCount(0);
      await expect(option(viewer, "New landing page")).toHaveCount(0);
      await viewer.keyboard.press("Escape");
    }
  });

  test("pal-08: a new query never shows the previous query's matches while its own load", async ({
    page,
  }) => {
    await stubSearch(
      page,
      (q) => ({ persons: [{ id: `e2e-${q}`, name: `E2E ${q} Person`, app: "recruit" }] }),
      (q) => (q === "beta" ? 3_000 : 0),
    );
    await gotoShell(page);
    await openPalette(page);
    await input(page).fill("alpha");
    await expect(option(page, /E2E alpha Person/)).toBeVisible({ timeout: 15_000 });
    await input(page).fill("beta");
    // Polled through beta's three seconds: alpha's match never comes back.
    for (let i = 0; i < 12; i++) {
      await expect(option(page, /E2E alpha Person/)).toHaveCount(0);
      await page.waitForTimeout(250);
    }
    await expect(option(page, /E2E beta Person/)).toBeVisible({ timeout: 15_000 });
  });

  test("pal-09: Esc closes the palette; ↑ and ↓ move and ↵ opens", async ({ page }) => {
    // No record matches, so the entries keep their places.
    await stubSearch(page, () => ({}));
    const org = await gotoShell(page);
    await openPalette(page);
    const selected = palette(page).locator('[role="option"][aria-selected="true"]');
    await expect(selected).toHaveText("New prospect");
    await page.keyboard.press("ArrowDown");
    await expect(selected).toHaveText("New school");
    await page.keyboard.press("ArrowUp");
    await expect(selected).toHaveText("New prospect");
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();
    await openPalette(page);
    await input(page).fill("funnel");
    await expect(selected).toHaveText("Funnel");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(at(org, "/dashboard"), { timeout: 30_000 });
  });
});

test.describe("Journey 3: Command palette — a failed search", () => {
  // The search the test makes fail.
  test.use({ allowedConsoleErrors: [/\/api\/crm\/search\//] });

  test("pal-07: when the search fails, the palette says so in the platform's words", async ({
    page,
  }) => {
    await page.route(/\/api\/crm\/search\/\?/, (route) =>
      route.fulfill({ status: 503, json: { detail: "E2E: the search is down for maintenance." } }),
    );
    await gotoShell(page);
    await openPalette(page);
    await input(page).fill("anything");
    await expect(palette(page).getByRole("alert")).toHaveText(
      "E2E: the search is down for maintenance.",
      { timeout: 15_000 },
    );
    await expect(palette(page).getByText("No results")).toHaveCount(0);
  });
});
