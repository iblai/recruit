/**
 * The one-time move of a platform's settings and agents to finder's names (feature 008,
 * contracts/move.md). Every earlier name is made from the one name the move is given, so nothing
 * here spells one. It moves no CRM record: the platform does not let a record change its app.
 * Pure over the call it is handed; deleted once the last platform has moved (FR-M10).
 */
import { CRM_APP } from "@/lib/crm/app";
import { STUDENT_AGENT_NAME, studentGreeting } from "@/lib/finder/agent-setup";
import { OUTBOX_NAME } from "@/lib/finder/outbox";
import { rowsOf } from "@/lib/iblai/platform";

/** One call to the platform: `path` after its address; a refusal throws `{ status, detail }`. */
export type Call = <T = unknown>(method: string, path: string, body?: unknown) => Promise<T>;

export interface MoveInput {
  platform: string;
  /** The admin the credential belongs to: the agents' routes carry it. */
  username: string;
  /** The earlier name, one lower-case word. */
  from: string;
  /** The app's public https address, where the two tool endpoints answer. */
  appUrl: string;
  dryRun?: boolean;
  /** The earlier settings take the place of what finder's key already holds. */
  replace?: boolean;
  call: Call;
}

export interface MoveReport {
  dryRun: boolean;
  /** Nothing under either name. */
  nothing: boolean;
  /** What this run changed, or would change in a dry run. */
  moved: string[];
  /** What was already as it should be. */
  done: string[];
  /** What a press removes. */
  left: string[];
  /** What only the platform can remove. */
  platformOnly: string[];
  /** What finder's key named before `replace`: on the platform still, in no settings. */
  displaced: string[];
}

/** A stop: the step, why, and what had moved by then. */
export class Refused extends Error {
  constructor(
    readonly step: string,
    message: string,
    readonly moved: string[],
  ) {
    super(message);
  }
}

const enc = encodeURIComponent;
const KEYS = ["tools", "student-tools"] as const;
// Stands where the institution goes, to split the greeting around it.
const MARK = "\u0001";

/** Every name a platform holds that was made from `from`, and finder's side of each. */
export function earlierNames(from: string) {
  const capital = from.charAt(0).toUpperCase() + from.slice(1);
  return {
    scope: from,
    found: `${from}_found`,
    keys: KEYS.map((key) => `${from}-${key}`),
    agent: capital,
    outbox: OUTBOX_NAME.replace(STUDENT_AGENT_NAME, capital),
    server: `ibl.ai/${from}`,
    finder: {
      found: `${CRM_APP}_found`,
      keys: KEYS.map((key) => `${CRM_APP}-${key}`),
      server: `ibl.ai/${CRM_APP}`,
    },
  };
}

type Settings = Record<string, unknown>;

/** `value` when it is a settings object that holds something. */
const settingsIn = (value: unknown): Settings | null =>
  value && typeof value === "object" && Object.values(value).some((v) => v !== null)
    ? (value as Settings)
    : null;

const AGENT_KEYS = ["agentId", "studentAgentId", "outboxAgentId"];
const SERVER_KEYS = ["mcpServerId", "studentMcpServerId"];

/** The agents and tool servers `mine` names that `old` does not name under the same key. */
function displacedBy(old: Settings, mine: Settings): string[] {
  const named = (settings: Settings, key: string) =>
    key.split(".").reduce<unknown>((at, part) => (at as Settings | null)?.[part], settings);
  const channels = Object.keys((mine.channelServerIds ?? {}) as object).map(
    (channel) => `channelServerIds.${channel}`,
  );
  return [
    ...AGENT_KEYS.map((key) => [key, "agent"]),
    ...[...SERVER_KEYS, ...channels].map((key) => [key, "tool server"]),
  ].flatMap(([key, kind]) => {
    const id = named(mine, key);
    const held = typeof id === "string" || typeof id === "number";
    return held && id !== named(old, key) ? [`the ${kind} ${id} (${key})`] : [];
  });
}

const agentsOf = (settings: Settings) =>
  AGENT_KEYS.map((key) => settings[key])
    .filter((id) => typeof id === "string")
    .join(", ") || "none";

const why = (e: unknown) => {
  const refusal = e as { status?: unknown; detail?: unknown } | null;
  if (refusal && typeof refusal === "object" && "status" in refusal)
    return `The platform refused (${String(refusal.status)}): ${String(refusal.detail ?? "no reason given")}`;
  return e instanceof Error ? e.message : String(e);
};

/** What `run` answers, or null when the platform no longer has it. */
async function gone<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch (e) {
    if ((e as { status?: unknown } | null)?.status === 404) return null;
    throw e;
  }
}

/** Moves a platform, or says what it would do; safe to run again (contracts/move.md, Steps). */
export async function moveApp(input: MoveInput): Promise<MoveReport> {
  const { platform, from, call } = input;
  const dryRun = input.dryRun ?? false;
  const report: MoveReport = {
    dryRun,
    nothing: false,
    moved: [],
    done: [],
    left: [],
    platformOnly: [],
    displaced: [],
  };
  const refuse = (step: string, message: string): never => {
    throw new Refused(step, message, [...report.moved]);
  };
  const step = async <T>(name: string, run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (e) {
      if (e instanceof Refused) throw e;
      return refuse(name, why(e));
    }
  };
  const write = async (label: string, run: () => Promise<unknown>) => {
    if (!dryRun) await run();
    report.moved.push(label);
  };

  if (!/^[a-z][a-z0-9]*$/.test(from) || from === CRM_APP)
    refuse(
      "arguments",
      "Give the earlier name with --from: one lower-case word, not finder’s own.",
    );
  const appUrl = input.appUrl.replace(/\/+$/, "");
  if (!appUrl.startsWith("https://"))
    refuse("arguments", "The app’s address must be https: the tool endpoints are pointed at it.");
  const names = earlierNames(from);
  const as = `/api/ai-mentor/orgs/${enc(platform)}/users/${enc(input.username)}`;
  const metadata = `/api/core/orgs/${enc(platform)}/metadata/`;

  // 1. Read.
  const apps = await step(
    "read",
    async () =>
      (await call<{ metadata?: { apps?: Record<string, unknown> } }>("GET", metadata)).metadata
        ?.apps ?? {},
  );
  const old = settingsIn(apps[from]);
  const mine = settingsIn(apps[CRM_APP]);
  if (!old && !mine) return { ...report, nothing: true };

  // 2. Check, and count what stays behind.
  let counts = "";
  await step("check", async () => {
    if (old && mine && !input.replace)
      refuse(
        "check",
        `Both apps.${from} and apps.${CRM_APP} hold settings (agents ${agentsOf(old)} and ${agentsOf(mine)}). Delete one set on the platform, or run this again with --replace to keep the earlier one.`,
      );
    if (old && mine) report.displaced = displacedBy(old, mine);
    type Overview = {
      app?: string;
      persons?: { count?: number };
      organizations?: { count?: number };
      deals?: { open_count?: number };
      activities?: { open_count?: number };
    };
    const overview = await call<Overview>("GET", `/api/crm/overview/?app=${from}`);
    // A platform that keeps no records apart holds none of the app's.
    if (overview.app !== from) return;
    counts = `${overview.persons?.count ?? 0} prospects, ${overview.organizations?.count ?? 0} schools, ${overview.deals?.open_count ?? 0} open applications, ${overview.activities?.open_count ?? 0} open activities`;
    if (!old) return;
    let optedOut = 0;
    for (let page = 1; ; page++) {
      const people = await call<{
        results: { metadata?: { opted_out?: unknown } }[];
        next?: unknown;
      }>("GET", `/api/crm/persons/?app=${from}&page_size=100&page=${page}`);
      optedOut += people.results.filter((p) => p.metadata?.opted_out === true).length;
      if (!people.next) break;
    }
    if (optedOut)
      refuse(
        "check",
        `${optedOut} of the people under ${from} asked not to be contacted. Leaving their records behind would forget that: this platform needs the platform’s own move.`,
      );
  });

  // 3. Settings: one write carries them across and empties the earlier key.
  const settings = (old ?? mine)!;
  if (old)
    await step("settings", async () => {
      // The platform merges a write into what is there: the other set is emptied first.
      if (mine)
        await write(`the settings under apps.${CRM_APP}, emptied for the earlier ones`, () =>
          call("PUT", metadata, { metadata: { apps: { [CRM_APP]: null } } }),
        );
      await write(`the settings, from apps.${from} to apps.${CRM_APP}`, () =>
        call("PUT", metadata, { metadata: { apps: { [CRM_APP]: apps[from], [from]: null } } }),
      );
    });
  else report.done.push(`the settings, already under apps.${CRM_APP}`);

  // 4. Agents.
  type Agent = { mentor_name?: string; proactive_response?: string | null };
  const [head, tail] = studentGreeting(MARK).split(MARK);
  const headBefore = head.replace(STUDENT_AGENT_NAME, names.agent);
  const rename = async (label: string, id: unknown, was: string, is: string, greets: boolean) => {
    if (typeof id !== "string" || !id) return;
    const path = `${as}/mentors/${enc(id)}/settings/`;
    const agent = await gone(() => call<Agent>("GET", path));
    if (!agent) return void report.done.push(`${label}, gone from the platform`);
    const greeting = agent.proactive_response;
    if (agent.mentor_name === was)
      await write(`${label}, renamed ${is}`, async () => {
        await call("PUT", path, { mentor_name: is, display_name: is });
        const now = await call<Agent>("GET", path);
        if (now.mentor_name !== is)
          refuse(
            "agents",
            `The platform answered, but ${label} is still named ${now.mentor_name}.`,
          );
      });
    else
      report.done.push(
        agent.mentor_name === is
          ? `${label}, already ${is}`
          : `${label}, named ${agent.mentor_name} by an admin`,
      );
    if (!greets || !greeting) return;
    // The default, for whichever institution it was written: only the name changes.
    if (greeting.startsWith(headBefore) && greeting.endsWith(tail))
      await write(`its greeting, rewritten for ${STUDENT_AGENT_NAME}`, () =>
        call("PUT", path, { proactive_response: head + greeting.slice(headBefore.length) }),
      );
    else if (!(greeting.startsWith(head) && greeting.endsWith(tail)))
      report.done.push("its greeting, as an admin wrote it");
  };
  await step("agents", async () => {
    await rename(
      "the public agent",
      settings.studentAgentId,
      names.agent,
      STUDENT_AGENT_NAME,
      true,
    );
    await rename("the mail relay", settings.outboxAgentId, names.outbox, OUTBOX_NAME, false);
  });

  // 5. Tool servers and channel connectors.
  await step("tool servers", async () => {
    type Server = { name?: string; description?: string; url?: string };
    const endpoint = `${appUrl}/api/mcp/${enc(platform)}`;
    const address = new Map<unknown, string>([
      [settings.mcpServerId, endpoint],
      [settings.studentMcpServerId, `${endpoint}/${CRM_APP}`],
    ]);
    const ids = [
      settings.mcpServerId,
      settings.studentMcpServerId,
      ...Object.values((settings.channelServerIds ?? {}) as object),
    ].filter((id): id is number => typeof id === "number");
    for (const id of ids) {
      const path = `${as}/mcp-servers/${id}/`;
      const server = await gone(() => call<Server>("GET", path));
      if (!server) {
        report.done.push(`tool server ${id}, gone from the platform`);
        continue;
      }
      const patch: Record<string, string> = {};
      const what: string[] = [];
      for (const [field, label] of [
        ["name", "its name"],
        ["description", "its description"],
      ] as const)
        if (server[field]?.includes(names.server)) {
          patch[field] = server[field].replaceAll(names.server, names.finder.server);
          what.push(label);
        }
      const target = address.get(id);
      if (target && server.url !== target) {
        patch.url = target;
        what.push("its address");
      }
      if (what.length)
        await write(`tool server ${id}: ${what.join(", ")}`, () => call("PATCH", path, patch));
      else report.done.push(`tool server ${id}, already finder’s`);
    }
  });

  // 6. The found mark, on the CRM app's own records (no app). A written note leaves the list.
  await step("the found mark", async () => {
    type Note = { id: number; metadata?: Record<string, unknown> | null };
    const list = `/api/crm/activities/?metadata__has_key=${names.found}&page_size=100`;
    const written = new Set<number>();
    let marked = 0;
    for (;;) {
      const page = await call<{ count?: number; results: Note[] }>("GET", list);
      const still = page.count ?? page.results.length;
      if (!page.results.length) break;
      if (dryRun) {
        marked = still;
        break;
      }
      if (page.results.every((note) => written.has(note.id)))
        refuse(
          "the found mark",
          `The platform answered, but ${names.found} is still on ${still} of the CRM app’s notes.`,
        );
      for (const note of page.results) {
        if (written.has(note.id)) continue;
        const { [names.found]: _, ...rest } = note.metadata ?? {};
        await call("PATCH", `/api/crm/activities/${note.id}/`, {
          metadata: { ...rest, [names.finder.found]: true },
        });
        written.add(note.id);
      }
      marked = written.size;
    }
    if (marked) report.moved.push(`the found mark, on ${marked} of the CRM app’s notes`);
  });

  // 7. Keys: an earlier one goes only once finder's own exists.
  await step("keys", async () => {
    const tokens = "/api/core/platform/api-tokens/";
    const held = rowsOf(
      await call<{ results?: { name: string }[] } | { name: string }[]>(
        "GET",
        `${tokens}?platform_key=${enc(platform)}`,
      ),
    ).map((key) => key.name);
    for (const [i, key] of names.keys.entries()) {
      if (!held.includes(key)) continue;
      if (held.includes(names.finder.keys[i]))
        await write(`the key ${key}, deleted`, () =>
          call("DELETE", `${tokens}${enc(key)}?platform_key=${enc(platform)}`),
        );
      else report.left.push(`the key ${key}: press Re-sync for its agent, then run this again`);
    }
  });

  // 8. What only the platform can remove.
  report.platformOnly.push(`the emptied settings key apps.${from}`);
  if (counts) report.platformOnly.push(`the records under ${from}: ${counts}`);
  return report;
}
