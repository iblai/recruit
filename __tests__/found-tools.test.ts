import { afterEach, describe, expect, it, vi } from "vitest";
import { callTool, type ToolResult } from "@/lib/mcp/protocol";
import { FINDER_MCP_INFO, FINDER_TOOLS, type ToolContext } from "@/lib/mcp/tools";
import { SHORTLIST_HOLDER, webIdOf } from "@/lib/finder/found";
import { fakePlatform, toolContext, type Row } from "./lib/mcp/fake-platform";

afterEach(() => vi.unstubAllGlobals());

const NOW = new Date("2027-03-10T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
const BASIS = "They posted in public that they want to study nursing with us.";
const text = (r: ToolResult) => r.content[0].text;
const out = (r: ToolResult) => r.structuredContent as Row;
const run = async (name: string, args: Row, ctx: ToolContext) =>
  callTool({ info: FINDER_MCP_INFO, tools: FINDER_TOOLS, open: async () => ctx }, name, args, ctx);

const maya = {
  name: "Maya Park",
  platform: "reddit",
  handle: "u/Maya_P",
  said: "Starting my nursing prerequisites this fall.",
  why: "Plans to study nursing in Ohio.",
};
let ids = 0;
const list = (people: Row[], at = ago(1), extra: Row = {}, done = false) => ({
  id: ++ids,
  type: "task",
  created_at: at,
  is_done: done,
  organization: "holder",
  metadata: {
    other: 1,
    shortlist: {
      criteria: "Nursing students in Ohio",
      source: "r/nursing",
      basis: "b",
      at,
      people,
      ...extra,
    },
  },
});
const passedOn = (days: number, passed: string[]) => {
  const a = list([], ago(days), {}, true);
  return { ...a, metadata: { ...a.metadata, passed } };
};

async function platform({
  activities = [] as Row[],
  persons = [] as Row[],
  basis = BASIS,
  channels = undefined as Row | undefined,
} = {}) {
  const fake = fakePlatform({
    now: NOW.toISOString(),
    settings: { foundBasis: basis, ...(channels && { channels }) },
    activities,
    persons,
  });
  const ctx = await toolContext(fake, { now: NOW });
  const call = async (args: Row = {}) =>
    run(
      "shortlist_found_students",
      { criteria: "Nursing students in Ohio", source: "r/nursing", people: [maya], ...args },
      ctx,
    );
  const made = () => fake.posted("activities");
  const patched = () => fake.writes().filter((w) => w.method === "PATCH");
  return { fake, call, made, patched };
}

describe("shortlist_found_students", () => {
  it("saves one task on the holder record with the people, and returns counts only", async () => {
    const { fake, call, made } = await platform();
    const r = out(await call());
    expect(r).toEqual({
      shortlisted: 1,
      already_on_file: 0,
      listed_twice: 0,
      already_waiting: 0,
      passed_over_recently: 0,
      refused: {},
      waits_for: "a person, under Needs you",
    });
    const holder = fake.rows.organizations[0];
    expect(holder.name).toBe(SHORTLIST_HOLDER);
    expect(made()).toEqual([
      {
        type: "task",
        title: "People found: Nursing students in Ohio",
        comment: "1 found on r/nursing, for a person to pick who is kept.",
        organization: holder.id,
        is_done: false,
        metadata: {
          shortlist: {
            criteria: "Nursing students in Ohio",
            source: "r/nursing",
            basis: BASIS,
            at: NOW.toISOString(),
            proposed: 1,
            people: [
              {
                name: "Maya Park",
                platform: "reddit",
                handle: "maya_p",
                said: maya.said,
                why: maya.why,
              },
            ],
          },
        },
      },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/maya/i);
  });

  it("saves nothing until an admin wrote why the school may contact people it finds", async () => {
    const { call, made } = await platform({ basis: "short" });
    expect(text(await call())).toBe(
      "Nothing saved. An admin must first write, in Settings → Connectors, why the school may contact people it finds, in 10 to 300 characters.",
    );
    expect(made()).toEqual([]);
  });

  it("refuses bad criteria, source and list sizes", async () => {
    const { call, made } = await platform();
    expect(text(await call({ criteria: "nurses" }))).toMatch(/10 to 300/);
    expect(text(await call({ source: "r" }))).toMatch(/3 to 200/);
    expect(text(await call({ people: [] }))).toMatch(/1 to 50/);
    expect(text(await call({ people: Array(51).fill(maya) }))).toMatch(/1 to 50/);
    expect(made()).toEqual([]);
  });

  it("refuses each bad candidate by its sentence, skips repeats and anyone waiting, and ignores a claimed record", async () => {
    const waiting = list([{ ...maya, handle: "ola_k", name: "Ola" }]);
    const { call, made } = await platform({ activities: [waiting] });
    const r = out(
      await call({
        people: [
          {
            ...maya,
            on_file: "00000000-0000-4000-8000-000000000009",
            email: "m@x.edu",
            profile_url: "https://evil",
          },
          { ...maya, handle: "MAYA_P" },
          { ...maya, handle: "ola_k" },
          { ...maya, platform: "tiktok" },
          { ...maya, said: "" },
        ],
      }),
    );
    expect(r).toMatchObject({
      shortlisted: 1,
      listed_twice: 1,
      already_waiting: 1,
      refused: {
        "The channel is one of: instagram, reddit, x, youtube, web.": 1,
        '"said" is missing.': 1,
      },
    });
    const kept = made()[0].metadata.shortlist.people;
    expect(kept).toEqual([expect.not.objectContaining({ on_file: expect.anything() })]);
    expect(JSON.stringify(kept)).not.toMatch(/evil|m@x\.edu/);
  });

  it("refuses a person on a channel that is switched off, before their own checks, and keeps the others", async () => {
    const { call, made } = await platform({ channels: { reddit: false } });
    const r = out(
      await call({
        people: [
          maya,
          { ...maya, handle: "not a handle" },
          { ...maya, platform: "instagram", handle: "maya.park" },
        ],
      }),
    );
    expect(r).toMatchObject({
      shortlisted: 1,
      refused: { "Reddit is switched off in Settings → Connectors.": 2 },
    });
    expect(made()[0].metadata.shortlist.people).toEqual([
      expect.objectContaining({ platform: "instagram", handle: "maya.park" }),
    ]);
  });

  it("reads the four social channels on and the Web off while no switch was ever moved", async () => {
    const { call } = await platform();
    const on = ["instagram", "reddit", "x", "youtube"].map((p, i) => ({
      ...maya,
      platform: p,
      handle: `maya_p${i}`,
    }));
    const r = out(await call({ people: [...on, { ...maya, platform: "web" }] }));
    expect(r).toMatchObject({
      shortlisted: 4,
      refused: { "Web is switched off in Settings → Connectors.": 1 },
    });
  });

  it("marks someone already on file by the exact handle, and keeps them in the list", async () => {
    const { fake, call, made } = await platform({
      persons: [
        { id: "00000000-0000-4000-8000-000000000002", unique_id: "reddit:maya_pa" },
        { id: "00000000-0000-4000-8000-000000000001", unique_id: "reddit:maya_p" },
      ],
    });
    expect(out(await call())).toMatchObject({ shortlisted: 1, already_on_file: 1 });
    expect(
      fake.sent.filter((s) => s.path.endsWith("/persons/")).map((s) => s.query.search),
    ).toEqual(["reddit:maya_p"]);
    expect(made()[0].metadata.shortlist.people).toEqual([
      expect.objectContaining({ on_file: "00000000-0000-4000-8000-000000000001" }),
    ]);
  });

  it("empties and closes a shortlist nobody reviewed in 14 days, then counts what is left open", async () => {
    const old = list([maya], ago(15), { proposed: 1 });
    const fresh = Array.from({ length: 4 }, () => list([]));
    const { call, patched, made } = await platform({ activities: [old, ...fresh] });
    expect(out(await call())).toMatchObject({ shortlisted: 1 });
    expect(patched()).toEqual([
      expect.objectContaining({
        path: `/dm/api/crm/activities/${old.id}/`,
        body: {
          is_done: true,
          metadata: {
            other: 1,
            shortlist: {
              criteria: "Nursing students in Ohio",
              source: "r/nursing",
              basis: "b",
              at: old.created_at,
              proposed: 1,
              people: [],
              expired: true,
            },
          },
        },
      }),
    ]);
    expect(made()).toHaveLength(1);
    // Five waiting: nothing more until a person reviews one.
    const full = await platform({ activities: Array.from({ length: 5 }, () => list([])) });
    expect(text(await full.call())).toMatch(/5 shortlists are waiting/);
    expect(full.made()).toEqual([]);
  });

  it("empties one closed by hand with people still in it, and does so even with finding off", async () => {
    const ticked = list([maya], ago(20), {}, true);
    const reviewed = list([], ago(30), {}, true);
    const young = list([maya], ago(13.9), {}, false);
    const off = await platform({ activities: [ticked, reviewed, young], basis: "" });
    expect(text(await off.call())).toMatch(/Settings → Connectors/);
    expect(off.patched().map((w) => [w.path, w.body?.metadata?.shortlist])).toEqual([
      [
        `/dm/api/crm/activities/${ticked.id}/`,
        expect.objectContaining({ people: [], expired: true }),
      ],
    ]);
  });

  it("stops at 200 proposed a day, counting shortlists already reviewed", async () => {
    const recent = [
      list([], ago(0.5), { proposed: 150 }, true),
      list([], ago(0.2), { proposed: 49 }),
      // Before the last 24 hours: not counted.
      list([], ago(1.5), { proposed: 100 }),
    ];
    const { call, made } = await platform({ activities: recent });
    expect(out(await call({ people: [maya, { ...maya, handle: "ola_k" }] }))).toMatchObject({
      shortlisted: 1,
      refused: { "The platform's limit of 200 students found a day is reached.": 1 },
    });
    expect(made()).toHaveLength(1);
    const none = await platform({ activities: [list([], ago(0.5), { proposed: 200 })] });
    expect(text(await none.call())).toMatch(/^Nothing saved: nobody could be kept\./);
    expect(none.made()).toEqual([]);
  });
});

describe("shortlist_found_students on X and YouTube", () => {
  it("takes each by the channel's own handle, and keeps a YouTube comment's link", async () => {
    const { call, made } = await platform();
    const r = out(
      await call({
        people: [
          { ...maya, platform: "x", handle: "@Maya_P" },
          {
            ...maya,
            platform: "youtube",
            handle: "@maya.p",
            post_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&lc=UgxKREWq&si=track",
          },
          // A hyphen is no part of a handle on X.
          { ...maya, platform: "x", handle: "maya-p" },
        ],
      }),
    );
    expect(r).toMatchObject({ shortlisted: 2, refused: { "The handle is not a handle on X.": 1 } });
    expect(made()[0].metadata.shortlist.people).toEqual([
      expect.objectContaining({ platform: "x", handle: "maya_p" }),
      expect.objectContaining({
        platform: "youtube",
        handle: "maya.p",
        post_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&lc=UgxKREWq",
      }),
    ]);
  });
});

describe("shortlist_found_students on the Web (spec 007)", () => {
  const PAGE = "https://forum.example.com/t/bookkeeping-courses?page=2";
  const rosa = {
    name: "Rosa Alvarez",
    platform: "web",
    post_url: `${PAGE}#post-7`,
    said: "I run a small shop and want a bookkeeping course.",
    why: "Asks about bookkeeping courses.",
  };
  const omar = { ...rosa, name: "Omar Haddad", said: "Same here, evenings only." };
  const web = { channels: { web: true } };

  it("takes a person by their name and the page they wrote on, beside the other channels' people", async () => {
    const { fake, call, made } = await platform(web);
    expect(out(await call({ people: [rosa, omar, maya] }))).toMatchObject({
      shortlisted: 3,
      refused: {},
    });
    expect(made()[0].metadata.shortlist.people).toEqual([
      { ...rosa, post_url: PAGE },
      { ...omar, post_url: PAGE },
      expect.objectContaining({ platform: "reddit", handle: "maya_p" }),
    ]);
    expect(
      fake.sent.filter((s) => s.path.endsWith("/persons/")).map((s) => s.query.search),
    ).toEqual([webIdOf(PAGE, rosa.name), webIdOf(PAGE, omar.name), "reddit:maya_p"]);
  });

  it("refuses and counts a handle, a page that isn't one, and a page on a social channel's site", async () => {
    const { call, made } = await platform(web);
    const r = out(
      await call({
        people: [
          rosa,
          { ...rosa, handle: "@rosa" },
          { ...rosa, post_url: undefined },
          { ...rosa, post_url: "http://forum.example.com/t/1" },
          { ...rosa, post_url: "https://old.reddit.com/r/smallbusiness/comments/1/" },
          { ...rosa, said: "" },
          // The four social channels still need their handle.
          { ...maya, handle: undefined },
        ],
      }),
    );
    expect(r).toMatchObject({
      shortlisted: 1,
      refused: {
        "A person found on the Web has no handle: give the page they wrote on.": 1,
        "The page is not an https address anyone can open.": 2,
        "That page is on Reddit, not the Web: nobody is proposed from it as found on the Web.": 1,
        '"said" is missing.': 1,
        "The handle is not a handle on Reddit.": 1,
      },
    });
    expect(made()[0].metadata.shortlist.people).toHaveLength(1);
  });

  it("decides on file, waiting, passed over and listed twice on the page and the name", async () => {
    const id = webIdOf(PAGE, rosa.name);
    const waiting = { ...rosa, name: "Wen Li" };
    const passed = { ...rosa, name: "Pat Doe" };
    const { call, made } = await platform({
      ...web,
      persons: [{ id: "00000000-0000-4000-8000-000000000001", unique_id: id }],
      activities: [list([waiting]), passedOn(10, [webIdOf(PAGE, passed.name)])],
    });
    const r = out(
      await call({
        people: [
          rosa,
          { ...rosa, name: "  ROSA   alvarez" },
          { ...waiting, name: "wen li" },
          passed,
          // The same name on another page is someone else.
          { ...passed, post_url: "https://forum.example.com/t/2" },
        ],
      }),
    );
    expect(r).toMatchObject({
      shortlisted: 2,
      already_on_file: 1,
      listed_twice: 1,
      already_waiting: 1,
      passed_over_recently: 1,
      refused: {},
    });
    expect(made()[0].metadata.shortlist.people.map((p: Row) => [p.name, p.on_file])).toEqual([
      ["Rosa Alvarez", "00000000-0000-4000-8000-000000000001"],
      ["Pat Doe", undefined],
    ]);
  });

  it("keeps no email and no phone out of a page's words, and still keeps the person (FR-W15)", async () => {
    const { call, made } = await platform(web);
    const said = "I want a bookkeeping course: rosa@example.com or +1 512 555 0100.";
    expect(out(await call({ people: [{ ...rosa, said }] }))).toMatchObject({
      shortlisted: 1,
      refused: {},
    });
    expect(made()[0].metadata.shortlist.people).toEqual([
      { ...rosa, post_url: PAGE, said: "I want a bookkeeping course: […] or […]." },
    ]);
  });

  it("has create_prospect refuse an email or a phone for someone of a name found on the Web (FR-W16)", async () => {
    const kept = {
      id: "p1",
      name: omar.name,
      metadata: { found: { platform: "web", name: omar.name, post_url: PAGE } },
    };
    const fake = fakePlatform({
      now: NOW.toISOString(),
      settings: {},
      persons: [
        kept,
        { id: "p2", name: "Maya Park", metadata: { found: { ...maya, handle: "maya_p" } } },
      ],
      activities: [list([{ ...rosa, post_url: PAGE }, maya])],
    });
    const ctx = await toolContext(fake, { now: NOW });
    const create = async (args: Row) => run("create_prospect", args, ctx);
    for (const args of [
      { name: " rosa   ALVAREZ ", email: "rosa@example.com" },
      { name: "Rosa Alvarez", phone: "+1 512 555 0100" },
      { name: "Rosa Alvarez", notes: "Write to rosa@example.com" },
      { name: "Omar Haddad", email: "omar@example.com" },
    ])
      expect(text(await create(args))).toBe(
        "Not created. Someone of this name was found on the Web, and no email or phone read on their page is kept. If they gave it themselves, or this is someone else, a person adds them by hand in Prospects.",
      );
    expect(fake.writes()).toEqual([]);
    // Nobody else is stopped: another name, no address, and a name found on another channel.
    for (const args of [
      { name: "Rosa Alvarado", email: "ra@example.com" },
      { name: "Rosa Alvarez" },
      { name: "Maya Park", email: "maya@example.com" },
    ])
      expect(out(await create(args)).created).toBe(true);
  });

  it("has update_prospect add no email or phone to someone found on the Web, and clear one (FR-W16)", async () => {
    const person = (id: string, found?: Row) => ({
      id,
      name: id,
      primary_email: "old@example.com",
      metadata: found ? { found } : {},
    });
    const fake = fakePlatform({
      now: NOW.toISOString(),
      settings: {},
      persons: [person("p1", { platform: "web", name: "Rosa", post_url: PAGE }), person("p2")],
    });
    const ctx = await toolContext(fake, { now: NOW });
    const update = async (args: Row) => run("update_prospect", args, ctx);
    for (const args of [
      { email: "rosa@example.com" },
      { phone: "+1 512 555 0100", stage: "qualified" },
      { fields: { city: "Austin", parent_email: "p@example.com" } },
    ])
      expect(text(await update({ prospect_id: "p1", ...args }))).toBe(
        "Not changed. They were found on the Web, and no email or phone read on their page is kept. If they gave it themselves, a person adds it on their record.",
      );
    expect(fake.writes()).toEqual([]);
    for (const args of [
      { prospect_id: "p1", email: "", phone: "", fields: { parent_email: null } },
      { prospect_id: "p1", stage: "qualified" },
      { prospect_id: "p2", email: "new@example.com" },
    ])
      expect(out(await update(args)).updated).toBe(true);
  });

  it("is refused while the Web is switched off, whatever else is wrong", async () => {
    const { call } = await platform();
    expect(text(await call({ people: [{ ...rosa, handle: "@rosa" }] }))).toContain(
      '"refused":{"Web is switched off in Settings → Connectors.":1}',
    );
  });
});

describe("people a person passed over", () => {
  it("are left out of new shortlists for 90 days, by their handle alone", async () => {
    const { call, made } = await platform({
      activities: [passedOn(10, ["reddit:maya_p", 7 as unknown as string])],
    });
    expect(
      out(await call({ people: [maya, { ...maya, handle: "ola_k", name: "Ola" }] })),
    ).toMatchObject({
      shortlisted: 1,
      passed_over_recently: 1,
    });
    expect(made()[0].metadata.shortlist.people.map((p: Row) => p.handle)).toEqual(["ola_k"]);
  });

  it("are forgotten after 90 days: the handles go and they may be proposed again", async () => {
    const old = passedOn(91, ["reddit:maya_p"]);
    const { call, patched } = await platform({ activities: [old] });
    expect(out(await call())).toMatchObject({ shortlisted: 1, passed_over_recently: 0 });
    expect(patched()).toEqual([
      expect.objectContaining({
        path: `/dm/api/crm/activities/${old.id}/`,
        body: { metadata: { other: 1, shortlist: expect.any(Object) } },
      }),
    ]);
  });
});

describe("enrich_found_prospect", () => {
  const FOUND = {
    platform: "reddit",
    handle: "maya_p",
    said: "Starting my nursing prerequisites this fall.",
    source: "r/nursing",
    basis: "b",
    at: ago(3),
  };
  const student = (extra: Row = {}) => ({
    id: "p1",
    name: "Maya Park",
    active: true,
    job_title: "",
    owner: 7,
    metadata: { city: "Columbus", found: FOUND },
    ...extra,
  });

  async function setup(person: Row, basis = BASIS) {
    const fake = fakePlatform({
      now: NOW.toISOString(),
      settings: { foundBasis: basis },
      persons: [person],
    });
    const ctx = await toolContext(fake, { now: NOW });
    const call = (args: Row) => run("enrich_found_prospect", { prospect_id: "p1", ...args }, ctx);
    return { fake, call };
  }

  it("saves what the profile shows over an earlier read, and fills only the empty fields", async () => {
    const { fake, call } = await setup(
      student({
        metadata: {
          city: "Columbus",
          found: { ...FOUND, profile: { bio: "Old", school: "Kent", at: ago(9) } },
        },
      }),
    );
    const r = out(
      await call({
        bio: "Pre-nursing, class of 2027",
        city: "Dayton",
        state: "OH",
        program: "Nursing",
        website: "https://linktr.ee/maya?utm_source=ig",
        interests: ["anatomy"],
        posts: [
          {
            said: "Got into A&P!",
            post_url: "https://www.reddit.com/r/nursing/comments/abc/x/?share_id=1",
          },
        ],
      }),
    );
    expect(r).toEqual({
      enriched: true,
      added: ["bio", "city", "state", "program", "website", "interests", "posts"],
      filled_where_empty: ["state", "program"],
    });
    const [profile, program] = fake.writes().filter((w) => w.method === "PATCH");
    expect(profile).toMatchObject({
      path: "/dm/api/crm/persons/p1/metadata/",
      body: {
        found: {
          profile: {
            bio: "Pre-nursing, class of 2027",
            website: "https://linktr.ee/maya",
            city: "Dayton",
            state: "OH",
            // What this read did not find is cleared, not left from an older one.
            school: null,
            program: "Nursing",
            graduation_year: null,
            interests: ["anatomy"],
            posts: [
              {
                said: "Got into A&P!",
                post_url: "https://www.reddit.com/r/nursing/comments/abc/x/",
              },
            ],
            at: NOW.toISOString(),
          },
        },
        state: "OH",
      },
    });
    expect(fake.rows.persons[0].metadata.found).toMatchObject({
      handle: "maya_p",
      profile: { bio: "Pre-nursing, class of 2027" },
    });
    expect(fake.rows.persons[0].metadata.found.profile).not.toHaveProperty("school");
    expect(program.body).toEqual({ job_title: "Nursing" });
    expect(fake.posted("activities")).toEqual([
      expect.objectContaining({
        type: "note",
        title: "Read their public Reddit profile",
        comment: "Saved from their profile: bio, city, state, program, website, interests, posts.",
        person: "p1",
        owner: 7,
        is_done: true,
      }),
    ]);
  });

  it("saves nothing for anyone whose profile may not be read", async () => {
    const cases: [Row, string, RegExp][] = [
      [student(), "", /Settings → Connectors/],
      [student({ active: false }), BASIS, /retired by a merge/],
      [
        student({ metadata: { found: { source: "a list", basis: "b", at: ago(1) } } }),
        BASIS,
        /only from that channel/,
      ],
      [student({ metadata: { opted_out: true, found: FOUND } }), BASIS, /nothing more is gathered/],
      [
        student({
          metadata: {
            found: {
              platform: "web",
              name: "Maya Park",
              post_url: "https://forum.example.com/t/1",
              source: "the open web",
              basis: "b",
              at: ago(1),
            },
          },
        }),
        BASIS,
        /^Nothing saved\. A person found on the Web is not looked up beyond the page they wrote on\.$/,
      ],
    ];
    for (const [person, basis, why] of cases) {
      const { fake, call } = await setup(person, basis);
      expect(text(await call({ bio: "x" }))).toMatch(why);
      expect(fake.writes()).toEqual([]);
    }
  });

  it("refuses a link that is not theirs to give, and a read with nothing in it", async () => {
    const { fake, call } = await setup(
      student({ job_title: "Nursing", metadata: { found: FOUND } }),
    );
    expect(text(await call({ website: "http://linktr.ee/maya" }))).toMatch(/not an https link/);
    expect(
      text(await call({ posts: [{ said: "hi", post_url: "https://evil.example/r/nursing" }] })),
    ).toMatch(/not an https link on Reddit/);
    expect(text(await call({}))).toMatch(/Nothing was read/);
    expect(fake.writes()).toEqual([]);
    // A program they have already is kept.
    expect(out(await call({ program: "Law", graduation_year: "2028" }))).toMatchObject({
      filled_where_empty: ["graduation_year"],
    });
  });
});
