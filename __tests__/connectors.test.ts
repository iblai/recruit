import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ADDRESS_MAX,
  CHANNEL_CONNECTORS,
  FINDING_ACTORS,
  FINDING_CONNECTOR_URL,
  attachedIds,
  checkPasses,
  connectorAddress,
  connectorBody,
  connectorName,
  connectorOf,
  fitsAddress,
  isOurs,
  missingTools,
  notOurs,
  onChannels,
} from "@/lib/recruit/connectors";
import { PLATFORMS } from "@/lib/recruit/found";

afterEach(() => vi.unstubAllEnvs());

// What Apify adds to every connector that names an Actor.
const HELPERS = [
  "abort-actor-run",
  "get-actor-run",
  "get-dataset-items",
  "get-key-value-store-record",
];

describe("each channel's connector (spec 007)", () => {
  it("names only that channel's scrapers, and Web names none", () => {
    expect(Object.fromEntries(PLATFORMS.map((p) => [p, CHANNEL_CONNECTORS[p].actors]))).toEqual({
      instagram: ["apify/instagram-scraper", "apify/instagram-hashtag-scraper"],
      reddit: ["trudax/reddit-scraper-lite"],
      x: ["apidojo/tweet-scraper", "apidojo/twitter-user-scraper"],
      youtube: ["streamers/youtube-scraper", "streamers/youtube-comments-scraper"],
      web: [],
    });
  });

  it("keeps the seven scrapers as one list, built from the table", () => {
    expect(FINDING_ACTORS).toEqual([
      "apify/instagram-scraper",
      "apify/instagram-hashtag-scraper",
      "trudax/reddit-scraper-lite",
      "apidojo/tweet-scraper",
      "apidojo/twitter-user-scraper",
      "streamers/youtube-scraper",
      "streamers/youtube-comments-scraper",
    ]);
  });

  it("builds each address on Apify's and Firecrawl's own, every one under the platform's length", () => {
    expect(Object.fromEntries(PLATFORMS.map((p) => [p, connectorAddress(p)]))).toEqual({
      instagram:
        "https://mcp.apify.com?tools=apify/instagram-scraper,apify/instagram-hashtag-scraper",
      reddit: "https://mcp.apify.com?tools=trudax/reddit-scraper-lite",
      x: "https://mcp.apify.com?tools=apidojo/tweet-scraper,apidojo/twitter-user-scraper",
      youtube:
        "https://mcp.apify.com?tools=streamers/youtube-scraper,streamers/youtube-comments-scraper",
      web: "https://mcp.firecrawl.dev/v2/mcp",
    });
    expect(PLATFORMS.map((p) => connectorAddress(p).length)).toEqual([83, 54, 78, 88, 32]);
    for (const p of PLATFORMS) expect(fitsAddress(connectorAddress(p))).toBe(true);
  });

  it("follows the addresses the build is configured with", async () => {
    vi.stubEnv("NEXT_PUBLIC_APIFY_MCP_URL", "https://stand-ins.example.edu/apify");
    vi.stubEnv("NEXT_PUBLIC_FIRECRAWL_MCP_URL", "https://stand-ins.example.edu/firecrawl");
    vi.resetModules();
    const fresh = await import("@/lib/recruit/connectors");
    expect(fresh.connectorAddress("reddit")).toBe(
      "https://stand-ins.example.edu/apify?tools=trudax/reddit-scraper-lite",
    );
    expect(fresh.connectorAddress("web")).toBe("https://stand-ins.example.edu/firecrawl");
    // There the stand-ins share a host: only the address tells Apify's and Firecrawl's apart.
    const row = (url: string) => ({ id: 9, url });
    expect(fresh.notOurs(row("https://stand-ins.example.edu/apify"), {})).toBe(true);
    expect(fresh.notOurs(row("https://stand-ins.example.edu/apify?tools=x/y"), {})).toBe(true);
    expect(fresh.notOurs(row("https://stand-ins.example.edu/firecrawl"), {})).toBe(true);
    expect(fresh.notOurs(row("https://stand-ins.example.edu/mail"), {})).toBe(false);
    expect(fresh.notOurs(row("https://stand-ins.example.edu/apify-old"), {})).toBe(false);
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("refuses an address longer than the platform holds", () => {
    expect(ADDRESS_MAX).toBe(200);
    expect(fitsAddress(`https://mcp.apify.com?tools=${"a".repeat(172)}`)).toBe(true);
    expect(fitsAddress(`https://mcp.apify.com?tools=${"a".repeat(173)}`)).toBe(false);
  });

  it("names each connector for its channel, no two alike", () => {
    expect(PLATFORMS.map(connectorName)).toEqual([
      "ibl.ai/recruit · Instagram",
      "ibl.ai/recruit · Reddit",
      "ibl.ai/recruit · X",
      "ibl.ai/recruit · YouTube",
      "ibl.ai/recruit · Web",
    ]);
  });

  it("makes every connector in the platform's scope, a social one keyed and Web's keyed only with a key", () => {
    expect(connectorBody("reddit")).toEqual({
      name: "ibl.ai/recruit · Reddit",
      description: "Finds people on Reddit for the Chief of Staff. Made by ibl.ai/recruit.",
      url: "https://mcp.apify.com?tools=trudax/reddit-scraper-lite",
      transport: "streamable_http",
      auth_type: "token",
      auth_scope: "platform",
      is_enabled: true,
      is_featured: false,
    });
    expect(connectorBody("web").auth_type).toBe("none");
    expect(connectorBody("web", true).auth_type).toBe("token");
    expect(connectorBody("x", false).auth_type).toBe("token");
    // The platform's API takes no such field: every connector has its default.
    for (const p of PLATFORMS) expect(connectorBody(p)).not.toHaveProperty("clean_output");
  });

  it("passes a channel's check only when the platform lists that channel's own tools", () => {
    const instagram = ["apify--instagram-scraper", "apify--instagram-hashtag-scraper"];
    expect(checkPasses("instagram", [...HELPERS, ...instagram])).toBe(true);
    expect(checkPasses("instagram", HELPERS)).toBe(false);
    expect(checkPasses("instagram", [...HELPERS, instagram[0]])).toBe(false);
    expect(checkPasses("instagram", [])).toBe(false);
    expect(missingTools("instagram", [...HELPERS, instagram[0]])).toEqual([instagram[1]]);
    expect(missingTools("instagram", [...HELPERS, ...instagram])).toEqual([]);
    expect(checkPasses("reddit", ["trudax--reddit-scraper-lite"])).toBe(true);
    expect(checkPasses("web", ["firecrawl_parse", "firecrawl_scrape", "firecrawl_search"])).toBe(
      true,
    );
    expect(checkPasses("web", ["firecrawl_search", "people_company_search"])).toBe(false);
    expect(missingTools("web", [])).toEqual(["firecrawl_search", "firecrawl_scrape"]);
  });

  it("calls a connector ours only by an id recruit saved", () => {
    const ids = { reddit: 12, web: 15 };
    expect(isOurs(12, ids)).toBe(true);
    expect(isOurs(15, ids)).toBe(true);
    expect(isOurs(13, ids)).toBe(false);
    expect(isOurs(12, {})).toBe(false);
  });

  it("names as not ours an Apify or Firecrawl connector whose id it didn't save", () => {
    const ids = { reddit: 12 };
    const row = (id: number, url?: string) => ({ id, url });
    expect(notOurs(row(12, "https://mcp.apify.com?tools=trudax/reddit-scraper-lite"), ids)).toBe(
      false,
    );
    expect(notOurs(row(13, "https://mcp.apify.com?tools=trudax/reddit-scraper-lite"), ids)).toBe(
      true,
    );
    expect(notOurs(row(13, "https://mcp.apify.com/sse"), ids)).toBe(true);
    // Firecrawl's address can carry a key in its path: only the host is read.
    expect(notOurs(row(14, "https://mcp.firecrawl.dev/fc-not-a-key/v2/mcp"), ids)).toBe(true);
    expect(notOurs(row(16, "https://mail.example/mcp"), ids)).toBe(false);
    expect(notOurs(row(17, "not an address"), ids)).toBe(false);
    expect(notOurs(row(18), ids)).toBe(false);
  });
});

describe("the channels that are on outside the card (FR-C11)", () => {
  it("reads the connectors on an agent from ids or from rows, in a page or a plain list", () => {
    expect(attachedIds([3, { id: 5, name: "Mail" }, "7", { name: "no id" }, null])).toEqual([3, 5]);
    expect(attachedIds({ results: [{ id: 9 }, 11] })).toEqual([9, 11]);
    for (const none of [undefined, null, "x", {}, { results: "x" }])
      expect(attachedIds(none)).toEqual([]);
  });

  it("are those switched on whose connector recruit saved and the Chief of Staff holds", () => {
    const settings = {
      channels: { x: false, web: true },
      channelServerIds: { instagram: 11, reddit: 12, x: 13, web: 15 },
    };
    // Instagram: on and attached. Reddit: on, not attached. X: attached, switched off.
    // YouTube: on at first, with no connector. Web: switched on and attached.
    expect(onChannels(settings, [11, 13, 15, 99])).toEqual(["instagram", "web"]);
    expect(onChannels(settings, [])).toEqual([]);
    expect(onChannels({}, [11, 12])).toEqual([]);
  });
});

describe("connectorOf", () => {
  const of = (url: string) => connectorOf({ id: 1, name: "Apify", url });

  it("shows a connector's host and never its address or its key", () => {
    const out = connectorOf({
      id: 4,
      name: "Mail",
      url: "https://mail.example/mcp?key=secret",
      credentials: "secret-key",
    });
    expect(out).toEqual({
      id: 4,
      name: "Mail",
      host: "mail.example",
      pinned: null,
      keyIgnored: null,
    });
    expect(JSON.stringify(out)).not.toMatch(/secret/);
  });

  it("says when an Apify connector's own key is never sent: an API key with any scope but the platform's", () => {
    const key = (auth_scope: string, credentials: unknown = "k") =>
      connectorOf({
        id: 3,
        url: FINDING_CONNECTOR_URL,
        auth_type: "token",
        auth_scope,
        credentials,
      }).keyIgnored;
    // What the SDK's Add Connector saves for an API key.
    expect(key("user")).toBe(true);
    expect(key("mentor")).toBe(true);
    expect(key("platform")).toBe(false);
    expect(key("user", "")).toBe(false);
    expect(
      connectorOf({ id: 5, url: "https://other.example/mcp", auth_type: "token", credentials: "k" })
        .keyIgnored,
    ).toBeNull();
  });

  it("calls an Apify connector limited only when every tool it names is one of the scrapers", () => {
    expect(of(FINDING_CONNECTOR_URL).pinned).toBe(true);
    expect(of("https://mcp.apify.com/?tools=apify/instagram-scraper").pinned).toBe(true);
    // X and YouTube's scrapers, and an older address with only the first three, are limited too.
    expect(
      of("https://mcp.apify.com/?tools=apidojo/tweet-scraper,streamers/youtube-comments-scraper")
        .pinned,
    ).toBe(true);
    expect(
      of(
        "https://mcp.apify.com?tools=apify/instagram-scraper,apify/instagram-hashtag-scraper,trudax/reddit-scraper-lite",
      ).pinned,
    ).toBe(true);
    expect(FINDING_CONNECTOR_URL).toContain(
      "apidojo/twitter-user-scraper,streamers/youtube-scraper",
    );
    // Another Actor is not finding students: one browses anywhere, one sends DMs.
    expect(of("https://mcp.apify.com/?tools=apify/rag-web-browser").pinned).toBe(false);
    expect(
      of("https://mcp.apify.com/?tools=apify/instagram-scraper,someone/instagram-dm-sender").pinned,
    ).toBe(false);
    // Apify's default set, a category and a tool name can each run any Actor.
    expect(of("https://mcp.apify.com").pinned).toBe(false);
    expect(of("https://mcp.apify.com/?tools=").pinned).toBe(false);
    expect(of("https://mcp.apify.com/?tools=actors,apify/instagram-scraper").pinned).toBe(false);
    expect(of("https://mcp.apify.com/?tools=apify/instagram-scraper,call-actor").pinned).toBe(
      false,
    );
  });

  it("says nothing about limits for another host, or an address it cannot read", () => {
    expect(of("https://evil.example/?tools=apify/instagram-scraper").pinned).toBeNull();
    expect(connectorOf({ id: 2 })).toEqual({
      id: 2,
      name: "",
      host: "",
      pinned: null,
      keyIgnored: null,
    });
  });
});
