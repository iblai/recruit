/**
 * Journey 42 — The names (feature 008): the app and its public agent read Finder on every page of
 * the sidebar; a platform set up with this build holds Finder's names; and a platform with nothing
 * under them opens as one never set up. ren-02 reads the platform's own lists once an admin has set
 * up both agents and chosen the mail connector. ren-03 is driven on a platform that used the app
 * under its earlier name, before its move (quickstart §3). Nothing here writes to a platform.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";
import { crmOf } from "../fixtures/crm";
import { platformOf, settingsOf } from "../fixtures/agents";
import {
  ADMIN_PAGES,
  APP_HOST,
  APP_URL,
  PAGES,
  home,
  landOnHome,
  visit,
} from "../fixtures/session";
import { STUDENT_AGENT_NAME } from "../../lib/finder/agent-setup";

const main = (page: Page) => page.locator("#main-content");
const finderRow = (page: Page) =>
  page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Finder", exact: true });

test.describe("Journey 42: the names", () => {
  test("ren-01: on every page of the sidebar the browser tab’s title ends ibl.ai/finder and the row for the public agent reads Finder, and that row opens /platform/<platform>/finder under the heading Finder", async ({
    page,
  }) => {
    const org = await landOnHome(page);
    for (const path of [...PAGES, ...ADMIN_PAGES]) {
      await visit(page, `${APP_HOST}${home(org)}${path}`);
      await expect(page, path).toHaveTitle(/ibl\.ai\/finder$/);
      await expect(finderRow(page), path).toBeVisible();
    }
    await finderRow(page).click();
    await page.waitForURL((url) => url.pathname === `${home(org)}/finder`, { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Finder" })).toBeVisible();
  });

  test("ren-02: on a platform set up with this build the public agent is Finder and the mail relay Finder Outbox, the tool servers are ibl.ai/finder tools and ibl.ai/finder public tools at /api/mcp/<platform> and /api/mcp/<platform>/finder, and the keys are finder-tools and finder-student-tools", async ({
    page,
  }) => {
    const org = await landOnHome(page);
    const settings = await settingsOf(await crmOf(page, org));
    const platform = await platformOf(page, org);
    // Set up by an admin on this build, with the mail connector chosen: the ids are the platform's.
    expect(settings.studentAgentId, "Finder is set up").toBeTruthy();
    expect(settings.outboxAgentId, "the mail connector is chosen").toBeTruthy();
    expect((await platform.agent(settings.studentAgentId!)).mentor_name).toBe(STUDENT_AGENT_NAME);
    expect((await platform.agent(settings.outboxAgentId!)).mentor_name).toBe("Finder Outbox");
    const servers = await platform.servers();
    const endpoint = `${APP_URL}/api/mcp/${encodeURIComponent(org)}`;
    expect(servers.find((s) => s.id === settings.mcpServerId)).toMatchObject({
      name: "ibl.ai/finder tools",
      url: endpoint,
    });
    expect(servers.find((s) => s.id === settings.studentMcpServerId)).toMatchObject({
      name: "ibl.ai/finder public tools",
      url: `${endpoint}/finder`,
    });
    expect(await platform.keyNames()).toEqual(
      expect.arrayContaining(["finder-tools", "finder-student-tools"]),
    );
  });

  test("ren-03: a platform that used the app under its earlier name and has not crossed over reads as one never set up: no prospects, schools or applications, the setup cards for both agents, no error, and none of its earlier records", async ({
    page,
  }) => {
    const org = await landOnHome(page);
    // Before `pnpm move:app`: the platform holds nothing under finder's key.
    expect(await settingsOf(await crmOf(page, org)), "driven before the move").toEqual({});
    for (const [path, empty] of [
      ["/prospects", "No prospects yet"],
      ["/schools", "No schools yet"],
      ["/applications", "No admissions funnel yet"],
    ] as const) {
      await visit(page, `${APP_HOST}${home(org)}${path}`);
      await expect(main(page).getByText(empty, { exact: true })).toBeVisible({ timeout: 30_000 });
    }
    await visit(page, `${APP_HOST}${home(org)}/settings`);
    await expect(main(page).getByRole("region", { name: "Set up", exact: true })).toBeVisible();
    await visit(page, `${APP_HOST}${home(org)}/finder`);
    await expect(main(page).getByRole("region", { name: "Set up Finder" })).toBeVisible();
  });
});
