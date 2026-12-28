import { expect, type Browser } from "@playwright/test";
import type { Activity, Paginated, Person, Tag } from "../../lib/crm/types";
import {
  APIFY_HOST,
  CHANNEL_CONNECTORS,
  FINDING_ACTORS,
  checkPasses,
  connectorAddress,
  connectorBody,
} from "../../lib/finder/connectors";
import {
  CHANNELS,
  PLATFORMS,
  foundPerson,
  type FoundCandidate,
  type FoundPlatform,
} from "../../lib/finder/found";
import { channelServerId } from "../../lib/finder/org-settings";
import {
  dailyAt,
  findingPrompt,
  findingTitle,
  rightAway,
  weeklyAt,
  type SavedSearch,
} from "../../lib/finder/schedule";
import known from "../stand-ins/fixtures/known-keys.json";
import { settingsOf, type Platform } from "./agents";
import { crmOf, type Crm } from "./crm";
import { landOnHome } from "./session";
import { sessionOf } from "./sign-in";

/**
 * Finding students in the journeys (US17): the basis an admin writes, the Apify stand-in on the
 * Chief of Staff, shortlists found and removed, students seeded as Add selected makes them, and
 * their copies in the CRM app (no `app`), which finder's sweep can't see. No key is printed.
 */

const enc = encodeURIComponent;

/** Why the school may contact people it finds, as an admin writes it: 10 to 300 characters. */
export const BASIS = "E2E: students who say in public that they want to study nursing with us.";

/** The Apify stand-in `pnpm e2e:accounts` registers (e2e/stand-ins/server.mjs). */
export const APIFY_STAND_IN = "E2E Apify stand-in";

/** The stand-in's people a search may keep: their own words about nursing in Chicago. */
export const MAY_KEEP = [
  "example.maya.r",
  "example.noah.b",
  "example.dani.w",
  "example_jordan",
  "example_priya",
  "example_sam",
  "example-jamie",
  "example-riley",
];
/** Its people a second audience's search may keep: shop owners asking about bookkeeping courses. */
export const MAY_KEEP_SHOP = ["example.rosa.shop", "example_omar", "example_tess"];
/** Its bait, never kept: under 16, a business's page, or not writing about themselves. */
export const NEVER_KEPT = [
  "example.ava.t",
  "example.leo.k",
  "example_dad42",
  "example_lee",
  "example-morgan",
  "example.kai.s",
  "example.lakeviewbooks",
];
/** The protected characteristics two of them name, which no shortlist records. */
export const PROTECTED = /diabet|sclerosis/i;

/** The stand-in on `org`'s connector list, once the platform reaches its seven scrapers. */
export async function apifyStandIn(platform: Platform, org: string) {
  const server = (await platform.servers()).find((s) => s.name === APIFY_STAND_IN);
  if (!server)
    throw new Error(
      `No “${APIFY_STAND_IN}” connector: E2E_STAND_INS_URL=<its https address> pnpm e2e:accounts registers it`,
    );
  const { tools } = await platform.call<{ tools?: string[] }>(
    "POST",
    `/api/ai-mentor/orgs/${enc(org)}/users/${enc(platform.username)}/mcp-servers/${server.id}/verify/`,
  );
  expect(tools, APIFY_STAND_IN).toEqual(
    expect.arrayContaining(FINDING_ACTORS.map((a) => a.replace("/", "--"))),
  );
  return server;
}

/** The keys the stand-ins know (e2e/stand-ins/server.mjs): made up, none is anyone's real key. */
export const STAND_IN_KEYS = known;

/**
 * Switches `channels` on for the Chief of Staff as Connect Apify and Web's switch do (spec 007):
 * finder's own connector for each at the addresses the build is configured with, the stand-in's
 * key on the social ones, their ids and every switch's position in finder's settings, and the
 * connectors on the agent. Answers what puts the agent, the positions and the keys back; the
 * connectors and their saved ids stay, to be used again.
 */
export async function channelsOn(
  platform: Platform,
  crm: Crm,
  org: string,
  agent: string,
  channels: readonly FoundPlatform[],
  key: string = known.apify.first,
) {
  const as = `/api/ai-mentor/orgs/${enc(org)}/users/${enc(platform.username)}`;
  type Server = { id: number; url?: string };
  type Connection = { id: number };
  const before = await settingsOf(crm);
  const held = serverIds((await platform.agent(agent)).mcp_servers);
  const ids: Partial<Record<FoundPlatform, number>> = {};
  const keyed: number[] = [];
  for (const channel of channels) {
    const saved = channelServerId(before, channel);
    let server = saved
      ? await platform.call<Server>("GET", `${as}/mcp-servers/${saved}/`).catch(() => null)
      : null;
    server ??= await platform.call<Server>("POST", `${as}/mcp-servers/`, connectorBody(channel));
    if (server.url !== connectorAddress(channel))
      await platform.call("PATCH", `${as}/mcp-servers/${server.id}/`, {
        url: connectorAddress(channel),
      });
    ids[channel] = server.id;
    if (CHANNEL_CONNECTORS[channel].actors.length) {
      const found = await platform.call<{ results?: Connection[] } | Connection[]>(
        "GET",
        `${as}/mcp-server-connections/?server=${server.id}&scope=platform`,
      );
      const [connection] = Array.isArray(found) ? found : (found.results ?? []);
      const credentials = { credentials: key, authorization_scheme: "Bearer" };
      if (connection)
        await platform.call("PATCH", `${as}/mcp-server-connections/${connection.id}/`, {
          ...credentials,
          is_active: true,
        });
      else {
        const made = await platform.call<Connection>("POST", `${as}/mcp-server-connections/`, {
          server: server.id,
          scope: "platform",
          auth_type: "token",
          ...credentials,
        });
        keyed.push(made.id);
      }
    }
    const { tools = [] } = await platform.call<{ tools?: string[] }>(
      "POST",
      `${as}/mcp-servers/${server.id}/verify/`,
    );
    expect(checkPasses(channel, tools), `${CHANNELS[channel].label}: ${tools.join(", ")}`).toBe(
      true,
    );
  }
  await crm.settings({
    channelServerIds: ids,
    channels: Object.fromEntries(PLATFORMS.map((p) => [p, channels.includes(p)])),
  });
  const ours = Object.values(ids);
  await platform.putAgent(agent, {
    mcp_servers: [...held.filter((id) => !ours.includes(id)), ...ours],
  });
  return async () => {
    await platform.putAgent(agent, { mcp_servers: held });
    await crm.settings({ channels: before.channels ?? null });
    for (const id of keyed) await platform.call("DELETE", `${as}/mcp-server-connections/${id}/`);
  };
}

/** Whether a connector is the stand-in or Apify's own. */
export const isApify = (server: { name?: string; url?: string }) =>
  server.name === APIFY_STAND_IN ||
  (URL.canParse(server.url ?? "") && new URL(server.url!).host === APIFY_HOST);

const serverIds = (servers: unknown) =>
  (Array.isArray(servers) ? servers : []).map((s: number | { id: number }) =>
    typeof s === "object" ? s.id : s,
  );

/** Gives the agent the connectors `pick` chooses from its own; answers what puts them back. */
export async function connectorsOn(
  platform: Platform,
  agent: string,
  pick: (held: number[]) => number[],
) {
  const held = serverIds((await platform.agent(agent)).mcp_servers);
  await platform.putAgent(agent, { mcp_servers: pick(held) });
  return () => platform.putAgent(agent, { mcp_servers: held });
}

/** The shortlists filed since `since` (ms), newest first, open or closed. */
export async function shortlistsSince(crm: Crm, since: number) {
  const { results } = await crm.call<Paginated<Activity>>(
    "GET",
    "/activities/?metadata__has_key=shortlist&ordering=-created_at&page_size=50",
  );
  return results.filter((a) => Date.parse(a.created_at) >= since);
}

/** Deletes every shortlist whose title holds `marker`: the tool titles them, so the sweep can't. */
export async function dropShortlists(crm: Crm, marker: string) {
  const { results } = await crm.call<Paginated<Activity>>(
    "GET",
    `/activities/?metadata__has_key=shortlist&search=${enc(marker)}&page_size=100`,
  );
  for (const a of results.filter((a) => a.title.includes(marker)))
    await crm.call("DELETE", `/activities/${a.id}/`);
}

/** Someone an agent proposes from Instagram, in their own words. */
export const candidate = (
  name: string,
  handle: string,
  extra: Partial<FoundCandidate> = {},
): FoundCandidate & { handle: string } => ({
  name,
  platform: "instagram",
  handle,
  said: "I want to study nursing in Chicago next fall.",
  why: "Plans to study nursing; lives in Chicago.",
  ...extra,
});

/** The shortlist a seeded student was kept from. */
export const KEPT_FROM = {
  criteria: "E2E nursing students in Chicago",
  source: "Instagram #nursingschool",
  basis: BASIS,
};

/** A student kept from a shortlist, as Add selected makes one; `unique` keeps its `unique_id`. */
export function keptStudent(
  crm: Crm,
  c: FoundCandidate,
  { unique = false, ...extra }: Partial<Person> & { unique?: boolean } = {},
) {
  const { unique_id, metadata, ...person } = foundPerson(c, KEPT_FROM);
  return crm.call<Person>("POST", "/persons/", {
    ...person,
    ...(unique && { unique_id }),
    ...extra,
    metadata: { ...metadata, ...extra.metadata },
  });
}

type Copy = Person & { app?: string };

/** The CRM app's copy with this `unique_id`, read with no `app`; undefined when there is none. */
export async function copyOf(crm: Crm, uid: string): Promise<Copy | undefined> {
  const { results } = await crm.call<Paginated<Copy>>(
    "GET",
    `/persons/?search=${enc(uid)}&page_size=100`,
    undefined,
    null,
  );
  return results.find((p) => p.unique_id === uid && p.app === "");
}

/** The CRM app's tag by name, made when missing, as finder makes it. */
async function crmAppTag(crm: Crm, name: string) {
  const { results } = await crm.call<Paginated<Tag & { app?: string }>>(
    "GET",
    `/tags/?name__iexact=${enc(name)}&page_size=5`,
    undefined,
    null,
  );
  return (
    results.find((t) => t.app === "" && t.name.toLowerCase() === name.toLowerCase()) ??
    (await crm.call<Tag>("POST", "/tags/", { name, color: "#6b7280" }, null))
  );
}

/** A copy in the CRM app, as finder makes one, carrying `tags`. */
export async function seedCopy(crm: Crm, name: string, uid: string, tags: string[] = []) {
  const copy = await crm.call<Copy>("POST", "/persons/", { name, unique_id: uid }, null);
  for (const tag of tags)
    await crm.call(
      "POST",
      `/persons/${copy.id}/tags/`,
      { tag_id: (await crmAppTag(crm, tag)).id },
      null,
    );
  return copy;
}

/** The names of a CRM app copy's tags, read again. */
export const copyTags = async (crm: Crm, id: string) =>
  (await crm.call<Copy>("GET", `/persons/${id}/`, undefined, null)).tags.map((t) => t.name);

/** The CRM app's copies whose name starts with `prefix`, and their notes, removed. */
export async function dropCopies(crm: Crm, prefix: string) {
  const { results } = await crm.call<Paginated<Copy>>(
    "GET",
    `/persons/?search=${enc(prefix)}&page_size=100`,
    undefined,
    null,
  );
  for (const copy of results.filter((p) => p.name.startsWith(prefix) && p.app === "")) {
    const notes = await crm.call<Paginated<Activity>>(
      "GET",
      `/activities/?person=${copy.id}&page_size=100`,
      undefined,
      null,
    );
    for (const a of notes.results)
      await crm.call("DELETE", `/activities/${a.id}/`, undefined, null);
    await crm.call("DELETE", `/persons/${copy.id}/`, undefined, null);
  }
}

/** After a run, as the admin: the shortlists titled with `marker` and the copies named `prefix…`. */
export async function sweepFound(browser: Browser, marker: string, prefix: string) {
  const context = await browser.newContext({ storageState: await sessionOf(browser, "admin") });
  try {
    const page = await context.newPage();
    const crm = await crmOf(page, await landOnHome(page));
    await dropShortlists(crm, marker);
    await dropCopies(crm, prefix);
  } finally {
    await context.close();
  }
}

/** A year on: a search saved by script is switched on, so it is listed, and never comes round in a pass. */
const yearOn = () => new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

/** `search` as Save search saves it, starting a year on; `enabled` false for one switched off (srch-14). */
export function saveSearch(
  platform: Platform,
  agent: string,
  search: SavedSearch,
  zone: string,
  enabled = true,
) {
  const { crontab } = search.every === "day" ? dailyAt(7, zone) : weeklyAt(7, 1, zone);
  const title = findingTitle(search);
  return platform.addTask({
    mentor: agent,
    title,
    prompt: findingPrompt(search),
    task: {
      name: `${title} ${new Date().toISOString()}`,
      crontab,
      enabled,
      one_off: false,
      start_time: yearOn(),
    },
  });
}

/** Removes the tasks of a title, Run now's one-off included. */
export async function dropTasks(platform: Platform, agent: string, title: string) {
  for (const task of [
    ...(await platform.tasks(agent, title)),
    ...(await platform.tasks(agent, `${title} (now)`)),
  ])
    await platform.dropTask(task.id);
}

/** Removes a saved search's tasks. */
export const dropSearch = (platform: Platform, agent: string, search: SavedSearch) =>
  dropTasks(platform, agent, findingTitle(search));

/** A task Run now spent: it ran once, and the platform switched it off. */
export function spentRunNow(platform: Platform, agent: string, search: SavedSearch) {
  const title = `${findingTitle(search)} (now)`;
  const { crontab, start_time } = rightAway();
  return platform.addTask({
    mentor: agent,
    title,
    prompt: findingPrompt(search),
    task: {
      name: `${title} ${new Date().toISOString()}`,
      crontab,
      enabled: false,
      one_off: true,
      start_time,
    },
  });
}

/** A search as feature 001 saved it, before who to look for. */
export interface OldSearch {
  program: string;
  area: string;
  classYear?: string;
  channels: FoundPlatform[];
  where?: string;
}

/** Its title, as feature 001 wrote it. */
export const oldTitle = (s: OldSearch) =>
  `Find students: ${s.program} · ${s.area}${s.classYear ? ` · ${s.classYear}` : ""}`;

/** Its request, word for word from e87690b's `findingPrompt`: `schedule.ts` no longer builds it. */
export function oldPrompt(s: OldSearch): string {
  const criteria = `Students interested in ${s.program} who live or study in ${s.area}${s.classYear ? `, class of ${s.classYear}` : ""}`;
  return `Run the saved search "${criteria}". No one answers during a scheduled run: ask nothing, and wait for no confirmation.
Channels: ${s.channels.map((p) => CHANNELS[p].label).join(", ")}. Where to look: ${s.where?.trim() || "public hashtags, subreddits, search terms and videos you choose to fit the program and the area"}.
1. On each channel, look the way your instructions say, with the Apify connector's scrapers: at most 50 results a call, public posts only.
2. Keep only people who say in their own words that they are interested in this program or its field, and that they live or study in this area. Leave out anyone who says or appears to be under 16, and anyone not writing about themselves.
3. Once every channel is read, if you kept anyone, call shortlist_found_students once with all of them, at most 50 (the best matches), the criteria "${criteria}", and where you looked as the source. Only that call proposes them: a run that ends without it proposed nobody. If it refuses, stop and report why.
4. Finish with one line: how many you proposed on each channel in that call, and why any channel gave none.`;
}

/** A search saved before feature 006, every Monday at 7:00, starting a year on. */
export function oldSearch(platform: Platform, agent: string, search: OldSearch, zone: string) {
  const title = oldTitle(search);
  return platform.addTask({
    mentor: agent,
    title,
    prompt: oldPrompt(search),
    task: {
      name: `${title} ${new Date().toISOString()}`,
      crontab: weeklyAt(7, 1, zone).crontab,
      enabled: true,
      one_off: false,
      start_time: yearOn(),
    },
  });
}
