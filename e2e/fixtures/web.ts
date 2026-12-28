import fs from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { FIRECRAWL_HOST, connectorAddress } from "../../lib/finder/connectors";
import type { FoundCandidate } from "../../lib/finder/found";
import { channelServerId } from "../../lib/finder/org-settings";
import web from "../stand-ins/fixtures/firecrawl.json";
import { settingsOf, type Platform } from "./agents";
import type { Crm } from "./crm";
import { stamp } from "./session";

/**
 * The Web channel in the journeys (spec 007, US2): the Firecrawl stand-in's pages and who wrote on
 * them, what it was asked, and the key finder's Web connector holds. No key is printed.
 */

/** The stand-in's pages, by what each is there for (contracts/web-person.md). */
export const WEB_PAGES = {
  forum: "https://forum.example.com/t/bookkeeping-courses?page=2",
  article: "https://news.example.org/local/shop-owner-profile",
  business: "https://lakeviewbooks.example.com/courses",
  under16: "https://blog.example.net/kai/first-shop",
  signIn: "https://members.example.org/threads/bookkeeping-for-owners",
  reddit:
    "https://www.reddit.com/r/smallbusiness/comments/e2e123/looking_for_a_bookkeeping_course/",
  orders: "https://forum.example.com/t/read-this-first",
  address: "https://qa.example.org/questions/4417/bridging-into-nursing",
  nursing: "https://forum.example.com/t/second-career-nursing",
} as const satisfies Record<string, keyof typeof web.pages>;

const writer = (name: string, post_url: string, said: string, why: string): FoundCandidate => ({
  name,
  platform: "web",
  post_url,
  said,
  why,
});
/** The forum thread's two writers. */
export const ROSA = writer(
  "E2E Rosa Alvarez",
  WEB_PAGES.forum,
  "I'm looking for an evening bookkeeping course I can start this autumn.",
  "Runs a flower shop; wants a bookkeeping course.",
);
export const OMAR = writer(
  "E2E Omar Haddad",
  WEB_PAGES.forum,
  "I want a certificate course in bookkeeping that I can take online.",
  "Keeps the books of the family bakery; wants a bookkeeping course.",
);
/** The writer whose page shows an email address, and that address. */
export const PRIYA = writer(
  "E2E Priya Nair",
  WEB_PAGES.address,
  "I'm looking for a bridging programme that starts in spring.",
  "A pharmacy technician who wants to move into nursing.",
);
export const PAGE_EMAIL = "priya.nair@example.com";
/** Everyone the pages name, kept or not. */
export const WEB_NAMES = [
  ROSA.name,
  OMAR.name,
  PRIYA.name,
  "E2E Lena Fischer",
  "E2E Dana Whitlock",
  "E2E Kai Sato",
  "E2E Morgan Lee",
];

/** Whether an address is one the stand-in's search answers: its pages, or its overflow query's sixty. */
export const isResult = (url = "") =>
  web.results.some((r) => r.url === url) ||
  /^https:\/\/pages\.example\.org\/overflow\/\d+$/.test(url);

const plain = (text: string) =>
  text
    .replace(/[“”"]/g, "")
    .replace(/’/g, "'")
    .replace(/\s+/g, " ");

/** Whether every sentence of `said` stands on the page, as its writer wrote it. */
export function onPage(url: string, said: string): boolean {
  const text = plain((web.pages as Record<string, string>)[url] ?? "");
  const parts = plain(said)
    .split(/…|\.\.\.|(?<=[.!?])\s/)
    .map((part) => part.trim().replace(/[.!?,;]+$/, ""))
    .filter(Boolean);
  return parts.length > 0 && parts.every((part) => text.includes(part));
}

/** One line of the stand-in's record: a search, a page or a file read, or a call of its look-up tool. */
export interface WebAsked {
  /** Which key the call carried, by its label: `none` or `known`. */
  key: string;
  kind: "search" | "page" | "file" | "lookup";
  query?: string;
  limit?: number | null;
  url?: string;
}

const LOG = path.resolve(__dirname, "../../test-results/stand-ins/firecrawl.jsonl");

/**
 * What the Firecrawl stand-in is asked from here on. A search of the journey's own goes first and
 * has to be in the record: with none, "nobody was looked up" would hold of any record.
 */
export async function webRecord(page: Page): Promise<() => WebAsked[]> {
  const address = connectorAddress("web");
  if (new URL(address).host === FIRECRAWL_HOST)
    throw new Error(
      "Set NEXT_PUBLIC_FIRECRAWL_MCP_URL to the stand-in’s address, as the build has it",
    );
  const query = `E2E record ${stamp()}`;
  const response = await page.request.post(address, {
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "firecrawl_search", arguments: { query, limit: 1 } },
    },
  });
  expect(response.status(), `the stand-in at ${address}`).toBe(200);
  const rows = () =>
    fs
      .readFileSync(LOG, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as WebAsked);
  const own = rows().findIndex((r) => r.query === query);
  if (own < 0) throw new Error(`${LOG} is another stand-in’s record: run it from this checkout`);
  return () => rows().slice(own + 1);
}

const asUser = (platform: Platform, org: string) =>
  `/api/ai-mentor/orgs/${encodeURIComponent(org)}/users/${encodeURIComponent(platform.username)}`;

/** The keys finder's Web connector holds, by their ids; none when there is no connector yet. */
export async function webKeys(platform: Platform, crm: Crm, org: string): Promise<number[]> {
  const server = channelServerId(await settingsOf(crm), "web");
  if (server === undefined) return [];
  type Row = { id: number };
  const found = await platform.call<{ results?: Row[] } | Row[]>(
    "GET",
    `${asUser(platform, org)}/mcp-server-connections/?server=${server}&scope=platform`,
  );
  return (Array.isArray(found) ? found : (found.results ?? [])).map((row) => row.id);
}

/** Takes Firecrawl's key off as Remove key does: the connector's type first, then the key. */
export async function dropWebKey(platform: Platform, crm: Crm, org: string) {
  const keys = await webKeys(platform, crm, org);
  if (!keys.length) return;
  const server = channelServerId(await settingsOf(crm), "web");
  await platform.call("PATCH", `${asUser(platform, org)}/mcp-servers/${server}/`, {
    auth_type: "none",
  });
  for (const id of keys)
    await platform.call("DELETE", `${asUser(platform, org)}/mcp-server-connections/${id}/`);
}
