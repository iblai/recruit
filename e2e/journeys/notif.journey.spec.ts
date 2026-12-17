/**
 * Journey 32 — Notifications (US23): the SDK's bell in the top bar and its page, from the bell, the
 * footer and the list. A notification a test opens is served at the network boundary, as the
 * throwaway platform sends none of its own.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";

const APP_HOST = process.env.APP_HOST || "http://localhost:3000";
const MAIN = process.env.NEXT_PUBLIC_MAIN_TENANT_KEY || "main";
const NOTIFICATION = {
  id: "e2e-notification",
  title: "E2E notification",
  body: "<p>Sent by a journey.</p>",
  status: "UNREAD",
  created_at: new Date().toISOString(),
  context: {},
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const platformUrl = (org: string, path = "") =>
  `${APP_HOST}/platform/${encodeURIComponent(org)}${path}`;
const at = (org: string, path = "") =>
  new RegExp(`/platform/${esc(encodeURIComponent(org))}${esc(path)}/?(\\?|#|$)`);

const bell = (page: Page) =>
  page
    .locator("header")
    .first()
    .getByRole("button", { name: /^\d+ Notifications?$/ });
const footerRow = (page: Page, name: string) =>
  page.locator('[data-sidebar="sidebar"]').first().getByRole("button", { name, exact: true });
const title = (page: Page) => page.getByRole("heading", { level: 1, name: /^Notifications\b/ });

/** Opens recruit and lands on the account's own platform; returns its key. */
async function gotoHome(page: Page): Promise<string> {
  await page.goto(APP_HOST);
  await page.waitForURL((url) => /^\/platform\/[^/]+\/?$/.test(url.pathname), { timeout: 60_000 });
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible({
    timeout: 60_000,
  });
  return decodeURIComponent(new URL(page.url()).pathname.split("/")[2]);
}

/** The platform holds one unread notification for this user; marking it read is answered too. */
async function oneNotification(page: Page) {
  await page.route(
    /\/api\/notification\/v1\/orgs\/[^/]+\/users\/[^/]+\/notifications-count\//,
    (route) => route.fulfill({ json: { count: 1 } }),
  );
  await page.route(
    /\/api\/notification\/v1\/orgs\/[^/]+\/(users\/[^/]+\/notifications\/|mark-all-as-read)/,
    (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ json: { count: 1, next: null, previous: null, results: [NOTIFICATION] } })
        : route.fulfill({ json: {} }),
  );
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("Journey 32: Notifications", () => {
  test("notif-01: on a desktop and a phone, the top bar's bell holds the user's notifications for this platform", async ({
    page,
  }) => {
    const asked = page.waitForRequest(
      /\/api\/notification\/v1\/orgs\/[^/]+\/users\/[^/]+\/notifications-count\//,
    );
    const org = await gotoHome(page);
    const user = await page.evaluate(
      () => JSON.parse(localStorage.getItem("userData") ?? "{}").user_nicename as string,
    );
    expect(new URL((await asked).url()).pathname).toContain(
      `/orgs/${encodeURIComponent(org)}/users/${encodeURIComponent(user)}/`,
    );
    await expect(bell(page)).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(bell(page)).toBeVisible();
    await bell(page).click();
    await expect(page.getByRole("menu").getByText("Notifications", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
  });

  test("notif-02: a notification opened from the bell opens the page with it selected; View all on the newest", async ({
    page,
  }) => {
    await oneNotification(page);
    const org = await gotoHome(page);
    await bell(page).click();
    await page.getByRole("menuitem", { name: new RegExp(NOTIFICATION.title) }).click();
    await expect(page).toHaveURL(at(org, `/notifications/${NOTIFICATION.id}`), { timeout: 30_000 });
    await expect(page.getByTestId("notification-details-title")).toHaveText(NOTIFICATION.title, {
      timeout: 60_000,
    });
    await bell(page).click();
    await page.getByRole("button", { name: "View all", exact: true }).click();
    await expect(page).toHaveURL(at(org, "/notifications"), { timeout: 30_000 });
    // The SDK shows the newest when the address names none.
    await expect(page.getByTestId("notification-details-title")).toHaveText(NOTIFICATION.title, {
      timeout: 60_000,
    });
    // View all leaves the bell open.
    await page.keyboard.press("Escape");
  });

  test("notif-03: for a user not on a trial, Notifications in the footer opens the notifications page", async ({
    pageAs,
  }) => {
    const member = await pageAs("member");
    const org = await gotoHome(member);
    await footerRow(member, "Notifications").click();
    await expect(member).toHaveURL(at(org, "/notifications"), { timeout: 30_000 });
    await expect(title(member)).toBeVisible({ timeout: 60_000 });
  });

  test("notif-04: the page reads Notifications — Recruit events and platform alerts for you over the SDK's list and detail, with the admin's tools for admins", async ({
    page,
    pageAs,
  }) => {
    const org = await gotoHome(page);
    await page.goto(platformUrl(org, "/notifications"));
    await expect(title(page)).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("Recruit events and platform alerts for you")).toBeVisible();
    await expect(page.getByTestId("notification-display-container")).toBeVisible();
    await expect(page.getByTestId("notification-details-panel")).toBeVisible();
    await expect(page.getByTestId("notification-alerts-tab")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("new-notification-button")).toBeVisible();

    const member = await pageAs("member");
    const own = await gotoHome(member);
    await member.goto(platformUrl(own, "/notifications"));
    await expect(member.getByTestId("notification-inbox-tab")).toBeVisible({ timeout: 60_000 });
    await expect(member.getByTestId("notification-alerts-tab")).toHaveCount(0);
    await expect(member.getByTestId("new-notification-button")).toHaveCount(0);
  });

  test("notif-05: on a trial, Notifications in the footer opens the upgrade dialog, and the bell still works", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await visitor.goto(platformUrl(MAIN, "/notifications"));
    await footerRow(visitor, "Notifications").click({ timeout: 60_000 });
    const upgrade = visitor
      .getByRole("dialog")
      .filter({ has: visitor.getByRole("heading", { name: /^(Choose|Change) Your Plan$/ }) });
    await expect(upgrade).toBeVisible({ timeout: 30_000 });
    await visitor.keyboard.press("Escape");
    await expect(upgrade).toBeHidden();
    await bell(visitor).click();
    await visitor.getByRole("button", { name: "View all", exact: true }).click();
    await expect(visitor).toHaveURL(at(MAIN, "/notifications"), { timeout: 30_000 });
  });
});
