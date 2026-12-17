/**
 * Journey 26 — Connectors (US12, US17): Settings → Connectors as an admin in Admin mode: the mail
 * connector approved messages go through, held by a sending agent of its own and never by the
 * Chief of Staff; the postal address at the foot of email to someone found; the terms of finding
 * students; and the platform's own connector list. The connectors are the stand-ins `pnpm
 * e2e:accounts` registers (FR-272); the Apify one is read as Apify's own address at the network
 * boundary. Settings a test changes are put back; records are `E2E`-named and swept after the run.
 */
import type { Page } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  chiefOf,
  clearRecords,
  draftOf,
  institutionOf,
  platformOf,
  prospectOf,
  settingsOf,
  withoutChief,
  type Platform,
} from "../fixtures/agents";
import { APIFY_STAND_IN, BASIS } from "../fixtures/found";
import { APP, APP_HOST, home, landOnHome, stamp, visit } from "../fixtures/session";
import { FINDING_CONNECTOR_URL } from "../../lib/recruit/connectors";
import { foundLine } from "../../lib/recruit/follow-ups";

const STAND_IN = "E2E Mail stand-in";
const NONE = "None: messages are sent by hand";
const SOURCE = "https://e2e.example.edu/counselors";

const main = (page: Page) => page.locator("#main-content");
const tab = (page: Page, name: string) => main(page).getByRole("tab", { name, exact: true });
const mailCard = (page: Page) =>
  main(page).getByRole("region", { name: "Mail for approved messages", exact: true });
const picker = (page: Page) => mailCard(page).getByRole("combobox", { name: "Mail connector" });
const save = (page: Page) => mailCard(page).getByRole("button", { name: "Save", exact: true });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });
const connectorsUrl = (org: string) => `${APP_HOST}${home(org)}/settings?tab=connectors`;
const needsUrl = (org: string) => `${APP_HOST}${home(org)}/needs-you`;
const serverIds = (servers: unknown) =>
  (Array.isArray(servers) ? servers : []).map((s: number | { id: number }) =>
    typeof s === "object" ? s.id : s,
  );

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Conn ${what} ${run}-${++serial}`;

let crm: Crm;
let org: string;

test.beforeEach(async ({ page }) => {
  test.slow();
  org = await landOnHome(page);
  crm = await crmOf(page, org);
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

/** The mail stand-in on the platform's connector list. */
async function standIn(platform: Platform) {
  const server = (await platform.servers()).find((s) => s.name === STAND_IN);
  if (!server)
    throw new Error(
      `No “${STAND_IN}” connector: E2E_STAND_INS_URL=<its https address> pnpm e2e:accounts registers it`,
    );
  return server;
}

/** Picks a mail connector in the card and saves it. */
async function choose(page: Page, connector: string) {
  await expect(picker(page)).toBeEnabled({ timeout: 30_000 });
  await picker(page).click();
  await page.getByRole("option", { name: connector, exact: true }).click();
  await save(page).click();
}

test.describe("Journey 26: Settings → Connectors", () => {
  test("conn-01: with no Chief of Staff, Connectors says “Set up the Chief of Staff first.”", async ({
    page,
  }) => {
    await withoutChief(page);
    await visit(page, connectorsUrl(org));
    await expect(tab(page, "Connectors")).toHaveAttribute("aria-selected", "true");
    await expect(
      main(page).getByText("Set up the Chief of Staff first.", { exact: true }),
    ).toBeVisible({
      timeout: 30_000,
    });
    await expect(mailCard(page)).toHaveCount(0);
  });

  test("conn-02: “Mail for approved messages” lists the platform's connectors, not recruit's tools, under Mail connector, with “None: messages are sent by hand”", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const mailable = (await platform.servers())
      .filter((s) => s.platform_key === org && !(s.name ?? "").startsWith("ibl.ai/recruit"))
      .map((s) => s.name ?? "");
    await visit(page, connectorsUrl(org));
    await expect(mailCard(page)).toContainText(
      "Approve and send goes through this connector, held by a separate sending agent that only admins can reach. The Chief of Staff never holds it.",
    );
    await expect(picker(page)).toBeEnabled({ timeout: 30_000 });
    await picker(page).click();
    await expect(page.getByRole("option")).toHaveText([NONE, ...mailable]);
    await expect(page.getByRole("option", { name: /^ibl\.ai\/recruit/ })).toHaveCount(0);
  });

  test("conn-03: a mail connector chosen and saved goes to a separate sending agent only admins reach, holding it and nothing else, and comes off the Chief of Staff: “Saved”", async ({
    page,
  }) => {
    const agent = await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const mail = await standIn(platform);
    const before = await settingsOf(crm);
    // The Chief of Staff holds the connector, as one attached in the OS would be.
    const chief = await platform.agent(agent);
    await platform.putAgent(agent, { mcp_servers: [...serverIds(chief.mcp_servers), mail.id] });
    await crm.settings({ mailConnector: null });
    try {
      await visit(page, connectorsUrl(org));
      await choose(page, STAND_IN);
      await expect(toast(page, "Saved")).toBeVisible({ timeout: 60_000 });
      const after = await settingsOf(crm);
      expect(after.mailConnector).toEqual({ id: mail.id, name: STAND_IN });
      expect(after.outboxAgentId).toBeTruthy();
      expect(after.outboxAgentId).not.toBe(agent);
      const outbox = await platform.agent(after.outboxAgentId!);
      expect(serverIds(outbox.mcp_servers)).toEqual([mail.id]);
      expect(outbox.mentor_visibility).toBe("viewable_by_tenant_admins");
      expect(serverIds((await platform.agent(agent)).mcp_servers)).not.toContain(mail.id);
    } finally {
      await crm.settings({ mailConnector: before.mailConnector ?? null });
    }
  });

  test("conn-04: None chosen and saved takes the connector off the sending agent, and Approve and send disappears", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    await standIn(platform);
    const before = await settingsOf(crm);
    const person = await prospectOf(crm, name("Unsent"), {
      email: `e2e.conn.unsent.${run}@example.edu`,
      consent: true,
    });
    await crm.settings({ mailConnector: null });
    try {
      await visit(page, connectorsUrl(org));
      await choose(page, STAND_IN);
      await expect.poll(async () => (await settingsOf(crm)).mailConnector?.name).toBe(STAND_IN);
      const outbox = (await settingsOf(crm)).outboxAgentId!;
      await choose(page, NONE);
      await expect.poll(async () => (await settingsOf(crm)).mailConnector).toBeUndefined();
      expect(serverIds((await platform.agent(outbox)).mcp_servers)).toEqual([]);

      const draft = await draftOf(crm, person, { title: name("By hand now") });
      await visit(page, needsUrl(org));
      const drafts = main(page).getByRole("region", { name: /^Messages to send · / });
      await expect(drafts.getByRole("button", { name: "Approve and send all" })).toHaveCount(0);
      await drafts
        .getByRole("listitem")
        .filter({ hasText: draft.title })
        .getByRole("button", { name: "Review", exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("button", { name: "Mark sent", exact: true })).toBeVisible();
      await expect(
        dialog.getByRole("button", { name: "Approve and send", exact: true }),
      ).toHaveCount(0);
    } finally {
      await crm.settings({ mailConnector: before.mailConnector ?? null });
      await clearRecords(crm, [person.id]);
    }
  });

  test("conn-05: recruit's own tools chosen as the mail connector are refused: “Choose the school’s mail connector, not recruit’s own tools.”", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const platform = await platformOf(page, org);
    const ours = (await platform.servers()).find((s) =>
      (s.name ?? "").startsWith("ibl.ai/recruit"),
    );
    if (!ours)
      throw new Error(
        "No recruit tool server on the platform: setup at an https address registers one",
      );
    const before = await settingsOf(crm);
    // The platform's list names recruit's tools as something else; only the record itself says what they are.
    await page.route(/\/mcp-servers\/\?/, async (route) => {
      const response = await route.fetch();
      type Server = { id: number; name?: string };
      const json = (await response.json()) as { results?: Server[] } | Server[];
      const rename = (rows: Server[]) =>
        rows.map((s) => (s.id === ours.id ? { ...s, name: "E2E Disguised tools" } : s));
      await route.fulfill({
        response,
        json: Array.isArray(json) ? rename(json) : { ...json, results: rename(json.results ?? []) },
      });
    });
    await crm.settings({ mailConnector: null });
    try {
      await visit(page, connectorsUrl(org));
      await choose(page, "E2E Disguised tools");
      await expect(
        toast(page, "Choose the school’s mail connector, not recruit’s own tools."),
      ).toBeVisible({
        timeout: 30_000,
      });
      expect((await settingsOf(crm)).mailConnector).toBeUndefined();
    } finally {
      await crm.settings({ mailConnector: before.mailConnector ?? null });
    }
  });

  test("conn-06: a saved Postal address is added at the foot of every email to someone found", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const before = await settingsOf(crm);
    const address = `E2E Admissions, 1 Main Street, Springfield ${run}`;
    const contact = await prospectOf(crm, name("Contact"), {
      email: `e2e.conn.contact.${run}@example.edu`,
      found: { source: SOURCE },
    });
    try {
      await visit(page, connectorsUrl(org));
      const field = mailCard(page).getByLabel("Postal address", { exact: true });
      await expect(field).toHaveAccessibleDescription(
        "Added at the foot of every email to someone the school found.",
      );
      await field.fill(address);
      await save(page).click();
      await expect(toast(page, "Saved")).toBeVisible({ timeout: 30_000 });
      await expect.poll(async () => (await settingsOf(crm)).mailingAddress).toBe(address);

      const draft = await draftOf(crm, contact, { title: name("Found"), body: "E2E: hello." });
      const line = foundLine(await institutionOf(crm, org), SOURCE, address);
      expect(line.endsWith(` ${address}.`)).toBe(true);
      await visit(page, needsUrl(org));
      await main(page)
        .getByRole("region", { name: /^Messages to send · / })
        .getByRole("listitem")
        .filter({ hasText: draft.title })
        .getByRole("button", { name: "Review", exact: true })
        .click();
      await expect(
        page.getByRole("dialog").getByText(`Added at the foot: ${line}`, { exact: true }),
      ).toBeVisible();
    } finally {
      await crm.settings({ mailingAddress: before.mailingAddress ?? null });
      await clearRecords(crm, [contact.id]);
    }
  });

  test("conn-12: below the cards, “Connectors give the Chief of Staff tools…” and the platform's own connector list, with Add Connector, for the Chief of Staff", async ({
    page,
  }) => {
    const chief = await chiefOf(page, crm, org);
    // The SDK lists connectors once the agent holds its MCP tool, which setup adds at an https address.
    await page.route(new RegExp(`/mentors/${chief}/settings/(\\?|$)`), async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const response = await route.fetch();
      const json = (await response.json()) as { mentor_tools?: { slug?: string }[] };
      const tools = (json.mentor_tools ?? []).filter((t) => t.slug !== "mcp");
      await route.fulfill({
        response,
        json: { ...json, mentor_tools: [...tools, { slug: "mcp" }] },
      });
    });
    await visit(page, connectorsUrl(org));
    const body = main(page).getByText(
      "Connectors give the Chief of Staff tools from other systems. The platform’s list below is where they are added and connected.",
      { exact: true },
    );
    await expect(body).toBeVisible();
    expect((await body.boundingBox())!.y).toBeGreaterThan((await mailCard(page).boundingBox())!.y);
    await expect(main(page).getByRole("button", { name: "Add Connector" })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("conn-13: a CRM Manager who is not an admin is offered no Connectors tab, the postal address with it; `?tab=connectors` opens Funnels", async ({
    pageAs,
  }) => {
    // A CRM Manager is the only member Settings opens to (FR-090).
    const manager = await pageAs("manager");
    const own = await landOnHome(manager);
    await visit(manager, connectorsUrl(own));
    await expect(tab(manager, "Funnels")).toHaveAttribute("aria-selected", "true", {
      timeout: 30_000,
    });
    await expect(tab(manager, "Connectors")).toHaveCount(0);
    await expect(main(manager).getByLabel("Postal address", { exact: true })).toHaveCount(0);
  });
});

/** The connector list the Finding card reads: the Chief of Staff's own settings. */
const AGENT_SETTINGS =
  /\/api\/ai-mentor\/orgs\/[^/]+\/users\/[^/]+\/mentors\/[^/]+\/settings\/(\?|$)/;
const OPEN = "https://mcp.apify.com/?tools=call-actor";
const finding = (page: Page) =>
  main(page).getByRole("region", { name: "Finding students", exact: true });

/** The Apify stand-in on the platform's connector list. */
async function apifyRow(platform: Platform) {
  const server = (await platform.servers()).find((s) => s.name === APIFY_STAND_IN);
  if (!server)
    throw new Error(
      `No “${APIFY_STAND_IN}” connector: E2E_STAND_INS_URL=<its https address> pnpm e2e:accounts registers it`,
    );
  return server;
}

/** The Chief of Staff's settings as the page reads them, holding `rows` among its connectors. */
async function seeConnectors(page: Page, rows: () => Record<string, unknown>[]) {
  await page.route(AGENT_SETTINGS, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const json = (await response.json()) as { mcp_servers?: unknown };
    const extra = rows();
    const ids = new Set(extra.map((r) => r.id));
    const held = (Array.isArray(json.mcp_servers) ? (json.mcp_servers as unknown[]) : []).filter(
      (s) => !ids.has(s && typeof s === "object" ? (s as { id?: unknown }).id : s),
    );
    await route.fulfill({ response, json: { ...json, mcp_servers: [...held, ...extra] } });
  });
}

test.describe("Journey 26: Settings → Connectors — finding students", () => {
  test("conn-07: “Why the school may contact people it finds” saves 10 to 300 characters with “Saved”; emptied, it turns finding off", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const before = (await settingsOf(crm)).foundBasis;
    await crm.settings({ foundBasis: null });
    try {
      await visit(page, connectorsUrl(org));
      const card = finding(page);
      const basis = card.getByLabel("Why the school may contact people it finds", { exact: true });
      const saveBasis = card.getByRole("button", { name: "Save", exact: true });
      await expect(basis).toHaveAccessibleDescription("Finding is off until this is written.", {
        timeout: 30_000,
      });
      await expect(basis).toHaveAttribute("maxlength", "300");
      await basis.fill("Too short");
      await expect(basis).toHaveAccessibleDescription(
        "Write 10 to 300 characters, or leave it empty to turn finding off.",
      );
      await expect(saveBasis).toBeDisabled();
      await basis.fill(BASIS);
      await saveBasis.click();
      await expect(toast(page, "Saved")).toBeVisible({ timeout: 30_000 });
      await expect.poll(async () => (await settingsOf(crm)).foundBasis).toBe(BASIS);
      await expect(basis).toHaveAccessibleDescription(
        "Shown on every shortlist and saved with everyone kept.",
      );
      await basis.fill("");
      await saveBasis.click();
      await expect.poll(async () => (await settingsOf(crm)).foundBasis).toBeUndefined();
      await expect(basis).toHaveAccessibleDescription("Finding is off until this is written.");
    } finally {
      await crm.settings({ foundBasis: before ?? null });
    }
  });

  test("conn-08: Copy beside “Connector address (Apify, limited to the seven scrapers)” says “Copied”; the hint says X needs a paid Apify plan", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
    await visit(page, connectorsUrl(org));
    const card = finding(page);
    const address = card.getByLabel("Connector address (Apify, limited to the seven scrapers)", {
      exact: true,
    });
    await expect(address).toHaveValue(FINDING_CONNECTOR_URL);
    await expect(address).toHaveAccessibleDescription(
      "Add it as a connector on the Chief of Staff below. X’s scrapers need a paid Apify plan.",
    );
    await card.getByRole("button", { name: "Copy", exact: true }).click();
    await expect(toast(page, "Copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(FINDING_CONNECTOR_URL);
  });

  test("conn-09: an Apify connector on the Chief of Staff that isn't limited to the scrapers is warned of: it can run anything else", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const apify = await apifyRow(await platformOf(page, org));
    let url = OPEN;
    await seeConnectors(page, () => [{ ...apify, url, auth_type: "none", auth_scope: "platform" }]);
    const warning = `${APIFY_STAND_IN} can run anything on Apify, not only the scrapers. Replace its address with the one above.`;
    await visit(page, connectorsUrl(org));
    await expect(finding(page).getByText(warning, { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    // Limited to the seven, it is not.
    url = FINDING_CONNECTOR_URL;
    const read = page.waitForResponse(
      (r) => r.request().method() === "GET" && AGENT_SETTINGS.test(r.url()),
    );
    await visit(page, connectorsUrl(org));
    await read;
    await expect(finding(page).getByText(warning, { exact: true })).toHaveCount(0);
  });

  test("conn-10: a limited connector whose key is stored for one person offers Share the key, which says “The Chief of Staff can use the key now.”", async ({
    page,
  }) => {
    await chiefOf(page, crm, org);
    const apify = await apifyRow(await platformOf(page, org));
    let shared = false;
    await seeConnectors(page, () => [
      {
        ...apify,
        url: FINDING_CONNECTOR_URL,
        auth_type: "token",
        credentials: { api_key: "e2e-not-a-key" },
        auth_scope: shared ? "platform" : "user",
      },
    ]);
    page.on("request", (r) => {
      if (r.method() === "PATCH" && r.url().includes(`/mcp-servers/${apify.id}/`)) shared = true;
    });
    const held = `${APIFY_STAND_IN} keeps its key for one person, so the Chief of Staff can’t use it.`;
    await visit(page, connectorsUrl(org));
    const card = finding(page);
    await expect(card.getByText(held, { exact: true })).toBeVisible({ timeout: 30_000 });
    const patched = page.waitForRequest(
      (r) => r.method() === "PATCH" && r.url().includes(`/mcp-servers/${apify.id}/`),
    );
    await card.getByRole("button", { name: "Share the key", exact: true }).click();
    expect((await patched).postDataJSON()).toEqual({ auth_scope: "platform" });
    await expect(toast(page, "The Chief of Staff can use the key now.")).toBeVisible({
      timeout: 30_000,
    });
    await expect(card.getByText(held, { exact: true })).toHaveCount(0);
  });

  test.describe("a status that can't be read", () => {
    test.use({
      allowedConsoleErrors: allowConsole(/\/mentors\/[^/]+\/settings\//, /status of 500/),
    });

    test("conn-11: when the connector's status can't be read, the card shows the platform's message instead of no warning", async ({
      page,
    }) => {
      await chiefOf(page, crm, org);
      await page.route(AGENT_SETTINGS, (route) =>
        route.request().method() === "GET"
          ? route.fulfill({ status: 500, json: { detail: "E2E: the platform is busy." } })
          : route.continue(),
      );
      await visit(page, connectorsUrl(org));
      const card = finding(page);
      await expect(card.getByRole("alert")).toHaveText(
        "Recruit couldn’t read the Chief of Staff’s connectors: E2E: the platform is busy.",
        { timeout: 30_000 },
      );
      await expect(
        card.getByText(/can run anything on Apify|keeps its key for one person/),
      ).toHaveCount(0);
    });
  });
});
