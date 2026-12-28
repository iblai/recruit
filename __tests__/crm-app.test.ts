import { afterEach, describe, expect, it, vi } from "vitest";
import type { Person } from "@/lib/crm/types";
import { DO_NOT_CONTACT_TAG, copyIdOf, syncCrmCopy } from "@/lib/finder/crm-app";
import { webIdOf } from "@/lib/finder/found";
import messages from "@/messages/en.json";

type Row = Record<string, unknown>;
type Sent = { method: string; path: string; auth: string | null; body?: Row };

/** The CRM app's records behind a stubbed fetch, as the platform answers with no `app`. */
function crmApp({ people = [] as Row[], tags = [] as Row[], app = "", attachStatus = 201 } = {}) {
  const sent: Sent[] = [];
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? (JSON.parse(String(init.body)) as Row) : undefined;
    const [where, query = ""] = url.split("?");
    const path = where.replace(/^.*\/api\/crm/, "");
    const auth = new Headers(init.headers).get("Authorization");
    sent.push({ method, path: query ? `${path}?${query}` : path, auth, ...(body && { body }) });
    const q = new URLSearchParams(query);
    if (method === "GET" && path === "/persons/") {
      // A substring match, as the platform's `search` is, a hundred to a page.
      const hits = people.filter((p) => String(p.unique_id).includes(q.get("search") ?? ""));
      const page = Number(q.get("page") ?? 1);
      return json(200, {
        results: hits.slice((page - 1) * 100, page * 100),
        next_page: hits.length > page * 100 ? page + 1 : null,
      });
    }
    if (method === "GET" && path === "/tags/")
      return json(200, {
        results: tags.filter(
          (t) => String(t.name).toLowerCase() === (q.get("name__iexact") ?? "").toLowerCase(),
        ),
      });
    if (method === "POST" && path === "/tags/") return json(201, { id: 100, app, ...body });
    if (method === "POST" && /^\/persons\/[^/]+\/tags\/$/.test(path))
      return json(attachStatus, attachStatus === 201 ? {} : { detail: "Refused." });
    throw new Error(`unexpected ${method} ${url}`);
  });
  return sent;
}

afterEach(() => vi.unstubAllGlobals());

const FOUND = { platform: "reddit", handle: "maya_p", source: "r/nursing", basis: "b", at: "t" };
const found = (metadata: Row = {}, extra: Row = {}) =>
  ({
    id: "r1",
    name: "Maya Park",
    unique_id: "reddit:maya_p",
    tags: [],
    metadata: { found: FOUND, ...metadata },
    ...extra,
  }) as unknown as Person;
const PAGE = "https://forum.example.com/t/bookkeeping-courses?page=2";
const WEB = {
  platform: "web",
  name: "Rosa Alvarez",
  post_url: PAGE,
  profile_url: PAGE,
  said: "I want to learn bookkeeping",
  source: "the open web",
  basis: "b",
  at: "t",
};
const writes = (sent: Sent[]) => sent.filter((c) => c.method !== "GET");
const copy = (tags: Row[] = []) => ({ id: "c2", app: "", unique_id: "reddit:maya_p", tags });

describe("copyIdOf", () => {
  it("is the channel and the checked handle, never the record's editable id", () => {
    expect(copyIdOf(found({}, { unique_id: "SIS-1234" }))).toBe("reddit:maya_p");
    expect(copyIdOf({ metadata: { found: { platform: "instagram", handle: "@Jess.T" } } })).toBe(
      "instagram:jess.t",
    );
    expect(copyIdOf({ metadata: { found: { platform: "reddit", handle: "u/maya_p" } } })).toBe(
      "reddit:maya_p",
    );
  });

  it("is null for anyone not found on a channel, or with a handle the channel can't have", () => {
    expect(copyIdOf({ metadata: { found: { source: "a list" } } })).toBeNull();
    expect(copyIdOf({ metadata: { found: { platform: "tiktok", handle: "maya" } } })).toBeNull();
    expect(copyIdOf({ metadata: { found: { platform: "x", handle: "a b" } } })).toBeNull();
    expect(copyIdOf({ metadata: { found: "reddit:maya_p" } })).toBeNull();
    expect(copyIdOf({ metadata: {} })).toBeNull();
    expect(copyIdOf({})).toBeNull();
  });

  it("is rebuilt for a Web person from the page and the name as found, and from nothing staff edit", () => {
    const id = webIdOf(PAGE, "Rosa Alvarez");
    const edited = { name: "Rosa A. (married)", unique_id: "SIS-1234" };
    expect(copyIdOf(found({ found: WEB }, edited))).toBe(id);
    expect(copyIdOf({ metadata: { found: { ...WEB, profile_url: "https://evil.example" } } })).toBe(
      id,
    );
    for (const gone of [
      { post_url: "http://forum.example.com/t/1" },
      { post_url: "https://x.com/rosa" },
      { post_url: undefined },
      { name: " " },
    ])
      expect(copyIdOf({ metadata: { found: { ...WEB, ...gone } } })).toBeNull();
  });
});

describe("syncCrmCopy", () => {
  it("marks the copy Do not contact once they said stop, with the credential given and no app", async () => {
    const sent = crmApp({ people: [copy()] });
    expect(await syncCrmCopy("Token t0k3n", found({ opted_out: true }))).toEqual({
      copy: "on_file",
      stopped: true,
    });
    expect(sent.every((c) => c.auth === "Token t0k3n" && !/[?&]app=/.test(c.path))).toBe(true);
    expect(writes(sent).map((c) => [c.path, c.body])).toEqual([
      ["/tags/", { name: DO_NOT_CONTACT_TAG, color: "#6b7280" }],
      ["/persons/c2/tags/", { tag_id: 100 }],
    ]);
  });

  it("uses the CRM app's tag when it has one, and takes a tag already attached as done", async () => {
    const tag = { id: 7, app: "", name: "do not contact" };
    const sent = crmApp({ people: [copy()], tags: [tag], attachStatus: 409 });
    expect(await syncCrmCopy("Token t", found({ opted_out: true }))).toEqual({
      copy: "on_file",
      stopped: true,
    });
    expect(writes(sent).map((c) => [c.path, c.body])).toEqual([
      ["/persons/c2/tags/", { tag_id: 7 }],
    ]);
  });

  it("never takes the mark off: turning Do not contact off here writes nothing there", async () => {
    const tag = { id: 7, app: "", name: DO_NOT_CONTACT_TAG };
    const sent = crmApp({ people: [copy([tag])], tags: [tag] });
    expect(await syncCrmCopy("Token t", found())).toEqual({ copy: "on_file", stopped: true });
    expect(await syncCrmCopy("Token t", found({ opted_out: true }))).toEqual({
      copy: "on_file",
      stopped: true,
    });
    expect(writes(sent)).toEqual([]);
  });

  it("walks the pages of substring hits to find the copy", async () => {
    const decoys = Array.from({ length: 120 }, (_, i) => ({
      id: `d${i}`,
      app: "",
      unique_id: `reddit:maya_p${i}`,
      tags: [],
    }));
    const sent = crmApp({ people: [...decoys, copy()] });
    expect(await syncCrmCopy("Token t", found({ opted_out: true }))).toMatchObject({
      copy: "on_file",
    });
    expect(sent.filter((c) => c.path.startsWith("/persons/?")).map((c) => c.path)).toEqual([
      "/persons/?search=reddit%3Amaya_p&page_size=100&page=1",
      "/persons/?search=reddit%3Amaya_p&page_size=100&page=2",
    ]);
    expect(writes(sent).map((c) => c.path)).toEqual(["/tags/", "/persons/c2/tags/"]);
  });

  it("stops at ten pages: a copy past them is not found", async () => {
    const decoys = Array.from({ length: 1001 }, (_, i) => ({
      id: `d${i}`,
      app: "",
      unique_id: `reddit:maya_p${i}`,
      tags: [],
    }));
    const sent = crmApp({ people: [...decoys, copy()] });
    expect(await syncCrmCopy("Token t", found({ opted_out: true }))).toEqual({
      copy: "none",
      stopped: true,
    });
    expect(sent).toHaveLength(10);
  });

  it("writes nothing for someone with no copy, or not found on a channel", async () => {
    const sent = crmApp();
    expect(await syncCrmCopy("Token t", found({ opted_out: true }))).toEqual({
      copy: "none",
      stopped: true,
    });
    const listed = found({ found: { source: "a list" }, opted_out: true });
    expect(await syncCrmCopy("Token t", listed)).toEqual({ copy: "none", stopped: false });
    expect(writes(sent)).toEqual([]);
    expect(sent).toHaveLength(1);
  });

  it("refuses where the platform does not keep the CRM app's records apart, before any write", async () => {
    const sent = crmApp({ people: [{ ...copy(), app: "finder" }] });
    await expect(syncCrmCopy("Token t", found({ opted_out: true }))).rejects.toEqual({
      status: 503,
      detail: messages.prospects.copy.notApart,
      data: undefined,
    });
    expect(writes(sent)).toEqual([]);
    // A tag made where apps are not apart is refused too, after the one write it took to show.
    const older = crmApp({ people: [copy()], app: "finder" });
    await expect(syncCrmCopy("Token t", found({ opted_out: true }))).rejects.toMatchObject({
      status: 503,
    });
    expect(writes(older).map((c) => c.path)).toEqual(["/tags/"]);
  });

  it("carries the platform's refusal and its words, and a lost connection as finder says it", async () => {
    crmApp({ people: [copy()], attachStatus: 403 });
    await expect(syncCrmCopy("Token t", found({ opted_out: true }))).rejects.toEqual({
      status: 403,
      detail: "Refused.",
      data: { detail: "Refused." },
    });
    vi.stubGlobal("fetch", async () => new Response("<html>502</html>", { status: 502 }));
    await expect(syncCrmCopy("Token t", found({ opted_out: true }))).rejects.toEqual({
      status: 502,
      detail: "",
      data: undefined,
    });
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    await expect(syncCrmCopy("Token t", found({ opted_out: true }))).rejects.toEqual({
      status: "FETCH_ERROR",
      detail: messages.crm.network,
      data: undefined,
    });
  });
});

describe("keeping a student found on a social channel (find-19, find-23)", () => {
  type Hit = { method: string; path: string; body?: Row };
  /** The CRM app with the keep path's routes: a copy made, its tag and its once-only note. */
  function keeping({
    people = [] as Row[],
    notes = [] as Row[],
    tags = [] as Row[],
    app = "",
  } = {}) {
    const sent: Hit[] = [];
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      const body = init.body ? (JSON.parse(String(init.body)) as Row) : undefined;
      const [where, query = ""] = url.split("?");
      const path = where.replace(/^.*\/api\/crm/, "");
      sent.push({ method, path: query ? `${path}?${query}` : path, ...(body && { body }) });
      if (method === "GET" && path === "/persons/")
        return json(200, { results: people, next_page: null });
      if (method === "POST" && path === "/persons/")
        return json(201, { id: "c9", app, tags: [], ...body });
      if (method === "GET" && path === "/tags/") return json(200, { results: tags });
      if (method === "POST" && path === "/tags/") return json(201, { id: 7, app, ...body });
      if (method === "POST" && path.endsWith("/tags/")) return json(201, {});
      if (method === "GET" && path === "/activities/") return json(200, { results: notes });
      if (method === "POST" && path === "/activities/") return json(201, { id: 1, ...body });
      throw new Error(`unexpected ${method} ${url}`);
    });
    return sent;
  }
  const said = {
    ...FOUND,
    said: "I want to be a nurse",
    profile_url: "https://www.reddit.com/user/maya_p/",
  };

  it("makes the copy at a pick, with its channel tag and a note made once", async () => {
    const sent = keeping();
    const kept = found({ found: said }, { job_title: "Nursing" });
    expect(await syncCrmCopy("Token s", kept, true)).toEqual({ copy: "added", stopped: false });
    const made = sent.find((c) => c.method === "POST" && c.path === "/persons/")?.body;
    expect(made).toMatchObject({
      name: "Maya Park",
      unique_id: "reddit:maya_p",
      job_title: "Nursing",
      lifecycle_stage: "lead",
    });
    expect(sent.find((c) => c.method === "POST" && c.path === "/tags/")?.body).toMatchObject({
      name: "Found on Reddit",
    });
    const note = sent.find((c) => c.method === "POST" && c.path === "/activities/")?.body;
    expect(note).toMatchObject({ title: "Found on Reddit", metadata: { finder_found: true } });
    expect(String(note?.comment)).toBe(
      "Found on Reddit by Finder: “I want to be a nurse”\nhttps://www.reddit.com/user/maya_p/",
    );
  });

  it("copies a person found on the Web under its own tag, with the page where a profile stands (web-09)", async () => {
    const sent = keeping();
    const kept = found({ found: WEB }, { name: "Rosa Alvarez" });
    expect(await syncCrmCopy("Token s", kept, true)).toEqual({ copy: "added", stopped: false });
    const posted = (path: string) => sent.find((c) => c.method === "POST" && c.path === path)?.body;
    expect(posted("/persons/")).toMatchObject({
      name: "Rosa Alvarez",
      unique_id: webIdOf(PAGE, "Rosa Alvarez"),
      metadata: { found: WEB },
    });
    expect(posted("/tags/")).toMatchObject({ name: "Found on the Web" });
    expect(posted("/activities/")).toMatchObject({
      title: "Found on the Web",
      comment: `Found on the Web by Finder: “I want to learn bookkeeping”\n${PAGE}`,
    });
  });

  it("carries Do not contact to a Web person's copy, and makes no copy when the page doesn't pass", async () => {
    const id = webIdOf(PAGE, "Rosa Alvarez");
    let sent = keeping({ people: [{ id: "c2", app: "", unique_id: id, tags: [] }] });
    const stopped = found({ found: WEB, opted_out: true });
    expect(await syncCrmCopy("Token s", stopped)).toEqual({ copy: "on_file", stopped: true });
    expect(
      sent.filter((c) => c.method === "POST").map((c) => [c.path, c.body?.name ?? c.body]),
    ).toEqual([
      ["/tags/", DO_NOT_CONTACT_TAG],
      ["/persons/c2/tags/", { tag_id: 7 }],
    ]);
    sent = keeping();
    const gone = found({ found: { ...WEB, post_url: "http://forum.example.com/t/1" } });
    expect(await syncCrmCopy("Token s", gone, true)).toEqual({ copy: "none", stopped: false });
    expect(sent).toEqual([]);
  });

  it("finishes a half-made copy without a second note, and reports a copy marked Do not contact", async () => {
    const sent = keeping({
      people: [copy([{ name: DO_NOT_CONTACT_TAG }])],
      notes: [{ id: 3 }],
    });
    expect(await syncCrmCopy("Token s", found(), true)).toEqual({ copy: "on_file", stopped: true });
    expect(sent.some((c) => c.method === "POST" && c.path === "/persons/")).toBe(false);
    expect(sent.some((c) => c.method === "POST" && c.path === "/activities/")).toBe(false);
  });

  it("leaves a channel tag the copy already carries alone, so the browser logs no 409 (find-23)", async () => {
    const tag = { id: 7, app: "", name: "Found on Reddit" };
    const sent = keeping({ people: [copy([tag])], notes: [{ id: 3 }], tags: [tag] });
    expect(await syncCrmCopy("Token s", found(), true)).toEqual({
      copy: "on_file",
      stopped: false,
    });
    expect(sent.filter((c) => c.method !== "GET")).toEqual([]);
  });

  it("never makes a copy for someone who asked not to be contacted, or without a pick", async () => {
    let sent = keeping();
    expect(await syncCrmCopy("Token s", found({ opted_out: true }), true)).toEqual({
      copy: "none",
      stopped: true,
    });
    expect(sent.filter((c) => c.method !== "GET")).toEqual([]);
    sent = keeping();
    expect(await syncCrmCopy("Token s", found())).toEqual({ copy: "none", stopped: false });
    expect(sent.filter((c) => c.method !== "GET")).toEqual([]);
  });

  it("writes a note without a quote when nothing was said", async () => {
    const sent = keeping();
    await syncCrmCopy("Token s", found({ found: { ...FOUND, profile_url: "p" } }), true);
    const note = sent.find((c) => c.method === "POST" && c.path === "/activities/")?.body;
    expect(String(note?.comment).startsWith("Found on Reddit by Finder\n")).toBe(true);
  });
});
