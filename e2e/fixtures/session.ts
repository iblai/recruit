import { expect, type BrowserContext, type Page } from "@playwright/test";

/** Sign-in state for the journeys (tokens are read and handed on, never printed), and the shell's pages. */

export const APP_HOST = process.env.APP_HOST || "http://localhost:3000";
export const APP = new URL(APP_HOST).origin;
/** Recruit's one address, the build's NEXT_PUBLIC_APP_URL (e2e/playwright.config.ts). */
export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || APP_HOST).replace(/\/+$/, "");
export const MAIN = process.env.NEXT_PUBLIC_MAIN_TENANT_KEY || "main";

export const stamp = () => Date.now().toString(36);

/** A platform's home. */
export const home = (key: string) => `/platform/${encodeURIComponent(key)}`;

/** The shell's pages after a platform's home (FR-014); ADMIN_PAGES need Admin mode. */
export const PAGES = [
  "",
  "/dashboard",
  "/prospects",
  "/schools",
  "/applications",
  "/activities",
  "/landing-pages",
  "/tags",
  "/needs-you",
  "/notifications",
  "/onboarding",
];
export const ADMIN_PAGES = [
  "/conversations",
  "/scoreboard",
  "/recruit",
  "/settings",
  "/admin/users",
];

/** Opens `url` and waits until its page is drawn and settled. */
export async function visit(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 }).first(), url).toBeVisible({
    timeout: 60_000,
  });
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
}

/** Answers a navigation off recruit's origin that a test only inspects. */
export const STUB = { contentType: "text/html", body: "<title>stub</title>" };

/** The sign-in app's page at `path`. */
export const signInApp = (path: string) => (url: URL) =>
  url.origin !== APP && url.pathname === path;

/** The platform memberships read, by recruit and by the SDK. */
export const MEMBERSHIPS = /\/api\/core\/users\/platforms\/\?/;

/** Opens `/` and lands on the user's platform; returns its key. */
export async function landOnHome(page: Page): Promise<string> {
  await page.goto(APP_HOST);
  await page.waitForURL((url) => url.origin === APP && /^\/platform\/[^/]+$/.test(url.pathname), {
    timeout: 90_000,
  });
  return decodeURIComponent(new URL(page.url()).pathname.split("/")[2]);
}

/** What the sign-in app hands back for this page's session, on `tenant` when given. */
export function sessionPayload(page: Page, tenant?: string): Promise<string> {
  return page.evaluate((platform) => {
    const data: Record<string, string> = {};
    for (const key of [
      "axd_token",
      "axd_token_expires",
      "dm_token",
      "dm_token_expires",
      "userData",
      "tenant",
    ]) {
      const value = localStorage.getItem(key);
      if (value !== null) data[key] = value;
    }
    if (platform) data.tenant = platform;
    data.current_tenant = JSON.stringify({ key: data.tenant });
    return JSON.stringify(data);
  }, tenant);
}

/** The landing a sign-in returns to. */
export const landing = (data: string, query = "") =>
  `${APP_HOST}/sso-login-complete?${query}${query ? "&" : ""}data=${encodeURIComponent(data)}`;

/** Recruit's local storage in this context. */
export async function appStorage(context: BrowserContext): Promise<Record<string, string>> {
  const { origins } = await context.storageState();
  const entries = origins.find((o) => o.origin === APP)?.localStorage ?? [];
  return Object.fromEntries(entries.map((e) => [e.name, e.value]));
}

/**
 * A second platform of the account's own, which the throwaway platform can't make: `other` answers
 * as `own` under another name, in the memberships and in every platform request of the context.
 */
export async function mirrorPlatform(page: Page, own: string, other: string) {
  const context = page.context();
  await context.route(MEMBERSHIPS, async (route) => {
    const response = await route.fetch();
    const held = (await response.json()) as { key: string }[];
    const mine = held.find((p) => p.key === own);
    const json = mine
      ? [...held, { ...mine, key: other, org: other, platform_name: "E2E Second" }]
      : held;
    await route.fulfill({ response, json });
  });
  await context.route(
    (url) => url.origin !== APP && url.href.includes(other),
    (route) => {
      const request = route.request();
      const postData = request.postData()?.replaceAll(other, own);
      return route.continue({
        url: request.url().replaceAll(other, own),
        ...(postData === undefined ? {} : { postData }),
      });
    },
  );
  await page.evaluate(
    ([own, other]) => {
      const tenants = JSON.parse(localStorage.getItem("tenants") ?? "[]") as { key: string }[];
      const mine = tenants.find((t) => t.key === own);
      localStorage.setItem(
        "tenants",
        JSON.stringify([
          ...tenants,
          { ...mine, key: other, org: other, platform_name: "E2E Second" },
        ]),
      );
    },
    [own, other],
  );
}
