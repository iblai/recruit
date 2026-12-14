import { configureStore, type Middleware, type UnknownAction } from "@reduxjs/toolkit";
import { setOpenPricingModal } from "@iblai/iblai-js/web-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crmApi, errorMessage, errorStatus } from "@/lib/crm/api";
import { SCOPE_MISSING } from "@/lib/crm/app";
import { redirectToAuthSpa } from "@/lib/iblai/auth-utils";
import config from "@/lib/iblai/config";
import messages from "@/messages/en.json";

vi.mock("@/lib/iblai/auth-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/iblai/auth-utils")>()),
  redirectToAuthSpa: vi.fn<(...args: unknown[]) => void>(),
}));

// Whether a refusal came from a session that ended (lib/iblai/session-check.ts): it held, by default.
const check = vi.hoisted(() => ({
  signInIfSessionEnded: vi.fn<() => Promise<boolean>>(async () => false),
}));
vi.mock("@/lib/iblai/session-check", () => check);

/** One request as the platform saw it; `path` is under `/api/crm`, without `app`. */
type Call = {
  method: string;
  path: string;
  app: string | null;
  token: string | null;
  body: unknown;
};

const BASE = new URL(`${config.dmUrl()}/api/crm`).pathname;
let calls: Call[] = [];
let answer: (call: Call) => Response | Promise<Response>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A platform that keeps apps apart: its reads hold only recruit's rows, its writes succeed. */
const keepsApart = (call: Call) =>
  call.method === "DELETE"
    ? new Response(null, { status: 204 })
    : json({
        id: 1,
        app: "recruit",
        count: 1,
        next_page: null,
        results: [{ id: 1, app: "recruit" }],
      });

/** The browser on `pathname`, with the session's storage. */
function visit(pathname: string, session: Record<string, string> = { dm_token: "t0k3n" }) {
  const localStorage = {
    getItem: (k: string) => session[k] ?? null,
    setItem: () => {},
    removeItem: () => {},
  };
  vi.stubGlobal("window", { localStorage, location: { pathname } });
  vi.stubGlobal("localStorage", localStorage);
}

let platforms = 0;
/** A platform this test run has not asked yet. */
const freshPlatform = () => visit(`/platform/p${++platforms}/prospects`);

function newStore() {
  const seen: UnknownAction[] = [];
  const record: Middleware = () => (next) => (action) => {
    seen.push(action as UnknownAction);
    return next(action);
  };
  const store = configureStore({
    reducer: { [crmApi.reducerPath]: crmApi.reducer },
    middleware: (defaults) =>
      defaults({ serializableCheck: false }).concat(crmApi.middleware, record),
  });
  return { store, seen };
}

/** Runs an endpoint as a page does; resolves or rejects as `.unwrap()` does. */
async function run(store: ReturnType<typeof newStore>["store"], endpoint: string, arg?: unknown) {
  const endpoints = crmApi.endpoints as unknown as Record<
    string,
    { initiate: (arg: unknown) => unknown }
  >;
  const result = store.dispatch(endpoints[endpoint].initiate(arg) as never) as {
    unwrap: () => Promise<unknown>;
    unsubscribe?: () => void;
  };
  try {
    return await result.unwrap();
  } finally {
    result.unsubscribe?.();
  }
}

const sent = () => calls.map((c) => `${c.method} ${c.path}`);

beforeEach(() => {
  calls = [];
  answer = keepsApart;
  vi.stubGlobal("fetch", async (request: Request) => {
    const url = new URL(request.url);
    const app = url.searchParams.get("app");
    url.searchParams.delete("app");
    const call: Call = {
      method: request.method,
      path: url.pathname.slice(BASE.length) + url.search,
      app,
      token: request.headers.get("Authorization"),
      body: request.method === "GET" ? undefined : JSON.parse((await request.text()) || "null"),
    };
    calls.push(call);
    return answer(call);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

// Every endpoint, called as a page calls it, and the request the platform gets.
const CALLS: [endpoint: string, arg: unknown, request: string][] = [
  ["listPersons", { search: "ada", owner: undefined, tags: "" }, "GET /persons/?search=ada"],
  ["getPerson", "p1", "GET /persons/p1/"],
  ["createPerson", { name: "Ada" }, "POST /persons/"],
  ["updatePerson", { id: "p1", body: { name: "Ada" } }, "PATCH /persons/p1/"],
  ["deletePerson", "p1", "DELETE /persons/p1/"],
  ["invitePerson", { id: "p1" }, "POST /persons/p1/invite/"],
  ["linkPersonUser", { id: "p1", user_id: 7 }, "POST /persons/p1/link-user/"],
  ["mergePersons", { primary_id: "p1", duplicate_ids: ["p2"] }, "POST /persons/merge/"],
  ["attachPersonTag", { id: "p1", tag_id: 3 }, "POST /persons/p1/tags/"],
  ["detachPersonTag", { id: "p1", tag_id: 3 }, "DELETE /persons/p1/tags/3/"],
  ["listOrganizations", { name: "lincoln" }, "GET /organizations/?name=lincoln"],
  ["getOrganization", "o1", "GET /organizations/o1/"],
  ["createOrganization", { name: "Lincoln" }, "POST /organizations/"],
  ["updateOrganization", { id: "o1", body: { name: "Lincoln" } }, "PATCH /organizations/o1/"],
  ["deleteOrganization", "o1", "DELETE /organizations/o1/"],
  ["attachOrganizationTag", { id: "o1", tag_id: 3 }, "POST /organizations/o1/tags/"],
  ["detachOrganizationTag", { id: "o1", tag_id: 3 }, "DELETE /organizations/o1/tags/3/"],
  ["listPipelines", undefined, "GET /pipelines/"],
  ["getPipeline", 2, "GET /pipelines/2/"],
  ["createPipeline", { name: "Admissions" }, "POST /pipelines/"],
  ["updatePipeline", { id: 2, body: { rotten_days: 14 } }, "PATCH /pipelines/2/"],
  ["deletePipeline", 2, "DELETE /pipelines/2/"],
  ["listStages", { pipeline: 2 }, "GET /pipelines/2/stages/?page_size=100"],
  ["createStage", { pipeline: 2, body: { code: "inquiry" } }, "POST /pipelines/2/stages/"],
  [
    "updateStage",
    { pipeline: 2, id: 21, body: { name: "Inquiry" } },
    "PATCH /pipelines/2/stages/21/",
  ],
  ["deleteStage", { pipeline: 2, id: 21 }, "DELETE /pipelines/2/stages/21/"],
  ["reorderStages", { pipeline: 2, order: [22, 21] }, "POST /pipelines/2/stages/reorder/"],
  ["listLeadSources", undefined, "GET /lead-sources/?page_size=100"],
  ["getLeadSource", 1, "GET /lead-sources/1/"],
  ["createLeadSource", { code: "web", name: "Website" }, "POST /lead-sources/"],
  ["updateLeadSource", { id: 1, body: { name: "Website" } }, "PATCH /lead-sources/1/"],
  ["deleteLeadSource", 1, "DELETE /lead-sources/1/"],
  ["listDeals", { status: "open", page: 2 }, "GET /deals/?status=open&page=2"],
  [
    "dealBoard",
    { pipeline: 2, limit: 50, search: "", owner: 7 },
    "GET /deals/board/?pipeline=2&limit=50&owner=7",
  ],
  ["getDeal", 301, "GET /deals/301/"],
  ["createDeal", { title: "Ada — Application" }, "POST /deals/"],
  ["updateDeal", { id: 301, body: { title: "Ada" } }, "PATCH /deals/301/"],
  ["deleteDeal", 301, "DELETE /deals/301/"],
  ["moveDealStage", { id: 301, stage_code: "applied" }, "POST /deals/301/move-stage/"],
  ["markDealWon", { id: 301 }, "POST /deals/301/won/"],
  ["markDealLost", { id: 301, lost_reason: "Changed plans" }, "POST /deals/301/lost/"],
  ["attachDealTag", { id: 301, tag_id: 3 }, "POST /deals/301/tags/"],
  ["detachDealTag", { id: 301, tag_id: 3 }, "DELETE /deals/301/tags/3/"],
  ["listActivities", { is_done: false }, "GET /activities/?is_done=false"],
  ["getActivity", 401, "GET /activities/401/"],
  ["createActivity", { title: "Call" }, "POST /activities/"],
  ["updateActivity", { id: 401, body: { title: "Call" } }, "PATCH /activities/401/"],
  ["deleteActivity", 401, "DELETE /activities/401/"],
  ["markActivityDone", 401, "POST /activities/401/done/"],
  ["listTags", { name: "hon" }, "GET /tags/?page_size=100&name=hon"],
  ["createTag", { name: "Honors" }, "POST /tags/"],
  ["updateTag", { id: 3, body: { color: "#0058cc" } }, "PATCH /tags/3/"],
  ["deleteTag", 3, "DELETE /tags/3/"],
  [
    "patchMetadata",
    { kind: "deals", id: 301, patch: { term: null } },
    "PATCH /deals/301/metadata/",
  ],
  ["search", { q: "ada", limit: 6 }, "GET /search/?q=ada&limit=6"],
  ["getOverview", { pipeline: 2 }, "GET /overview/?pipeline=2"],
  ["listMembers", { query: "kim" }, "GET /members/?query=kim"],
  [
    "listWebForms",
    { page: 2, page_size: 50, ordering: "-updated_at", search: "" },
    "GET /web-forms/?page=2&page_size=50&ordering=-updated_at",
  ],
  ["getWebForm", "open house", "GET /web-forms/open%20house/"],
  ["createWebForm", { slug: "open-house" }, "POST /web-forms/"],
  [
    "updateWebForm",
    { slug: "open-house", body: { name: "Open house" } },
    "PATCH /web-forms/open-house/",
  ],
  ["deleteWebForm", "open-house", "DELETE /web-forms/open-house/"],
  [
    "listWebFormSubmissions",
    { slug: "open-house", page: 2 },
    "GET /web-forms/open-house/submissions/?page=2",
  ],
];

describe("the CRM client", () => {
  it("sends every call to the platform's path with the session token and recruit's scope", async () => {
    freshPlatform();
    const { store } = newStore();
    const requests: string[] = [];
    for (const [endpoint, arg] of CALLS) {
      await run(store, endpoint, arg);
      requests.push(`${endpoint}: ${sent().at(-1)}`);
    }
    expect(requests).toEqual(CALLS.map(([endpoint, , request]) => `${endpoint}: ${request}`));
    expect(Object.keys(crmApi.endpoints)).toHaveLength(CALLS.length);
    expect(calls.every((c) => c.app === "recruit" && c.token === "Token t0k3n")).toBe(true);
    expect(calls.find((c) => c.path === "/persons/p1/invite/")?.body).toEqual({});
    expect(calls.find((c) => c.path === "/deals/301/metadata/")?.body).toEqual({ term: null });
  });
});

describe("recruit's scope (FR-005, err-11)", () => {
  it("is asked once a visit, before the first list, and kept per platform", async () => {
    freshPlatform();
    const { store } = newStore();
    await Promise.all([run(store, "listPersons"), run(store, "listTags")]);
    await run(store, "createTag", { name: "Honors" });
    expect(sent()[0]).toBe("GET /overview/");
    expect(sent().filter((r) => r === "GET /overview/")).toHaveLength(1);
    expect(sent()).toHaveLength(4);
    // Another platform is asked for itself.
    freshPlatform();
    await run(store, "listDeals");
    expect(sent().slice(4)).toEqual(["GET /overview/", "GET /deals/"]);
  });

  it("refuses for the rest of the visit when the overview does not echo it, and lists and writes nothing", async () => {
    freshPlatform();
    answer = () => json({ persons: { count: 3 } });
    const { store } = newStore();
    await expect(run(store, "listPersons")).rejects.toMatchObject({
      status: "CUSTOM_ERROR",
      detail: SCOPE_MISSING,
    });
    await expect(run(store, "createPerson", { name: "Ada" })).rejects.toMatchObject({
      detail: SCOPE_MISSING,
    });
    expect(sent()).toEqual(["GET /overview/"]);
  });

  it("keeps the platform's own refusal and its reason", async () => {
    freshPlatform();
    const refusal = { code: "app_scope_unavailable", detail: "This CRM keeps no app scope." };
    answer = () => json(refusal, 503);
    const { store } = newStore();
    await expect(run(store, "listPersons")).rejects.toEqual({
      status: 503,
      detail: refusal.detail,
      data: refusal,
    });
    await expect(run(store, "listDeals")).rejects.toMatchObject({ status: 503 });
    expect(sent()).toEqual(["GET /overview/"]);
  });

  it("asks again after an ask that failed", async () => {
    freshPlatform();
    answer = () => Promise.reject(new TypeError("Failed to fetch"));
    const { store } = newStore();
    await expect(run(store, "listPersons")).rejects.toMatchObject({
      status: "FETCH_ERROR",
      detail: messages.crm.network,
    });
    answer = keepsApart;
    await run(store, "listPersons", { page: 2 });
    expect(sent()).toEqual(["GET /overview/", "GET /overview/", "GET /persons/?page=2"]);
  });

  it("refuses for the rest of the visit once a reply holds another app's records", async () => {
    freshPlatform();
    answer = (call) =>
      call.path === "/persons/" ? json({ results: [{ id: "p9", app: "" }] }) : keepsApart(call);
    const { store } = newStore();
    await expect(run(store, "listPersons")).rejects.toMatchObject({ detail: SCOPE_MISSING });
    await expect(run(store, "listTags")).rejects.toMatchObject({ detail: SCOPE_MISSING });
    expect(sent()).toEqual(["GET /overview/", "GET /persons/"]);
  });
});

describe("on the community platform (FR-220)", () => {
  const userData = JSON.stringify({ user_id: 42, user_nicename: "jane" });

  it("answers every read from the sample and sends nothing", async () => {
    visit("/platform/main/prospects", { userData });
    const { store, seen } = newStore();
    const page = (await run(store, "listPersons", { page_size: 5 })) as { count: number };
    // The seed's twelve and spec 003's five enrolled students.
    expect(page.count).toBe(17);
    expect(await run(store, "getOverview")).toMatchObject({ app: "recruit" });
    await expect(run(store, "getPerson", "nope")).rejects.toEqual({ status: 404, detail: "" });
    expect(seen).not.toContainEqual(setOpenPricingModal(true));
    expect(calls).toEqual([]);
  });

  it("opens the upgrade dialog for a write, which fails with nothing to show", async () => {
    visit("/platform/main/prospects", { userData });
    const { store, seen } = newStore();
    await expect(run(store, "createPerson", { name: "Ada" })).rejects.toEqual({
      status: "SAMPLE",
      detail: "",
    });
    expect(seen).toContainEqual(setOpenPricingModal(true));
    expect(calls).toEqual([]);
  });
});

describe("a tab left on another platform (R13, FR-S06)", () => {
  /** The session another tab switched to, while this one is still on its own platform's page. */
  const switched = () =>
    visit(`/platform/p${++platforms}/prospects`, {
      dm_token: "t0k3n",
      tenant: "acme",
      tenants: JSON.stringify([{ key: "acme", platform_name: "Acme University" }]),
    });

  it("sends no write, failing it in the switch's words", async () => {
    switched();
    const { store } = newStore();
    await expect(run(store, "createPerson", { name: "Ada" })).rejects.toEqual({
      status: "STALE",
      detail: "You switched to Acme University in another tab. Go there, or reload, to carry on.",
    });
    expect(calls).toEqual([]);
  });

  it("still reads, as the platform answers them", async () => {
    switched();
    const { store } = newStore();
    await run(store, "listPersons");
    expect(sent()).toEqual(["GET /overview/", "GET /persons/"]);
  });
});

describe("a failed call", () => {
  /** The platform answers `body` with `status` to a list, once the scope is confirmed. */
  async function failing(status: number, body: unknown) {
    answer = (call) => (call.path === "/overview/" ? keepsApart(call) : json(body, status));
    return run(newStore().store, "listPersons").then(
      () => expect.fail("the call succeeded"),
      (error: unknown) => error,
    );
  }

  it("carries the platform's words: its detail, message or error, else the first field's", async () => {
    freshPlatform();
    const cases: [unknown, string][] = [
      [{ detail: "Not found." }, "Not found."],
      [{ message: "Try later." }, "Try later."],
      [{ error: "Bad filter." }, "Bad filter."],
      [{ name: ["This field may not be blank."] }, "name: This field may not be blank."],
      [{ fields: [{ key: ["Use a slug."] }] }, "fields: Use a slug."],
      [{ page_size: 5 }, "page_size: 5"],
      [{}, ""],
    ];
    for (const [body, detail] of cases)
      expect(await failing(400, body)).toEqual({ status: 400, detail, data: body });
  });

  it("says nothing of a page that is not the platform's (the caller's fallback shows)", async () => {
    freshPlatform();
    answer = (call) =>
      call.path === "/overview/"
        ? keepsApart(call)
        : new Response("<html>502</html>", { status: 502 });
    await expect(run(newStore().store, "listPersons")).rejects.toMatchObject({
      status: "PARSING_ERROR",
      detail: "",
    });
  });

  it("keeps a 403 as a 403, for the caller to word", async () => {
    freshPlatform();
    expect(await failing(403, { detail: "You do not have permission." })).toMatchObject({
      status: 403,
    });
  });

  it("signs in again on a 401", async () => {
    freshPlatform();
    await failing(401, { detail: "Invalid token." });
    expect(redirectToAuthSpa).toHaveBeenCalledWith(undefined, undefined, true);
    expect(check.signInIfSessionEnded).not.toHaveBeenCalled();
  });

  it("holds a 403 until the session is known to hold, then keeps it (auth-21)", async () => {
    freshPlatform();
    let held = (_ended: boolean) => {};
    check.signInIfSessionEnded.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => (held = resolve)),
    );
    let settled = false;
    const refused = failing(403, { detail: "Invalid token." }).finally(() => (settled = true));
    await vi.waitFor(() => expect(check.signInIfSessionEnded).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(settled).toBe(false);
    held(false);
    expect(await refused).toMatchObject({ status: 403, detail: "Invalid token." });
    expect(redirectToAuthSpa).not.toHaveBeenCalled();
  });

  it("asks nothing of the session for any other failure", async () => {
    freshPlatform();
    for (const status of [400, 404, 500]) await failing(status, { detail: "No." });
    expect(check.signInIfSessionEnded).not.toHaveBeenCalled();
  });

  it("asks again after the wait a throttled call names", async () => {
    freshPlatform();
    let throttled = 1;
    answer = (call) =>
      call.path === "/overview/"
        ? keepsApart(call)
        : throttled-- > 0
          ? new Response(JSON.stringify({ detail: "Expected available in 1 second." }), {
              status: 429,
              headers: { "Retry-After": "0.01" },
            })
          : json({ results: [] });
    await expect(run(newStore().store, "listPersons")).resolves.toBeDefined();
    expect(sent().filter((c) => c.startsWith("GET /persons/"))).toHaveLength(2);
  });
});

describe("errorMessage and errorStatus", () => {
  it("read the platform's words, else the caller's fallback, else the catalog's", () => {
    expect(errorMessage({ status: 400, detail: "name: Required." })).toBe("name: Required.");
    expect(errorMessage({ status: 500, detail: "" }, "Could not create this prospect")).toBe(
      "Could not create this prospect",
    );
    expect(errorMessage({ status: 500, detail: "" })).toBe(messages.crm.failed);
    expect(errorMessage({ status: "FETCH_ERROR", error: "TypeError" })).toBe("TypeError");
    expect(errorMessage(new Error("boom"))).toBe("boom");
    expect(errorMessage(undefined)).toBe(messages.crm.failed);
    expect(errorStatus({ status: 403, detail: "" })).toBe(403);
    expect(errorStatus("nope")).toBeUndefined();
  });
});

describe("the organizations calls (US8)", () => {
  it("asks for one page of schools by name, counselor and tag", async () => {
    freshPlatform();
    await run(newStore().store, "listOrganizations", {
      name: "lincoln",
      owner: 7,
      tags: "3",
      page: 2,
      page_size: 50,
    });
    expect(sent().at(-1)).toBe(
      "GET /organizations/?name=lincoln&owner=7&tags=3&page=2&page_size=50",
    );
  });

  it("merges a school's type into its metadata, where null removes it", async () => {
    freshPlatform();
    await run(newStore().store, "patchMetadata", {
      kind: "organizations",
      id: "o1",
      patch: { school_type: null },
    });
    expect(calls.at(-1)).toMatchObject({
      method: "PATCH",
      path: "/organizations/o1/metadata/",
      body: { school_type: null },
    });
  });

  it("reads again the schools, prospects, applications and activities a deleted school held", async () => {
    freshPlatform();
    const { store } = newStore();
    const endpoints = crmApi.endpoints as unknown as Record<
      string,
      { initiate: (arg: unknown) => unknown }
    >;
    const watched = ["listOrganizations", "listPersons", "listDeals", "listActivities"].map(
      (endpoint) =>
        store.dispatch(
          endpoints[endpoint].initiate(undefined) as never,
        ) as unknown as Promise<unknown> & { unsubscribe: () => void },
    );
    await Promise.all(watched);
    calls = [];
    await run(store, "deleteOrganization", "o1");
    // The platform deletes the school's own activities and unlinks the rest (`detach_or_delete`).
    await vi.waitFor(() =>
      expect(sent()).toEqual(
        expect.arrayContaining([
          "GET /organizations/",
          "GET /persons/",
          "GET /deals/",
          "GET /activities/",
        ]),
      ),
    );
    for (const subscription of watched) subscription.unsubscribe();
  });
});

describe("the persons calls (US3)", () => {
  /** Queries a page holds open, so the store reads them again when a write invalidates them. */
  function hold(store: ReturnType<typeof newStore>["store"], queries: [string, unknown][]) {
    const endpoints = crmApi.endpoints as unknown as Record<
      string,
      { initiate: (arg: unknown) => unknown }
    >;
    return queries.map(
      ([endpoint, arg]) =>
        store.dispatch(
          endpoints[endpoint].initiate(arg) as never,
        ) as unknown as Promise<unknown> & {
          unsubscribe: () => void;
        },
    );
  }

  it("lets the platform search, filter and page the prospects", async () => {
    freshPlatform();
    await run(newStore().store, "listPersons", {
      page: 2,
      page_size: 50,
      active: true,
      search: "ada lee",
      lifecycle_stage: "lead",
      owner: 42,
      tags: "3",
      metadata__has_key: "found",
    });
    expect(sent().at(-1)).toBe(
      "GET /persons/?page=2&page_size=50&active=true&search=ada+lee&lifecycle_stage=lead&owner=42&tags=3&metadata__has_key=found",
    );
  });

  it("merges, links and invites with the bodies the platform takes", async () => {
    freshPlatform();
    const { store } = newStore();
    await run(store, "mergePersons", { primary_id: "p1", duplicate_ids: ["p2", "p3"] });
    await run(store, "linkPersonUser", { id: "p1", user_id: 7 });
    await run(store, "invitePerson", { id: "p1", body: { is_admin: true } });
    expect(calls.slice(1).map((c) => [c.method, c.path, c.body])).toEqual([
      ["POST", "/persons/merge/", { primary_id: "p1", duplicate_ids: ["p2", "p3"] }],
      ["POST", "/persons/p1/link-user/", { user_id: 7 }],
      ["POST", "/persons/p1/invite/", { is_admin: true }],
    ]);
  });

  it("reads the kept record, the duplicates and the lists again after a merge", async () => {
    freshPlatform();
    const { store } = newStore();
    const held = hold(store, [
      ["getPerson", "p1"],
      ["getPerson", "p2"],
      ["listPersons", undefined],
      ["listActivities", undefined],
    ]);
    await Promise.all(held);
    calls = [];
    await run(store, "mergePersons", { primary_id: "p1", duplicate_ids: ["p2"] });
    await vi.waitFor(() =>
      expect(sent()).toEqual(
        expect.arrayContaining([
          "GET /persons/p1/",
          "GET /persons/p2/",
          "GET /persons/",
          "GET /activities/",
        ]),
      ),
    );
    for (const query of held) query.unsubscribe();
  });

  it("reads the activities again after a prospect is deleted, since theirs went with it", async () => {
    freshPlatform();
    const { store } = newStore();
    const held = hold(store, [["listActivities", undefined]]);
    await Promise.all(held);
    calls = [];
    await run(store, "deletePerson", "p1");
    await vi.waitFor(() => expect(sent()).toContain("GET /activities/"));
    for (const query of held) query.unsubscribe();
  });
});

describe("the funnels and sources calls (US13)", () => {
  it("saves a stage order in one request, every stage's id in its new place (set-11)", async () => {
    freshPlatform();
    await run(newStore().store, "reorderStages", { pipeline: 2, order: [22, 21, 23] });
    expect(calls.at(-1)).toMatchObject({
      method: "POST",
      path: "/pipelines/2/stages/reorder/",
      body: { order: [22, 21, 23] },
    });
  });

  it("pages the funnels and the sources on the platform (set-06, set-18)", async () => {
    freshPlatform();
    const { store } = newStore();
    await run(store, "listPipelines", { page: 2, page_size: 100 });
    await run(store, "listLeadSources", { page: 3 });
    expect(sent().slice(-2)).toEqual([
      "GET /pipelines/?page=2&page_size=100",
      "GET /lead-sources/?page_size=100&page=3",
    ]);
  });
});

describe("the applications calls (US4)", () => {
  const board = { pipeline: { id: 2 }, limit: 50, stages: [{ deals: [{ id: 301 }] }] };

  it("reads the board again after a move, an enrollment or a withdrawal (FR-051)", async () => {
    freshPlatform();
    answer = (call) => (call.path.startsWith("/deals/board/") ? json(board) : keepsApart(call));
    const { store } = newStore();
    const endpoints = crmApi.endpoints as unknown as Record<
      string,
      { initiate: (arg: unknown) => unknown }
    >;
    const held = store.dispatch(
      endpoints.dealBoard.initiate({ pipeline: 2, limit: 50 }) as never,
    ) as unknown as Promise<unknown> & { unsubscribe: () => void };
    await held;
    for (const [endpoint, arg] of [
      ["moveDealStage", { id: 301, stage_id: 22 }],
      ["markDealWon", { id: 301 }],
      ["markDealLost", { id: 301, lost_reason: "Changed plans", stage_code: "withdrawn" }],
    ] as const) {
      calls = [];
      await run(store, endpoint, arg);
      await vi.waitFor(() => expect(sent()).toContain("GET /deals/board/?pipeline=2&limit=50"));
    }
    expect(calls[0].body).toEqual({ lost_reason: "Changed plans", stage_code: "withdrawn" });
    held.unsubscribe();
  });
});
