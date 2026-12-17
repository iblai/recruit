import { afterEach, describe, expect, it, vi } from "vitest";
import { SCOPE_MISSING } from "@/lib/crm/app";
import type { Person } from "@/lib/crm/types";
import { budget } from "@/lib/mcp/budget";
import { PlatformError, crmClient, openPlatform } from "@/lib/mcp/platform";
import { describeError } from "@/lib/mcp/protocol";
import { fakePlatform, json } from "./fake-platform";

afterEach(() => vi.unstubAllGlobals());

const ada = { id: "p1", name: "Ada Park", primary_email: "ada@example.edu", active: true };

describe("opening a call", () => {
  it("reads the settings and confirms recruit's scope with the presented key, every time", async () => {
    const fake = fakePlatform({ settings: { foundBasis: "They asked at the fair." } });
    const platform = await openPlatform("northfield", "k-123");
    await openPlatform("northfield", "k-123");
    expect(fake.sent.map((s) => [s.path, s.query.app, s.auth])).toEqual([
      ["/dm/api/core/orgs/northfield/metadata/", undefined, "Api-Token k-123"],
      ["/dm/api/crm/overview/", "recruit", "Api-Token k-123"],
      ["/dm/api/core/orgs/northfield/metadata/", undefined, "Api-Token k-123"],
      ["/dm/api/crm/overview/", "recruit", "Api-Token k-123"],
    ]);
    expect(platform.settings.foundBasis).toBe("They asked at the fair.");
    expect(platform.institution).toBe("Northfield University");
    expect(platform.now()).toBeInstanceOf(Date);
  });

  it("names the institution as its pages do: Branding's name first", async () => {
    fakePlatform({ settings: { institutionName: "Northfield College" } });
    expect((await openPlatform("northfield", "k")).institution).toBe("Northfield College");
  });

  it("fails every call with the scope message where the platform can't keep apps apart", async () => {
    fakePlatform({ scope: "" });
    await expect(openPlatform("northfield", "k")).rejects.toThrow(SCOPE_MISSING);
    fakePlatform({
      fail: (s) =>
        s.path.endsWith("/overview/")
          ? json({ code: "app_scope_unavailable", detail: "No." }, 400)
          : undefined,
    });
    await expect(openPlatform("northfield", "k")).rejects.toThrow(SCOPE_MISSING);
  });

  it("passes the key's refusal on before a failed settings read", async () => {
    fakePlatform({
      fail: (s) =>
        s.path.endsWith("/overview/")
          ? json({ detail: "Invalid token." }, 403)
          : json({ error: true, message: "Platform not found" }, 404),
    });
    await expect(openPlatform("northfield", "k")).rejects.toMatchObject({ status: 403 });
    fakePlatform({
      fail: (s) => (s.path.includes("/core/") ? json({ message: "Not found" }, 404) : undefined),
    });
    await expect(openPlatform("northfield", "k")).rejects.toMatchObject({ status: 404 });
  });

  it("counts the settings read and the scope check against the call's budget", async () => {
    fakePlatform();
    const spend = budget(2);
    await openPlatform("northfield", "k", spend);
    expect(spend.used).toBe(2);
    await expect(openPlatform("northfield", "k", budget(1))).rejects.toThrow(/limit of 1/);
  });
});

describe("recruit's records", () => {
  it("asks with app=recruit and the key, and refuses a reply holding another app's records", async () => {
    // A platform that ignores `app` answers with the CRM's own records.
    const fake = fakePlatform({
      persons: [ada],
      fail: (s) =>
        s.path.endsWith("/persons/")
          ? json({ count: 1, next_page: null, results: [{ id: "p2", app: "" }] })
          : undefined,
    });
    const crm = crmClient("k");
    await expect(crm.get("/persons/", { search: "", page_size: 5, active: true })).rejects.toThrow(
      SCOPE_MISSING,
    );
    expect(fake.sent[0]).toMatchObject({
      query: { app: "recruit", page_size: "5", active: "true" },
      auth: "Api-Token k",
    });
    // Only the reply checks: a detail that is recruit's passes.
    await expect(crm.get("/persons/p1/")).resolves.toMatchObject({ name: "Ada Park" });
  });

  it("walks a list's pages, large ones, as far as asked", async () => {
    const many = Array.from({ length: 1200 }, (_, i) => ({ id: i + 1, title: `A${i}` }));
    const fake = fakePlatform({ activities: many });
    const crm = crmClient("k");
    expect(await crm.all("/activities/", { ordering: "id" })).toHaveLength(1200);
    expect(fake.sent.map((s) => [s.query.page, s.query.page_size])).toEqual([
      ["1", "500"],
      ["2", "500"],
      ["3", "500"],
    ]);
    expect(await crm.all("/activities/", {}, 1)).toHaveLength(500);
  });

  it("throws the platform's status and words, and the network's failure, never a token", async () => {
    fakePlatform({
      fail: (s) =>
        s.path.endsWith("/persons/")
          ? new Response("<html>Bad gateway</html>", { status: 502 })
          : json({ name: ["An Organization with this name already exists."] }, 400),
    });
    const crm = crmClient("secret-key");
    const html = await crm.get("/persons/").catch((e: unknown) => e);
    expect(html).toBeInstanceOf(PlatformError);
    expect(describeError(html)).toBe("Platform request failed (502): <html>Bad gateway</html>");
    const refused = await crm
      .send("POST", "/organizations/", { name: "X" })
      .catch((e: unknown) => e);
    expect(describeError(refused)).toBe(
      'Platform request failed (400): {"name":["An Organization with this name already exists."]}',
    );
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));
    const offline = await crm.get("/persons/").catch((e: unknown) => e);
    expect(describeError(offline)).toBe(
      "Platform request failed: the platform could not be reached",
    );
    expect(describeError(offline)).not.toMatch(/secret-key/);
  });

  it("asks a throttled request again after the wait the platform names, counting it once", async () => {
    vi.useFakeTimers();
    let throttled = 1;
    const fake = fakePlatform({
      persons: [ada],
      fail: () =>
        throttled-- > 0
          ? json({ detail: "Request was throttled. Expected available in 2 seconds." }, 429)
          : undefined,
    });
    const spend = budget();
    const answer = crmClient("k", spend).get<{ results: Person[] }>("/persons/");
    await vi.advanceTimersByTimeAsync(2000);
    expect((await answer).results.map((p) => p.id)).toEqual([ada.id]);
    expect(fake.sent).toHaveLength(2);
    expect(spend.used).toBe(1);
    vi.useRealTimers();
  });

  it("takes an empty answer as nothing", async () => {
    fakePlatform({ fail: () => new Response(null, { status: 204 }) });
    expect(await crmClient("k").send("POST", "/activities/9/done/", {})).toBeNull();
  });

  it("counts every request against the budget and stops past it", async () => {
    const fake = fakePlatform({ persons: [ada] });
    const crm = crmClient("k", budget(2));
    await crm.get("/persons/");
    await crm.get("/persons/");
    await expect(crm.get("/persons/")).rejects.toThrow(/Stopped at this call's limit of 2/);
    expect(fake.sent).toHaveLength(2);
  });
});

describe("the lookups the tools share", () => {
  it("reuses the person the platform's form would: active or linked, the oldest", async () => {
    const fake = fakePlatform({
      persons: [
        {
          id: "old",
          name: "Merged",
          primary_email: "ada@example.edu",
          active: false,
          platform_user: null,
          created_at: "2026-01-01",
        },
        {
          id: "linked",
          name: "Linked",
          primary_email: "ADA@example.edu",
          active: false,
          platform_user: 9,
          created_at: "2026-02-01",
        },
        {
          id: "new",
          name: "Ada",
          primary_email: "ada@example.edu",
          active: true,
          created_at: "2026-03-01",
        },
      ],
    });
    const crm = crmClient("k");
    expect((await crm.personByEmail(" ada@example.edu "))?.id).toBe("linked");
    expect(fake.sent[0].query).toMatchObject({
      primary_email: "ada@example.edu",
      ordering: "created_at",
    });
    expect(await crm.personByEmail("nobody@example.edu")).toBeUndefined();
  });

  it("finds a school or a tag by its exact name, else makes it, a made tag grey", async () => {
    const fake = fakePlatform({
      organizations: [
        { id: "o1", name: "Lincoln High School" },
        { id: "o2", name: "Lincoln High" },
      ],
      tags: [{ id: 5, name: "Honors" }],
    });
    const crm = crmClient("k");
    expect((await crm.schoolNamed(" lincoln high ")).id).toBe("o2");
    expect((await crm.tagNamed("HONORS")).id).toBe(5);
    const school = await crm.schoolNamed("Kent Prep", { owner: 3 });
    const tag = await crm.tagNamed("First-gen");
    expect(fake.posted("organizations")).toEqual([{ name: "Kent Prep", owner: 3 }]);
    expect(fake.posted("tags")).toEqual([{ name: "First-gen", color: "#6b7280" }]);
    expect([school.name, tag.name]).toEqual(["Kent Prep", "First-gen"]);
  });

  it("attaches a tag once, a second time being no failure, and passes any other refusal on", async () => {
    fakePlatform({ persons: [ada], tags: [{ id: 5, name: "Honors" }] });
    const crm = crmClient("k");
    await crm.tag("persons", "p1", 5);
    await expect(crm.tag("persons", "p1", 5)).resolves.toBeUndefined();
    await expect(crm.tag("persons", "nobody", 5)).rejects.toMatchObject({ status: 404 });
  });

  it("names an existing source by its code, and never makes one", async () => {
    const fake = fakePlatform({ "lead-sources": [{ id: 9, code: "web", name: "Website" }] });
    const crm = crmClient("k");
    expect((await crm.source("web"))?.id).toBe(9);
    expect(await crm.source("radio")).toBeUndefined();
    expect(fake.writes()).toEqual([]);
  });

  it("marks the CRM app's copy with the key, its most charged up front", async () => {
    const found = {
      ...ada,
      unique_id: "reddit:ada_p",
      metadata: {
        opted_out: true,
        found: { platform: "reddit", handle: "ada_p", source: "s", basis: "b", at: "t" },
      },
    } as unknown as Person;
    const fake = fakePlatform({ persons: [{ id: "c1", app: "", unique_id: "reddit:ada_p" }] });
    const spend = budget(20);
    expect(await crmClient("k", spend).copy(found)).toEqual({ copy: "on_file", stopped: true });
    expect(spend.used).toBe(13);
    expect(fake.writes().map((w) => [w.path, w.query.app, w.auth])).toEqual([
      ["/dm/api/crm/tags/", undefined, "Api-Token k"],
      ["/dm/api/crm/persons/c1/tags/", undefined, "Api-Token k"],
    ]);
    await expect(crmClient("k", budget(12)).copy(found)).rejects.toThrow(/limit of 12/);
  });
});
