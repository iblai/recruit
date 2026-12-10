/**
 * Journey 19, error states (US15): the error notices, an unknown address, a platform whose CRM
 * can't keep recruit's records apart, a lost connection, a refused write and a stale tab. The
 * throwaway platform keeps apps apart, so its refusal is stood in for at the CRM's overview.
 */
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures/test";
import {
  APP,
  APP_HOST,
  APP_URL,
  STUB,
  home,
  landOnHome,
  landing,
  mirrorPlatform,
  sessionPayload,
  signInApp,
  stamp,
} from "../fixtures/session";

const OVERVIEW = /\/api\/crm\/overview\/(\?|$)/;
const SCOPE_TITLE = "Recruit can’t open this platform’s CRM";
const shell = (page: Page) => page.getByRole("button", { name: "Toggle sidebar" });
const notice = (page: Page) => page.getByRole("main").getByText(SCOPE_TITLE);
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const onPath = (path: string) => (url: URL) => url.origin === APP && url.pathname === path;

/** Opens New prospect on Prospects and creates `name`. */
async function createProspect(page: Page, own: string, name: string, before?: () => Promise<void>) {
  await page.goto(`${APP_HOST}${home(own)}/prospects`);
  await page.getByRole("button", { name: "New prospect" }).first().click({ timeout: 60_000 });
  const dialog = page.getByRole("dialog", { name: "New prospect" });
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await before?.();
  await dialog.getByRole("button", { name: "Create prospect" }).click();
}

test.describe("Journey 19: error states", () => {
  test("err-01: a bad link or sign-in hand-over opens “Bad request” with Go home and Sign in again", async ({
    page,
  }) => {
    await page.goto(`${APP_HOST}/sso-login-complete?data=x`);
    await page.waitForURL(onPath("/error/400"), { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Bad request" })).toBeVisible();
    await expect(page.getByText("Something in that link was not right.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Go home" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in again" })).toBeVisible();
  });

  test.describe("a platform the SDK gives up on", () => {
    test.use({ allowedConsoleErrors: [/\[TenantProvider\] Auth failure/] });

    test("err-02: when the SDK can't put them on the requested platform, “No access to this platform” shows", async ({
      page,
    }) => {
      await landOnHome(page);
      const gone = `e2e-gone-${stamp()}`;
      // Listed as theirs, refused by the platform, and already sent through the sign-in app once.
      await page.evaluate((key) => {
        const tenants = JSON.parse(localStorage.getItem("tenants") ?? "[]");
        localStorage.setItem("tenants", JSON.stringify([...tenants, { key, org: key }]));
        sessionStorage.setItem(`tenant_access_attempt_${key}`, "1");
      }, gone);
      await page.goto(`${APP_HOST}${home(gone)}`);
      await page.waitForURL(onPath("/error/403"), { timeout: 60_000 });
      await expect(
        page.getByRole("heading", { level: 1, name: "No access to this platform" }),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Sign in again" })).toBeVisible();
    });
  });

  test("err-03: `/error/404` shows “Not found” with Go home", async ({ page }) => {
    await page.goto(`${APP_HOST}/error/404`);
    await expect(page.getByRole("heading", { level: 1, name: "Not found" })).toBeVisible();
    await expect(page.getByText("We could not find what you were looking for.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Go home" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in again" })).toHaveCount(0);
  });

  test("err-04: any other code shows “Something went wrong — Please try again.”", async ({
    page,
  }) => {
    for (const code of ["418", "500"]) {
      await page.goto(`${APP_HOST}/error/${code}`);
      await expect(
        page.getByRole("heading", { level: 1, name: "Something went wrong" }),
      ).toBeVisible();
      await expect(page.getByText("Please try again.")).toBeVisible();
      await expect(page.getByRole("link", { name: "Go home" })).toBeVisible();
    }
  });

  test("err-05: Sign in again logs out through the sign-in app; Go home goes to `/`", async ({
    page,
    pageAs,
  }) => {
    const own = await landOnHome(page);
    await page.route(signInApp("/logout"), (route) => route.fulfill(STUB));
    await page.goto(`${APP_HOST}/error/403`);
    await page.getByRole("button", { name: "Sign in again" }).click();
    await page.waitForURL(signInApp("/logout"), { timeout: 30_000 });
    const asked = new URL(page.url()).searchParams;
    expect(asked.get("redirect-to")).toBe(APP_URL);
    expect(asked.get("tenant")).toBe(own);
    // Go home, in a session still signed in.
    const signedIn = await pageAs("admin");
    await signedIn.goto(`${APP_HOST}/error/404`);
    await signedIn.getByRole("link", { name: "Go home" }).click();
    await signedIn.waitForURL(onPath(home(own)), { timeout: 60_000 });
  });

  test.describe("an address that matches no page", () => {
    // The browser logs the document's own 404 as a console error.
    test.use({ allowedConsoleErrors: [/status of 404/] });

    test("err-06: an address matching no page shows recruit's not-found notice, inside the shell for a platform address and on its own otherwise", async ({
      page,
    }) => {
      const own = await landOnHome(page);
      await page.goto(`${APP_HOST}/no-such-page`);
      await expect(page.getByRole("heading", { level: 1, name: "Not found" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Go home" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Sign in again" })).toHaveCount(0);
      await expect(shell(page)).toHaveCount(0);

      await page.goto(`${APP_HOST}${home(own)}/no-such-page`);
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 1, name: "Not found" })).toBeVisible({
        timeout: 60_000,
      });
      await expect(shell(page)).toBeVisible();
      await expect(main).toHaveCount(1);
      await main.getByRole("link", { name: "Go home" }).click();
      await page.waitForURL(onPath(home(own)), { timeout: 60_000 });
    });
  });

  test.describe("a platform that answers it can't keep apps apart", () => {
    test.use({ allowedConsoleErrors: [/status of 503/] });

    test("err-09: the page body says “Recruit can’t open this platform’s CRM” with the platform's reason, the sidebar and top bar kept", async ({
      page,
    }) => {
      const own = await landOnHome(page);
      const reason = "E2E: this platform’s CRM can’t keep apps apart.";
      await page.route(OVERVIEW, (route) =>
        route.fulfill({ status: 503, json: { code: "app_scope_unavailable", detail: reason } }),
      );
      await page.goto(`${APP_HOST}${home(own)}/prospects`);
      await expect(notice(page)).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole("main").getByText(reason)).toBeVisible();
      await expect(shell(page)).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Applications", exact: true }).first(),
      ).toBeVisible();
    });
  });

  test("err-10: one refusal holds on every page of the visit, the setup wizard included, until a reload asks again", async ({
    page,
  }) => {
    // The refusal must outlive the minute the CRM keeps an unused answer.
    test.slow();
    const own = await landOnHome(page);
    // A platform whose overview isn't recruit's: it ignores the app scope.
    await page.route(OVERVIEW, (route) => route.fulfill({ json: { app: "crm" } }));
    // The setup wizard first, so the visit can come back to it without a reload.
    await page.goto(`${APP_HOST}${home(own)}/onboarding?flow=admin`);
    await expect(shell(page)).toBeVisible({ timeout: 60_000 });
    await page.getByRole("link", { name: "Prospects", exact: true }).first().click();
    await expect(notice(page)).toBeVisible({ timeout: 60_000 });
    await page.getByRole("link", { name: "Activities", exact: true }).first().click();
    await page.waitForURL(onPath(`${home(own)}/activities`));
    await expect(notice(page)).toBeVisible();
    await page.goBack();
    await page.goBack();
    await page.waitForURL(onPath(`${home(own)}/onboarding`));
    await expect(notice(page)).toBeVisible();
    await page.waitForTimeout(65_000);
    await expect(notice(page)).toBeVisible();
    // A reload asks the platform again.
    await page.unroute(OVERVIEW);
    await page.reload();
    await expect(shell(page)).toBeVisible({ timeout: 60_000 });
    await page.getByRole("link", { name: "Prospects", exact: true }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: /^Prospects/ })).toBeVisible({
      timeout: 60_000,
    });
    await expect(notice(page)).toHaveCount(0);
  });

  test("err-11: before the first list of a visit recruit asks the platform to confirm the scope, so an empty list is never taken for proof", async ({
    page,
  }) => {
    const own = await landOnHome(page);
    // Home's own requests end with it, so the first recorded is the new visit's.
    await page.goto("about:blank");
    const asked: string[] = [];
    page.on("request", (r) => {
      const url = new URL(r.url());
      if (url.pathname.includes("/api/crm/")) asked.push(`${url.pathname}${url.search}`);
    });
    // The overview doesn't echo recruit's scope, and the list would read empty.
    await page.route(OVERVIEW, (route) => route.fulfill({ json: {} }));
    await page.route(/\/api\/crm\/persons\/(\?|$)/, (route) =>
      route.fulfill({ json: { count: 0, next: null, previous: null, results: [] } }),
    );
    await page.goto(`${APP_HOST}${home(own)}/prospects`);
    await expect(notice(page)).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("No prospects yet")).toHaveCount(0);
    expect(asked[0]).toMatch(/\/api\/crm\/overview\/\?(.*&)?app=recruit(&|$)/);
    expect(asked.filter((path) => path.includes("/persons/"))).toEqual([]);
  });

  test.describe("the network down", () => {
    test.use({ allowedConsoleErrors: [/ERR_INTERNET_DISCONNECTED/] });

    test("err-12: a request that fails offline says “Network error — check your connection.” where they acted", async ({
      page,
      context,
    }) => {
      const own = await landOnHome(page);
      try {
        await createProspect(page, own, `E2E Offline ${stamp()}`, () => context.setOffline(true));
        await expect(toast(page, "Network error — check your connection.")).toBeVisible({
          timeout: 20_000,
        });
      } finally {
        await context.setOffline(false);
      }
    });
  });

  test.describe("a CRM Viewer", () => {
    test.use({ allowedConsoleErrors: [/status of 403/] });

    test("err-13: a write the platform refuses with 403 says “You don’t have permission to do that”", async ({
      pageAs,
    }) => {
      const viewer = await pageAs("viewer");
      const own = await landOnHome(viewer);
      await createProspect(viewer, own, `E2E Refused ${stamp()}`);
      await expect(toast(viewer, "You don’t have permission to do that")).toBeVisible({
        timeout: 20_000,
      });
    });
  });

  test("err-16: a tab left behind after a switch in another tab goes to `/`, which opens the session's platform", async ({
    page,
    context,
  }) => {
    const own = await landOnHome(page);
    const other = `e2e-second-${stamp()}`;
    await mirrorPlatform(page, own, other);
    const data = await sessionPayload(page, other);
    await page.goto(`${APP_HOST}${home(own)}/prospects`);
    await expect(shell(page)).toBeVisible({ timeout: 60_000 });
    const toRoot = page.waitForRequest((r) => onPath("/")(new URL(r.url())), { timeout: 90_000 });
    // Another tab signs in to the other platform.
    const elsewhere = await context.newPage();
    await elsewhere.goto(landing(data));
    await toRoot;
    await page.waitForURL(onPath(home(other)), { timeout: 60_000 });
  });
});
