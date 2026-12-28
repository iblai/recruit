import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addFirecrawlKey,
  channelsStatus,
  connectApify,
  disconnectApify,
  removeFirecrawlKey,
  replaceFirecrawlKey,
  switchChannel,
  type Press,
} from "@/lib/finder/channel-connectors";
import { connectorAddress, connectorBody, connectorName } from "@/lib/finder/connectors";
import type { FoundPlatform } from "@/lib/finder/found";
import type { FinderSettings } from "@/lib/finder/org-settings";

type Row = Record<string, unknown>;

const AS = "/api/ai-mentor/orgs/acme/users/ada";
const META = "/api/core/orgs/acme/metadata/";
const CHIEF = `${AS}/mentors/chief-1/settings/`;
const SOCIAL: FoundPlatform[] = ["instagram", "reddit", "x", "youtube"];
// What Apify adds to every connector, whatever its address names.
const HELPERS = [
  "get-actor-run",
  "get-dataset-items",
  "get-key-value-store-record",
  "abort-actor-run",
];
const KEY = "apify-key-one";
const SECOND = "apify-key-two";
// Lists the helpers and none of Instagram's scrapers, as the stand-in's third does.
const THIRD = "apify-key-three";
const WRONG = "apify-key-wrong";
const FIRE = "firecrawl-key-one";

/** The platform as the card's calls see it, with every call kept in order. */
function world(
  init: {
    settings?: FinderSettings;
    servers?: Row[];
    connections?: Row[];
    attached?: number[];
  } = {},
) {
  const w = {
    settings: structuredClone(init.settings ?? {}) as Row,
    servers: new Map<number, Row>((init.servers ?? []).map((s) => [s.id as number, { ...s }])),
    connections: (init.connections ?? []).map((c) => ({ ...c })),
    attached: [...(init.attached ?? [])],
    slugs: [] as string[],
    calls: [] as { method: string; path: string; body?: Row }[],
    refuse: [] as [RegExp, number, string][],
    /** An answer the check gives for one connector, whatever it holds. */
    verify: {} as Record<number, Row>,
    /** The Chief of Staff's settings answer a write and keep nothing of it. */
    sticky: false,
    nextId: 100,
  };
  const merge = (into: Row, from: Row) => {
    for (const [k, v] of Object.entries(from))
      if (v && typeof v === "object" && !Array.isArray(v))
        merge((into[k] = into[k] && typeof into[k] === "object" ? into[k] : {}) as Row, v as Row);
      else into[k] = v;
  };
  const keyOf = (id: unknown) =>
    w.connections.find((c) => c.server === id && c.scope === "platform" && c.is_active !== false);
  const listed = (server: Row): Row => {
    const forced = w.verify[server.id as number];
    if (forced) return forced;
    const url = new URL(server.url as string);
    const held = keyOf(server.id)?.credentials;
    if (server.auth_type === "token" && !held)
      return { tools: [], tools_error: "The connector holds no credentials." };
    if (url.host === "mcp.firecrawl.dev")
      return {
        tools: [
          "firecrawl_search",
          "firecrawl_scrape",
          "firecrawl_parse",
          ...(server.auth_type === "token" ? ["firecrawl_people_lookup"] : []),
        ],
      };
    if (held === WRONG) return { tools: [], tools_error: "401 Unauthorized" };
    const named = (url.searchParams.get("tools") ?? "")
      .split(",")
      .filter(Boolean)
      .map((tool) => tool.replace("/", "--"));
    const mine = held === THIRD && named[0].includes("instagram") ? [] : named;
    // Apify's own are rows with a name; Firecrawl's above are bare names.
    return { tools: [...mine, ...HELPERS].map((name) => ({ name })) };
  };
  const fetch = (async (path: string, init: { method?: string; body?: unknown } = {}) => {
    const method = init.method ?? "GET";
    const body = init.body as Row | undefined;
    w.calls.push({ method, path, ...(body && { body: structuredClone(body) }) });
    for (const [re, status, detail] of w.refuse)
      if (re.test(`${method} ${path}`)) throw { status, detail };
    if (path === META) {
      if (method === "PUT")
        merge(w.settings, (body as { metadata: { apps: { finder: Row } } }).metadata.apps.finder);
      return { metadata: { apps: { finder: w.settings } } };
    }
    if (path === CHIEF) {
      if (method === "GET")
        return {
          mcp_servers: w.attached.map((id) => w.servers.get(id) ?? { id }),
          // As the platform answers them: a write names slugs, a read lists the tools.
          mentor_tools: w.slugs.map((slug) => ({ slug })),
        };
      if (!w.sticky) {
        w.attached = [...(body!.mcp_servers as number[])];
        if (body!.tool_slugs) w.slugs = [...(body!.tool_slugs as string[])];
      }
      return {};
    }
    const rest = path.slice(AS.length);
    if (rest === "/mcp-servers/" && method === "POST") {
      const made = { id: w.nextId++, ...body };
      w.servers.set(made.id, made);
      return made;
    }
    const check = /^\/mcp-servers\/(\d+)\/verify\/$/.exec(rest);
    const one = /^\/mcp-servers\/(\d+)\/$/.exec(rest);
    const server = w.servers.get(Number((check ?? one)?.[1]));
    if (check || one) {
      if (!server) throw { status: 404, detail: "Not found." };
      if (check) return listed(server);
      if (method === "PATCH") Object.assign(server, body);
      if (method === "DELETE") w.servers.delete(server.id as number);
      return server;
    }
    if (rest.startsWith("/mcp-server-connections/")) {
      const tail = rest.slice("/mcp-server-connections/".length);
      if (method === "POST") {
        const made = { id: w.nextId++, is_active: true, ...body };
        w.connections.push(made);
        return made;
      }
      if (method === "GET") {
        const asked = new URLSearchParams(tail.replace(/^\?/, ""));
        // A capped list is not a lookup table: the read names one connector and the platform's scope.
        if (!tail.startsWith("?") || !asked.get("server") || asked.get("scope") !== "platform")
          throw new Error(`a read of connections that isn't filtered to one: ${path}`);
        const id = Number(asked.get("server"));
        return { results: w.connections.filter((c) => c.server === id && c.scope === "platform") };
      }
      const id = Number(tail.replace("/", ""));
      const row = w.connections.find((c) => c.id === id);
      if (!row) throw { status: 404, detail: "Not found." };
      if (method === "PATCH") Object.assign(row, body);
      else w.connections = w.connections.filter((c) => c.id !== id);
      return row;
    }
    throw new Error(`the stub has no ${method} ${path}`);
  }) as Press["fetch"];
  const press = (): Press => ({
    fetch,
    platform: "acme",
    username: "ada",
    chief: "chief-1",
    settings: structuredClone(w.settings) as FinderSettings,
  });
  const idOf = (channel: FoundPlatform) =>
    (w.settings.channelServerIds as Record<string, number> | undefined)?.[channel] as number;
  const trail = (from = 0) =>
    w.calls.slice(from).map((c) => `${c.method} ${c.path.replace(AS, "")}`);
  return { w, press, idOf, trail, keyOf };
}

/** A platform where Apify is connected with every switch at its first position. */
async function connected(settings: FinderSettings = {}) {
  const made = world({ settings });
  expect(await connectApify(made.press(), KEY)).toMatchObject({ ok: true });
  return made;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Connect Apify", () => {
  it("makes, remembers, keys, checks and attaches each of the four in order, its id saved before anything else is done with it", async () => {
    const { w, press, idOf, trail, keyOf } = world();
    expect(await connectApify(press(), KEY)).toEqual({ ok: true, on: SOCIAL, failing: [] });
    const id = idOf("instagram");
    expect(trail().slice(0, 8)).toEqual([
      "POST /mcp-servers/",
      `PUT ${META}`,
      `GET /mcp-server-connections/?server=${id}&scope=platform`,
      "POST /mcp-server-connections/",
      `POST /mcp-servers/${id}/verify/`,
      "GET /mentors/chief-1/settings/",
      "PUT /mentors/chief-1/settings/",
      "GET /mentors/chief-1/settings/",
    ]);
    expect(w.calls[0].body).toEqual(connectorBody("instagram"));
    expect(w.calls[1].body).toEqual({
      metadata: { apps: { finder: { channelServerIds: { instagram: id } } } },
    });
    expect(w.calls[3].body).toEqual({
      server: id,
      scope: "platform",
      auth_type: "token",
      credentials: KEY,
      authorization_scheme: "Bearer",
    });
    expect(w.calls[6].body).toEqual({
      mcp_servers: [id],
      tool_slugs: ["mcp"],
      can_use_tools: true,
    });
    // All four, each its own connector in the platform's scope, each on the Chief of Staff.
    expect(SOCIAL.map((c) => w.servers.get(idOf(c))?.name)).toEqual(SOCIAL.map(connectorName));
    expect(w.attached).toEqual(SOCIAL.map(idOf));
    expect(SOCIAL.every((c) => keyOf(idOf(c))?.credentials === KEY)).toBe(true);
    expect(idOf("web")).toBeUndefined();
    // The key is in the platform's connection writes and in no other request.
    const elsewhere = w.calls.filter((c) => !c.path.includes("/mcp-server-connections/"));
    expect(JSON.stringify(elsewhere)).not.toContain(KEY);
    expect(w.calls.filter((c) => c.path.includes(KEY))).toEqual([]);
  });

  it("keeps the tools the Chief of Staff holds, which the platform would replace", async () => {
    const { w, press } = world();
    w.slugs = ["web-search"];
    await connectApify(press(), KEY);
    expect(w.slugs).toEqual(["web-search", "mcp"]);
    const writes = w.calls.filter((c) => c.method === "PUT" && c.path === CHIEF);
    expect(writes.map((c) => "tool_slugs" in c.body!)).toEqual([true, false, false, false]);
  });

  it("deletes the connector it just made when its id can't be saved, and names it when that is refused too", async () => {
    const first = world();
    first.w.refuse.push([/^PUT .*metadata/, 403, "Not allowed."]);
    expect(await connectApify(first.press(), KEY)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Not allowed." },
    });
    expect(first.trail()).toEqual([
      "POST /mcp-servers/",
      `PUT ${META}`,
      "DELETE /mcp-servers/100/",
    ]);
    expect(first.w.servers.size).toBe(0);

    const second = world();
    second.w.refuse.push([/^PUT .*metadata/, 403, "Not allowed."], [/^DELETE/, 500, "Try later."]);
    expect(await connectApify(second.press(), KEY)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Not allowed." },
      stray: connectorName("instagram"),
    });
  });

  it("checks every one of the four whatever its switch, and attaches only those that are on and passed", async () => {
    const { w, idOf, trail } = await connected({ channels: { reddit: false } });
    expect(w.attached).toEqual(["instagram", "x", "youtube"].map((c) => idOf(c as FoundPlatform)));
    expect(trail()).toContain(`POST /mcp-servers/${idOf("reddit")}/verify/`);
    // A read of a connection always names its connector and the platform's scope.
    const reads = trail().filter((c) => c.startsWith("GET /mcp-server-connections/"));
    expect(reads).toEqual(
      SOCIAL.map((c) => `GET /mcp-server-connections/?server=${idOf(c)}&scope=platform`),
    );
  });

  it("takes the key off again when every check fails on a first connect, with nothing attached", async () => {
    const { w, press, idOf } = world();
    expect(await connectApify(press(), WRONG)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "401 Unauthorized" },
    });
    expect(w.connections).toEqual([]);
    expect(w.attached).toEqual([]);
    // The connectors and their ids stay for the next press.
    expect(SOCIAL.every((c) => w.servers.has(idOf(c)))).toBe(true);
  });

  it("leaves a channel that fails alone keyed and off the Chief of Staff, with its reason", async () => {
    const { w, press, idOf, keyOf } = world();
    expect(await connectApify(press(), THIRD)).toEqual({
      ok: true,
      on: ["reddit", "x", "youtube"],
      failing: [
        {
          channel: "instagram",
          why: {
            kind: "missingTools",
            tools: ["apify--instagram-scraper", "apify--instagram-hashtag-scraper"],
          },
        },
      ],
    });
    expect(keyOf(idOf("instagram"))?.credentials).toBe(THIRD);
    expect(w.attached).not.toContain(idOf("instagram"));
  });

  it("gives every reason a failing check has: the platform's error, its failure, no tools at all", async () => {
    const { w, press, idOf } = await connected();
    w.verify[idOf("instagram")] = { tools: [], tools_failure: { reason: "The server timed out." } };
    w.verify[idOf("reddit")] = { tools: [] };
    w.verify[idOf("x")] = { tools: null, tools_error: "Bad gateway." };
    expect(await connectApify(press(), SECOND)).toMatchObject({
      on: ["youtube"],
      failing: [
        { channel: "instagram", why: { kind: "platform", detail: "The server timed out." } },
        { channel: "reddit", why: { kind: "noTools" } },
        { channel: "x", why: { kind: "platform", detail: "Bad gateway." } },
      ],
    });
  });

  it("as Replace key: reuses a connector that answers, makes a deleted one again, mends an address, and keeps a key that fails", async () => {
    const { w, press, idOf, keyOf, trail } = await connected();
    const before = SOCIAL.map(idOf);
    w.servers.delete(before[1]);
    w.attached = w.attached.filter((id) => id !== before[1]);
    w.servers.get(before[2])!.url = "https://mcp.apify.com?tools=someone/else";
    const from = w.calls.length;
    expect(await connectApify(press(), SECOND)).toEqual({ ok: true, on: SOCIAL, failing: [] });
    expect(trail(from).filter((c) => c === "POST /mcp-servers/")).toHaveLength(1);
    expect(idOf("reddit")).not.toBe(before[1]);
    expect(trail(from)).toContain(`PATCH /mcp-servers/${before[2]}/`);
    expect(w.servers.get(before[2])!.url).toBe(connectorAddress("x"));
    expect(SOCIAL.map((c) => keyOf(idOf(c))?.credentials)).toEqual(SOCIAL.map(() => SECOND));
    // A key it already held is written over, with the connection made active.
    expect(
      w.calls.find((c) => c.method === "PATCH" && c.path.includes("connections"))?.body,
    ).toEqual({
      credentials: SECOND,
      authorization_scheme: "Bearer",
      is_active: true,
    });

    // The admin asked for this key: it stays, the rows fail, and what was on stays on.
    const on = [...w.attached];
    expect(await connectApify(press(), WRONG)).toMatchObject({
      ok: true,
      on: [],
      failing: { length: 4 },
    });
    expect(SOCIAL.map((c) => keyOf(idOf(c))?.credentials)).toEqual(SOCIAL.map(() => WRONG));
    expect(w.attached).toEqual(on);
  });

  it("stops at the call the platform refuses, and what the earlier channels did stands", async () => {
    const { w, press, idOf } = world();
    const base = press();
    let keyed = 0;
    const fetch = ((path: string, init?: { method?: string; body?: unknown }) => {
      // The second channel's key write is the one refused.
      if (init?.method === "POST" && path.endsWith("/mcp-server-connections/") && ++keyed === 2)
        return Promise.reject({ status: 500, detail: "No more." });
      return base.fetch(path, init as never);
    }) as Press["fetch"];
    expect(await connectApify({ ...base, fetch }, KEY)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "No more." },
    });
    expect(w.attached).toEqual([idOf("instagram")]);
    expect(idOf("x")).toBeUndefined();
  });

  it("takes a check the platform refuses as one that didn't pass, and goes on", async () => {
    const { w, press, idOf } = world();
    w.refuse.push([/mcp-servers\/1\d\d\/verify/, 504, "Gateway timeout."]);
    const base = press();
    const fetch = ((path: string, init?: { method?: string }) => {
      // Only the first connector's check is refused.
      if (path.endsWith("/verify/") && !path.includes(`/${idOf("instagram")}/`)) w.refuse = [];
      return base.fetch(path, init as never);
    }) as Press["fetch"];
    expect(await connectApify({ ...base, fetch }, KEY)).toEqual({
      ok: true,
      on: ["reddit", "x", "youtube"],
      failing: [{ channel: "instagram", why: { kind: "platform", detail: "Gateway timeout." } }],
    });
  });

  it("says the key is still on the platform when a wrong one can't be taken off again", async () => {
    const { w, press } = world();
    w.refuse.push([/^DELETE .*connections/, 500, "No more."]);
    expect(await connectApify(press(), WRONG)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "401 Unauthorized" },
      keyLeft: true,
    });
  });

  it("leaves one key on a connector two admins connected at once, and Disconnect takes off every one", async () => {
    const { w, press, idOf } = await connected();
    const twin = () => ({
      id: w.nextId++,
      server: idOf("x"),
      scope: "platform",
      credentials: "apify-key-old",
      is_active: true,
    });
    w.connections.push(twin(), twin());
    await connectApify(press(), SECOND);
    const held = () => w.connections.filter((c) => c.server === idOf("x"));
    expect(held().map((c) => c.credentials)).toEqual([SECOND]);

    w.connections.push(twin());
    // One goes on its own in between: nothing to delete is success.
    const base = press();
    const fetch = ((path: string, init?: { method?: string }) => {
      if (init?.method === "DELETE")
        w.connections = w.connections.filter((c) => c.id !== held().at(-1)?.id);
      return base.fetch(path, init as never);
    }) as Press["fetch"];
    expect(await disconnectApify({ ...base, fetch })).toEqual({ ok: true });
    expect(w.connections).toEqual([]);
  });

  it("refuses an address longer than the platform holds before any call", async () => {
    vi.stubEnv("NEXT_PUBLIC_APIFY_MCP_URL", `https://${"a".repeat(190)}.example`);
    vi.stubEnv("NEXT_PUBLIC_FIRECRAWL_MCP_URL", `https://${"f".repeat(200)}.example`);
    vi.resetModules();
    const long = await import("@/lib/finder/channel-connectors");
    const { w, press } = world();
    const tooLong = (channel: FoundPlatform) => ({ ok: false, why: { kind: "tooLong", channel } });
    expect(await long.connectApify(press(), KEY)).toEqual(tooLong("instagram"));
    expect(await long.switchChannel(press(), "web", true)).toEqual(tooLong("web"));
    expect(await long.addFirecrawlKey(press(), FIRE)).toEqual(tooLong("web"));
    expect(w.calls).toEqual([]);
  });

  it("never reads, changes, keys, attaches or removes a connector whose id it didn't save", async () => {
    const theirs = {
      id: 7,
      name: "Apify, by hand",
      url: "https://mcp.apify.com?tools=apify/rag-web-browser",
    };
    const { w, press, idOf, trail } = world({ servers: [theirs], attached: [7] });
    await connectApify(press(), KEY);
    await switchChannel(press(), "reddit", false);
    await switchChannel(press(), "web", true);
    await disconnectApify(press());
    expect(
      trail().filter((c) => /\/(mcp-servers|mcp-server-connections)\/\??[^/]*\b7\b/.test(c)),
    ).toEqual([]);
    expect(w.servers.get(7)).toEqual(theirs);
    expect(w.attached).toContain(7);
    expect(await channelsStatus(press())).toMatchObject({
      notOurs: [{ id: 7, name: "Apify, by hand" }],
    });
    expect(idOf("web")).toBeGreaterThan(7);
  });
});

describe("a channel's switch", () => {
  it("turns a social channel on with its calls in order and no key asked or sent", async () => {
    const { w, press, idOf, trail } = await connected({ channels: { reddit: false } });
    const from = w.calls.length;
    const id = idOf("reddit");
    expect(await switchChannel(press(), "reddit", true)).toEqual({
      ok: true,
      state: "on",
      tools: 5,
    });
    expect(trail(from)).toEqual([
      `GET /mcp-servers/${id}/`,
      `GET /mcp-server-connections/?server=${id}&scope=platform`,
      `POST /mcp-servers/${id}/verify/`,
      "GET /mentors/chief-1/settings/",
      "PUT /mentors/chief-1/settings/",
      "GET /mentors/chief-1/settings/",
      `PUT ${META}`,
    ]);
    expect(w.calls.at(-1)?.body).toEqual({
      metadata: { apps: { finder: { channels: { reddit: true } } } },
    });
    expect(w.attached).toContain(id);
    expect(JSON.stringify(w.calls.slice(from))).not.toContain(KEY);
  });

  it("leaves the switch off when the check or the attach fails, and detaches again when the position can't be saved", async () => {
    const check = await connected({ channels: { reddit: false } });
    check.w.verify[check.idOf("reddit")] = { tools: [], tools_error: "Down for now." };
    expect(await switchChannel(check.press(), "reddit", true)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Down for now." },
    });
    expect((check.w.settings.channels as Row).reddit).toBe(false);
    expect(check.w.attached).not.toContain(check.idOf("reddit"));

    const attach = await connected({ channels: { reddit: false } });
    attach.w.refuse.push([/^PUT .*mentors/, 403, "Not yours."]);
    expect(await switchChannel(attach.press(), "reddit", true)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Not yours." },
    });
    expect((attach.w.settings.channels as Row).reddit).toBe(false);

    const kept = await connected({ channels: { reddit: false } });
    kept.w.sticky = true;
    expect(await switchChannel(kept.press(), "reddit", true)).toEqual({
      ok: false,
      why: { kind: "notKept" },
    });

    const position = await connected({ channels: { reddit: false } });
    position.w.refuse.push([/^PUT .*metadata/, 500, "Try later."]);
    expect(await switchChannel(position.press(), "reddit", true)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Try later." },
    });
    expect(position.w.attached).not.toContain(position.idOf("reddit"));
  });

  it("says what an undo the platform refuses leaves", async () => {
    const { w, press, idOf } = await connected({ channels: { reddit: false } });
    const base = press();
    let writes = 0;
    const fetch = ((path: string, init?: { method?: string }) => {
      if (path === META && init?.method === "PUT") return Promise.reject({ status: 502 });
      // The attach is taken; taking it off again isn't.
      if (path === CHIEF && init?.method === "PUT" && ++writes === 2)
        return Promise.reject({ status: 500, detail: "No more." });
      return base.fetch(path, init as never);
    }) as Press["fetch"];
    expect(await switchChannel({ ...base, fetch }, "reddit", true)).toEqual({
      ok: false,
      // No words of its own: the status stands for them.
      why: { kind: "platform", detail: "HTTP 502" },
    });
    expect(w.attached).toContain(idOf("reddit"));
  });

  it("throws on what isn't the platform's refusal", async () => {
    const { press } = await connected();
    const fetch = (() => Promise.reject(new TypeError("a fault"))) as Press["fetch"];
    await expect(switchChannel({ ...press(), fetch }, "x", false)).rejects.toThrow("a fault");
  });

  it("only saves the position for a social channel whose connector is missing or holds no key", async () => {
    const none = world({ settings: { channels: { x: false } } });
    expect(await switchChannel(none.press(), "x", true)).toEqual({ ok: true, state: "waiting" });
    expect(none.trail()).toEqual([`PUT ${META}`]);

    const unkeyed = await connected({ channels: { x: false } });
    await disconnectApify(unkeyed.press());
    const from = unkeyed.w.calls.length;
    expect(await switchChannel(unkeyed.press(), "x", true)).toEqual({ ok: true, state: "waiting" });
    expect(unkeyed.trail(from).filter((c) => /verify|mentors/.test(c))).toEqual([]);
  });

  it("turns Web on with no key: its connector made and remembered, checked, attached, the position saved", async () => {
    const { w, press, idOf, trail } = world();
    expect(await switchChannel(press(), "web", true)).toEqual({ ok: true, state: "on", tools: 3 });
    const id = idOf("web");
    expect(trail()).toEqual([
      "POST /mcp-servers/",
      `PUT ${META}`,
      `GET /mcp-server-connections/?server=${id}&scope=platform`,
      `POST /mcp-servers/${id}/verify/`,
      "GET /mentors/chief-1/settings/",
      "PUT /mentors/chief-1/settings/",
      "GET /mentors/chief-1/settings/",
      `PUT ${META}`,
    ]);
    expect(w.calls[0].body).toEqual(connectorBody("web"));
    expect(w.servers.get(id)).toMatchObject({ auth_type: "none", url: connectorAddress("web") });
    expect((w.settings.channels as Row).web).toBe(true);
  });

  it("sets Web's type by whether a key is held before it checks, and mends its address", async () => {
    const keyed = world();
    await addFirecrawlKey(keyed.press(), FIRE);
    const id = keyed.idOf("web");
    // Left `none` by hand while it holds a key: turned to `token` before the check.
    keyed.w.servers.get(id)!.auth_type = "none";
    expect(await switchChannel(keyed.press(), "web", true)).toEqual({
      ok: true,
      state: "on",
      tools: 4,
    });
    expect(keyed.w.servers.get(id)!.auth_type).toBe("token");

    // `token` with no key would be left out of a turn without a word: turned back to `none`.
    const bare = world();
    await switchChannel(bare.press(), "web", true);
    await switchChannel(bare.press(), "web", false);
    Object.assign(bare.w.servers.get(bare.idOf("web"))!, {
      auth_type: "token",
      url: "https://elsewhere.example/mcp",
    });
    expect(await switchChannel(bare.press(), "web", true)).toEqual({
      ok: true,
      state: "on",
      tools: 3,
    });
    expect(bare.w.servers.get(bare.idOf("web"))).toMatchObject({
      auth_type: "none",
      url: connectorAddress("web"),
    });
  });

  it("turns a channel off with no check asked, and says what a failure leaves", async () => {
    const { w, press, idOf, trail } = await connected();
    const from = w.calls.length;
    expect(await switchChannel(press(), "reddit", false)).toEqual({ ok: true, state: "off" });
    expect(trail(from)).toEqual([
      "GET /mentors/chief-1/settings/",
      "PUT /mentors/chief-1/settings/",
      "GET /mentors/chief-1/settings/",
      `PUT ${META}`,
    ]);
    expect(w.attached).not.toContain(idOf("reddit"));
    // The others stay on, and the agent keeps its MCP tool.
    expect(w.attached).toHaveLength(3);
    expect(w.slugs).toEqual(["mcp"]);

    w.refuse.push([/^PUT .*mentors/, 403, "Not yours."]);
    expect(await switchChannel(press(), "x", false)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Not yours." },
    });
    expect((w.settings.channels as Row).x).toBeUndefined();

    w.refuse.length = 0;
    w.refuse.push([/^PUT .*metadata/, 500, "Try later."]);
    expect(await switchChannel(press(), "x", false)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Try later." },
    });
    expect(w.attached).not.toContain(idOf("x"));
  });

  it("takes a connector left on off by one press with no check, and puts a detached one right by off, then on", async () => {
    // Put on by hand while its switch is off, with a check that would fail.
    const left = await connected({ channels: { youtube: false } });
    const id = left.idOf("youtube");
    left.w.attached.push(id);
    left.w.verify[id] = { tools: [], tools_error: "Down for now." };
    expect((await channelsStatus(left.press())).rows.at(3)).toEqual({
      channel: "youtube",
      state: "leftOn",
    });
    const from = left.w.calls.length;
    expect(await switchChannel(left.press(), "youtube", false)).toEqual({ ok: true, state: "off" });
    expect(left.trail(from).filter((c) => c.includes("verify"))).toEqual([]);
    expect(left.w.attached).not.toContain(id);

    const gone = await connected();
    gone.w.attached = gone.w.attached.filter((x) => x !== gone.idOf("x"));
    expect((await channelsStatus(gone.press())).rows.at(2)).toEqual({
      channel: "x",
      state: "detached",
    });
    await switchChannel(gone.press(), "x", false);
    expect(await switchChannel(gone.press(), "x", true)).toMatchObject({ ok: true, state: "on" });
    expect(gone.w.attached).toContain(gone.idOf("x"));
  });
});

describe("Disconnect", () => {
  it("takes each of the four off the Chief of Staff and its key off the platform, and nothing else", async () => {
    const { w, press, idOf } = await connected({ channels: { reddit: false } });
    await switchChannel(press(), "web", true);
    const servers = new Map(w.servers);
    const settings = structuredClone(w.settings);
    expect(await disconnectApify(press())).toEqual({ ok: true });
    expect(w.attached).toEqual([idOf("web")]);
    expect(w.connections).toEqual([]);
    expect(w.servers).toEqual(servers);
    expect(w.settings).toEqual(settings);
    // Nothing to take off or delete is success too.
    expect(await disconnectApify(press())).toEqual({ ok: true });
  });

  it("stops at the call the platform refuses", async () => {
    const { w, press } = await connected();
    w.refuse.push([/^DELETE .*connections/, 500, "Try later."]);
    expect(await disconnectApify(press())).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Try later." },
    });
  });
});

describe("Firecrawl's key", () => {
  it("adds a key with Web on or off: the key written before the type changes, then the check", async () => {
    for (const on of [false, true]) {
      const { w, press, idOf, trail, keyOf } = world();
      if (on) await switchChannel(press(), "web", true);
      const from = w.calls.length;
      expect(await addFirecrawlKey(press(), FIRE)).toEqual({ ok: true, tools: 4 });
      const id = idOf("web");
      const calls = trail(from).filter((c) => !/^(PUT \/api\/core|POST \/mcp-servers\/$)/.test(c));
      expect(calls.slice(on ? 1 : 0)).toEqual([
        `GET /mcp-server-connections/?server=${id}&scope=platform`,
        "POST /mcp-server-connections/",
        `PATCH /mcp-servers/${id}/`,
        `POST /mcp-servers/${id}/verify/`,
      ]);
      expect(keyOf(id)?.credentials).toBe(FIRE);
      expect(w.servers.get(id)!.auth_type).toBe("token");
      // A key added while Web is off is kept, and Web stays as it was.
      expect(w.attached.includes(id)).toBe(on);
      expect(JSON.stringify(w.calls.filter((c) => !c.path.includes("connections")))).not.toContain(
        FIRE,
      );
    }
  });

  it("leaves the connector `none` with no key when adding fails at any step", async () => {
    const write = world();
    write.w.refuse.push([/^POST .*connections/, 400, "Not a key."]);
    expect(await addFirecrawlKey(write.press(), FIRE)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Not a key." },
    });
    expect(write.w.servers.get(write.idOf("web"))!.auth_type).toBe("none");

    const mend = world();
    mend.w.refuse.push([/^PATCH .*mcp-servers/, 500, "Try later."]);
    expect(await addFirecrawlKey(mend.press(), FIRE)).toMatchObject({ ok: false });
    expect(mend.w.connections).toEqual([]);
    expect(mend.w.servers.get(mend.idOf("web"))!.auth_type).toBe("none");

    const check = world();
    await switchChannel(check.press(), "web", true);
    check.w.verify[check.idOf("web")] = { tools: [], tools_error: "That key is not Firecrawl's." };
    expect(await addFirecrawlKey(check.press(), FIRE)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "That key is not Firecrawl's." },
    });
    expect(check.w.connections).toEqual([]);
    expect(check.w.servers.get(check.idOf("web"))!.auth_type).toBe("none");
  });

  it("says the key is still on the platform when an undo of Add is refused", async () => {
    const unkey = world();
    unkey.w.refuse.push([/^PATCH .*mcp-servers/, 500, "Try later."], [/^DELETE/, 500, "No more."]);
    expect(await addFirecrawlKey(unkey.press(), FIRE)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Try later." },
      keyLeft: true,
    });

    // The check fails, and the type can't be changed back: `token` with its key, never without one.
    const type = world();
    const base = type.press();
    const fetch = ((path: string, init?: { method?: string; body?: { auth_type?: string } }) => {
      if (path.endsWith("/verify/")) return Promise.reject({ status: 502, detail: "Bad gateway." });
      if (init?.method === "PATCH" && init.body?.auth_type === "none")
        return Promise.reject({ status: 500, detail: "No more." });
      return base.fetch(path, init as never);
    }) as Press["fetch"];
    expect(await addFirecrawlKey({ ...base, fetch }, FIRE)).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Bad gateway." },
      keyLeft: true,
    });
    expect(type.w.servers.get(type.idOf("web"))!.auth_type).toBe("token");
    expect(type.w.connections).toHaveLength(1);
  });

  it("removes nothing when Web's connector is gone", async () => {
    expect(await removeFirecrawlKey(world().press())).toEqual({ ok: true });
  });

  it("replaces a key and keeps the new one whatever the check says", async () => {
    const { w, press, idOf, keyOf, trail } = world();
    await addFirecrawlKey(press(), FIRE);
    const id = idOf("web");
    const from = w.calls.length;
    expect(await replaceFirecrawlKey(press(), "firecrawl-key-two")).toEqual({ ok: true, tools: 4 });
    expect(trail(from)).toEqual([
      `GET /mcp-servers/${id}/`,
      `GET /mcp-server-connections/?server=${id}&scope=platform`,
      `PATCH /mcp-server-connections/${keyOf(id)!.id}/`,
      `POST /mcp-servers/${id}/verify/`,
    ]);
    w.verify[id] = { tools: [], tools_error: "Revoked." };
    expect(await replaceFirecrawlKey(press(), "firecrawl-key-three")).toEqual({
      ok: true,
      why: { kind: "platform", detail: "Revoked." },
    });
    expect(keyOf(id)?.credentials).toBe("firecrawl-key-three");
  });

  it("reports a key replaced or removed as done when only the check after it is refused", async () => {
    const { w, press, keyOf, idOf } = world();
    await addFirecrawlKey(press(), FIRE);
    w.refuse.push([/verify/, 504, "Gateway timeout."]);
    const why = { kind: "platform", detail: "Gateway timeout." };
    expect(await replaceFirecrawlKey(press(), "firecrawl-key-two")).toEqual({ ok: true, why });
    expect(keyOf(idOf("web"))?.credentials).toBe("firecrawl-key-two");
    expect(await removeFirecrawlKey(press())).toEqual({ ok: true, why });
    expect(w.connections).toEqual([]);
  });

  it("removes a key: the type changed back before the key is deleted, then the check", async () => {
    const { w, press, idOf, trail } = world();
    await addFirecrawlKey(press(), FIRE);
    const id = idOf("web");
    const from = w.calls.length;
    expect(await removeFirecrawlKey(press())).toEqual({ ok: true, tools: 3 });
    expect(trail(from).slice(1)).toEqual([
      `PATCH /mcp-servers/${id}/`,
      `GET /mcp-server-connections/?server=${id}&scope=platform`,
      expect.stringMatching(/^DELETE \/mcp-server-connections\/\d+\/$/),
      `POST /mcp-servers/${id}/verify/`,
    ]);
    expect(w.servers.get(id)!.auth_type).toBe("none");
    expect(w.connections).toEqual([]);
  });

  it("changes nothing when the type can't be changed back, and still offers Remove when the delete fails", async () => {
    const mend = world();
    await addFirecrawlKey(mend.press(), FIRE);
    mend.w.refuse.push([/^PATCH .*mcp-servers/, 500, "Try later."]);
    expect(await removeFirecrawlKey(mend.press())).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Try later." },
    });
    expect(mend.w.servers.get(mend.idOf("web"))!.auth_type).toBe("token");
    expect(mend.w.connections).toHaveLength(1);

    const unkey = world();
    await addFirecrawlKey(unkey.press(), FIRE);
    unkey.w.refuse.push([/^DELETE .*connections/, 500, "Try later."]);
    expect(await removeFirecrawlKey(unkey.press())).toEqual({
      ok: false,
      why: { kind: "platform", detail: "Try later." },
      keyLeft: true,
    });
    // It works without the key, which is still on the platform.
    expect(unkey.w.servers.get(unkey.idOf("web"))!.auth_type).toBe("none");
    expect((await channelsStatus(unkey.press())).firecrawl).toBe(true);
  });
});

describe("the card's status", () => {
  it("reads every state of a channel and writes nothing", async () => {
    const { w, press, idOf } = await connected({ channels: { reddit: false, web: true } });
    await switchChannel(press(), "web", true);
    w.verify[idOf("x")] = { tools: HELPERS };
    w.attached = w.attached.filter((id) => id !== idOf("youtube"));
    const from = w.calls.length;
    expect(await channelsStatus(press())).toEqual({
      rows: [
        { channel: "instagram", state: "on", tools: 6 },
        { channel: "reddit", state: "off" },
        {
          channel: "x",
          state: "failing",
          why: {
            kind: "missingTools",
            tools: ["apidojo--tweet-scraper", "apidojo--twitter-user-scraper"],
          },
        },
        { channel: "youtube", state: "detached" },
        { channel: "web", state: "on", tools: 3 },
      ],
      apify: true,
      firecrawl: false,
      notOurs: [],
    });
    const after = w.calls.slice(from);
    expect(after.filter((c) => c.method !== "GET" && !c.path.endsWith("/verify/"))).toEqual([]);
    // Only what is switched on and holds a key, or is Web's, is checked.
    expect(after.filter((c) => c.path.endsWith("/verify/"))).toHaveLength(4);
    expect(after.map((c) => c.path)).not.toContain(`${AS}/mcp-servers/${idOf("reddit")}/verify/`);
  });

  it("reads a social channel as waiting until it holds a key, and says to replace the key once another does", async () => {
    const none = world();
    expect(await channelsStatus(none.press())).toMatchObject({
      rows: [
        { channel: "instagram", state: "waiting" },
        { channel: "reddit", state: "waiting" },
        { channel: "x", state: "waiting" },
        { channel: "youtube", state: "waiting" },
        { channel: "web", state: "off" },
      ],
      apify: false,
    });
    expect(none.w.calls.map((c) => c.method)).toEqual(["GET"]);

    const one = await connected();
    one.w.servers.delete(one.idOf("reddit"));
    one.w.connections = one.w.connections.filter((c) => c.server !== one.idOf("x"));
    const { rows, apify } = await channelsStatus(one.press());
    expect(apify).toBe(true);
    expect(rows.slice(1, 3)).toEqual([
      { channel: "reddit", state: "waiting", rekey: true },
      { channel: "x", state: "waiting", rekey: true },
    ]);
  });

  it("reads Web as detached when its connector is gone, and says a key is added while it holds one", async () => {
    const { w, press, idOf } = world();
    await addFirecrawlKey(press(), FIRE);
    await switchChannel(press(), "web", true);
    expect(await channelsStatus(press())).toMatchObject({
      rows: { 4: { channel: "web", state: "on", tools: 4 } },
      firecrawl: true,
    });
    w.servers.delete(idOf("web"));
    w.attached = [];
    expect((await channelsStatus(press())).rows[4]).toEqual({ channel: "web", state: "detached" });
  });

  it("passes on a refusal to read the Chief of Staff, and shows a refused check as that row's reason", async () => {
    const { w, press } = await connected();
    w.refuse.push([/verify/, 502, "Bad gateway."]);
    expect((await channelsStatus(press())).rows[0]).toEqual({
      channel: "instagram",
      state: "failing",
      why: { kind: "platform", detail: "Bad gateway." },
    });
    w.refuse.push([/^GET .*mentors/, 403, "Not yours."]);
    await expect(channelsStatus(press())).rejects.toMatchObject({ status: 403 });
  });
});
