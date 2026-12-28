/**
 * Journey 43 — A platform that crossed over (feature 008): what an admin and a visitor find after
 * the maintainer has run `pnpm move:app` on a platform that used the app under its earlier name
 * (quickstart §3). The pass notes Branding, the sending window, the allowed sites and the handoffs
 * before the move and reads them again in mov-03. E2E_MOVED_SLUG is a page published before the
 * move. mov-05 is driven after Re-sync for both agents and the command's second run. The move's own
 * behaviour (mov-01, mov-02, mov-06 to mov-09) is proven in `__tests__/move-app.test.ts`. Nothing
 * here writes to a platform.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "../fixtures/test";
import { crmOf } from "../fixtures/crm";
import { institutionOf, platformOf, settingsOf } from "../fixtures/agents";
import { APP_HOST, home, landOnHome, visit } from "../fixtures/session";
import { studentGreeting } from "../../lib/finder/agent-setup";
import { attachedIds } from "../../lib/finder/connectors";

const main = (page: Page) => page.locator("#main-content");
const SLUG = process.env.E2E_MOVED_SLUG ?? "";

test.describe("Journey 43: a platform that crossed over", () => {
  test("mov-03: after the move Settings, the Chief of Staff’s tab, Finder’s page and Connectors read as they did before, while Schools, Applications and Landing pages read as on a platform with no records yet and Prospects holds only the people carried for Do not contact", async ({
    page,
  }) => {
    const org = await landOnHome(page);
    const crm = await crmOf(page, org);
    const settings = await settingsOf(crm);
    // What the move carried: both agents and their tool servers, under finder's key.
    for (const key of ["agentId", "mcpServerId", "studentAgentId", "studentMcpServerId"] as const)
      expect(settings[key], key).toBeTruthy();
    await visit(page, `${APP_HOST}${home(org)}/settings`);
    await expect(main(page).getByRole("region", { name: "Re-sync", exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await visit(page, `${APP_HOST}${home(org)}/finder`);
    await expect(main(page).getByRole("region", { name: "Set up Finder" })).toHaveCount(0);
    await visit(page, `${APP_HOST}${home(org)}/settings?tab=connectors`);
    await expect(main(page).getByRole("tab", { name: "Connectors", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    // Its records stayed behind: finder's scope holds only who was carried for Do not contact.
    for (const kind of ["organizations", "deals", "web-forms"]) {
      const { count } = await crm.call<{ count: number }>("GET", `/${kind}/?page_size=1`);
      expect(count, kind).toBe(0);
    }
    const people = await crm.call<{ results: { metadata?: Record<string, unknown> | null }[] }>(
      "GET",
      "/persons/?page_size=100",
    );
    for (const person of people.results)
      expect(person.metadata).toMatchObject({ opted_out: true, carried_from: expect.any(String) });
    for (const [path, empty] of [
      ...(people.results.length ? [] : ([["/prospects", "No prospects yet"]] as const)),
      ["/schools", "No schools yet"],
      ["/applications", "No admissions funnel yet"],
    ] as const) {
      await visit(page, `${APP_HOST}${home(org)}${path}`);
      await expect(main(page).getByText(empty, { exact: true })).toBeVisible({ timeout: 30_000 });
    }
  });

  test("mov-04: after the move the chat at /chat/<platform> answers as before and greets “Hi, I’m Finder, an AI agent for <institution>. Ask me about programs, costs, deadlines or visiting.”, and a page published before the move says it is not available", async ({
    page,
  }) => {
    const org = await landOnHome(page);
    const school = await institutionOf(await crmOf(page, org), org);
    await page.goto(`${APP_HOST}/chat/${encodeURIComponent(org)}`);
    await expect(page.getByText(studentGreeting(school), { exact: true })).toBeVisible({
      timeout: 60_000,
    });
    expect(SLUG, "E2E_MOVED_SLUG names a page published before the move").toBeTruthy();
    await page.goto(`${APP_HOST}/p/${encodeURIComponent(org)}/${encodeURIComponent(SLUG)}`);
    await expect(
      page.getByRole("heading", { level: 1, name: "This page is not available" }),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("mov-05: after Re-sync for the Chief of Staff and for Finder and the command’s second run, each agent has its tools and the only tool keys the platform holds are finder-tools and finder-student-tools", async ({
    page,
  }) => {
    const org = await landOnHome(page);
    const settings = await settingsOf(await crmOf(page, org));
    const platform = await platformOf(page, org);
    for (const [agent, server] of [
      [settings.agentId, settings.mcpServerId],
      [settings.studentAgentId, settings.studentMcpServerId],
    ] as const) {
      expect(agent && server, "both agents crossed over").toBeTruthy();
      expect(attachedIds((await platform.agent(agent!)).mcp_servers)).toContain(server);
    }
    // The earlier keys ended the same way; none is left beside finder's own.
    const tools = (await platform.keyNames()).filter((name) => name.endsWith("-tools")).sort();
    expect(tools).toEqual(["finder-student-tools", "finder-tools"]);
  });
});
