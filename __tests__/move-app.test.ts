import { describe, expect, it } from "vitest";
import { STUDENT_AGENT_NAME, studentGreeting } from "@/lib/finder/agent-setup";
import { OUTBOX_NAME } from "@/lib/finder/outbox";
import { Refused, earlierNames, moveApp, type Call } from "@/lib/move-app";

// A neutral earlier name: the move is given one and never holds it.
const FROM = "oldname";
const P = "northfield";
const AS = `/api/ai-mentor/orgs/${P}/users/admin`;
const APP_URL = "https://finder.example.edu";
const earlier = earlierNames(FROM);

type Row = Record<string, unknown>;

/** A platform as the move reads and writes it, with every write kept. */
function platform(over: Partial<ReturnType<typeof seed>> = {}) {
  const state = { ...seed(), ...over };
  const writes: string[] = [];
  let refuse: RegExp | null = null;
  const call: Call = async <T>(method: string, path: string, body?: unknown) => {
    const [route, query = ""] = path.split("?");
    if (method !== "GET") {
      if (refuse?.test(`${method} ${route}`)) throw { status: 403, detail: "Not allowed." };
      writes.push(`${method} ${route}`);
    }
    const answer = (value: unknown) => value as T;
    if (route === `/api/core/orgs/${P}/metadata/`) {
      if (method === "PUT") {
        const apps = (body as { metadata: { apps: Row } }).metadata.apps;
        Object.assign(state.apps, apps);
      }
      return answer({ metadata: { apps: state.apps } });
    }
    if (route === "/api/crm/overview/")
      return answer(
        state.echo
          ? {
              app: new URLSearchParams(query).get("app"),
              persons: { count: state.people.length },
              organizations: { count: 3 },
              deals: { open_count: 5 },
              activities: { open_count: 7 },
            }
          : { persons: { count: 99 } },
      );
    if (route === "/api/crm/persons/") {
      const asked = new URLSearchParams(query);
      const mine = asked.get("app") === "finder";
      if (method === "POST") {
        const made = { id: `f${state.finderPeople.length + 1}`, ...(body as Row) };
        state.finderPeople.push(made);
        return answer(made);
      }
      const key = asked.get("metadata__has_key");
      const email = asked.get("primary_email")?.toLowerCase();
      const rows = (mine ? state.finderPeople : state.people).filter(
        (person) =>
          (!key || key in ((person.metadata as Row | undefined) ?? {})) &&
          (!email || String(person.primary_email ?? "").toLowerCase() === email),
      );
      const page = Number(asked.get("page") ?? 1);
      return answer({
        results: rows.slice((page - 1) * 2, page * 2),
        next: page * 2 < rows.length ? "more" : null,
      });
    }
    const marked = /^\/api\/crm\/persons\/([^/]+)\/metadata\/$/.exec(route);
    if (marked) {
      const row = state.finderPeople.find((person) => person.id === marked[1])!;
      row.metadata = { ...(row.metadata as Row), ...(body as Row) };
      return answer(row);
    }
    if (route === "/api/crm/activities/") {
      const key = new URLSearchParams(query).get("metadata__has_key") ?? "";
      const marked = state.notes.filter((n) => key in (n.metadata as Row));
      return answer({ count: marked.length, results: marked.slice(0, 2) });
    }
    const note = /^\/api\/crm\/activities\/(\d+)\/$/.exec(route);
    if (note) {
      const row = state.notes.find((n) => n.id === Number(note[1]))!;
      if (!state.stuckNotes) row.metadata = (body as Row).metadata;
      return answer(row);
    }
    const agent = new RegExp(`^${AS}/mentors/([^/]+)/settings/$`).exec(route);
    if (agent) {
      const row = state.agents[agent[1]];
      if (!row) throw { status: 404, detail: "Not found." };
      if (method === "PUT" && !state.stuckAgents) Object.assign(row, body);
      return answer(row);
    }
    const server = new RegExp(`^${AS}/mcp-servers/(\\d+)/$`).exec(route);
    if (server) {
      const row = state.servers[Number(server[1])];
      if (!row) throw { status: 404, detail: "Not found." };
      if (method === "PATCH") Object.assign(row, body);
      return answer(row);
    }
    if (route === "/api/core/platform/api-tokens/") {
      if (state.keysRefused)
        throw { status: 401, detail: "Authentication credentials were not provided." };
      return answer(
        state.keysAsList
          ? state.keys.map((name) => ({ name }))
          : { results: state.keys.map((name) => ({ name })) },
      );
    }
    const key = /^\/api\/core\/platform\/api-tokens\/([^/]+)$/.exec(route);
    if (key && method === "DELETE") {
      state.keys = state.keys.filter((k) => k !== key[1]);
      return answer(undefined);
    }
    throw new Error(`the stub has no ${method} ${route}`);
  };
  return {
    state,
    writes,
    call,
    refuseAt: (re: RegExp | null) => (refuse = re),
    run: (dryRun = false, replace = false) =>
      moveApp({
        platform: P,
        username: "admin",
        from: FROM,
        appUrl: APP_URL,
        dryRun,
        replace,
        call,
      }),
  };
}

const greeting = (institution: string, name: string) =>
  studentGreeting(institution).replace(STUDENT_AGENT_NAME, name);

function seed() {
  return {
    echo: true,
    stuckAgents: false,
    stuckNotes: false,
    keysAsList: false,
    keysRefused: false,
    apps: {
      [FROM]: {
        agentId: "chief-1",
        mcpServerId: 1,
        studentAgentId: "public-1",
        studentMcpServerId: 2,
        outboxAgentId: "outbox-1",
        channelServerIds: { reddit: 3 },
        institutionName: "Northfield",
        emptied: null,
      },
    } as Record<string, Row | null>,
    agents: {
      "chief-1": { mentor_name: "Chief of Staff" },
      "public-1": {
        mentor_name: earlier.agent,
        proactive_response: greeting("Northfield College", earlier.agent),
      },
      "outbox-1": { mentor_name: earlier.outbox },
    } as Record<string, Row>,
    servers: {
      1: { name: `${earlier.server} tools`, description: "Its tools.", url: "https://old/a" },
      2: {
        name: `${earlier.server} public tools`,
        description: "Public.",
        url: `https://old/a/${FROM}`,
      },
      3: {
        name: `${earlier.server} · Reddit`,
        description: `Finds people on Reddit for the Chief of Staff. Made by ${earlier.server}.`,
        url: "https://mcp.apify.com/?tools=x",
      },
    } as Record<number, Row>,
    keys: [...earlier.keys, "someone-elses"],
    notes: [
      { id: 1, metadata: { [earlier.found]: true, kept: "yes" } },
      { id: 2, metadata: { [earlier.found]: true } },
      { id: 3, metadata: { [earlier.found]: true } },
      { id: 4, metadata: { other: true } },
    ] as Row[],
    people: [
      { id: "a", metadata: {} },
      { id: "b" },
      { id: "c", metadata: { opted_out: false } },
    ] as Row[],
    finderPeople: [] as Row[],
  };
}

describe("the earlier names", () => {
  it("are all made from the one name the move is given", () => {
    expect(earlier).toMatchObject({
      scope: "oldname",
      found: "oldname_found",
      keys: ["oldname-tools", "oldname-student-tools"],
      agent: "Oldname",
      server: "ibl.ai/oldname",
    });
    expect(earlier.outbox).toBe(OUTBOX_NAME.replace(STUDENT_AGENT_NAME, "Oldname"));
    expect(earlier.finder.keys).toEqual(["finder-tools", "finder-student-tools"]);
    expect(earlier.finder).toMatchObject({ found: "finder_found", server: "ibl.ai/finder" });
  });
});

describe("the move", () => {
  it("mov-01: a dry run lists what it would move and what would stay behind, and writes nothing", async () => {
    const p = platform();
    const before = structuredClone(p.state);
    const report = await p.run(true);
    expect(p.writes).toEqual([]);
    expect(p.state).toEqual(before);
    expect(report.dryRun).toBe(true);
    expect(report.moved).toEqual([
      "the settings, from apps.oldname to apps.finder",
      "the public agent, renamed Finder",
      "its greeting, rewritten for Finder",
      "the mail relay, renamed Finder Outbox",
      "tool server 1: its name, its address",
      "tool server 2: its name, its address",
      "tool server 3: its name, its description",
      "the found mark, on 3 of the CRM app’s notes",
    ]);
    expect(report.left).toEqual([
      "the key oldname-tools: press Re-sync for its agent, then run this again",
      "the key oldname-student-tools: press Re-sync for its agent, then run this again",
    ]);
    expect(report.platformOnly).toEqual([
      "the emptied settings key apps.oldname",
      "the records under oldname: 3 prospects, 3 schools, 5 open applications, 7 open activities",
    ]);
  });

  it("mov-02: a run moves the settings in one write, renames the agents, the tool servers and the mark, and names what is left", async () => {
    const p = platform();
    const report = await p.run();
    // One write carries the settings across and empties the earlier key.
    expect(p.writes[0]).toBe(`PUT /api/core/orgs/${P}/metadata/`);
    expect(p.writes.filter((w) => w.includes("/metadata/"))).toHaveLength(1);
    expect(p.state.apps.oldname).toBeNull();
    expect(p.state.apps.finder).toMatchObject({ studentAgentId: "public-1", mcpServerId: 1 });
    expect(p.state.agents["public-1"]).toEqual({
      mentor_name: "Finder",
      display_name: "Finder",
      proactive_response: studentGreeting("Northfield College"),
    });
    expect(p.state.agents["outbox-1"]).toEqual({
      mentor_name: "Finder Outbox",
      display_name: "Finder Outbox",
    });
    expect(p.state.agents["chief-1"]).toEqual({ mentor_name: "Chief of Staff" });
    expect(p.state.servers[1]).toEqual({
      name: "ibl.ai/finder tools",
      description: "Its tools.",
      url: `${APP_URL}/api/mcp/${P}`,
    });
    expect(p.state.servers[2]).toMatchObject({
      name: "ibl.ai/finder public tools",
      url: `${APP_URL}/api/mcp/${P}/finder`,
    });
    expect(p.state.servers[3]).toEqual({
      name: "ibl.ai/finder · Reddit",
      description: "Finds people on Reddit for the Chief of Staff. Made by ibl.ai/finder.",
      url: "https://mcp.apify.com/?tools=x",
    });
    expect(p.state.notes.map((n) => n.metadata)).toEqual([
      { kept: "yes", finder_found: true },
      { finder_found: true },
      { finder_found: true },
      { other: true },
    ]);
    // The earlier keys still serve the agents: no key was deleted.
    expect(p.state.keys).toEqual(["oldname-tools", "oldname-student-tools", "someone-elses"]);
    expect(report).toMatchObject({ dryRun: false, nothing: false, done: [] });
    expect(report.moved).toHaveLength(8);
    expect(report.left).toHaveLength(2);
    expect(report.platformOnly).toHaveLength(2);
  });

  it("mov-02: a second run after Re-sync removes the earlier keys and names what only the platform can remove", async () => {
    const p = platform();
    await p.run();
    p.state.keys.push("finder-tools", "finder-student-tools");
    p.writes.length = 0;
    const report = await p.run();
    expect(p.writes).toEqual([
      "DELETE /api/core/platform/api-tokens/oldname-tools",
      "DELETE /api/core/platform/api-tokens/oldname-student-tools",
    ]);
    expect(p.state.keys).toEqual(["someone-elses", "finder-tools", "finder-student-tools"]);
    expect(report.moved).toEqual([
      "the key oldname-tools, deleted",
      "the key oldname-student-tools, deleted",
    ]);
    expect(report.left).toEqual([]);
    expect(report.done).toContain("the settings, already under apps.finder");
    expect(report.platformOnly).toEqual([
      "the emptied settings key apps.oldname",
      "the records under oldname: 3 prospects, 3 schools, 5 open applications, 7 open activities",
    ]);
    // A third run finds nothing to do.
    p.writes.length = 0;
    expect((await p.run()).moved).toEqual([]);
    expect(p.writes).toEqual([]);
  });

  it("mov-06: a platform that already holds settings under finder's key is refused, and nothing is written", async () => {
    const p = platform();
    p.state.apps.finder = { agentId: "chief-2", studentAgentId: null };
    const refused = await p.run().catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(Refused);
    expect(refused).toMatchObject({
      step: "check",
      message:
        "Both apps.oldname and apps.finder hold settings (agents chief-1, public-1, outbox-1 and chief-2). Delete one set on the platform, or run this again with --replace to keep the earlier one.",
      moved: [],
    });
    expect(p.writes).toEqual([]);
  });

  it("mov-10: with --replace the earlier settings take the place of what finder's key held, and the report names what was displaced", async () => {
    const p = platform();
    const other = {
      agentId: "chief-2",
      studentAgentId: "public-1",
      mcpServerId: 9,
      channelServerIds: { x: 8 },
      note: "of the other set",
    };
    p.state.apps.finder = { ...other };
    const displaced = [
      "the agent chief-2 (agentId)",
      "the tool server 9 (mcpServerId)",
      "the tool server 8 (channelServerIds.x)",
    ];
    const dry = await p.run(true, true);
    expect(p.writes).toEqual([]);
    expect(p.state.apps.finder).toEqual(other);
    expect(dry.displaced).toEqual(displaced);
    const report = await p.run(false, true);
    // Emptied first: the platform merges a write into what is there, so the other set would stay.
    expect(p.writes.slice(0, 2)).toEqual([
      `PUT /api/core/orgs/${P}/metadata/`,
      `PUT /api/core/orgs/${P}/metadata/`,
    ]);
    expect(p.state.apps.finder).toEqual(seed().apps[FROM]);
    expect(p.state.apps.oldname).toBeNull();
    expect(report.displaced).toEqual(displaced);
    expect(report.moved.slice(0, 2)).toEqual([
      "the settings under apps.finder, emptied for the earlier ones",
      "the settings, from apps.oldname to apps.finder",
    ]);
    // Nothing is displaced where finder's key held nothing, or after the move.
    expect((await platform().run(false, true)).displaced).toEqual([]);
    expect((await p.run(false, true)).displaced).toEqual([]);
  });

  it("mov-11: the people who asked not to be contacted are carried into finder's scope with the mark, once however often it runs, and nobody else is", async () => {
    const found = { platform: "instagram", handle: "cy" };
    const p = platform({
      people: [
        {
          id: "a",
          name: "Ada",
          primary_email: "ada@example.com",
          emails: ["ada@example.com"],
          organization: "school-1",
          metadata: { opted_out: true, opted_out_at: "2026-11-02T10:00:00Z", gpa: 3.4 },
        },
        { id: "b", name: "Bo", metadata: {} },
        {
          id: "c",
          name: "Cy",
          unique_id: "ig:cy",
          primary_email: null,
          metadata: { opted_out: true, found },
        },
        { id: "d", name: "Di", primary_email: "di@example.com", metadata: { opted_out: true } },
        { id: "e", name: "Eve", metadata: { opted_out: false } },
      ],
      // Di wrote in again after the deploy: the record she has is marked, not doubled.
      finderPeople: [
        {
          id: "f1",
          name: "Di",
          primary_email: "DI@example.com",
          metadata: { entry_term: "Fall 2027" },
        },
      ],
    });
    const before = structuredClone(p.state.people);
    const label = "Do not contact, carried into finder’s scope for 3 of the people under oldname";
    const dry = await p.run(true);
    expect(p.writes).toEqual([]);
    expect(dry.moved[0]).toBe(label);
    // A run cut short after the carry: the second one carries nobody twice.
    p.refuseAt(/PUT .*\/metadata\/$/);
    const stopped = (await p.run().catch((e: unknown) => e)) as Refused;
    expect(stopped.step).toBe("settings");
    expect(stopped.moved).toEqual([label]);
    p.refuseAt(null);
    p.writes.length = 0;
    const report = await p.run();
    expect(p.writes.filter((w) => w.includes("/persons/"))).toEqual([]);
    expect(report.done[0]).toBe(
      "Do not contact, already carried for 3 of the people under oldname",
    );
    expect(p.state.finderPeople).toEqual([
      {
        id: "f1",
        name: "Di",
        primary_email: "DI@example.com",
        metadata: { entry_term: "Fall 2027", opted_out: true, carried_from: "d" },
      },
      {
        id: "f2",
        name: "Ada",
        primary_email: "ada@example.com",
        emails: ["ada@example.com"],
        metadata: {
          opted_out: true,
          opted_out_at: "2026-11-02T10:00:00Z",
          gpa: 3.4,
          carried_from: "a",
        },
      },
      {
        id: "f3",
        name: "Cy",
        unique_id: "ig:cy",
        metadata: { opted_out: true, found, carried_from: "c" },
      },
    ]);
    // The records under the earlier name are as they were.
    expect(p.state.people).toEqual(before);
  });

  it("mov-12: a credential that may not list the platform's keys still finishes, naming the earlier keys as left", async () => {
    for (const dryRun of [true, false]) {
      const p = platform({ keysRefused: true });
      const report = await p.run(dryRun);
      expect(report.moved).toHaveLength(8);
      expect(report.left).toEqual([
        "the keys oldname-tools and oldname-student-tools: this credential may not list keys, so once Re-sync has made finder’s, delete them by hand or run this again with a session token",
      ]);
      expect(report.platformOnly).toHaveLength(2);
    }
  });

  it("mov-10: a stop after --replace still names what was displaced", async () => {
    const p = platform();
    p.state.apps.finder = { agentId: "chief-2" };
    p.refuseAt(/PATCH .*mcp-servers/);
    const stopped = (await p.run(false, true).catch((e: unknown) => e)) as Refused;
    expect(stopped.step).toBe("tool servers");
    expect(stopped.displaced).toEqual(["the agent chief-2 (agentId)"]);
  });

  it("mov-07: a refusal part-way names the step and what had moved, and a second run finishes without doing anything twice", async () => {
    const p = platform();
    p.refuseAt(/PATCH .*mcp-servers\/2\//);
    const refused = (await p.run().catch((e: unknown) => e)) as Refused;
    expect(refused).toBeInstanceOf(Refused);
    expect(refused.step).toBe("tool servers");
    expect(refused.message).toBe("The platform refused (403): Not allowed.");
    expect(refused.moved).toEqual([
      "the settings, from apps.oldname to apps.finder",
      "the public agent, renamed Finder",
      "its greeting, rewritten for Finder",
      "the mail relay, renamed Finder Outbox",
      "tool server 1: its name, its address",
    ]);
    p.refuseAt(null);
    p.writes.length = 0;
    const report = await p.run();
    expect(p.writes).toEqual([
      `PATCH ${AS}/mcp-servers/2/`,
      `PATCH ${AS}/mcp-servers/3/`,
      "PATCH /api/crm/activities/1/",
      "PATCH /api/crm/activities/2/",
      "PATCH /api/crm/activities/3/",
    ]);
    expect(report.done).toEqual([
      "the settings, already under apps.finder",
      "the public agent, already Finder",
      "the mail relay, already Finder Outbox",
      "tool server 1, already finder’s",
    ]);
  });

  it("mov-07: a name the platform took without changing, or a mark it kept, stops the run", async () => {
    const stuck = platform({ stuckAgents: true });
    expect(await stuck.run().catch((e: unknown) => e)).toMatchObject({
      step: "agents",
      message: "The platform answered, but the public agent is still named Oldname.",
    });
    const marks = platform({ stuckNotes: true });
    expect(await marks.run().catch((e: unknown) => e)).toMatchObject({
      step: "the found mark",
      message: "The platform answered, but oldname_found is still on 3 of the CRM app’s notes.",
    });
    // An error that is not the platform's words is passed on as it reads.
    const p = platform();
    p.state.servers[1] = undefined as unknown as Row;
    p.state.servers[2] = undefined as unknown as Row;
    delete p.state.servers[3];
    const call: Call = (method, path, body) =>
      path.includes("/api-tokens/")
        ? Promise.reject(new Error("socket hang up"))
        : p.call(method, path, body);
    const run = moveApp({ platform: P, username: "admin", from: FROM, appUrl: APP_URL, call });
    expect(await run.catch((e: unknown) => e)).toMatchObject({
      step: "keys",
      message: "socket hang up",
    });
  });

  it("mov-08: a greeting an admin rewrote is kept, an agent they renamed keeps its name, and one that is gone is passed over", async () => {
    const p = platform();
    p.state.agents["public-1"] = {
      mentor_name: "Ada",
      proactive_response: "Welcome to Northfield.",
    };
    delete p.state.agents["outbox-1"];
    delete p.state.servers[3];
    const report = await p.run();
    expect(p.state.agents["public-1"]).toEqual({
      mentor_name: "Ada",
      proactive_response: "Welcome to Northfield.",
    });
    expect(report.done).toEqual([
      "the public agent, named Ada by an admin",
      "its greeting, as an admin wrote it",
      "the mail relay, gone from the platform",
      "tool server 3, gone from the platform",
    ]);
    // A default greeting on an agent an admin renamed is still rewritten.
    const q = platform();
    q.state.agents["public-1"].mentor_name = "Ada";
    await q.run();
    expect(q.state.agents["public-1"]).toEqual({
      mentor_name: "Ada",
      proactive_response: studentGreeting("Northfield College"),
    });
  });

  it("mov-09: a platform with nothing under either name is told so, and nothing is written", async () => {
    for (const apps of [
      {},
      { oldname: null },
      { oldname: { emptied: null } },
      { other: { a: 1 } },
    ]) {
      const p = platform({ apps: apps as Record<string, Row | null> });
      const report = await p.run();
      expect(report).toMatchObject({ nothing: true, moved: [], left: [], platformOnly: [] });
      expect(p.writes).toEqual([]);
    }
  });

  it("mov-09: a credential the platform refuses stops the run before anything is read", async () => {
    const call: Call = () => Promise.reject({ status: 401, detail: "Invalid token." });
    const run = moveApp({ platform: P, username: "admin", from: FROM, appUrl: APP_URL, call });
    expect(await run.catch((e: unknown) => e)).toMatchObject({
      step: "read",
      message: "The platform refused (401): Invalid token.",
      moved: [],
    });
  });

  it("reads a platform that keeps no records apart, settings with no agents, and keys answered as a list", async () => {
    const p = platform({
      echo: false,
      keysAsList: true,
      apps: { oldname: { institutionName: "Northfield" } },
      notes: [],
      keys: ["oldname-tools", "finder-tools"],
    });
    const report = await p.run();
    expect(report.moved).toEqual([
      "the settings, from apps.oldname to apps.finder",
      "the key oldname-tools, deleted",
    ]);
    expect(report.platformOnly).toEqual(["the emptied settings key apps.oldname"]);
    expect(p.state.keys).toEqual(["finder-tools"]);
  });

  it("refuses a name that is finder's own or not one lower-case word, and an address that is not https", async () => {
    const p = platform();
    const base = { platform: P, username: "admin", appUrl: APP_URL, call: p.call };
    for (const from of ["finder", "Old", "old name", ""])
      expect(await moveApp({ ...base, from }).catch((e: unknown) => e)).toMatchObject({
        step: "arguments",
      });
    expect(
      await moveApp({ ...base, from: FROM, appUrl: "http://localhost:3000" }).catch(
        (e: unknown) => e,
      ),
    ).toMatchObject({
      step: "arguments",
      message: "The app’s address must be https: the tool endpoints are pointed at it.",
    });
    expect(p.writes).toEqual([]);
  });
});
