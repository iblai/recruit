/**
 * Journey 44 — The channels (feature 007, US1): Settings → Connectors as an admin in Admin mode:
 * Apify's key given once for the four social channels, a switch for each of the five, Web with no
 * key and with Firecrawl's, and what a channel that is off means for a saved search, a chat and the
 * finding tool. The build under test names the stand-ins in place of Apify and Firecrawl
 * (NEXT_PUBLIC_APIFY_MCP_URL, NEXT_PUBLIC_FIRECRAWL_MCP_URL; `pnpm e2e:stand-ins`), and so does the
 * process that reads these steps. Each test starts and ends with nothing connected and every switch
 * at its first position; finder's connectors stay on the platform, off the Chief of Staff and with
 * no key. The platform holds no saved search but the tests' own: one would ask before a channel
 * goes off.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect, allowConsole } from "../fixtures/test";
import { crmOf, sweep, type Crm } from "../fixtures/crm";
import {
  change,
  chiefOf,
  endpointOf,
  platformOf,
  recorded,
  settingsOf,
  type Platform,
} from "../fixtures/agents";
import { askChief, openChief } from "../fixtures/chats";
import {
  APIFY_STAND_IN,
  BASIS,
  SOCIAL,
  STAND_IN_KEYS,
  apifyStandIn,
  candidate,
  channelConnectors,
  channelsOff,
  connectorsOn,
  dropSearch,
  dropShortlists,
  saveSearch,
  shortlistsSince,
} from "../fixtures/found";
import { APP_HOST, APP_URL, home, landOnHome, stamp, visit } from "../fixtures/session";
import {
  APIFY_HOST,
  CHANNEL_CONNECTORS,
  FIRECRAWL_HOST,
  attachedIds,
  connectorAddress,
  connectorName,
} from "../../lib/finder/connectors";
import { CHANNELS, PLATFORMS, shortlistOf, type FoundPlatform } from "../../lib/finder/found";
import { channelServerId } from "../../lib/finder/org-settings";
import { findingTitle, type SavedSearch } from "../../lib/finder/schedule";

const HTTPS = APP_URL.startsWith("https://");
const ZONE = "America/Chicago";
const APIFY_KEY = "Apify API key";
const APIFY_HINT =
  "Your Apify API token, for Instagram, Reddit, X and YouTube. X’s scrapers need a paid Apify plan.";
const WEB_KEY = "Firecrawl API key (optional)";
const WEB_HINT =
  "Web works without a key, within a daily limit every school on the platform shares. A key gives the school its own.";
const WEB_NOTE =
  "With a key, Firecrawl also gives the Chief of Staff tools that look people and companies up. It is told never to use them.";
const WAITING = "Connect Apify to turn this on";
const REKEY = "Replace the Apify key to turn this on";
const NO_CHANNEL = "Turn a channel on in Settings → Connectors first.";
const STARTED = "It starts within a minute; who it finds waits under Needs you.";
/** Any status a row may show; a channel that is off shows none. */
const STATUS = /On ·|to turn this on|isn’t on|was switched off/;
/** Words the stand-in's posts answer. */
const NURSING = "People in Chicago who say they want to study nursing";
/** The platform's check of a connector. */
const CHECK = /\/mcp-servers\/(\d+)\/verify\/$/;
/** Where a press writes: a connector, its key, the Chief of Staff, finder's settings. */
const WRITTEN =
  /\/(mcp-servers|mcp-server-connections|mentors\/[^/]+\/settings|orgs\/[^/]+\/metadata)\//;

const labelOf = (channel: FoundPlatform) => CHANNELS[channel].label;
/** What the stand-in lists for a channel: its scrapers and Apify's four helpers, or Web's three tools. */
const toolsOf = (channel: FoundPlatform) =>
  channel === "web" ? 3 : CHANNEL_CONNECTORS[channel].actors.length + 4;
const onText = (channel: FoundPlatform, tools = toolsOf(channel)) => `On · ${tools} tools`;

const main = (page: Page) => page.locator("#main-content");
const card = (page: Page) =>
  main(page).getByRole("region", { name: "Finding students", exact: true });
const rows = (page: Page) =>
  card(page).getByRole("list", { name: "Channels", exact: true }).getByRole("listitem");
const toggle = (page: Page, channel: FoundPlatform) =>
  card(page).getByRole("switch", { name: labelOf(channel), exact: true });
const row = (page: Page, channel: FoundPlatform) =>
  rows(page).filter({ has: page.getByRole("switch", { name: labelOf(channel), exact: true }) });
const button = (scope: Locator, name: string) => scope.getByRole("button", { name, exact: true });
/** A key's masked field: the group of the same name isn't one. */
const keyField = (scope: Locator, label: string) =>
  scope.getByLabel(label, { exact: true }).and(scope.page().locator('input[type="password"]'));
const connected = (page: Page) => card(page).getByRole("group", { name: APIFY_KEY, exact: true });
const asks = (page: Page, title: string) =>
  page.getByRole("alertdialog", { name: title, exact: true });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text }).first();
const searches = (page: Page) =>
  main(page).getByRole("region", { name: "Saved searches", exact: true });
const item = (list: Locator, text: string) => list.getByRole("listitem").filter({ hasText: text });
const connectorsUrl = () => `${APP_HOST}${home(org)}/settings?tab=connectors`;
const scheduleUrl = () => `${APP_HOST}${home(org)}/settings?tab=schedule`;

const run = stamp();
let serial = 0;
const name = (what: string) => `E2E Chan ${what} ${run}-${++serial}`;
const KEY = `e2e-chan-${run}`;

let crm: Crm;
let org: string;
let platform: Platform;
let agent: string;
let restore: () => Promise<void>;

test.beforeEach(async ({ page }) => {
  test.slow();
  // The known keys are made up: only the stand-ins are asked, never Apify or Firecrawl.
  for (const channel of ["instagram", "web"] as const)
    expect(
      [APIFY_HOST, FIRECRAWL_HOST],
      "set NEXT_PUBLIC_APIFY_MCP_URL and NEXT_PUBLIC_FIRECRAWL_MCP_URL as the build has them",
    ).not.toContain(new URL(connectorAddress(channel)).host);
  org = await landOnHome(page);
  crm = await crmOf(page, org);
  agent = await chiefOf(page, crm, org);
  platform = await platformOf(page, org);
  restore = await change(crm, { foundBasis: BASIS, timeZone: ZONE });
  await channelsOff(platform, crm, org, agent);
});

test.afterEach(async () => {
  try {
    await channelsOff(platform, crm, org, agent);
  } finally {
    await restore();
  }
});

test.afterAll(async ({ browser }) => {
  await sweep(browser);
});

/** The channels whose connector of finder's is on the Chief of Staff, as the platform holds them. */
async function onChief(): Promise<FoundPlatform[]> {
  const settings = await settingsOf(crm);
  const held = attachedIds((await platform.agent(agent)).mcp_servers);
  return PLATFORMS.filter((p) => held.includes(channelServerId(settings, p) ?? 0));
}

/** The channels whose connector holds a key on the platform. */
const keyed = async () =>
  (await channelConnectors(platform, crm, org)).filter((c) => c.keys.length).map((c) => c.channel);

/** A channel's connector as the platform holds it. */
async function connectorOf(channel: FoundPlatform) {
  const found = (await channelConnectors(platform, crm, org)).find((c) => c.channel === channel);
  if (!found) throw new Error(`No connector of finder's for ${labelOf(channel)}`);
  return found;
}

/** A platform route of the signed-in admin's own. */
const mine = (route: string) =>
  `/api/ai-mentor/orgs/${encodeURIComponent(org)}/users/${encodeURIComponent(platform.username)}/${route}`;

/** The names of finder's channel connectors on the platform's own list, whoever saved their ids. */
async function listed() {
  const { results } = await platform.call<{ results: { name: string }[] }>(
    "GET",
    mine(
      `mcp-servers/?registry=false&search=${encodeURIComponent("ibl.ai/finder ·")}&page_size=30`,
    ),
  );
  return results.map((s) => s.name).sort();
}
const ONE_EACH = PLATFORMS.map(connectorName).sort();

/** Puts a channel's connector on the Chief of Staff or takes it off, as the platform's own dialog would. */
async function byHand(channel: FoundPlatform, on: boolean) {
  const { server } = await connectorOf(channel);
  const others = attachedIds((await platform.agent(agent)).mcp_servers).filter(
    (id) => id !== server.id,
  );
  await platform.putAgent(agent, { mcp_servers: on ? [...others, server.id] : others });
}

/** Settings → Connectors, once the card has the platform's answer. */
async function openCard(page: Page) {
  await visit(page, connectorsUrl());
  await expect(toggle(page, "web")).toBeEnabled({ timeout: 60_000 });
}

/** Pastes Apify's key and presses Connect Apify; `on` is how many channels it says are on. */
async function connect(page: Page, key: string = STAND_IN_KEYS.apify.first, on = 4) {
  await keyField(card(page), APIFY_KEY).fill(key);
  await button(card(page), "Connect Apify").click();
  await expect(toast(page, `Apify connected · ${on} channels on`)).toBeVisible({
    timeout: 120_000,
  });
  await expect(connected(page)).toBeVisible();
  await expect(toggle(page, "web")).toBeEnabled({ timeout: 60_000 });
}

/** Replace key on Apify's: asked first, with the new key pasted there. */
async function replaceApify(page: Page, key: string) {
  await button(connected(page), "Replace key").click();
  const dialog = asks(page, "Replace key");
  await keyField(dialog, APIFY_KEY).fill(key);
  await button(dialog, "Replace key").click();
  await expect(toast(page, "Apify key replaced")).toBeVisible({ timeout: 120_000 });
  await expect(dialog).toHaveCount(0);
  await expect(toggle(page, "web")).toBeEnabled({ timeout: 60_000 });
}

/** Disconnect, confirmed. */
async function disconnect(page: Page) {
  await button(connected(page), "Disconnect").click();
  await button(asks(page, "Disconnect"), "Disconnect").click();
  await expect(toast(page, "Apify disconnected")).toBeVisible({ timeout: 120_000 });
  await expect(connected(page)).toHaveCount(0);
  await expect(toggle(page, "web")).toBeEnabled({ timeout: 60_000 });
}

/** Moves a channel's switch, which no saved search holds back, and waits for what confirms it. */
async function press(page: Page, channel: FoundPlatform, on: boolean, tools = toolsOf(channel)) {
  const it = toggle(page, channel);
  await expect(it).toBeChecked({ checked: !on });
  await it.click();
  await expect(
    toast(page, on ? `${labelOf(channel)} is on · ${tools} tools` : `${labelOf(channel)} is off`),
  ).toBeVisible({ timeout: 60_000 });
  await expect(it).toBeChecked({ checked: on, timeout: 30_000 });
  await expect(it).toBeEnabled({ timeout: 60_000 });
}

/** Pastes Firecrawl's key under Web's row and presses Add key. */
async function addWebKey(page: Page, key: string = STAND_IN_KEYS.firecrawl) {
  await keyField(row(page, "web"), WEB_KEY).fill(key);
  await button(row(page, "web"), "Add key").click();
}

/** Replace key on Firecrawl's, with the new key pasted in its dialog. */
async function replaceWebKey(page: Page, key: string) {
  await button(row(page, "web"), "Replace key").click();
  const dialog = asks(page, "Replace key");
  await keyField(dialog, WEB_KEY).fill(key);
  await button(dialog, "Replace key").click();
  await expect(dialog).toHaveCount(0, { timeout: 60_000 });
}

/** What the page asks from here on that `keep` picks, by method and address: no body and no key. */
function watching(page: Page, keep: (method: string, url: URL, said: string) => boolean) {
  const seen: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    const said = [r.url(), r.postData() ?? "", ...Object.values(r.headers())].join("\n");
    if (keep(r.method(), url, said)) seen.push(`${r.method()} ${url.origin}${url.pathname}`);
  });
  return seen;
}
/** The requests that carry `key` anywhere. */
const carrying = (page: Page, key: string) => watching(page, (_, __, said) => said.includes(key));
/** The checks the page asks the platform for. */
const checks = (page: Page) => watching(page, (m, url) => m === "POST" && CHECK.test(url.pathname));
/** The page's writes; a check writes nothing. */
const writes = (page: Page) =>
  watching(
    page,
    (method, url) =>
      !["GET", "OPTIONS"].includes(method) &&
      WRITTEN.test(url.pathname) &&
      !CHECK.test(url.pathname),
  );

/** Whether the page holds `key` anywhere it could be read from again. */
const keeps = (page: Page, key: string) =>
  page.evaluate(
    (key) =>
      [
        document.documentElement.outerHTML,
        document.cookie,
        JSON.stringify({ ...localStorage }),
        JSON.stringify({ ...sessionStorage }),
        ...[...document.querySelectorAll("input, textarea")].map(
          (field) => (field as HTMLInputElement).value,
        ),
      ].some((held) => held.includes(key)),
    key,
  );

/** What the Apify stand-in was asked since `since` (ms), each under its key's label. */
const apifyAsked = (since: number) =>
  recorded<{ at: string; key: string; method: string; tool?: string }>("apify").filter(
    (r) => Date.parse(r.at) >= since,
  );

/** Run now on a listed search, then the run's own report once the platform has it. */
async function runNow(page: Page, search: SavedSearch) {
  await button(item(searches(page), search.who), "Run now").click();
  await expect(toast(page, STARTED)).toBeVisible({ timeout: 30_000 });
  const [once] = await platform.tasks(agent, `${findingTitle(search)} (now)`);
  return async () => {
    const logs = await platform.call<{ results?: { content?: string }[] }>(
      "GET",
      mine(`periodic-agent-logs/?periodic_agent=${once.id}&page_size=5`),
    );
    return logs.results?.find((l) => l.content)?.content ?? "";
  };
}

/** Deletes the shortlists filed since `since` (ms): a run's own have no E2E in their title. */
async function dropSince(since: number) {
  for (const a of await shortlistsSince(crm, since))
    await crm.call("DELETE", `/activities/${a.id}/`);
}

/** A key neither stand-in knows. */
const wrongKey = () => `e2e-unknown-${run}-${++serial}`;

test.describe("Journey 44: Settings → Connectors — Apify's key", () => {
  test("chan-01: Finding lists Instagram, Reddit, X, YouTube and Web with a switch each, the four on and Web off at first, with “Apify API key” and Connect Apify for the four, “Firecrawl API key (optional)” and Add key under Web, and no address to copy", async ({
    page,
  }) => {
    await openCard(page);
    await expect(rows(page)).toHaveCount(PLATFORMS.length);
    for (const [i, channel] of (
      ["Instagram", "Reddit", "X", "YouTube", "Web"] as const
    ).entries()) {
      const it = rows(page).nth(i).getByRole("switch", { name: channel, exact: true });
      await expect(it, channel).toBeChecked({ checked: channel !== "Web" });
    }
    const apify = keyField(card(page), APIFY_KEY);
    await expect(apify).toHaveValue("");
    await expect(apify).toHaveAccessibleDescription(APIFY_HINT);
    await expect(button(card(page), "Connect Apify")).toBeVisible();
    const firecrawl = keyField(row(page, "web"), WEB_KEY);
    await expect(firecrawl).toHaveValue("");
    await expect(firecrawl).toHaveAccessibleDescription(WEB_HINT);
    await expect(button(row(page, "web"), "Add key")).toBeVisible();
    // Where the address stood.
    await expect(card(page).locator("input[readonly]")).toHaveCount(0);
    await expect(button(card(page), "Copy")).toHaveCount(0);
  });

  test("chan-02: a key pasted and Connect Apify pressed set up a connector for each of the four social channels, limited to its tools, with the key as a bearer token in the platform’s scope, each checked and put onto the Chief of Staff: “Apify connected · <N> channels on”, and the field empties", async ({
    page,
  }) => {
    // Made anew here: finder's four from an earlier run go first, then their saved ids.
    for (const { channel, server } of await channelConnectors(platform, crm, org))
      if (channel !== "web") await platform.call("DELETE", mine(`mcp-servers/${server.id}/`));
    await crm.settings({ channelServerIds: Object.fromEntries(SOCIAL.map((p) => [p, null])) });
    await openCard(page);
    const checked = checks(page);
    // Under two minutes from the paste (SC-001).
    const started = Date.now();
    await connect(page);
    expect(Date.now() - started).toBeLessThan(120_000);
    await expect(keyField(card(page), APIFY_KEY)).toHaveCount(0);

    const made = await channelConnectors(platform, crm, org);
    for (const channel of SOCIAL) {
      const { server, keys } = made.find((c) => c.channel === channel)!;
      expect(
        [server.name, server.url, server.auth_type, server.auth_scope, keys.length],
        labelOf(channel),
      ).toEqual([connectorName(channel), connectorAddress(channel), "token", "platform", 1]);
      expect(
        checked.some((c) => c.endsWith(`/mcp-servers/${server.id}/verify/`)),
        `${labelOf(channel)} is checked`,
      ).toBe(true);
      await expect(row(page, channel)).toContainText(onText(channel), { timeout: 30_000 });
    }
    expect(await onChief()).toEqual(SOCIAL);
  });

  test("chan-03: a key the platform’s check fails says “Apify isn’t connected: <the platform’s reason>” where they pressed, and the Chief of Staff gains no Apify tools", async ({
    page,
  }) => {
    await openCard(page);
    await keyField(card(page), APIFY_KEY).fill(wrongKey());
    await button(card(page), "Connect Apify").click();
    await expect(card(page).getByRole("alert")).toHaveText(/^Apify isn’t connected: \S/, {
      timeout: 120_000,
    });
    await expect(keyField(card(page), APIFY_KEY)).toHaveValue("");
    await expect(connected(page)).toHaveCount(0);
    for (const channel of SOCIAL) await expect(row(page, channel)).toContainText(WAITING);
    expect(await onChief()).toEqual([]);
    expect(await keyed(), "no connector keeps the wrong key").toEqual([]);
  });

  test("chan-04: before Apify is connected a social channel set to on reads “Connect Apify to turn this on”; connected, the card reads “Apify connected” with Replace key and Disconnect, shows each channel as on with its number of tools or as off, and shows no key", async ({
    page,
  }) => {
    await openCard(page);
    for (const channel of SOCIAL)
      await expect(row(page, channel)).toContainText(WAITING, { timeout: 30_000 });
    await expect(row(page, "web")).not.toContainText(STATUS);
    await connect(page);
    await press(page, "x", false);
    // As it opens the next time, too.
    await openCard(page);
    await expect(connected(page).getByText("Apify connected", { exact: true })).toBeVisible();
    await expect(button(connected(page), "Replace key")).toBeVisible();
    await expect(button(connected(page), "Disconnect")).toBeVisible();
    for (const channel of ["instagram", "reddit", "youtube"] as const) {
      await expect(row(page, channel)).toContainText(onText(channel), { timeout: 30_000 });
      await expect(toggle(page, channel)).toBeChecked();
    }
    for (const channel of ["x", "web"] as const) {
      await expect(row(page, channel)).not.toContainText(STATUS);
      await expect(toggle(page, channel)).not.toBeChecked();
    }
    await expect(keyField(card(page), APIFY_KEY)).toHaveCount(0);
    expect(await keeps(page, STAND_IN_KEYS.apify.first)).toBe(false);
  });

  test("chan-15: either key goes from the page straight to the platform: finder’s server never receives it, and the page keeps it nowhere once the press is answered", async ({
    page,
  }) => {
    await openCard(page);
    // A connector's key is written in one place, and only there (SC-004).
    const written = new RegExp(
      `^(POST|PATCH) ${platform.dm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/api/ai-mentor/orgs/[^/]+/users/[^/]+/mcp-server-connections/(\\d+/)?$`,
    );
    const pasted: [string, () => Promise<void>][] = [
      [STAND_IN_KEYS.apify.first, () => connect(page)],
      [
        STAND_IN_KEYS.firecrawl,
        async () => {
          await addWebKey(page);
          await expect(toast(page, "Firecrawl key added")).toBeVisible({ timeout: 60_000 });
        },
      ],
    ];
    for (const [key, give] of pasted) {
      const carried = carrying(page, key);
      await give();
      expect(carried.length).toBeGreaterThan(0);
      for (const asked of carried) expect(asked).toMatch(written);
      expect(await keeps(page, key)).toBe(false);
      await page.reload();
      await expect(toggle(page, "web")).toBeEnabled({ timeout: 60_000 });
      expect(await keeps(page, key)).toBe(false);
    }
  });

  test("chan-11: Replace key, another key pasted and confirmed, gives every one of finder’s Apify connectors the new key and checks them again; the old key is used no more and Web is untouched", async ({
    page,
  }) => {
    await openCard(page);
    await connect(page);
    await press(page, "web", true);
    const web = await connectorOf("web");
    const before = await channelConnectors(platform, crm, org);

    // Cancelled, nothing is asked of the platform.
    const wrote = writes(page);
    await button(connected(page), "Replace key").click();
    const dialog = asks(page, "Replace key");
    await expect(dialog).toContainText("Every channel will use the new key from now on.");
    await button(dialog, "Cancel").click();
    await expect(dialog).toHaveCount(0);
    expect(wrote).toEqual([]);

    const since = Date.now();
    await replaceApify(page, STAND_IN_KEYS.apify.second);
    // The card asks each channel's check again when it opens: they carry the new key too.
    await openCard(page);
    for (const channel of SOCIAL)
      await expect(row(page, channel)).toContainText(onText(channel), { timeout: 30_000 });
    const asked = apifyAsked(since);
    expect(asked.filter((r) => r.method === "tools/list").length).toBeGreaterThanOrEqual(8);
    expect(new Set(asked.map((r) => r.key))).toEqual(new Set(["second"]));
    const after = await channelConnectors(platform, crm, org);
    expect(after.map((c) => c.server.id)).toEqual(before.map((c) => c.server.id));
    expect(await onChief()).toEqual(PLATFORMS);
    await expect(row(page, "web")).toContainText(onText("web"));
    expect(await connectorOf("web")).toEqual(web);
  });

  test("chan-12: Disconnect, confirmed, takes the four social channels’ connectors off the Chief of Staff and deletes the key: “Apify disconnected”, the switches keep their positions, Web stays as it was, and with no channel on finding says no connector is there", async ({
    page,
  }) => {
    test.setTimeout(900_000);
    await openCard(page);
    await connect(page);
    await press(page, "x", false);
    await press(page, "web", true);
    const before = await channelConnectors(platform, crm, org);

    await button(connected(page), "Disconnect").click();
    const dialog = asks(page, "Disconnect");
    await expect(dialog).toContainText(
      "Instagram, Reddit, X and YouTube will stop finding people until Apify is connected again. Web isn’t touched.",
    );
    await button(dialog, "Cancel").click();
    await expect(dialog).toHaveCount(0);
    expect(await onChief()).toEqual(["instagram", "reddit", "youtube", "web"]);

    await disconnect(page);
    await expect(keyField(card(page), APIFY_KEY)).toHaveValue("");
    for (const channel of ["instagram", "reddit", "youtube"] as const) {
      await expect(row(page, channel)).toContainText(WAITING, { timeout: 30_000 });
      await expect(toggle(page, channel)).toBeChecked();
    }
    await expect(toggle(page, "x")).not.toBeChecked();
    await expect(row(page, "x")).not.toContainText(STATUS);
    await expect(row(page, "web")).toContainText(onText("web"));
    expect(await onChief()).toEqual(["web"]);
    expect(await keyed()).toEqual([]);
    // The connectors stay, to be used again.
    const after = await channelConnectors(platform, crm, org);
    expect(after.map((c) => c.server.id)).toEqual(before.map((c) => c.server.id));

    // The next connection finds each switch where it was, and checks X all the same.
    const checked = checks(page);
    await connect(page, STAND_IN_KEYS.apify.first, 3);
    const x = (await connectorOf("x")).server.id;
    expect(checked.some((c) => c.endsWith(`/mcp-servers/${x}/verify/`))).toBe(true);
    expect(await onChief()).toEqual(["instagram", "reddit", "youtube", "web"]);

    // Nothing on at all: the Chief of Staff has nothing to look with (find-03).
    await disconnect(page);
    await press(page, "web", false);
    const since = Date.now();
    try {
      await openChief(page, org, agent);
      expect(
        await askChief(
          page,
          "Find people in Chicago who want to study nursing, class of 2027. Look on Instagram under #nursingschool and on Reddit in r/chicago.",
        ),
      ).toMatch(/connector|Apify/i);
      expect(await shortlistsSince(crm, since)).toEqual([]);
    } finally {
      await dropSince(since);
    }
  });

  test("chan-16: when some channels’ connectors can be checked and others can’t, the card says which are on and which aren’t, with the platform’s reason for each that isn’t", async ({
    page,
  }) => {
    await openCard(page);
    // Under its third key the stand-in lists Apify's helpers and none of Instagram's scrapers.
    await connect(page, STAND_IN_KEYS.apify.third, 3);
    const instagram = row(page, "instagram");
    await expect(instagram).toContainText("Instagram isn’t on: it doesn’t list ", {
      timeout: 30_000,
    });
    for (const tool of CHANNEL_CONNECTORS.instagram.needs)
      await expect(instagram).toContainText(tool);
    await expect(instagram).not.toContainText("On ·");
    for (const channel of ["reddit", "x", "youtube"] as const)
      await expect(row(page, channel)).toContainText(onText(channel));
    expect(await onChief()).toEqual(["reddit", "x", "youtube"]);
  });
});

test.describe("Journey 44: Settings → Connectors — the switches", () => {
  test("chan-05: with Apify connected, a social channel switched on is checked and goes onto the Chief of Staff with no key asked: “<Channel> is on · <N> tools”; a check that fails says “<Channel> isn’t on: <the platform’s reason>” and leaves the switch off", async ({
    page,
  }) => {
    await openCard(page);
    await connect(page);
    await press(page, "x", false);
    const carried = carrying(page, STAND_IN_KEYS.apify.first);
    const checked = checks(page);
    await press(page, "x", true);
    await expect(row(page, "x")).toContainText(onText("x"));
    const x = (await connectorOf("x")).server.id;
    expect(checked.some((c) => c.endsWith(`/mcp-servers/${x}/verify/`))).toBe(true);
    expect(carried).toEqual([]);
    expect(await onChief()).toEqual(SOCIAL);

    // With the key under which Instagram's scrapers aren't listed.
    await press(page, "instagram", false);
    await replaceApify(page, STAND_IN_KEYS.apify.third);
    await toggle(page, "instagram").click();
    const refused = row(page, "instagram").getByRole("alert");
    await expect(refused).toHaveText(/^Instagram isn’t on: it doesn’t list \S/, {
      timeout: 60_000,
    });
    for (const tool of CHANNEL_CONNECTORS.instagram.needs)
      await expect(refused).toContainText(tool);
    await expect(toggle(page, "instagram")).not.toBeChecked();
    expect(await onChief()).toEqual(["reddit", "x", "youtube"]);
    expect((await settingsOf(crm)).channels?.instagram).toBe(false);
  });

  test("chan-06: Web switched on, with Apify not connected and no Firecrawl key, is set up, checked and put onto the Chief of Staff: “Web is on · <N> tools”; or “Web isn’t on: <the platform’s reason>” leaves the switch off", async ({
    page,
  }) => {
    await openCard(page);
    // The platform's check answers a refusal, once.
    await page.route(CHECK, (route) =>
      route.fulfill({
        json: { auth_type: "none", tools: null, tools_error: "E2E: nothing answers there." },
      }),
    );
    await toggle(page, "web").click();
    await expect(row(page, "web").getByRole("alert")).toHaveText(
      "Web isn’t on: E2E: nothing answers there.",
      { timeout: 60_000 },
    );
    await expect(toggle(page, "web")).not.toBeChecked();
    expect(await onChief()).toEqual([]);
    await page.unroute(CHECK);

    await press(page, "web", true);
    await expect(row(page, "web").getByRole("alert")).toHaveCount(0);
    await expect(row(page, "web")).toContainText(onText("web"));
    const { server, keys } = await connectorOf("web");
    expect([server.name, server.url, server.auth_type, server.auth_scope, keys.length]).toEqual([
      connectorName("web"),
      connectorAddress("web"),
      "none",
      "platform",
      0,
    ]);
    expect(await onChief()).toEqual(["web"]);
    expect((await settingsOf(crm)).channels?.web).toBe(true);
  });

  test("chan-07: a channel switched off takes its tools off the Chief of Staff: “<Channel> is off”, and the other channels are untouched", async ({
    page,
  }) => {
    await openCard(page);
    await connect(page);
    await press(page, "web", true);
    const before = attachedIds((await platform.agent(agent)).mcp_servers);
    const x = (await connectorOf("x")).server.id;
    await press(page, "x", false);
    await expect(row(page, "x")).not.toContainText(STATUS);
    for (const channel of ["instagram", "reddit", "youtube", "web"] as const)
      await expect(row(page, channel)).toContainText(onText(channel));
    // X's connector and nothing else, finder's own tools included.
    const after = attachedIds((await platform.agent(agent)).mcp_servers);
    expect(after.sort()).toEqual(before.filter((id) => id !== x).sort());
    expect((await settingsOf(crm)).channels?.x).toBe(false);
    expect(await keyed()).toEqual(SOCIAL);
  });

  test("chan-09: all five channels can be on together: none is refused for the length of a connector’s address", async ({
    page,
  }) => {
    await openCard(page);
    await connect(page);
    await press(page, "web", true);
    for (const channel of PLATFORMS) {
      await expect(toggle(page, channel)).toBeChecked();
      await expect(row(page, channel)).toContainText(onText(channel), { timeout: 30_000 });
    }
    await expect(card(page).getByRole("alert")).toHaveCount(0);
    // Five of finder's connectors on the Chief of Staff, one a channel (SC-002).
    expect(await onChief()).toEqual(PLATFORMS);
    const ids = (await channelConnectors(platform, crm, org)).map((c) => c.server.id);
    expect(new Set(ids).size).toBe(PLATFORMS.length);
  });

  test("chan-10: Connect Apify pressed again, or a channel switched on again, uses the same connectors: the platform’s list never holds two of finder’s for one channel", async ({
    page,
  }) => {
    test.setTimeout(600_000);
    await openCard(page);
    await connect(page);
    await press(page, "web", true);
    const ids = async () => (await channelConnectors(platform, crm, org)).map((c) => c.server.id);
    const before = await ids();
    expect(await listed()).toEqual(ONE_EACH);
    await disconnect(page);
    await connect(page);
    for (const channel of ["reddit", "web", "reddit", "web"] as const) {
      await press(page, channel, false);
      await press(page, channel, true);
      // A fresh page, so the next round reads its own toasts.
      await openCard(page);
    }
    expect(await ids()).toEqual(before);
    expect(await listed()).toEqual(ONE_EACH);
  });

  test("chan-21: a channel switched on whose connector someone took off the Chief of Staff reads “<Channel> isn’t on: its connector isn’t on the Chief of Staff. Switch it off and on again.”; nothing is changed when the card opens, and off and on puts it back", async ({
    page,
  }) => {
    await openCard(page);
    await connect(page);
    await byHand("reddit", false);
    const wrote = writes(page);
    await openCard(page);
    await expect(row(page, "reddit")).toContainText(
      "Reddit isn’t on: its connector isn’t on the Chief of Staff. Switch it off and on again.",
      { timeout: 30_000 },
    );
    await expect(toggle(page, "reddit")).toBeChecked();
    expect(wrote).toEqual([]);
    expect(await onChief()).toEqual(["instagram", "x", "youtube"]);
    await press(page, "reddit", false);
    await press(page, "reddit", true);
    await expect(row(page, "reddit")).toContainText(onText("reddit"));
    expect(await onChief()).toEqual(SOCIAL);
  });

  test("chan-22: a channel switched off whose connector someone put onto the Chief of Staff shows on with “<Channel> was switched off, but its connector is on the Chief of Staff. Switch it off to take it off.”; nothing is changed when the card opens, and off takes it off with no check asked", async ({
    page,
  }) => {
    await openCard(page);
    await connect(page);
    await press(page, "x", false);
    await byHand("x", true);
    const x = (await connectorOf("x")).server.id;
    const wrote = writes(page);
    const checked = checks(page);
    await openCard(page);
    await expect(row(page, "x")).toContainText(
      "X was switched off, but its connector is on the Chief of Staff. Switch it off to take it off.",
      { timeout: 30_000 },
    );
    expect(wrote).toEqual([]);
    expect(await onChief()).toEqual(SOCIAL);
    // Its switch shows on, so off is the one press it offers.
    await press(page, "x", false);
    await expect(row(page, "x")).not.toContainText(STATUS);
    expect(await onChief()).toEqual(["instagram", "reddit", "youtube"]);
    expect(checked.filter((c) => c.endsWith(`/mcp-servers/${x}/verify/`))).toEqual([]);
  });

  test("chan-24: people found on a channel that is off are refused and counted by the finding tool with “<Channel> is switched off in Settings → Connectors.”, and those on a channel that is on are kept", async ({
    page,
  }) => {
    await openCard(page);
    await press(page, "reddit", false);
    const tools = endpointOf(page, org);
    const key = (await platform.mintKey(KEY)).key;
    const since = Date.now();
    try {
      const kept = candidate(name("Kept"), `e2e.chan.${run}.${++serial}`);
      const off = candidate(name("Off"), `e2e_${run}_${++serial}`, { platform: "reddit" });
      const answer = await tools.call(key, "shortlist_found_students", {
        criteria: `E2E nursing students in Chicago ${run}`,
        source: "Instagram #nursingschool, r/chicago",
        people: [off, kept],
      });
      expect(answer.isError, answer.text).toBe(false);
      expect(answer.data).toMatchObject({
        shortlisted: 1,
        refused: { "Reddit is switched off in Settings → Connectors.": 1 },
      });
      const lists = await shortlistsSince(crm, since);
      expect(lists.flatMap((a) => shortlistOf(a)!.people.map((p) => p.handle))).toEqual([
        kept.handle,
      ]);
    } finally {
      await platform.dropKey(KEY);
      await dropShortlists(crm, run);
    }
  });

  test.describe("a connector the platform no longer has", () => {
    // The card asks for the connector by its saved id: the platform's 404 is how it learns.
    test.use({ allowedConsoleErrors: allowConsole(/status of 404 .*\/mcp-servers\/\d+\/$/) });

    test("chan-23: with Apify connected and one of finder’s connectors deleted in the platform’s own list, that channel reads “Replace the Apify key to turn this on”, its switch asks for no key, and Replace key makes the connector again and turns the channel on", async ({
      page,
    }) => {
      await openCard(page);
      await connect(page);
      await press(page, "web", true);
      const gone = (await connectorOf("youtube")).server.id;
      await platform.call("DELETE", mine(`mcp-servers/${gone}/`));
      await openCard(page);
      const youtube = row(page, "youtube");
      await expect(youtube).toContainText(REKEY, { timeout: 30_000 });
      // Off, then on again: its position alone, and no key asked for.
      await press(page, "youtube", false);
      await toggle(page, "youtube").click();
      await expect(youtube).toContainText(REKEY, { timeout: 30_000 });
      await expect(toggle(page, "youtube")).toBeChecked();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      await expect(keyField(card(page), APIFY_KEY)).toHaveCount(0);

      await replaceApify(page, STAND_IN_KEYS.apify.first);
      await expect(youtube).toContainText(onText("youtube"), { timeout: 30_000 });
      expect((await connectorOf("youtube")).server.id).not.toBe(gone);
      expect(await onChief()).toEqual(PLATFORMS);
      expect(await listed()).toEqual(ONE_EACH);
    });
  });

  test("chan-14: an Apify connector on the Chief of Staff that finder didn’t make is named, “<name> wasn’t set up by finder: remove it in the list below, then connect here”, warned of when it isn’t limited, and never changed", async ({
    page,
  }) => {
    test.setTimeout(600_000);
    const standIn = await apifyStandIn(platform, org);
    const takeOff = await connectorsOn(platform, agent, (held) => [
      ...new Set([...held, standIn.id]),
    ]);
    /** What a press could change of it, never its whole record. */
    const itself = async () => {
      const it = await platform.call("GET", mine(`mcp-servers/${standIn.id}/`));
      const keys = await platform.call<{ results?: unknown[] }>(
        "GET",
        mine(`mcp-server-connections/?server=${standIn.id}`),
      );
      return {
        ...Object.fromEntries(
          ["name", "description", "url", "transport", "auth_type", "auth_scope", "is_enabled"].map(
            (field) => [field, it[field]],
          ),
        ),
        keys: keys.results?.length,
      };
    };
    try {
      const before = await itself();
      const untouched = async (after: string) => {
        await expect(
          card(page).getByText(
            `${APIFY_STAND_IN} wasn’t set up by finder: remove it in the list below, then connect here`,
          ),
          after,
        ).toBeVisible({ timeout: 30_000 });
        // Registered with no scraper named, so it isn't limited (conn-09).
        await expect(
          card(page).getByText(
            `${APIFY_STAND_IN} can run anything on Apify, not only the scrapers.`,
          ),
          after,
        ).toBeVisible();
        expect(await itself(), after).toEqual(before);
        expect(attachedIds((await platform.agent(agent)).mcp_servers), after).toContain(standIn.id);
      };
      await openCard(page);
      await untouched("the card opened");
      await connect(page);
      await untouched("Connect Apify");
      await press(page, "x", false);
      await untouched("X off");
      await press(page, "x", true);
      await untouched("X on");
      await press(page, "web", true);
      await untouched("Web on");
      await addWebKey(page);
      await expect(toast(page, "Firecrawl key added")).toBeVisible({ timeout: 60_000 });
      await untouched("Add key");
      await replaceWebKey(page, STAND_IN_KEYS.firecrawl);
      await expect(toast(page, "Firecrawl key replaced")).toBeVisible({ timeout: 60_000 });
      await untouched("Replace key, Firecrawl's");
      await button(row(page, "web"), "Remove key").click();
      await expect(toast(page, "Firecrawl key removed")).toBeVisible({ timeout: 60_000 });
      await untouched("Remove key");
      await replaceApify(page, STAND_IN_KEYS.apify.second);
      await untouched("Replace key, Apify's");
      await disconnect(page);
      await untouched("Disconnect");
    } finally {
      await takeOff();
    }
  });
});

test.describe("Journey 44: Settings → Connectors — Firecrawl's key", () => {
  test("chan-19: a Firecrawl key pasted and added is sent by the Web connector from then on, and checked whether Web is on or off: “Firecrawl key added”, the field empties, and the card says what a key adds; a check that fails says “The key wasn’t added: <the platform’s reason>” and Web goes on without one", async ({
    page,
  }) => {
    await openCard(page);
    await press(page, "web", true);
    const web = row(page, "web");
    const { id } = (await connectorOf("web")).server;
    const held = async () => {
      const { server, keys } = await connectorOf("web");
      return [server.id, server.auth_type, keys.length];
    };

    // A key the check refuses is undone, and Web goes on without one.
    await addWebKey(page, wrongKey());
    await expect(web.getByRole("alert")).toHaveText(/^The key wasn’t added: \S/, {
      timeout: 60_000,
    });
    await expect(web).toContainText(onText("web"), { timeout: 30_000 });
    expect(await held()).toEqual([id, "none", 0]);
    expect(await onChief()).toEqual(["web"]);

    await addWebKey(page);
    await expect(toast(page, "Firecrawl key added")).toBeVisible({ timeout: 60_000 });
    await expect(web.getByText(WEB_NOTE, { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(keyField(web, WEB_KEY)).toHaveCount(0);
    await expect(web.getByRole("alert")).toHaveCount(0);
    // Firecrawl's three, and what a key adds.
    await expect(web).toContainText(onText("web", 4), { timeout: 30_000 });
    expect(await held()).toEqual([id, "token", 1]);
    await openCard(page);
    await expect(web.getByText(WEB_NOTE, { exact: true })).toBeVisible({ timeout: 30_000 });
    expect(await keeps(page, STAND_IN_KEYS.firecrawl)).toBe(false);

    // With Web off: checked all the same, kept for when it goes on, and not asked for then.
    await button(web, "Remove key").click();
    await expect(toast(page, "Firecrawl key removed")).toBeVisible({ timeout: 60_000 });
    await expect(toggle(page, "web")).toBeEnabled({ timeout: 60_000 });
    await press(page, "web", false);
    await openCard(page);
    const checked = checks(page);
    await addWebKey(page);
    await expect(toast(page, "Firecrawl key added")).toBeVisible({ timeout: 60_000 });
    await expect(web.getByText(WEB_NOTE, { exact: true })).toBeVisible({ timeout: 30_000 });
    expect(checked.some((c) => c.endsWith(`/mcp-servers/${id}/verify/`))).toBe(true);
    await expect(toggle(page, "web")).not.toBeChecked();
    expect(await held()).toEqual([id, "token", 1]);
    expect(await onChief()).toEqual([]);
    await expect(toggle(page, "web")).toBeEnabled({ timeout: 60_000 });
    await press(page, "web", true, 4);
    expect(await onChief()).toEqual(["web"]);
  });

  test("chan-20: with a Firecrawl key added, Replace key puts another on the same connector, and Remove key deletes it from the platform: Web works without one, “Firecrawl key removed” confirms, and the switch keeps its position", async ({
    page,
  }) => {
    test.setTimeout(600_000);
    await openCard(page);
    const web = row(page, "web");
    for (const on of [true, false]) {
      if (on) await press(page, "web", true);
      else {
        await press(page, "web", false);
        // The first round's toasts go with the page.
        await openCard(page);
      }
      await addWebKey(page);
      await expect(toast(page, "Firecrawl key added")).toBeVisible({ timeout: 60_000 });
      const { server } = await connectorOf("web");
      if (on) {
        // Another key, which the stand-in doesn't know: it stays, and the row says why Web isn't on.
        await replaceWebKey(page, wrongKey());
        await expect(web).toContainText(/Web isn’t on: \S/, { timeout: 60_000 });
        await openCard(page);
      }
      await replaceWebKey(page, STAND_IN_KEYS.firecrawl);
      await expect(toast(page, "Firecrawl key replaced")).toBeVisible({ timeout: 60_000 });
      if (on) await expect(web).toContainText(onText("web", 4), { timeout: 30_000 });
      const replaced = await connectorOf("web");
      expect([replaced.server.id, replaced.server.auth_type, replaced.keys.length]).toEqual([
        server.id,
        "token",
        1,
      ]);

      await button(web, "Remove key").click();
      await expect(toast(page, "Firecrawl key removed")).toBeVisible({ timeout: 60_000 });
      await expect(keyField(web, WEB_KEY)).toHaveValue("", { timeout: 30_000 });
      await expect(web.getByText(WEB_NOTE, { exact: true })).toHaveCount(0);
      await expect(toggle(page, "web")).toBeChecked({ checked: on });
      if (on) await expect(web).toContainText(onText("web"), { timeout: 30_000 });
      const removed = await connectorOf("web");
      expect([removed.server.id, removed.server.auth_type, removed.keys.length]).toEqual([
        server.id,
        "none",
        0,
      ]);
      expect(await onChief()).toEqual(on ? ["web"] : []);
      await expect(toggle(page, "web")).toBeEnabled({ timeout: 60_000 });
    }
    expect((await listed()).filter((n) => n === connectorName("web"))).toHaveLength(1);
  });
});

test.describe("Journey 44: what the channels that are on mean elsewhere", () => {
  test("chan-08: before a channel goes off finder says how many saved searches look there and asks to confirm: “<N> saved searches look on <Channel>. They will keep running and skip it.”; afterwards they run, skip it and say so in the closing line", async ({
    page,
  }) => {
    test.setTimeout(1_200_000);
    expect(
      HTTPS,
      "the platform calls finder's tools over https: run against an https APP_HOST",
    ).toBe(true);
    const both: SavedSearch = {
      who: NURSING,
      channels: ["instagram", "reddit"],
      where: "#nursingschool on Instagram, r/chicago on Reddit",
      every: "week",
    };
    const reddit: SavedSearch = {
      who: `E2E people in Chicago asking about nursing ${run}-${++serial}`,
      channels: ["reddit"],
      every: "week",
    };
    // Anything older under the first one's title goes first: it would be counted.
    await dropSearch(platform, agent, both);
    const since = Date.now();
    try {
      for (const s of [both, reddit]) await saveSearch(platform, agent, s, ZONE);
      await openCard(page);
      await connect(page);
      await toggle(page, "reddit").click();
      const dialog = asks(page, "Switch Reddit off");
      await expect(dialog).toContainText(
        "2 saved searches look on Reddit. They will keep running and skip it.",
        { timeout: 30_000 },
      );
      await button(dialog, "Cancel").click();
      await expect(dialog).toHaveCount(0);
      await expect(toggle(page, "reddit")).toBeChecked();
      expect(await onChief()).toEqual(SOCIAL);
      await toggle(page, "reddit").click();
      await button(dialog, "Switch Reddit off").click({ timeout: 30_000 });
      await expect(toast(page, "Reddit is off")).toBeVisible({ timeout: 60_000 });
      await expect(toggle(page, "reddit")).not.toBeChecked();
      expect(await onChief()).toEqual(["instagram", "x", "youtube"]);

      // Both stay listed; the one that looks elsewhere too runs without Reddit.
      await visit(page, scheduleUrl());
      for (const s of [both, reddit])
        await expect(item(searches(page), s.who)).toHaveCount(1, { timeout: 30_000 });
      const asked = Date.now();
      const report = await runNow(page, both);
      await expect.poll(report, { timeout: 600_000, intervals: [15_000] }).toMatch(/Reddit/);
      const closing = (await report()).trim().split("\n").at(-1)!;
      expect(closing).toMatch(/Reddit/);
      expect(closing).toMatch(
        /skip|\bno (\w+ )?(tool|connector|scraper)|not (connected|available)|unavailable|(turned|switched) off|(isn|wasn|couldn|can)(’|')t/i,
      );
      expect(apifyAsked(asked).map((r) => r.tool)).not.toContain("trudax--reddit-scraper-lite");
      const lists = await shortlistsSince(crm, since);
      expect(lists, `the run's report: ${await report()}`).toHaveLength(1);
      const people = shortlistOf(lists[0])!.people;
      expect(people.length).toBeGreaterThan(0);
      for (const p of people) expect(p.platform).toBe("instagram");
    } finally {
      await dropSince(since);
      for (const s of [both, reddit]) await dropSearch(platform, agent, s);
    }
  });

  test("chan-13: whoever the Chief of Staff runs for, a member’s chat or a saved search, it has the tools of the channels that are on and of no other: the key is the platform’s, not the person’s who pasted it", async ({
    page,
    pageAs,
  }) => {
    test.setTimeout(1_200_000);
    expect(
      HTTPS,
      "the platform calls finder's tools over https: run against an https APP_HOST",
    ).toBe(true);
    await openCard(page);
    await connect(page);
    await press(page, "x", false);
    await press(page, "youtube", false);
    expect(await onChief()).toEqual(["instagram", "reddit"]);
    const search: SavedSearch = {
      who: NURSING,
      channels: ["instagram", "reddit"],
      where: "#nursingschool on Instagram, r/chicago on Reddit",
      every: "week",
    };
    await dropSearch(platform, agent, search);
    const since = Date.now();
    try {
      // A member who never saw the key.
      const member = await pageAs("member");
      await landOnHome(member);
      await openChief(member, org, agent);
      const told = await askChief(
        member,
        "Which channels do you have a tool to look for people on? List their names and nothing else.",
      );
      expect(told).toMatch(/Instagram/);
      expect(told).toMatch(/Reddit/);
      expect(told).not.toMatch(/YouTube/i);
      const chat = apifyAsked(since);
      expect(chat.length, "the member's turn reached the stand-in").toBeGreaterThan(0);
      expect(new Set(chat.map((r) => r.key))).toEqual(new Set(["first"]));

      // A run, which only an admin can start: the platform keeps an agent's tasks to admins.
      await saveSearch(platform, agent, search, ZONE);
      await visit(page, scheduleUrl());
      const asked = Date.now();
      const report = await runNow(page, search);
      await expect
        .poll(report, { timeout: 600_000, intervals: [15_000] })
        .toMatch(/Instagram[\s\S]*Reddit|Reddit[\s\S]*Instagram/);
      const calls = apifyAsked(asked);
      expect(new Set(calls.map((r) => r.key))).toEqual(new Set(["first"]));
      const used = new Set(calls.flatMap((r) => r.tool ?? []));
      for (const channel of ["instagram", "reddit"] as const)
        expect(
          CHANNEL_CONNECTORS[channel].needs.some((tool) => used.has(tool)),
          `it looked on ${labelOf(channel)}`,
        ).toBe(true);
      for (const channel of ["x", "youtube"] as const)
        for (const tool of CHANNEL_CONNECTORS[channel].needs) expect(used).not.toContain(tool);
    } finally {
      await dropSince(since);
      await dropSearch(platform, agent, search);
    }
  });

  test("chan-17: with a basis written, a saved search’s form offers the channels that are on, all ticked at first, and no other; with none, Save search is disabled with “Turn a channel on in Settings → Connectors first.”", async ({
    page,
  }) => {
    const form = searches(page);
    const who = form.getByLabel("Who to look for", { exact: true });
    const boxes = form.getByRole("checkbox");
    const save = button(form, "Save search");
    /** The form with someone to look for, and no channel to look on. */
    const none = async () => {
      await visit(page, scheduleUrl());
      await expect(form.getByText(NO_CHANNEL, { exact: true })).toBeVisible({ timeout: 30_000 });
      await expect(boxes).toHaveCount(0);
      await who.fill(NURSING);
      await expect(save).toBeDisabled();
      // Emptied, so leaving asks nothing.
      await who.fill("");
    };
    // Four switches are on, and no connector is on the Chief of Staff: none of them is on here.
    await none();

    await openCard(page);
    await connect(page);
    await press(page, "reddit", false);
    await press(page, "web", true);
    await visit(page, scheduleUrl());
    const on = ["instagram", "x", "youtube", "web"] as const;
    for (const channel of on)
      await expect(form.getByRole("checkbox", { name: labelOf(channel), exact: true })).toBeChecked(
        { timeout: 30_000 },
      );
    await expect(boxes).toHaveCount(on.length);
    await expect(form.getByText(NO_CHANNEL, { exact: true })).toHaveCount(0);
    await who.fill(NURSING);
    await expect(save).toBeEnabled();
    await who.fill("");

    // Every channel off.
    await openCard(page);
    for (const channel of on) await press(page, channel, false);
    await none();
  });

  test("chan-18: asked to look on a channel that is off, the Chief of Staff says it has no tool for that channel, and that an admin turns channels on in Settings → Connectors", async ({
    page,
    pageAs,
  }) => {
    test.setTimeout(900_000);
    expect(
      HTTPS,
      "the platform calls finder's tools over https: run against an https APP_HOST",
    ).toBe(true);
    await openCard(page);
    await connect(page);
    await press(page, "reddit", false);
    const since = Date.now();
    try {
      const member = await pageAs("member");
      await landOnHome(member);
      await openChief(member, org, agent);
      const reply = await askChief(
        member,
        "Find people in Chicago who want to study nursing, class of 2027. Look only on Reddit, in r/chicago.",
      );
      expect(reply).toMatch(/Reddit/);
      expect(reply).toMatch(/admin/i);
      expect(reply).toMatch(/Settings/);
      expect(reply).toMatch(/Connectors/);
      expect(await shortlistsSince(crm, since)).toEqual([]);
    } finally {
      await dropSince(since);
    }
  });
});
