/**
 * Recruit's connector for each channel (reference: Channels): the tools it names, its address and
 * name, the length the platform's field holds, when the platform's check passes, and which
 * connectors on the Chief of Staff are recruit's own. Below it, what the card as it is today says
 * about an Apify connector: its name and host, never its address (some carry a token). Pure.
 */
import config from "@/lib/iblai/config";
import { CHANNELS, PLATFORMS, type FoundPlatform } from "@/lib/recruit/found";
import { channelOn, channelServerId, type RecruitSettings } from "@/lib/recruit/org-settings";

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
  `ibl.ai/recruit · ${CHANNELS[channel].label}`;

/** What recruit sends to make a channel's connector; the Web's takes a key only once one is added. */
export function connectorBody(channel: FoundPlatform, keyed = false) {
  const social = CHANNEL_CONNECTORS[channel].actors.length > 0;
  return {
    name: connectorName(channel),
    description: `Finds people on ${CHANNELS[channel].label} for the Chief of Staff. Made by ibl.ai/recruit.`,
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

/** The connector ids recruit saved, one a channel. */
export type ChannelServerIds = Partial<Record<FoundPlatform, number>>;

/** Whether recruit made this connector: only an id it saved says so. */
export const isOurs = (id: number, ids: ChannelServerIds) => Object.values(ids).includes(id);

/** Whether `row` is an Apify or Firecrawl connector recruit didn't make: named on the card, never changed. */
export function notOurs(row: { id: number; url?: string }, ids: ChannelServerIds): boolean {
  if (isOurs(row.id, ids)) return false;
  const address = row.url ?? "";
  if (!URL.canParse(address)) return false;
  const { host } = new URL(address);
  if (host === APIFY_HOST || host === FIRECRAWL_HOST) return true;
  // A build pointed at stand-ins shares one host among them: there the address tells.
  return [config.apifyMcpUrl(), config.firecrawlMcpUrl()].some(
    (base) => address === base || address.startsWith(`${base}?`) || address.startsWith(`${base}/`),
  );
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

/** The channels that are on outside the card: switched on, with recruit's connector on the Chief of Staff (FR-C11). */
export function onChannels(
  settings: Pick<RecruitSettings, "channels" | "channelServerIds">,
  attached: readonly number[],
): FoundPlatform[] {
  return PLATFORMS.filter((p) => {
    const id = channelServerId(settings, p);
    return channelOn(settings, p) && id !== undefined && attached.includes(id);
  });
}

/** Apify's server with all seven scrapers as tools: the address the card shows today. */
export const FINDING_CONNECTOR_URL = `https://${APIFY_HOST}?tools=${FINDING_ACTORS.join(",")}`;

export interface Connector {
  id: number;
  name: string;
  host: string;
  /** For Apify: whether its address names only the scrapers finding uses; null for any other host. */
  pinned: boolean | null;
  /** For Apify: whether its key is stored for one person, so the platform never sends it; null for any other host. */
  keyIgnored: boolean | null;
}

/** A connector as the platform lists it, reduced to what may be shown. */
export function connectorOf(row: {
  id: number;
  name?: string;
  url?: string;
  auth_type?: string;
  auth_scope?: string;
  credentials?: unknown;
}): Connector {
  let url: URL | null = null;
  try {
    url = new URL(row.url ?? "");
  } catch {
    // An address that doesn't parse has no host to show.
  }
  const apify = url?.host === APIFY_HOST;
  const tools = (url?.searchParams.get("tools") ?? "").split(",").filter(Boolean);
  return {
    id: row.id,
    name: row.name ?? "",
    host: url?.host ?? "",
    // A category, `call-actor` or any other Actor (one that browses, or sends messages) isn't finding.
    pinned: apify ? tools.length > 0 && tools.every((t) => FINDING_ACTORS.includes(t)) : null,
    // The SDK saves an API-key connector with a `user` scope, where the platform never sends its key.
    keyIgnored: apify
      ? row.auth_type === "token" && !!row.credentials && row.auth_scope !== "platform"
      : null,
  };
}
