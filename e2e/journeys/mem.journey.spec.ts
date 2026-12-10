/**
 * Journey 18 — Team and members (US14): Users & roles, the SDK's management surface where the CRM
 * roles are given, the footer's Invites and Organization settings, and what a member meets.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";

const APP_HOST = process.env.APP_HOST || "http://localhost:3000";
const MAIN = process.env.NEXT_PUBLIC_MAIN_TENANT_KEY || "main";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const platformUrl = (org: string, path = "") =>
  `${APP_HOST}/platform/${encodeURIComponent(org)}${path}`;
const at = (org: string, path = "") =>
  new RegExp(`/platform/${esc(encodeURIComponent(org))}${esc(path)}/?(\\?|#|$)`);

const main = (page: Page) => page.locator("#main-content");
const sidebar = (page: Page) => page.locator('[data-sidebar="sidebar"]').first();
const footerRow = (page: Page, name: string) =>
  sidebar(page).getByRole("button", { name, exact: true });
const settings = (page: Page) =>
  page.getByRole("dialog", { name: "Organization settings", exact: true });
const usersAndRoles = (page: Page) =>
  page.getByRole("heading", { level: 1, name: /^Users & roles\b/ });
const adminSwitch = (page: Page) => page.getByRole("switch", { name: "Admin mode" });
const upgrade = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByRole("heading", { name: /^(Choose|Change) Your Plan$/ }) });

/** Opens recruit and lands on the account's own platform; returns its key. */
async function gotoHome(page: Page): Promise<string> {
  await page.goto(APP_HOST);
  await page.waitForURL((url) => /^\/platform\/[^/]+\/?$/.test(url.pathname), { timeout: 60_000 });
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible({
    timeout: 60_000,
  });
  return decodeURIComponent(new URL(page.url()).pathname.split("/")[2]);
}

async function gotoUsersAndRoles(page: Page): Promise<string> {
  const org = await gotoHome(page);
  await page.goto(platformUrl(org, "/admin/users"));
  await expect(usersAndRoles(page)).toBeVisible({ timeout: 60_000 });
  return org;
}

async function userMode(page: Page) {
  await adminSwitch(page).click();
  await expect(adminSwitch(page)).toHaveAttribute("aria-checked", "false");
}

test.describe("Journey 18: Team and members — Users & roles", () => {
  test("mem-01: Users & roles is the SDK's management surface for this platform, where the CRM roles are given", async ({
    page,
  }) => {
    await gotoUsersAndRoles(page);
    await expect(main(page).getByText(/this platform/)).toBeVisible();
    for (const tab of ["Users", "Groups", "Roles", "Policies", "Teams", "Alerts"])
      await expect(main(page).getByRole("tab", { name: tab, exact: true })).toBeVisible({
        timeout: 30_000,
      });
    await main(page).getByRole("tab", { name: "Policies", exact: true }).click();
    // The list pages by ten; its search finds recruit's four.
    await main(page).getByRole("textbox", { name: "Search policies" }).fill("CRM");
    for (const role of ["Viewer", "User", "Manager", "Inviter"])
      await expect(main(page).getByText(`CRM ${role}`, { exact: true }).first()).toBeVisible({
        timeout: 30_000,
      });
  });

  test("mem-02: Invite user opens the SDK's invite dialog", async ({ page }) => {
    await gotoUsersAndRoles(page);
    await main(page).getByRole("button", { name: "Invite user", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Invite Users" })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("mem-03: Pending invites opens the SDK's invited-users dialog", async ({ page }) => {
    await gotoUsersAndRoles(page);
    await main(page).getByRole("button", { name: "Pending invites", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Invited Users", exact: true })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("mem-04: closing the management surface opens Home", async ({ page }) => {
    const org = await gotoUsersAndRoles(page);
    await main(page).getByRole("button", { name: "Close Users & roles", exact: true }).click();
    await expect(page).toHaveURL(at(org), { timeout: 30_000 });
  });

  test("mem-05: Manage roles in Settings › About opens Users & roles", async ({ page }) => {
    const org = await gotoHome(page);
    await page.goto(platformUrl(org, "/settings?tab=about"));
    await main(page).getByRole("link", { name: "Manage roles" }).click({ timeout: 60_000 });
    await expect(page).toHaveURL(at(org, "/admin/users"), { timeout: 30_000 });
    await expect(usersAndRoles(page)).toBeVisible({ timeout: 60_000 });
  });

  test("mem-08: a member, or an admin in User mode, opening Users & roles by address goes Home", async ({
    page,
    pageAs,
  }) => {
    const member = await pageAs("member");
    const org = await gotoHome(member);
    await member.goto(platformUrl(org, "/admin/users"));
    await expect(member).toHaveURL(at(org), { timeout: 30_000 });
    await expect(usersAndRoles(member)).toHaveCount(0);

    const own = await gotoHome(page);
    await userMode(page);
    await page.goto(platformUrl(own, "/admin/users"));
    await expect(page).toHaveURL(at(own), { timeout: 30_000 });
  });

  test("mem-09: on the community platform Users & roles opens the upgrade dialog and Home follows", async ({
    pageAs,
  }) => {
    const visitor = await pageAs("community");
    await visitor.goto(platformUrl(MAIN, "/admin/users"));
    await expect(upgrade(visitor)).toBeVisible({ timeout: 60_000 });
    await expect(visitor).toHaveURL(at(MAIN), { timeout: 30_000 });
    // The real platform's people never show.
    await expect(usersAndRoles(visitor)).toHaveCount(0);
  });

  test("mem-10: the breadcrumbs of Users & roles lead only to pages that exist", async ({
    page,
  }) => {
    const org = await gotoUsersAndRoles(page);
    const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(crumbs.locator('[aria-current="page"]')).toHaveText("Users & roles");
    // `/admin` is no page: no crumb names it.
    await expect(crumbs.getByText("Admin", { exact: true })).toHaveCount(0);
    const links = await crumbs
      .getByRole("link")
      .evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
    expect(links).toEqual([`/platform/${encodeURIComponent(org)}`]);
    for (const href of links) {
      const response = await page.goto(`${APP_HOST}${href}`);
      expect(response?.status(), href).toBe(200);
    }
  });
});

test.describe("Journey 18: Team and members — the footer and the profile menu", () => {
  test("mem-06: with the invite right, the footer's Invites opens the invite dialog", async ({
    page,
  }) => {
    await gotoHome(page);
    await footerRow(page, "Invites").click();
    await expect(page.getByRole("dialog", { name: "Invite Users" })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("mem-07: Management, API, Secrets, Monetization and Advanced open Organization settings on their tab, in place", async ({
    page,
  }) => {
    const org = await gotoHome(page);
    const rail = settings(page).getByRole("navigation", {
      name: "Organization settings",
      exact: true,
    });
    const opened: string[] = [];
    for (const name of ["Management", "API", "Secrets", "Monetization", "Advanced"]) {
      // API and Monetization follow the platform's rights and sales.
      if (!(await footerRow(page, name).isVisible())) continue;
      opened.push(name);
      await footerRow(page, name).click();
      await expect(settings(page).getByRole("heading", { name, exact: true })).toBeVisible({
        timeout: 30_000,
      });
      await expect(rail.getByRole("button", { name, exact: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(page).toHaveURL(at(org));
      await page.keyboard.press("Escape");
      await expect(settings(page)).toBeHidden();
      // A row pressed while the dialog is still leaving opens nothing (measured in the CRM).
      await page.waitForTimeout(750);
    }
    expect(opened).toEqual(expect.arrayContaining(["Management", "Secrets", "Advanced"]));
  });

  test("mem-11: an admin is offered the Account tab in either mode", async ({ page }) => {
    await gotoHome(page);
    for (const mode of ["Admin", "User"]) {
      await page.getByRole("button", { name: "More options" }).click();
      await expect(
        page.getByRole("menuitem", { name: "Account", exact: true }),
        mode,
      ).toBeVisible();
      await page.keyboard.press("Escape");
      if (mode === "Admin") await userMode(page);
    }
  });
});

test.describe("Journey 18: Team and members — working with a CRM role", () => {
  // The Viewer's write the platform refuses on purpose.
  test.use({ allowedConsoleErrors: [/\/api\/crm\/tags\//] });

  test("mem-12: each role works within its rights, and a refused action says so where the member acted", async ({
    pageAs,
  }) => {
    const create = async (page: Page, name: string) => {
      const org = await gotoHome(page);
      await page.goto(platformUrl(org, "/tags"));
      await page.getByRole("button", { name: "New tag" }).first().click();
      const dialog = page.getByRole("dialog", { name: "New tag" });
      await dialog.getByLabel("Name").fill(name);
      await dialog.getByRole("button", { name: /^Create/ }).click();
      return dialog;
    };
    const toast = (page: Page, text: string | RegExp) =>
      page.locator("[data-sonner-toast]").filter({ hasText: text });

    // A Viewer reads, and is told when the platform refuses a write.
    const viewer = await pageAs("viewer");
    await create(viewer, `E2E Tag ${Date.now().toString(36)}`);
    await expect(toast(viewer, "You don’t have permission to do that")).toBeVisible({
      timeout: 30_000,
    });
    // A CRM User makes the same record.
    const member = await pageAs("member");
    const name = `E2E Tag ${Date.now().toString(36)}`;
    await create(member, name);
    await expect(toast(member, name)).toBeVisible({ timeout: 30_000 });
  });
});
