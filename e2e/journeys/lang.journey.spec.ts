/**
 * Journey 22 — Language and copy (US16): recruit's words come from its one English catalog and the
 * SDK's parts are pinned to English; a browser or a profile in Spanish, French or Chinese changes
 * nothing, on the public side and in the chat too; counts, amounts and dates read the English way;
 * Recruit answers a student in the student's own language. Another language is only ever set in a
 * browser copy, never on the account.
 */
import type { Locator, Page } from "@playwright/test";
import en from "../../messages/en.json";
import { expect, test } from "../fixtures/test";
import { APP, APP_HOST, home, landOnHome } from "../fixtures/session";

const BROWSERS = ["es-ES", "fr-FR", "zh-CN"];
const PROFILES = ["es", "fr", "zh"];
const LANGUAGE_COOKIES = ["NEXT_LOCALE", "openedx-language-preference"];
const NOTIFICATION = {
  id: "e2e-lang-notification",
  title: "E2E lang notification",
  body: "<p>Sent by a journey.</p>",
  status: "UNREAD",
  created_at: "2026-03-02T12:00:00Z",
  context: {},
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const url = (org: string, path = "") => `${APP_HOST}${home(org)}${path}`;
const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main navigation" });
const sidebar = (page: Page) => page.locator('[data-sidebar="sidebar"]').first();
const palette = (page: Page) => page.getByRole("dialog", { name: "Search", exact: true });

/** Every string of the catalog as a pattern, its ICU arguments matching anything. */
const patterns = (value: unknown): RegExp[] =>
  typeof value === "string"
    ? [new RegExp(`^${esc(value).replace(/\\\{[^}]*\\\}/g, ".+")}$`)]
    : Object.values(value as Record<string, unknown>).flatMap(patterns);
const CATALOG = patterns(en);

/** The words a region shows or names: its text, and its own and its controls' labels. */
function wordsIn(region: Locator): Promise<string[]> {
  return region.evaluate((root) => {
    const words: string[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      words.push(node.textContent ?? "");
    for (const el of [root, ...root.querySelectorAll("*")])
      for (const name of ["aria-label", "placeholder", "title", "alt"])
        words.push(el.getAttribute(name) ?? "");
    return words.map((w) => w.trim()).filter((w) => /\p{L}/u.test(w));
  });
}

/** The profile's language, and the cookies other ibl.ai apps keep it in, in this browser only. */
async function speak(page: Page, language: string) {
  await page.evaluate((lang) => {
    const meta = JSON.parse(localStorage.getItem("user_metadata") ?? "{}");
    localStorage.setItem(
      "user_metadata",
      JSON.stringify({ ...meta, public_metadata: { ...meta.public_metadata, language: lang } }),
    );
  }, language);
  await page
    .context()
    .addCookies(LANGUAGE_COOKIES.map((name) => ({ name, value: language, url: APP })));
}

/** The shell, recruit's words and the SDK's, in English. */
async function expectEnglish(page: Page, org: string) {
  await page.goto(url(org, "/notifications"));
  await expect(mainNav(page)).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1, name: /^Notifications\b/ })).toBeVisible();
  await expect(mainNav(page).getByRole("link", { name: "Prospects", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Toggle sidebar", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Collapse sidebar", exact: true })).toBeVisible();
  await expect(
    sidebar(page).getByRole("button", { name: "Notifications", exact: true }),
  ).toBeVisible();
  await expect(sidebar(page).getByRole("link", { name: "Support", exact: true })).toBeVisible();
}

/** A public page and the chat that do not exist, their notices in English. */
async function expectEnglishOutside(page: Page, org: string) {
  await page.goto(`${APP_HOST}/p/${encodeURIComponent(org)}/e2e-no-such-page`);
  await expect(page.getByText("This page is not available")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.goto(`${APP_HOST}/chat/e2e-no-such-platform`);
  await expect(page.getByText("This chat is not available")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("Journey 22: Language and copy — one English catalog", () => {
  test("lang-01: every word recruit shows comes from its one English catalog", async ({ page }) => {
    const org = await landOnHome(page);
    await page.goto(url(org, "/notifications"));
    await expect(mainNav(page)).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    const bar = page.locator("header").first();
    const crumbs = bar.getByRole("navigation", { name: "Breadcrumb", exact: true });
    // The platform's own name heads the breadcrumbs; it is the platform's word, not recruit's.
    const platform = await crumbs.getByRole("link").first().innerText();
    const shown = [
      ...(await wordsIn(page.locator('a[href="#main-content"]'))),
      // The SDK names its sidebar's nav from its own catalog.
      ...(await wordsIn(mainNav(page))).filter((w) => w !== "Main navigation"),
      ...(await wordsIn(bar.getByRole("button", { name: "Toggle sidebar", exact: true }))),
      ...(await wordsIn(
        bar.getByRole("switch", { name: "Admin mode", exact: true }).locator(".."),
      )),
      ...(await wordsIn(crumbs)).filter((w) => w !== platform),
      ...(await wordsIn(page.locator("#main-content > div").first())),
    ];
    await page.keyboard.press("ControlOrMeta+k");
    await expect(palette(page)).toBeVisible();
    shown.push(...(await wordsIn(palette(page))));
    await page.keyboard.press("Escape");
    await page.goto(`${APP_HOST}/error/404`);
    await expect(page.getByRole("heading", { level: 1, name: "Not found" })).toBeVisible();
    shown.push(...(await wordsIn(page.getByRole("main"))));
    expect(shown.length).toBeGreaterThan(30);
    expect(shown.filter((w) => !CATALOG.some((re) => re.test(w)))).toEqual([]);
  });

  test("lang-02: the SDK's parts stay in English with the browser and the profile in Spanish", async ({
    pageAs,
  }) => {
    const page = await pageAs("admin", { locale: "es-ES" });
    const org = await landOnHome(page);
    await speak(page, "es");
    await expectEnglish(page, org);
    for (const row of ["Management", "Secrets", "Advanced"])
      await expect(sidebar(page).getByRole("button", { name: row, exact: true })).toBeVisible();
    await expect(
      page
        .locator("header")
        .first()
        .getByRole("button", { name: /^\d+ Notifications?$/ }),
    ).toBeVisible();
    await page.getByRole("button", { name: /^More options/ }).click();
    for (const item of ["Profile", "Account", "Log Out"])
      await expect(page.getByRole("menuitem", { name: item, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await sidebar(page).getByRole("button", { name: "Management", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "Organization settings", exact: true }),
    ).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("Journey 22: Language and copy — another language asked for", () => {
  // The public notices answer an address that matches nothing.
  test.use({ allowedConsoleErrors: [/status of 404/] });

  test("lang-04: with the browser in Spanish, French or Chinese, recruit, its public pages and its chat stay in English, and no language cookie is set", async ({
    pageAs,
  }) => {
    test.setTimeout(300_000);
    for (const locale of BROWSERS) {
      const page = await pageAs("admin", { locale });
      const org = await landOnHome(page);
      await expectEnglish(page, org);
      await expectEnglishOutside(page, org);
      const cookies = (await page.context().cookies()).map((c) => c.name);
      expect(
        cookies.filter((name) => /lang|locale/i.test(name)),
        locale,
      ).toEqual([]);
    }
  });

  test("lang-05: with the profile in Spanish, French or Chinese, recruit, its public pages and its chat stay in English, and recruit never syncs the language", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const org = await landOnHome(page);
    for (const language of PROFILES) {
      await speak(page, language);
      await expectEnglish(page, org);
      await expectEnglishOutside(page, org);
      // Read by no page and rewritten by none.
      const cookies = await page.context().cookies();
      for (const name of LANGUAGE_COOKIES)
        expect(cookies.find((c) => c.name === name)?.value, name).toBe(language);
    }
  });
});

test.describe("Journey 22: Language and copy — formats", () => {
  test("lang-06: in a Spanish browser, counts, amounts and dates read the English way", async ({
    pageAs,
  }) => {
    const page = await pageAs("admin", { locale: "es-ES", timezoneId: "UTC" });
    // A count: 1,234 of each kind Needs you counts.
    await page.route(/\/api\/crm\/activities\/\?/, (route) =>
      new URL(route.request().url()).searchParams.has("metadata__has_key")
        ? route.fulfill({
            json: { count: 1234, next_page: null, previous_page: null, results: [] },
          })
        : route.continue(),
    );
    // An amount: an application in euros, found by the palette.
    await page.route(/\/api\/crm\/search\/\?/, (route) =>
      route.fulfill({
        json: {
          q: "E2E",
          persons: [],
          organizations: [],
          deals: [
            {
              id: 9100,
              title: "E2E Lang Application",
              status: "open",
              lead_value: "18500.50",
              currency: "EUR",
              app: "recruit",
            },
          ],
        },
      }),
    );
    // A date: a notification from March 2, 2026, noon; opening it marks it read.
    await page.route(
      /\/api\/notification\/v1\/orgs\/[^/]+\/(users\/[^/]+\/notifications\/|mark-all-as-read)/,
      (route) =>
        route.request().method() === "GET"
          ? route.fulfill({
              json: { count: 1, next: null, previous: null, results: [NOTIFICATION] },
            })
          : route.fulfill({ json: {} }),
    );
    const org = await landOnHome(page);
    await page.goto(url(org, `/notifications/${NOTIFICATION.id}`));
    await expect(mainNav(page).getByTestId("needs-you-count")).toHaveText("3,702", {
      timeout: 30_000,
    });
    await expect(mainNav(page).getByRole("link", { name: /^Needs you/ })).toHaveAccessibleName(
      "Needs you, 3,702 waiting",
    );
    await expect(page.getByTestId("notification-details-title")).toHaveText(NOTIFICATION.title, {
      timeout: 60_000,
    });
    await expect(page.getByText("March 2, 2026 at 12:00 PM")).toBeVisible();
    await page.keyboard.press("ControlOrMeta+k");
    await palette(page).getByPlaceholder("Search prospects, schools, applications…").fill("E2E");
    await expect(palette(page).getByRole("option", { name: /E2E Lang Application/ })).toContainText(
      "€18,500.50",
      { timeout: 15_000 },
    );
  });
});

test.describe("Journey 22: Language and copy — a student in the chat", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("lang-07: Recruit answers a student who writes in Spanish in Spanish", async ({
    page,
    pageAs,
  }) => {
    test.setTimeout(180_000);
    const org = await landOnHome(await pageAs("admin"));
    await page.goto(`${APP_HOST}/chat/${encodeURIComponent(org)}`);
    await expect(page.getByText(/^Hi, I’m Recruit\b/)).toBeVisible({ timeout: 60_000 });
    const replies = page.getByTestId("ai-message-body");
    const before = await replies.count();
    const input = page.locator("#chat-input-textarea");
    await input.fill("Hola, ¿qué programas ofrecen y cuándo es la fecha límite para solicitar?");
    // It sends once connected, as a student's click would.
    const send = page.getByRole("button", { name: "Send message", exact: true });
    await expect(send).toBeEnabled({ timeout: 60_000 });
    await send.click();
    await expect.poll(() => replies.count(), { timeout: 120_000 }).toBeGreaterThan(before);
    await expect(page.getByRole("button", { name: "Stop streaming", exact: true })).toHaveCount(0, {
      timeout: 120_000,
    });
    const reply = (await replies.last().innerText()).toLowerCase();
    const count = (words: RegExp) => reply.match(words)?.length ?? 0;
    expect(
      count(/\b(el|la|los|las|de|del|que|para|con|por|una?|es|programas)\b/g),
      reply,
    ).toBeGreaterThan(count(/\b(the|and|of|to|for|with|is|our|you|programs?)\b/g));
  });
});
