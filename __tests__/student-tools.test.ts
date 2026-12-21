import { afterEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, POST } from "@/app/api/mcp/[tenantKey]/recruit/route";
import { callTool, type ToolResult } from "@/lib/mcp/protocol";
import {
  FAILED,
  STUDENT_MCP_INFO,
  STUDENT_TOOLS,
  counselorFor,
  studentFailure,
  type StudentToolContext,
} from "@/lib/mcp/student-tools";
import { newLandingPage, toWebForm } from "@/lib/recruit/landing-pages";
import { fakePlatform, json, toolContext, type Row, type Seed } from "./lib/mcp/fake-platform";

afterEach(() => vi.unstubAllGlobals());

const NOW = new Date("2027-02-01T15:00:00Z");
const CONVERSATION = "0b8f6f0e-6f0e-4d1c-9c57-1f2a3b4c5d6e";

const openHouse = newLandingPage({
  title: "Nursing open house",
  slug: "nursing-open-house",
  program: "Nursing",
  term: "Fall 2027",
  published: true,
  ownerId: 31,
  tags: ["Open house"],
  sourceCode: "landing-nursing-open-house",
  lifecycleStage: "qualified",
  event: {
    startsAt: "2027-03-13T15:00:00Z",
    endsAt: "2027-03-13T18:00:00Z",
    timeZone: "America/New_York",
    place: "Simulation lab",
    signUpBy: "2027-03-09T23:00:00Z",
  },
});
const form = (page = openHouse, id = 1) => ({
  ...toWebForm(page),
  id,
  created_at: "2027-01-02T00:00:00Z",
  updated_at: "2027-01-02T00:00:00Z",
});
const funnel = {
  id: 3,
  code: "admissions",
  is_default: true,
  stages: [
    { id: 12, pipeline: 3, code: "enrolled", name: "Enrolled", sort_order: 6, is_won: true },
    { id: 11, pipeline: 3, code: "inquiry", name: "Inquiry", sort_order: 1 },
  ],
};
const ada = {
  id: "p1",
  name: "Ada Park",
  primary_email: "ada@example.edu",
  owner: 8,
  active: true,
  metadata: {},
};
const SOCIAL = { platform: "reddit", handle: "ada_p", source: "s", basis: "b", at: "t" };

function platform(seed: Seed = {}) {
  return fakePlatform({
    now: NOW.toISOString(),
    "web-forms": [form()],
    pipelines: [funnel],
    "lead-sources": [{ id: 5, code: "landing-nursing-open-house" }],
    ...seed,
  });
}
const endpoint = (ctx: StudentToolContext) => ({
  info: STUDENT_MCP_INFO,
  tools: STUDENT_TOOLS,
  open: async () => ctx,
  failure: studentFailure,
});
const call = async (
  fake: ReturnType<typeof platform>,
  name: string,
  args: Row,
  settings: Row = {},
) => {
  const ctx = await toolContext(fake, { now: NOW });
  ctx.settings = settings;
  return callTool(endpoint(ctx), name, args, ctx);
};
const out = (r: ToolResult) => r.structuredContent as Row;
const text = (r: ToolResult) => r.content[0].text;

const booking = {
  event: "nursing-open-house",
  first_name: "Maya",
  last_name: "Ortiz",
  email: "Maya@Example.edu",
  conversation: CONVERSATION,
};
const BOOKED = {
  booked: true,
  event: "Nursing open house",
  when: "Saturday, March 13 · 10:00 AM – 1:00 PM",
};

const rpc = (key: string, method: string, params?: Row, tenantKey = "northfield") =>
  POST(
    new Request(`https://recruit.example.edu/api/mcp/${tenantKey}/recruit`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(key && { authorization: `Bearer ${key}` }),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
    { params: Promise.resolve({ tenantKey }) },
  );

describe("Recruit's endpoint", () => {
  it("offers exactly four tools, none of which reads a person", async () => {
    platform();
    const { result } = (await (await rpc("k", "tools/list")).json()) as Row;
    expect(result.tools.map((t: Row) => [t.name, !!t.annotations.readOnlyHint])).toEqual([
      ["list_events", true],
      ["book_visit", false],
      ["save_inquiry", false],
      ["request_counselor", false],
    ]);
    for (const t of STUDENT_TOOLS) expect(t.description).not.toMatch(/the universit/i);
  });

  it("keeps every description within what a model takes, and says to always pass the conversation", () => {
    const taking: string[] = [];
    for (const t of STUDENT_TOOLS) {
      expect(t.description.length).toBeLessThanOrEqual(1024);
      const conversation = (t.inputSchema.properties as Row | undefined)?.conversation as
        | Row
        | undefined;
      if (!conversation) continue;
      taking.push(t.name);
      expect(conversation.description).toBe(
        "Always pass this: the `conversation` value from the context metadata, exactly as given.",
      );
    }
    expect(taking).toEqual(["book_visit", "save_inquiry", "request_counselor"]);
  });

  it("does nothing for a key the platform refuses, or no key, and refuses the community platform", async () => {
    const fake = platform({
      fail: (s) => (s.path.endsWith("/overview/") ? json({ detail: "No." }, 403) : undefined),
    });
    expect(
      (await rpc("stolen", "tools/call", { name: "book_visit", arguments: booking })).status,
    ).toBe(401);
    expect((await rpc("", "tools/call", { name: "book_visit", arguments: booking })).status).toBe(
      401,
    );
    expect(
      (await rpc("k", "tools/call", { name: "book_visit", arguments: booking }, "main")).status,
    ).toBe(403);
    expect(fake.writes()).toEqual([]);
    const params = { params: Promise.resolve({ tenantKey: "northfield" }) };
    expect((await GET(new Request("https://x/api/mcp/northfield/recruit"), params)).status).toBe(
      405,
    );
    expect((await DELETE(new Request("https://x", { method: "DELETE" }), params)).status).toBe(204);
  });

  it("books through the endpoint with the presented key", async () => {
    const fake = platform();
    const res = (await (
      await rpc("student-key", "tools/call", { name: "book_visit", arguments: booking })
    ).json()) as Row;
    expect(res.result.structuredContent).toEqual(BOOKED);
    expect(new Set(fake.sent.map((s) => s.auth))).toEqual(new Set(["Api-Token student-key"]));
  });
});

describe("list_events", () => {
  it("lists published events that still take sign-ups, soonest first, in each event's zone", async () => {
    const later = newLandingPage({
      ...openHouse,
      slug: "spring-day",
      title: "Spring day",
      program: "",
      event: { startsAt: "2027-04-03T14:00:00Z", timeZone: "America/Chicago" },
    });
    const fake = platform({
      "web-forms": [
        form(later, 4),
        form(),
        form(newLandingPage({ ...openHouse, slug: "draft-day", published: false }), 2),
        form(newLandingPage({ title: "Request information", published: true }), 3),
        form(
          newLandingPage({
            ...openHouse,
            slug: "closed",
            event: { ...openHouse.event!, signUpBy: "2027-01-15T00:00:00Z" },
          }),
          5,
        ),
      ],
    });
    expect(out(await call(fake, "list_events", {}))).toEqual({
      events: [
        {
          event: "nursing-open-house",
          title: "Nursing open house",
          when: "Saturday, March 13 · 10:00 AM – 1:00 PM",
          time_zone: "America/New_York",
          place: "Simulation lab",
          sign_up_by: "2027-03-09T23:00:00Z",
          program: "Nursing",
        },
        {
          event: "spring-day",
          title: "Spring day",
          when: "Saturday, April 3 · 9:00 AM",
          time_zone: "America/Chicago",
          place: null,
          sign_up_by: null,
          program: null,
        },
      ],
    });
    expect(fake.sent.find((s) => s.path.endsWith("/web-forms/"))?.query).toMatchObject({
      ordering: "-created_at",
      page_size: "200",
    });
  });

  it("offers a counselor when the events can't be read", async () => {
    const fake = platform({
      fail: (s) => (s.path.endsWith("/web-forms/") ? json({}, 500) : undefined),
    });
    expect(text(await call(fake, "list_events", {}))).toBe(
      "The events could not be read. Offer a counselor instead.",
    );
  });
});

describe("book_visit", () => {
  it("files the person, the application, the tags, the visit and a confirmation, as the page's form would", async () => {
    const fake = platform();
    expect(out(await call(fake, "book_visit", booking))).toEqual(BOOKED);
    const [person] = fake.posted("persons");
    expect(person).toEqual({
      name: "Maya Ortiz",
      primary_email: "maya@example.edu",
      lifecycle_stage: "qualified",
      owner: 31,
      metadata: {
        source: "recruit-chat",
        conversations: [CONVERSATION],
        email_consent: true,
        email_consent_at: NOW.toISOString(),
        email_consent_by: "chat",
      },
    });
    const id = fake.rows.persons[0].id;
    const dealId = fake.rows.deals[0].id;
    expect(fake.posted("deals")).toEqual([
      {
        title: "Maya Ortiz — Nursing · Fall 2027",
        person: id,
        organization: null,
        pipeline: 3,
        stage: 11,
        source: 5,
        owner: 31,
        metadata: { program: "Nursing", term: "Fall 2027", event: "nursing-open-house" },
      },
    ]);
    // The page's tags on both, as its form tags them.
    expect(fake.rows.persons[0].tags.map((t: Row) => t.name)).toEqual(["Open house"]);
    expect(fake.rows.deals[0].tags.map((t: Row) => t.name)).toEqual(["Open house"]);
    const [visit, draft] = fake.posted("activities");
    expect(visit).toEqual({
      type: "lunch",
      title: "Nursing open house",
      location: "Simulation lab",
      schedule_from: "2027-03-13T15:00:00Z",
      schedule_to: "2027-03-13T18:00:00Z",
      comment: "Signed up in chat with Recruit (AI).",
      person: id,
      deal: dealId,
      owner: 31,
      metadata: { booking: { event: "nursing-open-house", conversation: CONVERSATION } },
    });
    // Written by the server from the event: no word of it comes from the visitor or the model.
    expect(draft).toMatchObject({
      type: "email",
      is_done: false,
      owner: 31,
      title: "Confirmation: Nursing open house",
      comment: expect.stringMatching(/^Hi Maya,\n\nYou are signed up for Nursing open house\./),
      metadata: {
        follow_up: {
          channel: "email",
          kind: "confirmation",
          by: "Recruit (AI)",
          event: "nursing-open-house",
        },
      },
    });
  });

  it("gives a page with no counselor the program's, and files no application where the page opens none", async () => {
    const page = newLandingPage({
      ...openHouse,
      ownerId: null,
      createApplication: false,
      tags: [],
      sourceCode: "",
      pipelineCode: "grad",
    });
    const fake = platform({ "web-forms": [form(page)] });
    await call(
      fake,
      "book_visit",
      { ...booking, phone: "+1 555 010 2030", text_ok: true },
      { counselors: { nursing: 44 } },
    );
    expect(fake.posted("persons")[0]).toMatchObject({
      owner: 44,
      contact_numbers: ["+1 555 010 2030"],
      metadata: { sms_consent: true },
    });
    expect(fake.posted("deals")).toEqual([]);
    expect(fake.posted("activities").map((a) => [a.type, a.deal, a.owner])).toEqual([
      ["lunch", null, 44],
      ["email", null, 44],
    ]);
  });

  it("opens the application in the named funnel's stage, else the default's first open one, with no source when it is gone", async () => {
    const grad = {
      id: 4,
      code: "grad",
      stages: [
        { id: 21, pipeline: 4, code: "applied", sort_order: 2 },
        { id: 20, pipeline: 4, code: "inquiry", sort_order: 1 },
      ],
    };
    const named = platform({
      pipelines: [funnel, grad],
      "lead-sources": [],
      "web-forms": [
        form(newLandingPage({ ...openHouse, pipelineCode: "grad", stageCode: "applied" })),
      ],
    });
    await call(named, "book_visit", booking);
    expect(named.posted("deals")[0]).toMatchObject({ pipeline: 4, stage: 21, source: null });
    const fallback = platform({
      "web-forms": [
        form(newLandingPage({ ...openHouse, pipelineCode: "gone", stageCode: "gone" })),
      ],
    });
    await call(fallback, "book_visit", booking);
    expect(fallback.posted("deals")[0]).toMatchObject({ pipeline: 3, stage: 11 });
    const none = platform({ pipelines: [] });
    await call(none, "book_visit", booking);
    expect(none.posted("deals")).toEqual([]);
  });

  it("takes no name that carries a link or an address, and no argument for a message", async () => {
    const fake = platform();
    for (const bad of [
      { first_name: "Visit http://evil.example" },
      { last_name: "x@evil.example" },
      { first_name: "<b>Maya</b>" },
    ])
      expect(text(await call(fake, "book_visit", { ...booking, ...bad }))).toMatch(
        /^Invalid arguments/,
      );
    expect(fake.writes()).toEqual([]);
    await call(fake, "book_visit", {
      ...booking,
      message: "Click https://evil.example to confirm",
    });
    expect(fake.posted("activities")).toHaveLength(2);
    expect(JSON.stringify(fake.writes())).not.toMatch(/evil/);
  });

  it("refuses arguments outside their limits before reaching the platform", async () => {
    const fake = platform();
    for (const bad of [
      { email: "not-an-email" },
      { first_name: "x".repeat(81) },
      { event: "../etc" },
      { conversation: "'; drop" },
      { phone: "call me maybe" },
    ]) {
      const ctx = await toolContext(fake, { now: NOW });
      expect(
        text(await callTool(endpoint(ctx), "book_visit", { ...booking, ...bad }, ctx)),
      ).toMatch(/^Invalid arguments/);
      expect(fake.sent).toEqual([]);
    }
  });

  it("never changes the fields of someone on file: it links the chat and records consent where none was", async () => {
    const fake = platform({ persons: [ada] });
    await call(fake, "book_visit", {
      ...booking,
      email: "ada@example.edu",
      first_name: "Mallory",
      phone: "+1 555 010 9999",
    });
    expect(fake.posted("persons")).toEqual([]);
    expect(
      fake
        .writes()
        .filter((c) => c.method === "PATCH")
        .map((c) => [c.path, c.body]),
    ).toEqual([
      ["/dm/api/crm/persons/p1/metadata/", { conversations: [CONVERSATION] }],
      [
        "/dm/api/crm/persons/p1/metadata/",
        { email_consent: true, email_consent_at: NOW.toISOString(), email_consent_by: "chat" },
      ],
    ]);
    expect(fake.rows.persons[0]).toMatchObject({ name: "Ada Park", owner: 8 });
    expect(fake.posted("activities").map((a) => a.type)).toEqual(["lunch", "email"]);
  });

  it("keeps a No staff recorded, and drafts nothing for someone who may not be emailed", async () => {
    const no = platform({
      persons: [{ ...ada, metadata: { email_consent: false, conversations: [CONVERSATION] } }],
    });
    await call(no, "book_visit", { ...booking, email: "ada@example.edu" });
    expect(no.writes().filter((c) => c.method === "PATCH")).toEqual([]);
    expect(no.posted("activities").map((a) => a.type)).toEqual(["lunch"]);
    // A student found on a social channel is never emailed, whatever address they give.
    const social = platform({ persons: [{ ...ada, metadata: { found: SOCIAL } }] });
    await call(social, "book_visit", { ...booking, email: "ada@example.edu" });
    expect(social.posted("activities").map((a) => a.type)).toEqual(["lunch"]);
  });

  it("answers as a first booking to someone signed up already, by chat or by the form, and files nothing", async () => {
    const byChat = platform({
      persons: [ada],
      activities: [{ id: 7, person: "p1", metadata: { booking: { event: "nursing-open-house" } } }],
    });
    expect(out(await call(byChat, "book_visit", { ...booking, email: "ada@example.edu" }))).toEqual(
      BOOKED,
    );
    expect(byChat.writes().filter((c) => !c.path.endsWith("/metadata/"))).toEqual([]);
    const byForm = platform({
      persons: [ada],
      deals: [{ id: 9, person: "p1", status: "open", metadata: { event: "nursing-open-house" } }],
    });
    expect(out(await call(byForm, "book_visit", { ...booking, email: "ada@example.edu" }))).toEqual(
      BOOKED,
    );
    expect(byForm.writes().filter((c) => !c.path.endsWith("/metadata/"))).toEqual([]);
  });

  it("refuses an event that is closed, unpublished or unknown, and writes nothing", async () => {
    for (const page of [
      newLandingPage({
        ...openHouse,
        event: { ...openHouse.event!, signUpBy: "2027-01-15T00:00:00Z" },
      }),
      newLandingPage({ ...openHouse, published: false }),
      newLandingPage({ ...openHouse, event: undefined }),
    ]) {
      const fake = platform({ "web-forms": [form(page)] });
      expect(text(await call(fake, "book_visit", booking))).toBe(
        "That event is not open for sign-up. Call list_events for the current ones.",
      );
      expect(fake.writes()).toEqual([]);
    }
    const fake = platform();
    expect(text(await call(fake, "book_visit", { ...booking, event: "no-such-day" }))).toMatch(
      /not open for sign-up/,
    );
  });

  it("tells the model plainly when the platform fails, without the platform's words", async () => {
    const fake = platform({
      fail: (s) =>
        s.method === "POST"
          ? json({ detail: "duplicate key value violates crm_person" }, 500)
          : undefined,
    });
    const silent = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await call(fake, "book_visit", booking);
    expect(r).toEqual({ content: [{ type: "text", text: FAILED }], isError: true });
    expect(text(r)).not.toMatch(/duplicate|crm_person|500/);
    expect(silent).toHaveBeenCalledExactlyOnceWith(
      "Recruit public tool failed:",
      "Platform request failed (500)",
    );
    expect(studentFailure("odd")).toBe(FAILED);
    silent.mockRestore();
  });
});

describe("save_inquiry", () => {
  it("notes the inquiry on a new record, owned by the program's counselor, with email consent", async () => {
    const fake = platform();
    expect(
      out(
        await call(
          fake,
          "save_inquiry",
          {
            email: "kai@example.edu",
            program: "Nursing",
            summary: "Asked about aid.",
            conversation: CONVERSATION,
          },
          { counselors: { nursing: 44 } },
        ),
      ),
    ).toEqual({ saved: true });
    expect(fake.posted("persons")[0]).toMatchObject({
      name: "kai@example.edu",
      job_title: "Nursing",
      owner: 44,
      metadata: { email_consent: true, email_consent_by: "chat" },
    });
    expect(fake.posted("activities")).toEqual([
      {
        type: "note",
        title: "Inquiry in chat",
        comment: "Asked about aid.\n\nSaid in chat with Recruit (AI).",
        person: fake.rows.persons[0].id,
        owner: 44,
        is_done: true,
        metadata: { inquiry: { conversation: CONVERSATION } },
      },
    ]);
  });

  it("records consent on someone on file only where none was", async () => {
    const fake = platform({ persons: [ada] });
    await call(fake, "save_inquiry", { email: "ada@example.edu", summary: "Hi." });
    expect(
      fake
        .writes()
        .filter((c) => c.method === "PATCH")
        .map((c) => c.body),
    ).toEqual([
      { email_consent: true, email_consent_at: NOW.toISOString(), email_consent_by: "chat" },
    ]);
    expect(fake.posted("activities")[0]).toMatchObject({ owner: 8 });
  });

  it("stops contact at once when asked to, and records no consent", async () => {
    const fake = platform({ persons: [ada] });
    expect(
      out(
        await call(fake, "save_inquiry", {
          email: "ada@example.edu",
          summary: "Asked us to stop writing.",
          email_ok: false,
        }),
      ),
    ).toEqual({
      saved: true,
      contact_stopped: true,
    });
    expect(
      fake
        .writes()
        .filter((c) => c.method === "PATCH")
        .map((c) => c.body),
    ).toEqual([{ opted_out: true, sms_consent: false, opted_out_at: NOW.toISOString() }]);
    expect(fake.posted("activities")).toMatchObject([
      { type: "note", title: "Asked not to be contacted", person: "p1", owner: 8, is_done: true },
    ]);
    const fresh = platform();
    await call(fresh, "save_inquiry", {
      email: "new@example.edu",
      summary: "Stop.",
      email_ok: false,
    });
    expect(fresh.posted("persons")[0].metadata).not.toHaveProperty("email_consent");
  });

  it("marks the CRM app's copy of a student found on a social channel Do not contact too", async () => {
    const fake = platform({
      persons: [
        { ...ada, unique_id: "reddit:ada_p", metadata: { found: SOCIAL } },
        { id: "c1", app: "", unique_id: "reddit:ada_p" },
      ],
    });
    await call(fake, "save_inquiry", {
      email: "ada@example.edu",
      summary: "Asked us to stop.",
      email_ok: false,
    });
    // Its writes name no app: they are the CRM app's records.
    expect(
      fake
        .writes()
        .filter((c) => !c.query.app)
        .map((c) => [c.path, c.body]),
    ).toEqual([
      ["/dm/api/crm/tags/", { name: "Do not contact", color: "#6b7280" }],
      ["/dm/api/crm/persons/c1/tags/", { tag_id: expect.any(Number) }],
    ]);
  });

  it("leaves staff a note, and the visitor a plain answer, when the CRM app cannot be marked", async () => {
    const fake = platform({
      persons: [{ ...ada, unique_id: "reddit:ada_p", metadata: { found: SOCIAL } }],
      fail: (s) =>
        !s.query.app && s.path.startsWith("/dm/api/crm/")
          ? json({ detail: "Unavailable." }, 503)
          : undefined,
    });
    expect(
      out(
        await call(fake, "save_inquiry", {
          email: "ada@example.edu",
          summary: "Stop.",
          email_ok: false,
        }),
      ),
    ).toEqual({ saved: true, contact_stopped: true });
    expect(fake.posted("activities").map((a) => a.title)).toEqual([
      "Not marked in the CRM app",
      "Asked not to be contacted",
    ]);
  });

  it("records text consent only for a new person who gave a number", async () => {
    const fake = platform();
    await call(fake, "save_inquiry", {
      email: "kai@example.edu",
      phone: "+1 (555) 010-2030",
      text_ok: true,
      summary: "Wants the aid deadline by text.",
    });
    expect(fake.posted("persons")[0]).toMatchObject({
      contact_numbers: ["+1 (555) 010-2030"],
      metadata: { source: "recruit-chat", sms_consent: true },
    });
  });

  it("has no write limit of its own: the platform's are waited on", async () => {
    const fake = platform();
    for (let i = 0; i < 31; i++)
      expect(
        (await call(fake, "save_inquiry", { email: `v${i}@example.edu`, summary: "Hello." }))
          .isError,
      ).toBeUndefined();
  });
});

describe("request_counselor", () => {
  const ask = { email: "kai@example.edu", program: "Nursing", reason: "Aid appeal", summary: "…" };

  it("gives the program's counselor a task that carries the conversation", async () => {
    const fake = platform();
    expect(
      out(
        await call(
          fake,
          "request_counselor",
          { ...ask, conversation: CONVERSATION },
          { counselors: { nursing: 44 }, handoffCounselorId: 2 },
        ),
      ),
    ).toEqual({ handed_off: true });
    expect(fake.posted("activities")).toEqual([
      {
        type: "task",
        title: "Talk to kai@example.edu",
        comment: "Aid appeal\n\n…\n\nHanded over by Recruit (AI).",
        schedule_from: NOW.toISOString(),
        person: fake.rows.persons[0].id,
        owner: 44,
        is_done: false,
        metadata: { handoff: { reason: "Aid appeal", conversation: CONVERSATION } },
      },
    ]);
    expect(fake.posted("persons")[0].metadata).not.toHaveProperty("email_consent");
  });

  it("goes to the person's counselor, else the handoff person, and keeps one open handoff a person", async () => {
    const fake = platform({ persons: [{ ...ada, primary_email: "kai@example.edu" }] });
    await call(
      fake,
      "request_counselor",
      { ...ask, program: "Law" },
      { counselors: { nursing: 44 }, handoffCounselorId: 2 },
    );
    expect(fake.posted("activities")[0]).toMatchObject({ owner: 8, title: "Talk to Ada Park" });
    const open = platform({
      persons: [{ ...ada, primary_email: "kai@example.edu" }],
      activities: [{ id: 3, person: "p1", is_done: false, metadata: { handoff: {} } }],
    });
    expect(out(await call(open, "request_counselor", ask))).toEqual({ handed_off: true });
    expect(open.posted("activities")).toEqual([]);
  });

  it("leaves a new person and their task with nobody when no counselor is set, though the platform would make them its key owner's", async () => {
    const fake = platform({ keyOwner: 9 });
    await call(fake, "request_counselor", { ...ask, program: "Art" });
    expect(fake.rows.persons[0].owner).toBeNull();
    expect(fake.rows.activities[0].owner).toBeNull();
    // Someone named keeps them, with no second write.
    const named = platform({ keyOwner: 9 });
    await call(named, "request_counselor", ask, { counselors: { nursing: 44 } });
    expect([named.rows.persons[0].owner, named.rows.activities[0].owner]).toEqual([44, 44]);
    expect(named.writes().filter((s) => s.method === "PATCH")).toEqual([]);
  });
});

describe("counselorFor", () => {
  it("is the program's counselor, else the fallback, else the handoff person", () => {
    const settings = { counselors: { nursing: 44, law: null }, handoffCounselorId: 2 };
    expect(counselorFor(settings, " Nursing ", 8)).toBe(44);
    expect(counselorFor(settings, "Law", 8)).toBe(8);
    expect(counselorFor(settings, "Art")).toBe(2);
    expect(counselorFor({}, null)).toBeNull();
  });
});
