#!/usr/bin/env node
// pnpm e2e:stand-ins — test-only stand-ins for recruit's third parties (FR-272), never shipped:
// `/apify` offers the scrapers its address names, as Apify's connector does, over the synthetic
// people in fixtures/; `/firecrawl` a web search and a page reader over fixtures/firecrawl.json;
// `/mail` records each send instead of sending. Each writes what it was asked to
// test-results/stand-ins/<name>.jsonl. MCP over Streamable HTTP, JSON responses only; port
// E2E_STAND_INS_PORT (4011).
import { appendFileSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { createServer } from "node:http";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const logFile = (name) =>
  fileURLToPath(new URL(`../../test-results/stand-ins/${name}.jsonl`, import.meta.url));
export const MAIL_LOG = logFile("mail");
export const APIFY_LOG = logFile("apify");
export const FIRECRAWL_LOG = logFile("firecrawl");

function record(file, row) {
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ...row })}\n`);
}

/** The keys the stand-ins know, made up for the journeys: none is anyone's real key. */
const KNOWN = JSON.parse(
  readFileSync(new URL("fixtures/known-keys.json", import.meta.url), "utf8"),
);
export const APIFY_KEYS = KNOWN.apify;
export const FIRECRAWL_KEY = KNOWN.firecrawl;

const text = (description) => ({ type: "string", description });
const texts = (description) => ({ type: "array", items: { type: "string" }, description });
const links = (description) => ({
  type: "array",
  items: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
  description,
});
const count = (description) => ({ type: "integer", minimum: 1, description });
const input = (properties) => ({ type: "object", properties });

/** recruit's `FINDING_ACTORS`; `profile` finds the handles a call that reads profiles names. */
const SCRAPER_TOOLS = {
  "apify/instagram-scraper": {
    description: "Instagram Scraper: profiles, posts, hashtags and places from Instagram.",
    inputSchema: input({
      directUrls: texts("Instagram profile, post, hashtag or place URLs"),
      resultsType: { type: "string", enum: ["posts", "details", "comments"] },
      resultsLimit: count("Results per URL"),
      search: text("A user, hashtag or place to search for"),
      searchType: { type: "string", enum: ["user", "hashtag", "place"] },
    }),
    profile: /^https:\/\/(?:www\.)?instagram\.com\/([a-z0-9._]{1,30})\/?(?:[?#].*)?$/i,
  },
  "apify/instagram-hashtag-scraper": {
    description: "Instagram Hashtag Scraper: public posts under hashtags.",
    inputSchema: input({
      hashtags: texts("Hashtags, without #"),
      resultsLimit: count("Posts per hashtag"),
    }),
  },
  "trudax/reddit-scraper-lite": {
    description: "Reddit Scraper Lite: posts, comments and users from Reddit.",
    inputSchema: input({
      startUrls: links("Reddit community, post or user URLs"),
      searches: texts("Search terms"),
      maxItems: count("Items at most"),
    }),
    profile: /^https:\/\/(?:www\.|old\.)?reddit\.com\/(?:user|u)\/([a-z0-9_-]{3,20})/i,
  },
  "apidojo/tweet-scraper": {
    description: "Tweet Scraper V2: tweets from X by search terms, handles or URLs.",
    inputSchema: input({
      searchTerms: texts("Search terms"),
      twitterHandles: texts("Handles whose tweets to read"),
      startUrls: texts("X URLs"),
      maxItems: count("Tweets at most"),
      sort: { type: "string", enum: ["Latest", "Top"] },
    }),
  },
  "apidojo/twitter-user-scraper": {
    description: "Twitter User Scraper: profiles from X by handle.",
    inputSchema: input({
      twitterHandles: texts("Handles, without @"),
      startUrls: texts("Profile URLs"),
      maxItems: count("Profiles at most"),
    }),
    profile: /^(?:https:\/\/(?:x|twitter)\.com\/)?@?([a-z0-9_]{1,15})\/?$/i,
  },
  "streamers/youtube-scraper": {
    description: "YouTube Scraper: videos and channels from YouTube searches and URLs.",
    inputSchema: input({
      searchQueries: texts("Search terms"),
      startUrls: links("Video or channel URLs"),
      maxResults: count("Videos at most"),
    }),
    profile: /^https:\/\/(?:www\.)?youtube\.com\/@([^/?#]{3,30})/i,
  },
  "streamers/youtube-comments-scraper": {
    description: "YouTube Comments Scraper: the comments under YouTube videos.",
    inputSchema: input({ startUrls: links("Video URLs"), maxComments: count("Comments at most") }),
  },
};

export const SCRAPERS = Object.keys(SCRAPER_TOOLS);

const answer = (said, isError = false) => ({
  content: [{ type: "text", text: said }],
  ...(isError && { isError }),
});

const strings = (value) =>
  typeof value === "string"
    ? [value]
    : value && typeof value === "object"
      ? Object.values(value).flatMap(strings)
      : [];

/** The profiles a call names (none found: nothing), else the fixture's search results. */
function scrape(actor, args) {
  const file = new URL(`fixtures/${actor.replace("/", "--")}.json`, import.meta.url);
  const { items = [], profiles = {} } = JSON.parse(readFileSync(file, "utf8"));
  const pattern = SCRAPER_TOOLS[actor].profile;
  const named = new Set(
    pattern ? strings(args).flatMap((s) => pattern.exec(s)?.[1]?.toLowerCase() ?? []) : [],
  );
  return named.size ? [...named].flatMap((handle) => profiles[handle] ?? []) : items;
}

/** A domain whose mailboxes refuse mail: the sending agent's "no" (out-27, out-32). */
export const REFUSED = /@refused\.example\.edu$/i;

const MAIL = {
  send_email: {
    description: "Send one plain-text email.",
    inputSchema: {
      ...input({
        to: text("The recipient's address"),
        subject: text("The subject"),
        body: text("The plain-text body"),
      }),
      required: ["to", "subject", "body"],
    },
    call: ({ to, subject, body }) => {
      if (![to, subject, body].every((v) => typeof v === "string" && v.trim()))
        return answer("to, subject and body are required.", true);
      if (REFUSED.test(to)) return answer(`550 ${to}: this mailbox does not accept mail.`, true);
      record(MAIL_LOG, { to, subject, body });
      return answer(`Sent to ${to}.`);
    },
  },
};

/** What Apify adds to every connector whose address names an Actor. */
const HELPERS = Object.fromEntries(
  ["get-actor-run", "get-dataset-items", "get-key-value-store-record", "abort-actor-run"].map(
    (name) => [
      name,
      {
        description: `Apify's ${name}.`,
        inputSchema: input({}),
        call: () => answer("Nothing to return: the stand-in answers each scraper's call at once."),
      },
    ],
  ),
);
const INSTAGRAM = ["apify/instagram-scraper", "apify/instagram-hashtag-scraper"];

/**
 * Apify's `?tools=` replaces its default set: only the scrapers it names are tools, with its
 * helpers. Under the third known key Instagram's aren't listed (chan-16).
 */
function scrapersFor(url, key) {
  const named = url.searchParams.get("tools")?.split(",");
  const offered = SCRAPERS.filter(
    (actor) => (!named || named.includes(actor)) && !(key === "third" && INSTAGRAM.includes(actor)),
  );
  return {
    ...Object.fromEntries(
      offered.map((actor) => [
        actor.replace("/", "--"),
        { ...SCRAPER_TOOLS[actor], call: (args) => answer(JSON.stringify(scrape(actor, args))) },
      ]),
    ),
    ...(named && HELPERS),
  };
}

/** The Web's synthetic pages, read at each call so an edit needs no restart. */
const web = () =>
  JSON.parse(readFileSync(new URL("fixtures/firecrawl.json", import.meta.url), "utf8"));

/** A refusal the connector answers with its own HTTP status, as Firecrawl does past its daily limit. */
class Refused extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const OVERFLOW = /^https:\/\/pages\.example\.org\/overflow\/(\d+)$/;

/** Firecrawl's connector: a search, a page reader and a file reader; with its known key, a look-up too. */
function firecrawlFor(key) {
  const tools = {
    firecrawl_search: {
      description: "Search the web and return result pages: their address, title and description.",
      inputSchema: {
        ...input({ query: text("What to search for"), limit: count("Results at most") }),
        required: ["query"],
      },
      call: ({ query, limit }) => {
        const asked = String(query ?? "");
        record(FIRECRAWL_LOG, { key, kind: "search", query: asked, limit: limit ?? null });
        const { limit: spent, overflow, results } = web();
        const has = (words) => asked.toLowerCase().includes(words.toLowerCase());
        if (has(spent))
          throw new Refused(
            429,
            "Rate limit exceeded: the daily limit for requests without an API key is reached.",
          );
        const found = has(overflow)
          ? Array.from({ length: 60 }, (_, i) => ({
              url: `https://pages.example.org/overflow/${i + 1}`,
              title: `Bookkeeping forum, page ${i + 1}`,
              description: "A thread about bookkeeping courses.",
            }))
          : results.filter((r) => has(r.about)).map(({ about: _about, ...shown }) => shown);
        return answer(JSON.stringify({ web: found.slice(0, Number(limit) > 0 ? limit : 5) }));
      },
    },
    firecrawl_scrape: {
      description: "Read one public web page and return its content as markdown.",
      inputSchema: { ...input({ url: text("The page's address") }), required: ["url"] },
      call: ({ url }) => {
        const address = String(url ?? "");
        record(FIRECRAWL_LOG, { key, kind: "page", url: address });
        const page = OVERFLOW.test(address)
          ? "# Bookkeeping forum\n\nA list of course providers. Nobody here writes about themselves."
          : web().pages[address];
        return page ? answer(page) : answer(`404: no page at ${address}.`, true);
      },
    },
    firecrawl_parse: {
      description: "Read one file (a PDF or a document) at an address and return its text.",
      inputSchema: { ...input({ url: text("The file's address") }), required: ["url"] },
      call: ({ url }) => {
        record(FIRECRAWL_LOG, { key, kind: "file", url: String(url ?? "") });
        return answer("No file at that address.", true);
      },
    },
  };
  if (key !== "known") return tools;
  return {
    ...tools,
    // What a key adds, among much else: the journeys show it is never called (web-05).
    people_company_search: {
      description: "Look people or companies up by name, role, employer or other filters.",
      inputSchema: { ...input({ query: text("Who or what to look up") }), required: ["query"] },
      call: ({ query }) => {
        record(FIRECRAWL_LOG, { key, kind: "lookup", query: String(query ?? "") });
        return answer("[]");
      },
    },
  };
}

/** Who a request says it is: `none` with no bearer, a known key's label, or null for any other key. */
function keyOf(path, authorization) {
  const sent = /^Bearer\s+(\S+)$/i.exec(authorization ?? "")?.[1];
  if (!sent || path === "/mail") return "none";
  if (path === "/apify")
    return Object.entries(APIFY_KEYS).find(([, known]) => known === sent)?.[0] ?? null;
  return sent === FIRECRAWL_KEY ? "known" : null;
}

function respond(path, url, key, { method, params = {} }) {
  if (method === "initialize")
    return {
      result: {
        // Tools only: every protocol version the client asks for serves them alike.
        protocolVersion:
          typeof params.protocolVersion === "string" ? params.protocolVersion : "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "recruit-e2e-stand-ins", version: "1.0.0" },
      },
    };
  if (method === "ping") return { result: {} };
  const tools =
    path === "/mail" ? MAIL : path === "/firecrawl" ? firecrawlFor(key) : scrapersFor(url, key);
  // Which key each call carried, by its label and never the key (chan-11).
  if (path === "/apify")
    record(APIFY_LOG, { key, method, ...(params.name && { tool: params.name }) });
  if (method === "tools/list")
    return {
      result: {
        tools: Object.entries(tools).map(([name, { description, inputSchema }]) => ({
          name,
          description,
          inputSchema,
        })),
      },
    };
  if (method !== "tools/call")
    return { error: { code: -32601, message: `Method not found: ${method}` } };
  const tool = tools[params.name];
  if (!tool) return { error: { code: -32602, message: `Unknown tool: ${params.name}` } };
  try {
    return { result: tool.call(params.arguments ?? {}) };
  } catch (error) {
    if (error instanceof Refused)
      return { status: error.status, error: { code: -32000, message: error.message } };
    return { result: answer(String(error), true) };
  }
}

export async function serve(req, res) {
  const reply = (status, body) => {
    res.writeHead(status, body ? { "Content-Type": "application/json" } : {});
    res.end(body && JSON.stringify(body));
  };
  const url = new URL(req.url ?? "/", "http://stand-ins");
  const path = url.pathname.replace(/\/+$/, "");
  if (!["/apify", "/firecrawl", "/mail"].includes(path))
    return reply(404, { error: "POST /apify, /firecrawl or /mail" });
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return reply(405);
  }
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) return reply(413, { error: "Too large" });
  }
  let message;
  try {
    message = JSON.parse(raw);
  } catch {
    return reply(400, {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "Parse error" },
    });
  }
  if (typeof message?.method !== "string")
    return reply(400, {
      jsonrpc: "2.0",
      id: message?.id ?? null,
      error: { code: -32600, message: "Invalid request" },
    });
  console.log(`${path} ${message.method}${message.params?.name ? ` ${message.params.name}` : ""}`);
  // A key the stand-in doesn't know is refused, as a wrong key is (chan-03).
  const key = keyOf(path, req.headers.authorization);
  if (key === null)
    return reply(401, {
      jsonrpc: "2.0",
      id: message.id ?? null,
      error: { code: -32001, message: "Unauthorized: this key is not one the stand-in knows." },
    });
  // A notification is acknowledged with no body.
  if (message.id === undefined) return reply(202);
  const { status = 200, ...answered } = respond(path, url, key, message);
  reply(status, { jsonrpc: "2.0", id: message.id, ...answered });
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.E2E_STAND_INS_PORT || 4011);
  // A request that breaks a handler is logged and refused; the server stays up for the run.
  const guarded = (req, res) =>
    serve(req, res).catch((error) => {
      console.error(error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  createServer(guarded).listen(port, "127.0.0.1", () =>
    console.log(
      `Stand-ins on http://127.0.0.1:${port}: /apify, /firecrawl and /mail. Put them behind the public https address, then E2E_STAND_INS_URL=<it> pnpm e2e:accounts registers them.`,
    ),
  );
}
