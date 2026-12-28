/**
 * What each press on the Finding card does on the platform (feature 007, contracts/connections.md):
 * connect Apify, switch a channel, disconnect, and Web's own key; and the card's status, which
 * writes nothing. A key is only ever in a connection's write. Finder changes only connectors whose
 * ids it saved. Pure over the call it is handed.
 */
import {
  attachedIds,
  checkPasses,
  connectorAddress,
  connectorBody,
  connectorName,
  fitsAddress,
  missingTools,
  notOurs,
} from "@/lib/finder/connectors";
import { PLATFORMS, type FoundPlatform } from "@/lib/finder/found";
import {
  channelOn,
  channelServerId,
  finderWrite,
  type FinderSettings,
} from "@/lib/finder/org-settings";
import { failedWith, rowsOf, type platformFetch } from "@/lib/iblai/platform";

type Fetch = typeof platformFetch;

export interface Press {
  fetch: Fetch;
  platform: string;
  username: string;
  /** The Chief of Staff's id. */
  chief: string;
  /** Finder's settings as the platform holds them now. */
  settings: FinderSettings;
}

/** Why a channel isn't on or a press stopped; the card words it. */
export type Why =
  | { kind: "platform"; detail: string }
  | { kind: "noTools" }
  | { kind: "missingTools"; tools: string[] }
  | { kind: "notKept" }
  | { kind: "tooLong"; channel: FoundPlatform };

export interface Stopped {
  ok: false;
  why: Why;
  /** The connector just made that could be neither saved nor removed. */
  stray?: string;
  /** A key is still on the platform. */
  keyLeft?: true;
}

export type Connected =
  | { ok: true; on: FoundPlatform[]; failing: { channel: FoundPlatform; why: Why }[] }
  | Stopped;
export type Switched = { ok: true; state: "on" | "off" | "waiting"; tools?: number } | Stopped;
export type Keyed = { ok: true; tools?: number; why?: Why } | Stopped;

const enc = encodeURIComponent;
const SOCIAL = PLATFORMS.filter((channel) => channel !== "web");

/** A press that stops here, with what it leaves. */
class Stop extends Error {
  constructor(
    readonly why: Why,
    readonly left: Pick<Stopped, "stray" | "keyLeft"> = {},
  ) {
    super(why.kind);
  }
}

/** Only the platform's refusals are a reason; anything else is a fault, thrown on. */
const refusal = (e: unknown): Why => {
  if (e instanceof Stop) return e.why;
  if (!e || typeof e !== "object" || !("status" in e)) throw e;
  const { status, detail } = e as { status: unknown; detail?: string };
  return { kind: "platform", detail: detail || `HTTP ${String(status)}` };
};

const pressed = async <T extends { ok: true }>(run: () => Promise<T>): Promise<T | Stopped> => {
  try {
    return await run();
  } catch (e) {
    return { ok: false, why: refusal(e), ...(e instanceof Stop && e.left) };
  }
};

/** `run`, and whether the platform took it. */
const took = async (run: Promise<unknown>) => {
  try {
    await run;
    return true;
  } catch (e) {
    refusal(e);
    return false;
  }
};

const base = (platform: string, username: string) =>
  `/api/ai-mentor/orgs/${enc(platform)}/users/${enc(username)}`;

export interface ServerRow {
  id: number;
  name?: string;
  url?: string;
  auth_type?: string;
}

/** A connector by its id; null when the platform no longer has it. */
export async function serverById(fetch: Fetch, as: string, id: number): Promise<ServerRow | null> {
  try {
    return await fetch<ServerRow>(`${as}/mcp-servers/${id}/`);
  } catch (e) {
    if (failedWith(e) === 404) return null;
    throw e;
  }
}

interface Connection {
  id: number;
  is_active?: boolean;
}
const isActive = (row: Connection) => row.is_active !== false;

/** A connector's own connections in the platform's scope, asked for by filter: the platform caps its list. */
const connectionsOf = async (fetch: Fetch, as: string, server: number) =>
  rowsOf(
    await fetch<{ results?: Connection[] } | Connection[]>(
      `${as}/mcp-server-connections/?server=${server}&scope=platform`,
    ),
  );

/** Deletes connections; one already gone is done. */
async function dropConnections(fetch: Fetch, as: string, rows: Connection[]) {
  for (const { id } of rows)
    await fetch(`${as}/mcp-server-connections/${id}/`, { method: "DELETE" }).catch((e: unknown) => {
      if (failedWith(e) !== 404) throw e;
    });
}

/** Gives a connector its one key, in the platform's scope and in no other request; whether it held one before. */
export async function giveKey(fetch: Fetch, as: string, server: number, credentials: string) {
  const rows = await connectionsOf(fetch, as, server);
  const row = rows.find(isActive) ?? rows.at(0);
  const authorization_scheme = "Bearer";
  if (row)
    await fetch(`${as}/mcp-server-connections/${row.id}/`, {
      method: "PATCH",
      body: { credentials, authorization_scheme, is_active: true },
    });
  else
    await fetch(`${as}/mcp-server-connections/`, {
      method: "POST",
      body: { server, scope: "platform", auth_type: "token", credentials, authorization_scheme },
    });
  // Two admins connecting at once leave two: the old key is used no more.
  await dropConnections(
    fetch,
    as,
    rows.filter((other) => other !== row),
  );
  return rows.some(isActive);
}

/** The slugs of the tools an agent holds, which its settings answer lists as `mentor_tools`. */
export const toolSlugs = (settings: { mentor_tools?: unknown }) =>
  (Array.isArray(settings.mentor_tools) ? settings.mentor_tools : []).flatMap((tool) =>
    typeof tool?.slug === "string" ? [tool.slug as string] : [],
  );

/** The calls of one press, over its own reading of finder's saved ids. */
function callsOf({ fetch, platform, username, chief, settings }: Press) {
  const as = base(platform, username);
  const metadata = `/api/core/orgs/${enc(platform)}/metadata/`;
  const mentor = `${as}/mentors/${enc(chief)}/settings/`;
  const ids = { ...settings.channelServerIds };
  const idOf = (channel: FoundPlatform) => channelServerId({ channelServerIds: ids }, channel);
  const save = (patch: Record<string, unknown>) =>
    fetch(metadata, { method: "PUT", body: finderWrite(patch) });

  const read = async (channel: FoundPlatform) => {
    const id = idOf(channel);
    return id === undefined ? null : serverById(fetch, as, id);
  };
  const patch = (id: number, body: object) =>
    fetch(`${as}/mcp-servers/${id}/`, { method: "PATCH", body });
  const held = async (id: number) => (await connectionsOf(fetch, as, id)).some(isActive);

  /** The connector finder saved, or a new one whose id is saved before anything else is done with it. */
  const ensure = async (channel: FoundPlatform): Promise<ServerRow> => {
    const mine = await read(channel);
    if (mine) return mine;
    const body = connectorBody(channel);
    const made = await fetch<ServerRow>(`${as}/mcp-servers/`, { method: "POST", body });
    try {
      await save({ channelServerIds: { [channel]: made.id } });
    } catch (e) {
      const removed = await took(fetch(`${as}/mcp-servers/${made.id}/`, { method: "DELETE" }));
      throw new Stop(refusal(e), removed ? {} : { stray: connectorName(channel) });
    }
    ids[channel] = made.id;
    return { ...body, ...made };
  };

  /** Puts the channel's address back, and Web's type by whether it holds a key. */
  const mend = async (channel: FoundPlatform, server: ServerRow, type?: "token" | "none") => {
    const url = connectorAddress(channel);
    const body = {
      ...(server.url !== url && { url }),
      ...(type && server.auth_type !== type && { auth_type: type }),
    };
    if (Object.keys(body).length) await patch(server.id, body);
  };

  const key = (server: number, credentials: string) => giveKey(fetch, as, server, credentials);
  const unkey = async (server: number) =>
    dropConnections(fetch, as, await connectionsOf(fetch, as, server));

  /** The platform's own check: how many tools it lists, or why the channel isn't on. One it refuses didn't pass. */
  const check = async (
    channel: FoundPlatform,
    server: number,
  ): Promise<{ tools: number; why?: undefined } | { why: Why; tools?: undefined }> => {
    type Answer = {
      tools?: unknown;
      tools_error?: string | null;
      tools_failure?: { reason?: string } | null;
    };
    let answer: Answer;
    try {
      const at = `${as}/mcp-servers/${server}/verify/`;
      answer = await fetch<Answer>(at, { method: "POST", body: {} });
    } catch (e) {
      return { why: refusal(e) };
    }
    const tools = (Array.isArray(answer.tools) ? answer.tools : []).map((tool) =>
      String(typeof tool === "object" ? tool?.name : tool),
    );
    if (checkPasses(channel, tools)) return { tools: tools.length };
    const said = answer.tools_error || answer.tools_failure?.reason;
    if (said) return { why: { kind: "platform", detail: said } };
    if (!tools.length) return { why: { kind: "noTools" } };
    return { why: { kind: "missingTools", tools: missingTools(channel, tools) } };
  };

  const attached = async () => {
    const now = await fetch<{ mcp_servers?: unknown; mentor_tools?: unknown }>(mentor);
    return { ids: attachedIds(now.mcp_servers), now };
  };
  /** Puts `servers` on the Chief of Staff or takes them off, and reads back that it kept it. */
  const wire = async (servers: number[], on: boolean) => {
    const { ids: before, now } = await attached();
    const right = (list: number[]) => servers.every((id) => list.includes(id) === on);
    if (right(before)) return;
    const slugs = toolSlugs(now);
    await fetch(mentor, {
      method: "PUT",
      body: {
        mcp_servers: on
          ? [...new Set([...before, ...servers])]
          : before.filter((id) => !servers.includes(id)),
        // Written only to add it: the platform replaces an agent's tools with this list.
        ...(on && !slugs.includes("mcp") && { tool_slugs: [...slugs, "mcp"] }),
        can_use_tools: true,
      },
    });
    if (!right((await attached()).ids)) throw new Stop({ kind: "notKept" });
  };

  const position = (channel: FoundPlatform, on: boolean) => save({ channels: { [channel]: on } });

  return { idOf, read, ensure, patch, mend, held, key, unkey, check, attached, wire, position };
}

/** The first of `channels` whose address the platform's field can't hold stops the press before any call. */
function measure(channels: readonly FoundPlatform[]) {
  const channel = channels.find((c) => !fitsAddress(connectorAddress(c)));
  if (channel) throw new Stop({ kind: "tooLong", channel });
}

/** Connect Apify, and Replace key: each of the four social channels in turn (chan-02, chan-11, chan-23). */
export const connectApify = (press: Press, credentials: string): Promise<Connected> =>
  pressed(async () => {
    measure(SOCIAL);
    const calls = callsOf(press);
    const on: FoundPlatform[] = [];
    const failing: { channel: FoundPlatform; why: Why }[] = [];
    let before = false;
    for (const channel of SOCIAL) {
      const server = await calls.ensure(channel);
      await calls.mend(channel, server);
      const had = await calls.key(server.id, credentials);
      before ||= had;
      const { why } = await calls.check(channel, server.id);
      if (why) failing.push({ channel, why });
      else if (channelOn(press.settings, channel)) {
        await calls.wire([server.id], true);
        on.push(channel);
      }
    }
    // A first connect with a wrong key leaves no key behind (chan-03).
    if (failing.length === SOCIAL.length && !before) {
      let left = false;
      for (const channel of SOCIAL) left = !(await took(calls.unkey(calls.idOf(channel)!))) || left;
      throw new Stop(failing[0].why, left ? { keyLeft: true } : {});
    }
    return { ok: true, on, failing };
  });

/** A channel's switch: no key is asked for or sent (FR-C05). */
export const switchChannel = (
  press: Press,
  channel: FoundPlatform,
  on: boolean,
): Promise<Switched> =>
  pressed<Extract<Switched, { ok: true }>>(async () => {
    const calls = callsOf(press);
    if (!on) {
      const id = calls.idOf(channel);
      if (id !== undefined) await calls.wire([id], false);
      // Refused, the row reads `detached`.
      await calls.position(channel, false);
      return { ok: true, state: "off" };
    }
    let server: ServerRow | null;
    if (channel === "web") {
      measure(["web"]);
      server = await calls.ensure("web");
      await calls.mend("web", server, (await calls.held(server.id)) ? "token" : "none");
    } else {
      server = await calls.read(channel);
      if (!server || !(await calls.held(server.id))) {
        await calls.position(channel, true);
        return { ok: true, state: "waiting" };
      }
    }
    const { why, tools } = await calls.check(channel, server.id);
    if (why) throw new Stop(why);
    await calls.wire([server.id], true);
    try {
      await calls.position(channel, true);
    } catch (e) {
      // Refused too, the row reads `leftOn`.
      await took(calls.wire([server.id], false));
      throw e;
    }
    return { ok: true, state: "on", tools };
  });

/** Disconnect: the four come off the Chief of Staff and lose the key; their ids and switches stay (chan-12). */
export const disconnectApify = (press: Press): Promise<{ ok: true } | Stopped> =>
  pressed(async () => {
    const calls = callsOf(press);
    const ids = SOCIAL.flatMap((channel) => calls.idOf(channel) ?? []);
    if (ids.length) await calls.wire(ids, false);
    for (const id of ids) await calls.unkey(id);
    return { ok: true };
  });

/** Add key: written before the type changes, so the connector is never `token` without one (chan-19). */
export const addFirecrawlKey = (press: Press, credentials: string): Promise<Keyed> =>
  pressed<Extract<Keyed, { ok: true }>>(async () => {
    measure(["web"]);
    const calls = callsOf(press);
    const server = await calls.ensure("web");
    await calls.key(server.id, credentials);
    const undo = async (why: Why): Promise<never> => {
      if (await took(calls.unkey(server.id))) throw new Stop(why);
      throw new Stop(why, { keyLeft: true });
    };
    try {
      await calls.mend("web", server, "token");
    } catch (e) {
      return undo(refusal(e));
    }
    const { why: failed, tools } = await calls.check("web", server.id);
    if (!failed) return { ok: true, tools };
    // Still `token` with its key when this is refused: it can't be `token` without one.
    if (!(await took(calls.patch(server.id, { auth_type: "none" }))))
      throw new Stop(failed, { keyLeft: true });
    return undo(failed);
  });

/** Replace key: the new one stays whatever the check says, as Apify's does. */
export const replaceFirecrawlKey = (press: Press, credentials: string): Promise<Keyed> =>
  pressed<Extract<Keyed, { ok: true }>>(async () => {
    const calls = callsOf(press);
    const server = await calls.ensure("web");
    await calls.key(server.id, credentials);
    await calls.mend("web", server, "token");
    return { ok: true, ...(await calls.check("web", server.id)) };
  });

/** Remove key: the type first, then the key (chan-20). */
export const removeFirecrawlKey = (press: Press): Promise<Keyed> =>
  pressed<Extract<Keyed, { ok: true }>>(async () => {
    const calls = callsOf(press);
    const server = await calls.read("web");
    if (!server) return { ok: true };
    await calls.mend("web", server, "none");
    try {
      await calls.unkey(server.id);
    } catch (e) {
      throw new Stop(refusal(e), { keyLeft: true });
    }
    return { ok: true, ...(await calls.check("web", server.id)) };
  });

export type ChannelRow = { channel: FoundPlatform } & (
  | { state: "off" | "detached" | "leftOn" }
  /** `rekey`: another channel holds the key, so replacing it is the way on. */
  | { state: "waiting"; rekey?: true }
  | { state: "on"; tools: number }
  | { state: "failing"; why: Why }
);

export interface ChannelsStatus {
  rows: ChannelRow[];
  /** Whether one of the four holds a key. */
  apify: boolean;
  /** Whether Web's connector holds the school's key. */
  firecrawl: boolean;
  /** Apify's and Firecrawl's connectors on the Chief of Staff that finder didn't make. */
  notOurs: { id: number; name: string; url: string }[];
}

/** What the card shows when it opens (data-model.md, "A channel's state"). Nothing is written. */
export async function channelsStatus(press: Press): Promise<ChannelsStatus> {
  const calls = callsOf(press);
  const { ids, now } = await calls.attached();
  const known = await Promise.all(
    PLATFORMS.map(async (channel) => {
      const server = await calls.read(channel);
      return { channel, id: server?.id, held: !!server && (await calls.held(server.id)) };
    }),
  );
  const apify = known.some((c) => c.channel !== "web" && c.held);
  const rows = await Promise.all(
    known.map(async ({ channel, id, held }): Promise<ChannelRow> => {
      const wired = id !== undefined && ids.includes(id);
      if (!channelOn(press.settings, channel)) return { channel, state: wired ? "leftOn" : "off" };
      if (channel !== "web" && !held)
        return { channel, state: "waiting", ...(apify && { rekey: true as const }) };
      if (id === undefined) return { channel, state: "detached" };
      const { why, tools } = await calls.check(channel, id);
      if (why) return { channel, state: "failing", why };
      return wired ? { channel, state: "on", tools } : { channel, state: "detached" };
    }),
  );
  const servers = rowsOf(now.mcp_servers as { results?: unknown[] } | unknown[]).filter(
    (row): row is ServerRow => !!row && typeof row === "object" && "id" in row,
  );
  return {
    rows,
    apify,
    firecrawl: known.some((c) => c.channel === "web" && c.held),
    notOurs: servers
      .filter((row) => notOurs(row, press.settings.channelServerIds ?? {}))
      .map(({ id, name = "", url = "" }) => ({ id, name, url })),
  };
}
