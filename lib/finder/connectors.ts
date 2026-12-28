/**
 * Finder's connector for each channel (reference: Channels): the tools it names, its address and
 * name, the length the platform's field holds, when the platform's check passes, and which
 * connectors on the Chief of Staff are finder's own, or could run anything on Apify. Pure.
 */
import config from "@/lib/iblai/config";
import { CHANNELS, PLATFORMS, type FoundPlatform } from "@/lib/finder/found";
import { channelOn, channelServerId, type FinderSettings } from "@/lib/finder/org-settings";

export const APIFY_HOST = "mcp.apify.com";
export const FIRECRAWL_HOST = "mcp.firecrawl.dev";

/** What the platform's connector address holds. */
export const ADDRESS_MAX = 200;

interface ChannelConnector {
  /** The scrapers its address names; none when the connector offers its own tools. */
  actors: readonly string[];
  /** The tools the platform's check must list for the channel to read on. */
  needs: readonly string[];
}

// The platform lists an Apify scraper with its `/` written `--`.
const listed = (actors: readonly string[]) => actors.map((actor) => actor.replace("/", "--"));
const apify = (...actors: string[]): ChannelConnector => ({ actors, needs: listed(actors) });

/** Each channel's connector: only that channel's tools, so no address nears the platform's length. */
export const CHANNEL_CONNECTORS: Record<FoundPlatform, ChannelConnector> = {
  instagram: apify("apify/instagram-scraper", "apify/instagram-hashtag-scraper"),
  reddit: apify("trudax/reddit-scraper-lite"),
  x: apify("apidojo/tweet-scraper", "apidojo/twitter-user-scraper"),
  youtube: apify("streamers/youtube-scraper", "streamers/youtube-comments-scraper"),
  web: { actors: [], needs: ["firecrawl_search", "firecrawl_scrape"] },
};

/** The seven scrapers finding uses, across the four social channels. */
export const FINDING_ACTORS = PLATFORMS.flatMap((p) => CHANNEL_CONNECTORS[p].actors);

/** A channel's address: Apify's with `tools`, which replaces its default set; Firecrawl's for the Web. */
export function connectorAddress(channel: FoundPlatform): string {
  const { actors } = CHANNEL_CONNECTORS[channel];
  return actors.length
    ? `${config.apifyMcpUrl()}?tools=${actors.join(",")}`
    : config.firecrawlMcpUrl();
}

/** Whether the platform's field holds `address`. */
export const fitsAddress = (address: string) => address.length <= ADDRESS_MAX;

/** A channel connector's name: the platform keys an agent's connectors by name. */
export const connectorName = (channel: FoundPlatform) =>
  `ibl.ai/finder · ${CHANNELS[channel].label}`;

/** What finder sends to make a channel's connector; the Web's takes a key only once one is added. */
export function connectorBody(channel: FoundPlatform, keyed = false) {
  const social = CHANNEL_CONNECTORS[channel].actors.length > 0;
  return {
    name: connectorName(channel),
    description: `Finds people on ${CHANNELS[channel].label} for the Chief of Staff. Made by ibl.ai/finder.`,
    url: connectorAddress(channel),
    transport: "streamable_http",
    auth_type: social || keyed ? "token" : "none",
    auth_scope: "platform",
    is_enabled: true,
    is_featured: false,
  };
}

/** The tools a channel needs that the platform's list lacks. */
export const missingTools = (channel: FoundPlatform, tools: readonly string[]) =>
  CHANNEL_CONNECTORS[channel].needs.filter((tool) => !tools.includes(tool));

/** Whether the platform's check passed: it lists the channel's own tools, not only what Apify adds. */
export const checkPasses = (channel: FoundPlatform, tools: readonly string[]) =>
  missingTools(channel, tools).length === 0;

/** The connector ids finder saved, one a channel. */
export type ChannelServerIds = Partial<Record<FoundPlatform, number>>;

/** Whether finder made this connector: only an id it saved says so. */
export const isOurs = (id: number, ids: ChannelServerIds) => Object.values(ids).includes(id);

/** Whether `address` is on `host`, or at `base`: a build pointed at stand-ins shares one host among them. */
function isAt(address: string, host: string, base: string): boolean {
  if (!URL.canParse(address)) return false;
  return (
    new URL(address).host === host ||
    address === base ||
    address.startsWith(`${base}?`) ||
    address.startsWith(`${base}/`)
  );
}
const atApify = (address: string) => isAt(address, APIFY_HOST, config.apifyMcpUrl());

/** Whether `row` is an Apify or Firecrawl connector finder didn't make: named on the card, never changed. */
export function notOurs(row: { id: number; url?: string }, ids: ChannelServerIds): boolean {
  if (isOurs(row.id, ids)) return false;
  const address = row.url ?? "";
  return atApify(address) || isAt(address, FIRECRAWL_HOST, config.firecrawlMcpUrl());
}

/** Whether an Apify connector can run more than the scrapers finding uses (conn-09): a category, `call-actor` or any other Actor isn't finding. */
export function runsAnything(address: string): boolean {
  if (!atApify(address)) return false;
  const tools = (new URL(address).searchParams.get("tools") ?? "").split(",").filter(Boolean);
  return !tools.length || tools.some((tool) => !FINDING_ACTORS.includes(tool));
}

/** The connector ids on an agent, as its settings list them: ids, or rows that carry one. */
export function attachedIds(servers: unknown): number[] {
  const rows = Array.isArray(servers)
    ? servers
    : ((servers as { results?: unknown } | null)?.results ?? []);
  return (Array.isArray(rows) ? rows : []).flatMap((row) => {
    const id = row && typeof row === "object" ? (row as { id?: unknown }).id : row;
    return typeof id === "number" ? [id] : [];
  });
}

/** The channels that are on outside the card: switched on, with finder's connector on the Chief of Staff (FR-C11). */
export function onChannels(
  settings: Pick<FinderSettings, "channels" | "channelServerIds">,
  attached: readonly number[],
): FoundPlatform[] {
  return PLATFORMS.filter((p) => {
    const id = channelServerId(settings, p);
    return channelOn(settings, p) && id !== undefined && attached.includes(id);
  });
}
