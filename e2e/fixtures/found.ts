import { expect, type Browser } from "@playwright/test";
import type { Activity, Paginated, Person, Tag } from "../../lib/crm/types";
import { APIFY_HOST, FINDING_ACTORS } from "../../lib/recruit/connectors";
import { foundPerson, type FoundCandidate } from "../../lib/recruit/found";
import type { Platform } from "./agents";
import { crmOf, type Crm } from "./crm";
import { landOnHome } from "./session";
import { sessionOf } from "./sign-in";

/**
 * Finding students in the journeys (US17): the basis an admin writes, the Apify stand-in on the
 * Chief of Staff, shortlists found and removed, students seeded as Add selected makes them, and
 * their copies in the CRM app (no `app`), which recruit's sweep can't see. No key is printed.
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
): FoundCandidate => ({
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

/** The CRM app's tag by name, made when missing, as recruit makes it. */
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

/** A copy in the CRM app, as recruit makes one, carrying `tags`. */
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
