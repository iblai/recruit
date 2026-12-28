import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bearerToken,
  callTool,
  describeError,
  errorResult,
  serve,
  textResult,
  validateArgs,
  type Endpoint,
  type ToolResult,
} from "@/lib/mcp/protocol";
import { FINDER_MCP_INFO, FINDER_TOOLS, type ToolContext } from "@/lib/mcp/tools";
import { SCOPE_MISSING } from "@/lib/crm/app";
import { FINDING_ACTORS } from "@/lib/finder/connectors";
import { PLATFORMS, lookGuide } from "@/lib/finder/found";
import { newLandingPage, toWebForm } from "@/lib/finder/landing-pages";
import { fakePlatform, json, toolContext, type Row } from "./lib/mcp/fake-platform";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// ---------------------------------------------------------------- the protocol
type Ctx = { calls: string[] };

const echo: Endpoint<Ctx> = {
  info: { name: "t", title: "Test", version: "1.0.0", instructions: "Echoes." },
  tools: [
    {
      name: "echo",
      description: "Echo back. Second sentence.",
      inputSchema: {
        type: "object",
        properties: { text: { type: "string" }, n: { type: "integer" } },
        required: ["text"],
      },
      annotations: { title: "Echo", readOnlyHint: true },
      handler: async (args, ctx) => {
        ctx.calls.push(String(args.text));
        return args.text === "raw"
          ? errorResult("as given")
          : args.text === "none"
            ? undefined
            : { echoed: args.text };
      },
    },
    {
      name: "boom",
      description: "Throws.",
      inputSchema: { type: "object", properties: {} },
      annotations: { title: "Boom" },
      handler: async () => {
        throw new Error("kaboom");
      },
    },
  ],
  open: async () => ({ calls: [] }),
};

const post = (body: unknown, key = "key-1234") =>
  new Request("https://finder.example.edu/api/mcp/northfield", {
    method: "POST",
    headers: { "content-type": "application/json", ...(key && { authorization: `Bearer ${key}` }) },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const rpc = (id: number, method: string, params?: Row) => ({ jsonrpc: "2.0", id, method, params });
const answer = async (res: Response) => (await res.json()) as Row;

describe("the tool endpoint over Streamable HTTP", () => {
  it("negotiates the protocol and names itself", async () => {
    const res = await serve(
      post(rpc(1, "initialize", { protocolVersion: "2025-03-26" })),
      "northfield",
      echo,
    );
    expect(res.status).toBe(200);
    expect((await answer(res)).result).toEqual({
      protocolVersion: "2025-03-26",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "t", title: "Test", version: "1.0.0" },
      instructions: "Echoes.",
    });
    const old = await serve(
      post(rpc(1, "initialize", { protocolVersion: "1999" })),
      "northfield",
      echo,
    );
    expect((await answer(old)).result.protocolVersion).toBe("2025-06-18");
  });

  it("lists its tools and calls one with a context opened once per request", async () => {
    const opened: Ctx[] = [];
    const endpoint = {
      ...echo,
      open: async () => {
        const ctx = { calls: [] };
        opened.push(ctx);
        return ctx;
      },
    };
    const list = await answer(await serve(post(rpc(1, "tools/list")), "northfield", endpoint));
    expect(list.result.tools).toEqual([
      expect.objectContaining({ name: "echo", annotations: { title: "Echo", readOnlyHint: true } }),
      expect.objectContaining({ name: "boom" }),
    ]);
    expect(opened).toEqual([]);
    const call = (text: string) => rpc(2, "tools/call", { name: "echo", arguments: { text } });
    const res = await answer(
      await serve(post([call("hi"), call("there")]), "northfield", endpoint),
    );
    expect(res).toEqual([
      {
        jsonrpc: "2.0",
        id: 2,
        result: {
          content: [{ type: "text", text: '{\n  "echoed": "hi"\n}' }],
          structuredContent: { echoed: "hi" },
        },
      },
      expect.objectContaining({
        result: expect.objectContaining({ structuredContent: { echoed: "there" } }),
      }),
    ]);
    expect(opened).toEqual([{ calls: ["hi", "there"] }]);
  });

  it("answers tool failures as results the model reads, not JSON-RPC errors", async () => {
    const call = async (name: string, args: unknown, endpoint = echo) =>
      (
        await answer(
          await serve(
            post(rpc(3, "tools/call", { name, arguments: args })),
            "northfield",
            endpoint,
          ),
        )
      ).result as ToolResult;
    expect(await call("echo", { n: 1 })).toEqual(
      errorResult('Invalid arguments: "text" is required'),
    );
    expect((await call("boom", {})).content[0].text).toBe("kaboom");
    expect(await call("echo", { text: "raw" })).toEqual(errorResult("as given"));
    expect((await call("echo", { text: "none" })).structuredContent).toEqual({ ok: true });
    expect(
      (await call("boom", undefined, { ...echo, failure: () => "Said less." })).content[0].text,
    ).toBe("Said less.");
    const shut = { ...echo, open: () => Promise.reject(new Error(SCOPE_MISSING)) };
    expect(await call("echo", { text: "hi" }, shut)).toEqual(errorResult(SCOPE_MISSING));
  });

  it("answers what is not a tool call", async () => {
    const send = async (body: unknown) => serve(post(body), "northfield", echo);
    expect((await answer(await send(rpc(4, "nope")))).error.code).toBe(-32601);
    expect((await answer(await send(rpc(4, "ping")))).result).toEqual({});
    expect((await answer(await send(rpc(4, "resources/list")))).result).toEqual({ resources: [] });
    expect((await answer(await send(rpc(4, "prompts/list")))).result).toEqual({ prompts: [] });
    expect((await answer(await send(rpc(4, "tools/call", { name: "missing" })))).error).toEqual({
      code: -32602,
      message: "Unknown tool: missing",
    });
    expect((await answer(await send(rpc(4, "tools/call", {})))).error.code).toBe(-32602);
    expect((await answer(await send({ id: 4, method: "ping" }))).error.code).toBe(-32600);
    expect((await send({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
    const batch = await send([rpc(5, "ping"), { jsonrpc: "2.0", method: "notifications/x" }]);
    expect(await answer(batch)).toEqual([{ jsonrpc: "2.0", id: 5, result: {} }]);
    expect((await send(Array.from({ length: 11 }, (_, i) => rpc(i, "ping")))).status).toBe(400);
    expect((await send("{")).status).toBe(400);
  });

  it("takes a POST with a key, outside the community platform, and nothing else", async () => {
    const req = (method: string) =>
      new Request("https://finder.example.edu/api/mcp/northfield", { method });
    const get = await serve(req("GET"), "northfield", echo);
    expect([get.status, get.headers.get("allow")]).toEqual([405, "POST"]);
    expect((await serve(req("DELETE"), "northfield", echo)).status).toBe(204);
    expect((await serve(req("PUT"), "northfield", echo)).status).toBe(405);
    const none = await serve(post(rpc(1, "ping"), ""), "northfield", echo);
    expect([none.status, none.headers.get("www-authenticate")]).toEqual([401, "Bearer"]);
    expect((await serve(post(rpc(1, "ping")), "", echo)).status).toBe(401);
    expect((await serve(post(rpc(1, "ping")), "main", echo)).status).toBe(403);
  });

  it("answers 401 and runs nothing when the platform refuses the key while the call opens", async () => {
    const calls: string[] = [];
    for (const status of [401, 403]) {
      const refused = {
        ...echo,
        open: () => Promise.reject(Object.assign(new Error("no"), { status, body: {} })),
      };
      const call = rpc(1, "tools/call", { name: "echo", arguments: { text: "hi" } });
      expect((await serve(post(call), "northfield", refused)).status).toBe(401);
    }
    expect(calls).toEqual([]);
  });
});

describe("arguments and results", () => {
  const schema = {
    type: "object",
    properties: {
      a: { type: "string", enum: ["x", "y"] },
      b: { type: ["integer", "null"] },
      c: { type: "number" },
      d: { type: "boolean" },
      e: { type: "array" },
      f: { type: "object" },
      g: { type: "string", maxLength: 3, pattern: "^\\p{L}+$" },
      h: { description: "anything" },
      i: { type: "custom" },
    },
    required: ["a"],
  };
  it("checks required keys, types, enums, lengths and patterns", () => {
    expect(validateArgs(schema, undefined)).toBe('"a" is required');
    expect(validateArgs(schema, { a: "" })).toBe('"a" is required');
    expect(validateArgs(schema, [])).toBe("arguments must be an object");
    expect(validateArgs(schema, "x")).toBe("arguments must be an object");
    expect(validateArgs(schema, { a: "z" })).toBe('"a" must be one of x, y');
    expect(validateArgs(schema, { a: 1 })).toBe('"a" must be string');
    expect(validateArgs(schema, { a: "x", b: 1.5 })).toBe('"b" must be integer or null');
    expect(validateArgs(schema, { a: "x", c: Number.NaN })).toBe('"c" must be number');
    expect(validateArgs(schema, { a: "x", d: "yes" })).toBe('"d" must be boolean');
    expect(validateArgs(schema, { a: "x", e: {} })).toBe('"e" must be array');
    expect(validateArgs(schema, { a: "x", f: [] })).toBe('"f" must be object');
    expect(validateArgs(schema, { a: "x", g: "abcd" })).toBe('"g" is at most 3 characters');
    expect(validateArgs(schema, { a: "x", g: "a1" })).toBe('"g" is not in the expected format');
    expect(
      validateArgs(schema, {
        a: "x",
        b: null,
        c: 2.5,
        d: false,
        e: [],
        f: {},
        g: "ñá",
        h: 1,
        i: 1,
        j: "extra",
      }),
    ).toBeNull();
  });

  it("wraps values, describes failures, and reads the bearer", () => {
    expect(textResult("hi")).toEqual({ content: [{ type: "text", text: "hi" }] });
    expect(textResult([1])).toEqual({ content: [{ type: "text", text: "[\n  1\n]" }] });
    expect(describeError({ status: 409, body: { detail: "x".repeat(700) } })).toHaveLength(
      "Platform request failed (409): ".length + 600,
    );
    expect(describeError({ status: 500, body: null })).toBe("Platform request failed (500): null");
    expect(describeError("plain")).toBe("plain");
    const req = (auth: string) => new Request("https://x", { headers: { authorization: auth } });
    expect(bearerToken(req("Bearer  abc "))).toBe("abc");
    expect(bearerToken(req("Token abc"))).toBe("");
  });
});

// ------------------------------------------------------------ the endpoint's route
describe("the Chief of Staff's endpoint", () => {
  const route = async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://finder.example.edu");
    vi.resetModules();
    return import("@/app/api/mcp/[tenantKey]/route");
  };
  const params = (tenantKey = "northfield") => ({ params: Promise.resolve({ tenantKey }) });

  it("offers exactly the 28 tools of FR-153, the ten reads marked as reads", async () => {
    fakePlatform();
    const { POST } = await route();
    const { result } = await answer(await POST(post(rpc(1, "tools/list")), params()));
    const tools = result.tools as { name: string; annotations: { readOnlyHint?: boolean } }[];
    const reads = [
      "daily_brief",
      "search_prospects",
      "get_prospect",
      "list_schools",
      "list_funnels",
      "list_applications",
      "list_tasks",
      "list_tags",
      "list_team",
      "list_landing_pages",
    ];
    const writes = [
      "create_prospect",
      "update_prospect",
      "create_school",
      "create_application",
      "move_application",
      "mark_enrolled",
      "mark_withdrawn",
      "update_application",
      "log_activity",
      "complete_task",
      "tag_record",
      "create_landing_page",
      "list_outreach_due",
      "queue_message",
      "shortlist_found_students",
      "enrich_found_prospect",
      "add_found_prospects",
      "queue_event_messages",
    ];
    expect(tools.map((t) => t.name).sort()).toEqual([...reads, ...writes].sort());
    expect(
      tools
        .filter((t) => t.annotations.readOnlyHint)
        .map((t) => t.name)
        .sort(),
    ).toEqual(reads.sort());
    for (const t of FINDER_TOOLS) {
      // Setup and Settings read the first sentence: it ends at a full stop, never inside "e.g.".
      expect(t.description.split(". ")[0]).toMatch(/^.{20,}$/);
      expect(t.description.split(". ")[0]).not.toMatch(/\b(e\.g|i\.e)$/);
      // "The school", never the first finder's "the university"; a school type may be a university.
      expect(t.description).not.toMatch(/the universit|(?<!community )organization|tenant/i);
    }
  });

  it("keeps every description within what a model takes, and the finding tool's tells how to look", () => {
    for (const t of FINDER_TOOLS) expect(t.description.length).toBeLessThanOrEqual(1024);
    const { description, inputSchema } = FINDER_TOOLS.find(
      (t) => t.name === "shortlist_found_students",
    )!;
    expect(description).toMatch(
      /^Propose people found on a channel as a shortlist under Needs you, where a person picks who is kept\. /,
    );
    expect(description).toHaveLength(1015);
    expect(description).toContain("handle (on the Web, the page instead)");
    expect(description).not.toMatch(/students|firecrawl/i);
    expect(description).toContain("50 results at most a call, public posts only");
    expect(description).toContain(lookGuide(PLATFORMS));
    for (const actor of FINDING_ACTORS) {
      expect(description).not.toContain(actor);
      expect(description).not.toContain(actor.replace("/", "--"));
    }
    // A Web person has no handle: the code asks the other four for theirs.
    const { people } = inputSchema.properties as { people: { items: { required: string[] } } };
    expect(people.items.required).toEqual(["name", "platform", "said", "why"]);
  });

  it("describes the two tools that take found people as the contract prints them, word for word (spec 007)", () => {
    const contract = readFileSync(
      "specs/007-web-channel-apify-connectors/contracts/web-person.md",
      "utf8",
    );
    const printed = [...contract.matchAll(/```text\n([\s\S]*?)\n```/g)].map((m) => m[1]);
    for (const [name, length] of [
      ["shortlist_found_students", 1015],
      ["add_found_prospects", 810],
    ] as const) {
      const { description } = FINDER_TOOLS.find((t) => t.name === name)!;
      expect(description).toHaveLength(length);
      expect(printed).toContain(description);
    }
  });

  it("lists its tools from modules the browser can import: no server-only import, the client as types only", () => {
    for (const file of ["lib/mcp/tools.ts", "lib/mcp/student-tools.ts", "lib/mcp/protocol.ts"]) {
      const source = readFileSync(file, "utf8");
      expect(source).not.toMatch(/["'](?:next\/server|next\/headers|server-only)["']/);
      expect(source).not.toMatch(/^import (?!type )[^;]*["']\.\/(?:platform|budget)["']/m);
    }
  });

  it("acts with the presented key, answers 405 and 204, and refuses the community platform", async () => {
    const fake = fakePlatform({ persons: [{ id: "p1", name: "Ada", active: true }] });
    const { POST, GET, DELETE } = await route();
    const res = await POST(
      post(rpc(1, "tools/call", { name: "search_prospects", arguments: {} }), "agent-key"),
      params(),
    );
    expect((await answer(res)).result.structuredContent.count).toBe(1);
    expect(new Set(fake.sent.map((s) => s.auth))).toEqual(new Set(["Api-Token agent-key"]));
    expect((await GET(new Request("https://x/api/mcp/northfield"), params())).status).toBe(405);
    expect(
      (await DELETE(new Request("https://x/api/mcp/northfield", { method: "DELETE" }), params()))
        .status,
    ).toBe(204);
    expect((await POST(post(rpc(1, "ping")), params("main"))).status).toBe(403);
  });

  it("fails every tool with the scope message where the platform can't keep apps apart", async () => {
    fakePlatform({ scope: "" });
    const { POST } = await route();
    const res = await POST(
      post(rpc(1, "tools/call", { name: "list_funnels", arguments: {} })),
      params(),
    );
    expect((await answer(res)).result).toEqual(errorResult(SCOPE_MISSING));
  });

  it("answers 401 to a key the platform refuses, and runs nothing", async () => {
    const fake = fakePlatform({
      fail: (s) =>
        s.path.endsWith("/overview/") ? json({ detail: "Invalid token." }, 403) : undefined,
    });
    const { POST } = await route();
    const res = await POST(
      post(rpc(1, "tools/call", { name: "create_school", arguments: { name: "X" } })),
      params(),
    );
    expect(res.status).toBe(401);
    expect(fake.writes()).toEqual([]);
  });
});

// ------------------------------------------------------------ the record tools
const NOW = new Date("2027-03-10T12:00:00Z");
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();

const stage = (id: number, code: string, name: string, sort_order: number, extra: Row = {}) => ({
  id,
  pipeline: 3,
  code,
  name,
  sort_order,
  probability: 10,
  ...extra,
});
const funnel = {
  id: 3,
  name: "Admissions",
  code: "admissions",
  is_default: true,
  rotten_days: 14,
  stages: [
    stage(13, "applied", "Applied", 2),
    stage(11, "inquiry", "Inquiry", 0),
    stage(15, "enrolled", "Enrolled", 5, { is_won: true }),
    stage(16, "withdrawn", "Withdrawn", 6, { is_lost: true }),
  ],
};
const deal = (id: number, extra: Row = {}) => ({
  id,
  title: `Application ${id}`,
  person: "p1",
  pipeline: 3,
  stage: 11,
  status: "open",
  created_at: ago(30),
  updated_at: ago(1),
  metadata: {},
  ...extra,
});
const ada = {
  id: "p1",
  name: "Ada Park",
  primary_email: "ada@example.edu",
  active: true,
  owner: 7,
  lifecycle_stage: "lead",
  created_at: ago(3),
  metadata: { gpa: 3.9 },
};

const call = async (name: string, args: Row, ctx: ToolContext) =>
  callTool({ info: FINDER_MCP_INFO, tools: FINDER_TOOLS, open: async () => ctx }, name, args, ctx);
const out = (r: ToolResult) => r.structuredContent as Row;
const text = (r: ToolResult) => r.content[0].text;

describe("daily_brief", () => {
  const platform = () =>
    fakePlatform({
      pipelines: [funnel],
      deals: [
        deal(1, { updated_at: ago(20), expected_close_date: "2027-03-20" }),
        deal(2, { stage: 13, updated_at: ago(0), expected_close_date: "2027-04-20" }),
        deal(3, { stage: 15, status: "won" }),
      ],
      activities: [
        { id: 1, title: "Overdue", type: "task", is_done: false, schedule_from: ago(2) },
        {
          id: 2,
          title: "Today",
          type: "call",
          is_done: false,
          schedule_from: "2027-03-10T15:00:00Z",
        },
        {
          id: 3,
          title: "Last evening",
          type: "call",
          is_done: false,
          schedule_from: "2027-03-09T20:00:00Z",
        },
        { id: 4, title: "Unscheduled", type: "note", is_done: false, schedule_from: null },
        {
          id: 5,
          title: "Done",
          type: "call",
          is_done: true,
          schedule_from: "2027-03-10T13:00:00Z",
        },
      ],
      persons: [
        ada,
        { ...ada, id: "p2", created_at: ago(30) },
        { ...ada, id: "p3", created_at: ago(40) },
        { ...ada, id: "p4", active: false },
      ],
    });

  it("counts and lists from the platform's filters, today in UTC until the school sets its zone", async () => {
    const fake = platform();
    const r = out(await call("daily_brief", {}, await toolContext(fake, { now: NOW })));
    expect(r).toMatchObject({
      time_zone: "UTC",
      prospects_total: 3,
      new_inquiries_7d: 1,
      open_applications: 2,
      funnels: [
        {
          funnel: "Admissions",
          stale_after_days: 14,
          total_open: 2,
          stages: [
            { stage: "Inquiry", count: 1 },
            { stage: "Applied", count: 1 },
          ],
        },
      ],
      due_today: { count: 1, first: [expect.objectContaining({ title: "Today", type: "Call" })] },
      overdue: { count: 2 },
      stale_applications: [
        expect.objectContaining({ id: 1, stale: true, stage: "Inquiry", funnel: "Admissions" }),
      ],
      deadlines_next_14_days: { count: 1, first: [expect.objectContaining({ id: 1 })] },
    });
  });

  it("takes today in the school's time zone", async () => {
    const fake = platform();
    const ctx = await toolContext(fake, { now: new Date("2027-03-10T03:00:00Z") });
    ctx.settings = { timeZone: "America/New_York" };
    const r = out(await call("daily_brief", {}, ctx));
    expect(r.time_zone).toBe("America/New_York");
    expect(r.due_today.first.map((a: Row) => a.title)).toEqual(["Last evening"]);
    expect(fake.sent.find((s) => s.query.schedule_from__gte)?.query).toMatchObject({
      schedule_from__gte: "2027-03-09T05:00:00.000Z",
      schedule_from__lte: "2027-03-10T04:59:59.999Z",
    });
  });

  it("stops at the call's budget with a message the agent can read", async () => {
    const r = await call("daily_brief", {}, await toolContext(platform(), { limit: 6 }));
    expect(text(r)).toMatch(/^Stopped at this call's limit of 6 platform requests/);
  });

  it("leaves out a funnel's stale list when it never goes stale", async () => {
    const fake = fakePlatform({
      pipelines: [{ ...funnel, rotten_days: 0 }],
      deals: [deal(1, { updated_at: ago(90) })],
    });
    const r = out(await call("daily_brief", {}, await toolContext(fake)));
    expect(r.stale_applications).toEqual([]);
    expect(r.funnels[0].stale_after_days).toBeNull();
  });
});

const platformWith = fakePlatform;

describe("prospects", () => {
  it("search_prospects asks the platform's search, active records only, and counts", async () => {
    const fake = platformWith({
      persons: [
        { ...ada, metadata: { gpa: 3.9, opted_out: true, email_consent: false, notes: "x" } },
        { ...ada, id: "p2", name: "Bo Lin", primary_email: "bo@example.edu" },
      ],
    });
    const r = out(
      await call(
        "search_prospects",
        { query: "ada", stage: "lead", counselor_id: 7, tag_id: 4, limit: 500 },
        await toolContext(fake),
      ),
    );
    expect(fake.sent[0].query).toMatchObject({
      search: "ada",
      lifecycle_stage: "lead",
      owner: "7",
      tags: "4",
      active: "true",
      ordering: "-created_at",
      page_size: "100",
    });
    expect(r).toEqual({ count: 0, prospects: [] });
    const all = out(await call("search_prospects", { query: "ada" }, await toolContext(fake)));
    expect(all.prospects).toEqual([
      expect.objectContaining({
        id: "p1",
        stage: "Inquiry",
        gpa: 3.9,
        do_not_contact: true,
        email_consent: false,
      }),
    ]);
    expect(all.prospects[0]).not.toHaveProperty("notes");
  });

  it("get_prospect reads the record, its applications and its latest activities", async () => {
    const fake = platformWith({
      pipelines: [funnel],
      persons: [{ ...ada, active: false, organization_name: "Lincoln High" }],
      deals: [deal(1), deal(2, { person: "p9" })],
      activities: [{ id: 1, title: "Called", type: "call", person: "p1", created_at: ago(1) }],
    });
    const r = out(await call("get_prospect", { prospect_id: "p1" }, await toolContext(fake)));
    expect(r.prospect).toMatchObject({ id: "p1", school: "Lincoln High", retired: true });
    expect(r.applications).toEqual([
      expect.objectContaining({ id: 1, stage: "Inquiry", funnel: "Admissions" }),
    ]);
    expect(r.activity_count).toBe(1);
    expect(r.activities).toEqual([expect.objectContaining({ title: "Called", type: "Call" })]);
  });

  it("create_prospect refuses someone known only by a social handle", async () => {
    const fake = platformWith({});
    const ctx = await toolContext(fake);
    for (const args of [
      { name: "Maya @maya.park" },
      { name: "Maya", notes: "Found her as u/future_rn on Reddit" },
      { name: "Maya", school: "https://www.instagram.com/maya.park/" },
      { name: "Maya", intended_program: "see instagram.com/maya" },
    ])
      expect(text(await call("create_prospect", args, ctx))).toMatch(
        /only contact is a social handle comes in only through shortlist_found_students/,
      );
    expect(fake.writes()).toEqual([]);
    // A handle beside an email or a phone is no refusal; a name alone neither.
    expect(out(await call("create_prospect", { name: "Jamie Lee" }, ctx)).created).toBe(true);
    expect(
      out(await call("create_prospect", { name: "Mo @mo_k", phone: "+1 555 0100" }, ctx)).created,
    ).toBe(true);
  });

  it("create_prospect refuses an email on file, naming who has it", async () => {
    const fake = platformWith({ persons: [ada] });
    const r = await call(
      "create_prospect",
      { name: "Ada again", email: "ADA@example.edu" },
      await toolContext(fake),
    );
    expect(text(r)).toBe(
      "Not created. ada@example.edu is already on file: Ada Park (id p1). Use update_prospect or log_activity instead.",
    );
    expect(fake.writes()).toEqual([]);
  });

  it("create_prospect files the person, their school, tags and a note", async () => {
    const fake = platformWith({
      organizations: [{ id: "o1", name: "Lincoln High" }],
      tags: [{ id: 5, name: "Honors" }],
    });
    const r = out(
      await call(
        "create_prospect",
        {
          name: "Bo Lin",
          email: "Bo@Example.edu",
          phone: "+1 555 0100",
          school: "lincoln high",
          intended_program: "Nursing",
          graduation_year: "2027",
          entry_type: "transfer",
          stage: "qualified",
          counselor_id: 8,
          tags: ["Honors", "First-gen"],
          notes: "Met at the fair.",
        },
        await toolContext(fake),
      ),
    );
    expect(fake.posted("persons")).toEqual([
      {
        name: "Bo Lin",
        primary_email: "bo@example.edu",
        contact_numbers: ["+1 555 0100"],
        job_title: "Nursing",
        organization: "o1",
        lifecycle_stage: "qualified",
        owner: 8,
        metadata: { graduation_year: "2027", entry_type: "transfer" },
      },
    ]);
    const id = r.prospect.id;
    expect(fake.writes().map((w) => w.path)).toEqual([
      "/dm/api/crm/persons/",
      `/dm/api/crm/persons/${id}/tags/`,
      "/dm/api/crm/tags/",
      `/dm/api/crm/persons/${id}/tags/`,
      "/dm/api/crm/activities/",
    ]);
    expect(fake.posted("activities")).toEqual([
      {
        type: "note",
        title: "Note",
        comment: "Met at the fair.",
        person: id,
        is_done: true,
        owner: 8,
      },
    ]);
  });

  it("update_prospect never sets what only a person sets", async () => {
    const fake = platformWith({ persons: [ada] });
    const ctx = await toolContext(fake);
    for (const key of [
      "opted_out",
      "opted_out_at",
      "email_consent",
      "email_consent_at",
      "email_consent_by",
      "sms_consent",
      "found",
      "conversations",
    ])
      expect(
        text(
          await call(
            "update_prospect",
            { prospect_id: "p1", name: "X", fields: { gpa: 4, [key]: null } },
            ctx,
          ),
        ),
      ).toMatch(new RegExp(`^Not changed. "${key}" is set by a person only`));
    expect(fake.writes()).toEqual([]);
  });

  it("update_prospect changes the fields given, merging admissions fields", async () => {
    const fake = platformWith({
      persons: [{ ...ada, metadata: { gpa: 3.1, residency: "in_state", city: "Akron" } }],
    });
    const ctx = await toolContext(fake);
    const r = out(
      await call(
        "update_prospect",
        {
          prospect_id: "p1",
          name: "Ada K. Park",
          email: "",
          phone: "",
          intended_program: "Law",
          stage: "opportunity",
          counselor_id: null,
          school: "Kent Prep",
          fields: { gpa: "3.9", residency: "", city: "Dayton" },
        },
        ctx,
      ),
    );
    const [body, patch] = fake.writes().filter((w) => w.method === "PATCH");
    expect(body.body).toEqual({
      name: "Ada K. Park",
      primary_email: "",
      contact_numbers: [],
      job_title: "Law",
      lifecycle_stage: "opportunity",
      owner: null,
      organization: fake.rows.organizations[0].id,
    });
    expect(patch).toMatchObject({
      path: "/dm/api/crm/persons/p1/metadata/",
      body: { gpa: 3.9, residency: null, city: "Dayton" },
    });
    expect(r.prospect).toMatchObject({ gpa: 3.9, city: "Dayton", stage: "Applicant" });
    expect(r.prospect).not.toHaveProperty("residency");
    // Nothing given: the record as it is.
    fake.sent.length = 0;
    expect(out(await call("update_prospect", { prospect_id: "p1", school: "" }, ctx)).updated).toBe(
      true,
    );
    expect(fake.writes()[0].body).toEqual({ organization: null });
    fake.sent.length = 0;
    await call("update_prospect", { prospect_id: "p1" }, ctx);
    expect(fake.sent.map((s) => [s.method, s.path])).toEqual([["GET", "/dm/api/crm/persons/p1/"]]);
  });
});

describe("schools", () => {
  it("list_schools searches names and counts", async () => {
    const fake = platformWith({
      organizations: [
        {
          id: "o1",
          name: "Lincoln High",
          address: { city: "Akron", state: "OH" },
          metadata: { school_type: "high_school" },
          owner: 3,
          tags: [{ id: 1, name: "Feeder" }],
        },
        { id: "o2", name: "Kent Prep" },
      ],
    });
    const r = out(await call("list_schools", { query: "lincoln" }, await toolContext(fake)));
    expect(fake.sent[0].query).toMatchObject({
      name: "lincoln",
      ordering: "name",
      page_size: "50",
    });
    expect(r).toEqual({
      count: 1,
      schools: [
        {
          id: "o1",
          name: "Lincoln High",
          type: "high_school",
          city: "Akron",
          state: "OH",
          counselor_id: 3,
          tags: ["Feeder"],
        },
      ],
    });
    expect(out(await call("list_schools", {}, await toolContext(fake))).schools[0]).toMatchObject({
      name: "Kent Prep",
      type: null,
      city: null,
    });
  });

  it("create_school refuses a name in use, naming it, and files a new one", async () => {
    const fake = platformWith({ organizations: [{ id: "o1", name: "Lincoln High" }] });
    const ctx = await toolContext(fake);
    expect(text(await call("create_school", { name: "LINCOLN HIGH" }, ctx))).toBe(
      'Not created. "Lincoln High" is already on file, id o1: use that one.',
    );
    const r = out(
      await call(
        "create_school",
        { name: "Kent Prep", type: "community_organization", city: "Kent", counselor_id: 2 },
        ctx,
      ),
    );
    expect(fake.posted("organizations")).toEqual([
      {
        name: "Kent Prep",
        address: { city: "Kent" },
        owner: 2,
        metadata: { school_type: "community_organization" },
      },
    ]);
    expect(r.school.name).toBe("Kent Prep");
    await call("create_school", { name: "Plain" }, ctx);
    expect(fake.posted("organizations")[1]).toEqual({
      name: "Plain",
      address: {},
      owner: null,
      metadata: {},
    });
  });
});

describe("applications", () => {
  it("list_funnels gives each funnel's stages in order, with their outcomes", async () => {
    const fake = platformWith({ pipelines: [funnel] });
    const r = out(await call("list_funnels", {}, await toolContext(fake)));
    expect(r.funnels[0]).toMatchObject({
      code: "admissions",
      is_default: true,
      stale_after_days: 14,
    });
    expect(r.funnels[0].stages.map((s: Row) => [s.code, s.outcome])).toEqual([
      ["inquiry", "open"],
      ["applied", "open"],
      ["enrolled", "enrolled"],
      ["withdrawn", "withdrawn"],
    ]);
  });

  it("list_applications filters on the platform by codes and refuses an unknown one", async () => {
    const fake = platformWith({
      pipelines: [funnel],
      deals: [deal(1, { stage: 13, title: "Ada — Nursing · Fall 2027" }), deal(2)],
    });
    const ctx = await toolContext(fake);
    expect(text(await call("list_applications", { funnel_code: "grad" }, ctx))).toMatch(
      /No funnel with code "grad"/,
    );
    expect(text(await call("list_applications", { stage_code: "nope" }, ctx))).toMatch(
      /No stage with code "nope"/,
    );
    fake.sent.length = 0;
    const r = out(
      await call(
        "list_applications",
        {
          funnel_code: "admissions",
          stage_code: "applied",
          status: "open",
          query: "Fall 2027",
          counselor_id: 7,
          prospect_id: "p1",
          school_id: "o1",
        },
        ctx,
      ),
    );
    expect(fake.sent[1].query).toMatchObject({
      search: "Fall 2027",
      pipeline: "3",
      stage: "13",
      status: "open",
      owner: "7",
      person: "p1",
      organization: "o1",
      ordering: "-updated_at",
    });
    expect(r.count).toBe(0);
    const any = out(await call("list_applications", { stage_code: "applied" }, ctx));
    expect(any.applications).toEqual([
      expect.objectContaining({ id: 1, stage: "Applied", status: "Open" }),
    ]);
  });

  it("create_application refuses a platform with no funnel, and an unknown funnel, stage or source", async () => {
    const empty = platformWith({ persons: [ada] });
    expect(
      text(await call("create_application", { prospect_id: "p1" }, await toolContext(empty))),
    ).toBe(
      "This platform has no funnel yet. An admin sets one up under Applications → Set up admissions.",
    );
    const fake = platformWith({
      persons: [ada],
      pipelines: [funnel],
      "lead-sources": [
        { id: 9, code: "web" },
        { id: 4, code: "college_fair" },
      ],
    });
    const ctx = await toolContext(fake);
    expect(
      text(await call("create_application", { prospect_id: "p1", funnel_code: "grad" }, ctx)),
    ).toMatch(/No funnel with code "grad"/);
    expect(
      text(await call("create_application", { prospect_id: "p1", stage_code: "x" }, ctx)),
    ).toBe('Stage "x" is not in funnel "Admissions".');
    expect(
      text(await call("create_application", { prospect_id: "p1", source_code: "radio" }, ctx)),
    ).toBe('Source "radio" doesn\'t exist. Sources: web, college_fair.');
    expect(fake.writes()).toEqual([]);
    const none = platformWith({ persons: [ada], pipelines: [funnel] });
    expect(
      text(
        await call(
          "create_application",
          { prospect_id: "p1", source_code: "radio" },
          await toolContext(none),
        ),
      ),
    ).toMatch(/Sources: none\./);
  });

  it("create_application opens one in the first open stage with its program and source", async () => {
    const fake = platformWith({
      persons: [{ ...ada, organization: "o1" }],
      pipelines: [{ ...funnel, is_default: false }],
      "lead-sources": [{ id: 4, code: "college_fair" }],
    });
    const r = out(
      await call(
        "create_application",
        {
          prospect_id: "p1",
          program: "Nursing",
          term: "Fall 2027",
          source_code: "college_fair",
          est_net_tuition: 12000,
          decision_deadline: "2027-05-01",
          notes: "Strong essay.",
        },
        await toolContext(fake),
      ),
    );
    expect(fake.posted("deals")).toEqual([
      {
        title: "Ada Park — Nursing · Fall 2027",
        person: "p1",
        organization: "o1",
        pipeline: 3,
        stage: 11,
        source: 4,
        owner: 7,
        expected_close_date: "2027-05-01",
        lead_value: "12000",
        description: "Strong essay.",
        metadata: { program: "Nursing", term: "Fall 2027" },
      },
    ]);
    expect(r.application).toMatchObject({ stage: "Inquiry", funnel: "Admissions" });
  });

  it("move_application moves within the funnel and leaves closing to its own tools", async () => {
    const fake = platformWith({ pipelines: [funnel], deals: [deal(1), deal(2, { pipeline: 99 })] });
    const ctx = await toolContext(fake);
    expect(
      text(await call("move_application", { application_id: 1, stage_code: "enrolled" }, ctx)),
    ).toMatch(/Use mark_enrolled/);
    expect(
      text(await call("move_application", { application_id: 1, stage_code: "withdrawn" }, ctx)),
    ).toMatch(/Use mark_withdrawn, with the reason/);
    expect(
      text(await call("move_application", { application_id: 1, stage_code: "nope" }, ctx)),
    ).toMatch(/No stage "nope"/);
    expect(
      text(await call("move_application", { application_id: 2, stage_code: "applied" }, ctx)),
    ).toMatch(/No stage "applied"/);
    expect(fake.writes()).toEqual([]);
    const r = out(
      await call("move_application", { application_id: 1, stage_code: "applied" }, ctx),
    );
    expect(fake.writes()).toEqual([
      expect.objectContaining({ path: "/dm/api/crm/deals/1/move-stage/", body: { stage_id: 13 } }),
    ]);
    expect(r.application).toMatchObject({ stage: "Applied", funnel: "Admissions" });
  });

  it("mark_enrolled closes the application and sets the prospect Enrolled, saying so when that fails", async () => {
    const fake = platformWith({ persons: [ada], deals: [deal(1), deal(2, { person: "gone" })] });
    const ctx = await toolContext(fake);
    expect(out(await call("mark_enrolled", { application_id: 1 }, ctx))).toMatchObject({
      enrolled: true,
    });
    expect(fake.rows.persons[0].lifecycle_stage).toBe("customer");
    expect(text(await call("mark_enrolled", { application_id: 2 }, ctx))).toMatch(
      /^The application was marked enrolled, but the prospect's stage was not set to Enrolled\. Platform request failed \(404\)/,
    );
  });

  it("mark_enrolled says it sends no invitation into the SIS, and no tool sends one (FR-A15, sis-31)", async () => {
    const fake = platformWith({ persons: [ada], deals: [deal(1)] });
    const ctx = await toolContext(fake);
    const tool = FINDER_TOOLS.find((t) => t.name === "mark_enrolled")!;
    expect(tool.description).toMatch(
      /It sends no invitation into the SIS: a person invites the student from the application\.$/,
    );
    expect(out(await call("mark_enrolled", { application_id: 1 }, ctx))).toMatchObject({
      enrolled: true,
      sis: "No invitation sent: a person invites the student into the SIS from the application in finder.",
    });
    expect(fake.writes().map((w) => w.path)).not.toContainEqual(
      expect.stringMatching(/\/invite\//),
    );
    expect(FINDER_TOOLS.map((t) => t.name)).not.toContainEqual(expect.stringMatching(/invit/i));
    // An agent can't write the invitation record either.
    const update = FINDER_TOOLS.find((t) => t.name === "update_application")!;
    expect(update.inputSchema).toMatchObject({ additionalProperties: false });
    expect(Object.keys(update.inputSchema.properties ?? {})).not.toContain("metadata");
  });

  it("mark_withdrawn takes the reason, and the prospect only when asked", async () => {
    const fake = platformWith({
      persons: [ada],
      deals: [deal(1), deal(2), deal(3, { person: "gone" })],
    });
    const ctx = await toolContext(fake);
    expect(
      text(await call("mark_withdrawn", { application_id: 1, reason: "x".repeat(256) }, ctx)),
    ).toMatch(/at most 255/);
    await call("mark_withdrawn", { application_id: 1, reason: "Enrolled elsewhere" }, ctx);
    expect(fake.rows.deals[0]).toMatchObject({ status: "lost", lost_reason: "Enrolled elsewhere" });
    expect(fake.rows.persons[0].lifecycle_stage).toBe("lead");
    await call(
      "mark_withdrawn",
      { application_id: 2, reason: "Cost", withdraw_prospect: true },
      ctx,
    );
    expect(fake.rows.persons[0].lifecycle_stage).toBe("churned");
    expect(
      text(
        await call(
          "mark_withdrawn",
          { application_id: 3, reason: "Cost", withdraw_prospect: true },
          ctx,
        ),
      ),
    ).toMatch(/marked withdrawn, but the prospect's stage was not set to Withdrawn/);
  });

  it("update_application changes what is given: its record, then its fields by merge", async () => {
    const fake = platformWith({
      pipelines: [funnel],
      deals: [deal(1, { metadata: { program: "Law" } })],
    });
    const ctx = await toolContext(fake);
    const r = out(
      await call(
        "update_application",
        {
          application_id: 1,
          title: "New",
          notes: "",
          decision_deadline: null,
          est_net_tuition: null,
          counselor_id: null,
          program: "Nursing",
          financial_aid: true,
        },
        ctx,
      ),
    );
    const [record, fields] = fake.writes();
    expect(record.body).toEqual({
      title: "New",
      description: "",
      expected_close_date: null,
      lead_value: "0",
      owner: null,
    });
    expect(fields).toMatchObject({
      path: "/dm/api/crm/deals/1/metadata/",
      body: { program: "Nursing", financial_aid: true },
    });
    expect(r.application).toMatchObject({
      title: "New",
      program: "Nursing",
      financial_aid: true,
      stage: "Inquiry",
    });
    fake.sent.length = 0;
    await call(
      "update_application",
      { application_id: 1, est_net_tuition: 9000, decision_deadline: "2027-06-01" },
      ctx,
    );
    expect(fake.writes()[0].body).toEqual({
      expected_close_date: "2027-06-01",
      lead_value: "9000",
    });
    fake.sent.length = 0;
    await call("update_application", { application_id: 1 }, ctx);
    expect(fake.writes()).toEqual([]);
  });
});

describe("activities", () => {
  it("log_activity lands on a record: the application's prospect too", async () => {
    const fake = platformWith({ deals: [deal(1, { person: "p9" })] });
    const ctx = await toolContext(fake);
    expect(text(await call("log_activity", { type: "call", title: "Called" }, ctx))).toMatch(
      /Give a prospect_id or an application_id/,
    );
    await call(
      "log_activity",
      {
        type: "note",
        title: "Note",
        notes: "Hi",
        application_id: 1,
        location: "Hall",
        counselor_id: 3,
      },
      ctx,
    );
    await call(
      "log_activity",
      {
        type: "lunch",
        title: "Tour",
        prospect_id: "p1",
        scheduled_for: "2027-03-12T15:00:00Z",
        remind_at: "2027-03-12T14:00:00Z",
      },
      ctx,
    );
    await call(
      "log_activity",
      { type: "call", title: "Called", prospect_id: "p1", done: true },
      ctx,
    );
    expect(fake.posted("activities")).toEqual([
      {
        type: "note",
        title: "Note",
        comment: "Hi",
        person: "p9",
        deal: 1,
        schedule_from: null,
        reminder_at: null,
        location: "Hall",
        owner: 3,
        is_done: true,
      },
      {
        type: "lunch",
        title: "Tour",
        person: "p1",
        deal: null,
        schedule_from: "2027-03-12T15:00:00Z",
        reminder_at: "2027-03-12T14:00:00Z",
        owner: null,
        is_done: false,
      },
      {
        type: "call",
        title: "Called",
        person: "p1",
        deal: null,
        schedule_from: null,
        reminder_at: null,
        owner: null,
        is_done: true,
      },
    ]);
  });

  it("list_tasks asks the platform's windows, soonest first", async () => {
    const fake = platformWith({
      activities: [
        { id: 1, title: "T", type: "task", is_done: false, schedule_from: ago(1), owner: 4 },
      ],
    });
    const ctx = await toolContext(fake, { now: NOW });
    const ask = async (range?: string) => {
      fake.sent.length = 0;
      const r = out(await call("list_tasks", { ...(range && { range }), counselor_id: 4 }, ctx));
      return { r, query: fake.sent[0].query };
    };
    expect((await ask("overdue")).query).toMatchObject({
      is_done: "false",
      owner: "4",
      schedule_from__lte: "2027-03-09T23:59:59.999Z",
      ordering: "schedule_from",
    });
    expect((await ask("today")).query).toMatchObject({
      schedule_from__gte: "2027-03-10T00:00:00.000Z",
      schedule_from__lte: "2027-03-10T23:59:59.999Z",
    });
    expect((await ask("week")).query).toMatchObject({
      schedule_from__lte: "2027-03-16T23:59:59.999Z",
    });
    const all = await ask();
    expect(all.query).not.toHaveProperty("schedule_from__gte");
    expect(all.r).toMatchObject({ range: "all", time_zone: "UTC", count: 1 });
  });

  it("complete_task leaves what a person closes to a person", async () => {
    const fake = platformWith({
      activities: [
        { id: 1, type: "email", title: "Draft", metadata: { follow_up: { channel: "email" } } },
        { id: 2, type: "task", title: "List", metadata: { shortlist: { people: [] } } },
        { id: 3, type: "task", title: "Talk to Ada", metadata: { handoff: { reason: "Aid" } } },
        { id: 4, type: "note", title: "Stage changed" },
        { id: 5, type: "task", title: "Call back" },
      ],
    });
    const ctx = await toolContext(fake);
    const refusals = [];
    for (const id of [1, 2, 3, 4])
      refusals.push(text(await call("complete_task", { activity_id: id }, ctx)));
    expect(refusals).toEqual([
      "Not done. This message waits under Needs you: a person sends it, marks it sent or discards it.",
      "Not done. This shortlist waits under Needs you for a person to review.",
      "Not done. This handoff is the counselor's to close once they have talked.",
      "Not done. The platform's stage note dates the stage and is never changed.",
    ]);
    expect(fake.writes()).toEqual([]);
    expect(out(await call("complete_task", { activity_id: 5 }, ctx))).toMatchObject({
      done: true,
      activity: { done: true },
    });
  });
});

describe("tags, the team and landing pages", () => {
  it("list_tags and tag_record", async () => {
    const fake = platformWith({
      tags: [{ id: 5, name: "Honors", color: "#123456" }],
      persons: [ada],
      organizations: [{ id: "o1", name: "Kent" }],
      deals: [deal(1)],
    });
    const ctx = await toolContext(fake);
    expect(out(await call("list_tags", { query: "hon" }, ctx))).toEqual({
      count: 1,
      tags: [{ id: 5, name: "Honors", color: "#123456" }],
    });
    for (const [record_type, record_id] of [
      ["prospect", "p1"],
      ["school", "o1"],
      ["application", 1],
    ] as const)
      expect(out(await call("tag_record", { record_type, record_id, tag: "Honors" }, ctx))).toEqual(
        { tagged: true, tag: { id: 5, name: "Honors" } },
      );
    expect(fake.writes().map((w) => w.path)).toEqual([
      "/dm/api/crm/persons/p1/tags/",
      "/dm/api/crm/organizations/o1/tags/",
      "/dm/api/crm/deals/1/tags/",
    ]);
  });

  it("list_team searches the members", async () => {
    const team = [
      { id: 3, username: "kim", name: "Kim Lee", email: null, is_admin: false },
      { id: 4, username: "raj", name: "Raj Rao", email: null, is_admin: true },
    ];
    const fake = platformWith({ members: team });
    expect(out(await call("list_team", { query: "kim" }, await toolContext(fake)))).toEqual({
      count: 1,
      team: [team[0]],
    });
  });

  it("list_landing_pages lists the platform's order with each page's sign-ups", async () => {
    const event = { startsAt: "2027-04-03T14:00:00Z", timeZone: "America/New_York" };
    const form = (page: ReturnType<typeof newLandingPage>, id: number, updated_at: string) => ({
      ...toWebForm(page),
      id,
      created_at: ago(9),
      updated_at,
    });
    const fake = platformWith({
      "web-forms": [
        form(newLandingPage({ title: "Open House", published: true, event }), 1, ago(1)),
        form(
          newLandingPage({
            title: "Nursing taster",
            program: "Nursing",
            course: { lessons: [{ title: "One", body: ["Hello."] }] },
          }),
          2,
          ago(2),
        ),
      ],
      submissions: { "open-house": [{ id: "s1" }, { id: "s2" }] },
    });
    const r = out(await call("list_landing_pages", {}, await toolContext(fake)));
    expect(r).toEqual({
      count: 2,
      landing_pages: [
        {
          slug: "open-house",
          title: "Open House",
          published: true,
          url: "https://finder.example.edu/p/northfield/open-house",
          program: null,
          term: null,
          event_starts_at: event.startsAt,
          time_zone: event.timeZone,
          sign_ups: 2,
        },
        expect.objectContaining({
          slug: "nursing-taster",
          published: false,
          program: "Nursing",
          taster_course: true,
          sign_ups: 0,
        }),
      ],
    });
  });

  it("create_landing_page drafts an unpublished page on an existing source and a free address", async () => {
    const fake = platformWith({
      "lead-sources": [
        { id: 9, code: "web" },
        { id: 4, code: "college_fair" },
      ],
    });
    const ctx = await toolContext(fake, { now: NOW });
    expect(
      text(await call("create_landing_page", { title: "Radio Night", source_code: "radio" }, ctx)),
    ).toMatch(/Source "radio" doesn't exist\. Sources: web, college_fair\./);
    const r = out(
      await call(
        "create_landing_page",
        { title: "Fall Open House", term: "Fall 2027", funnel_code: "admissions" },
        ctx,
      ),
    );
    expect(r).toEqual({
      created: true,
      slug: "fall-open-house",
      published: false,
      source: "web",
      url: "https://finder.example.edu/p/northfield/fall-open-house",
      edit_in_app: "https://finder.example.edu/platform/northfield/landing-pages/fall-open-house",
    });
    expect(fake.posted("web-forms")[0]).toMatchObject({
      slug: "fall-open-house",
      is_published: false,
      routing: {
        create_deal: true,
        pipeline_code: "admissions",
        lead_source_code: "web",
        deal_metadata: { term: "Fall 2027" },
      },
    });
    // The address is asked of the platform's search, never fetched.
    expect(
      fake.sent.find((s) => s.path === "/dm/api/crm/web-forms/" && s.method === "GET")?.query
        .search,
    ).toBe("fall-open-house");
    expect(text(await call("create_landing_page", { title: "Fall Open House" }, ctx))).toBe(
      'A landing page at "fall-open-house" already exists. Pick another slug.',
    );
    await call(
      "create_landing_page",
      { title: "Fair Night", source_code: "college_fair", slug: "fair" },
      ctx,
    );
    expect(fake.posted("web-forms")[1]).toMatchObject({
      slug: "fair",
      routing: { lead_source_code: "college_fair" },
    });
  });

  it("create_landing_page routes to no source without a web one, and checks an event, in the school's zone by default", async () => {
    const fake = platformWith({});
    const ctx = await toolContext(fake, { now: NOW });
    const visit = {
      title: "Visit Day",
      event_starts_at: "2027-04-03T10:00:00-04:00",
      event_place: "Hall",
      sign_up_by: "2027-04-01T00:00:00Z",
      event_ends_at: "2027-04-03T12:00:00-04:00",
    };
    expect(text(await call("create_landing_page", visit, ctx))).toMatch(
      /^The page can't be saved: /,
    );
    ctx.settings = { timeZone: "America/New_York" };
    const r = out(
      await call(
        "create_landing_page",
        {
          ...visit,
          headline: "Come see us",
          subheadline: "Tours all day",
          highlights: ["Labs"],
          tags: ["Visit"],
          counselor_id: 4,
          cta_label: "Save my seat",
          stage_code: "inquiry",
          program: "Nursing",
        },
        ctx,
      ),
    );
    expect(r).toMatchObject({ created: true, source: null });
    expect(fake.posted("web-forms")[0]).toMatchObject({
      routing: {
        lead_source_code: "",
        tags: ["Visit"],
        owner: 4,
        stage_code: "inquiry",
        deal_metadata: { program: "Nursing", event: "visit-day" },
      },
      metadata: {
        headline: "Come see us",
        ctaLabel: "Save my seat",
        event: { timeZone: "America/New_York", place: "Hall" },
      },
    });
    expect(text(await call("create_landing_page", { title: "Bad", tags: [""] }, ctx))).toMatch(
      /^The page can't be saved: /,
    );
  });
});
