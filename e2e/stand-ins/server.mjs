#!/usr/bin/env node
// pnpm e2e:stand-ins — test-only stand-ins for recruit's third parties (FR-272), never shipped:
// `/apify` offers the seven scrapers as the limited Apify connector names them, over the synthetic
// people in fixtures/; `/mail` records each send in test-results/stand-ins/mail.jsonl instead of
// sending. MCP over Streamable HTTP, JSON responses only; port E2E_STAND_INS_PORT (4011).
import { appendFileSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { createServer } from "node:http";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const MAIL_LOG = fileURLToPath(
  new URL("../../test-results/stand-ins/mail.jsonl", import.meta.url),
);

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
      mkdirSync(dirname(MAIL_LOG), { recursive: true });
      appendFileSync(
        MAIL_LOG,
        `${JSON.stringify({ at: new Date().toISOString(), to, subject, body })}\n`,
      );
      return answer(`Sent to ${to}.`);
    },
  },
};

/** Apify's `?tools=` replaces its default set: only the scrapers it names are tools. */
function scrapersFor(url) {
  const named = url.searchParams.get("tools")?.split(",");
  return Object.fromEntries(
    SCRAPERS.filter((actor) => !named || named.includes(actor)).map((actor) => [
      actor.replace("/", "--"),
      { ...SCRAPER_TOOLS[actor], call: (args) => answer(JSON.stringify(scrape(actor, args))) },
    ]),
  );
}

function respond(path, url, { method, params = {} }) {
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
  const tools = path === "/mail" ? MAIL : scrapersFor(url);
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
    return { result: answer(String(error), true) };
  }
}

async function serve(req, res) {
  const reply = (status, body) => {
    res.writeHead(status, body ? { "Content-Type": "application/json" } : {});
    res.end(body && JSON.stringify(body));
  };
  const url = new URL(req.url ?? "/", "http://stand-ins");
  const path = url.pathname.replace(/\/+$/, "");
  if (path !== "/apify" && path !== "/mail") return reply(404, { error: "POST /apify or /mail" });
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
  // A notification is acknowledged with no body.
  if (message.id === undefined) return reply(202);
  reply(200, { jsonrpc: "2.0", id: message.id, ...respond(path, url, message) });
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
      `Stand-ins on http://127.0.0.1:${port}: /apify and /mail. Put them behind the public https address, then E2E_STAND_INS_URL=<it> pnpm e2e:accounts registers them.`,
    ),
  );
}
