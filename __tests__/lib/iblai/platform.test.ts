import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import config from "@/lib/iblai/config";
import { CREDITS_EVENT } from "@/lib/iblai/credits";
import { failedWith, platformFetch, rowsOf, sessionAuthorization } from "@/lib/iblai/platform";
import { isBusy } from "@/lib/iblai/work-in-progress";

// Whether a refusal came from a session that ended (lib/iblai/session-check.ts): it held, by default.
const check = vi.hoisted(() => ({
  signInIfSessionEnded: vi.fn<() => Promise<boolean>>(async () => false),
}));
vi.mock("@/lib/iblai/session-check", () => check);

const fetchMock = vi.fn<typeof fetch>();

/** The `creditsexhausted` events the page receives from now on. */
function caught() {
  const page = new EventTarget();
  const details: unknown[] = [];
  page.addEventListener(CREDITS_EVENT, (e) => details.push((e as CustomEvent).detail));
  vi.stubGlobal("document", page);
  return details;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("localStorage", { getItem: (k: string) => (k === "dm_token" ? "dm-1" : null) });
});
afterEach(() => {
  fetchMock.mockReset();
  check.signInIfSessionEnded.mockClear();
  vi.unstubAllGlobals();
});

describe("platformFetch", () => {
  it("calls the DM with the session's token and answers its JSON", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: 1 })));
    await expect(platformFetch("/api/x/", { method: "POST", body: { a: 1 } })).resolves.toEqual({
      ok: 1,
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${config.dmUrl()}/api/x/`);
    expect(init).toMatchObject({ method: "POST", body: '{"a":1}' });
    expect((init!.headers as Record<string, string>).Authorization).toBe("Token dm-1");
    expect(sessionAuthorization()).toBe("Token dm-1");
  });

  it("sends an agent's key when given one, and no body on a read", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}"));
    await platformFetch("/api/y/", { authorization: "Api-Token k" });
    const [, init] = fetchMock.mock.calls[0];
    expect(init).toMatchObject({ method: "GET", body: undefined });
    expect((init!.headers as Record<string, string>).Authorization).toBe("Api-Token k");
  });

  it("throws the platform's status and words, the CRM client's shape", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ name: ["This field is required."] }), { status: 400 }),
    );
    await expect(platformFetch("/api/z/")).rejects.toEqual({
      status: 400,
      detail: "name: This field is required.",
      data: { name: ["This field is required."] },
    });
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 502 }));
    await expect(platformFetch("/api/z/")).rejects.toMatchObject({ status: 502, detail: "" });
  });

  it("says so when the network fails", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(platformFetch("/api/z/")).rejects.toEqual({
      status: "FETCH_ERROR",
      detail: "Network error — check your connection.",
    });
  });

  it("asks again after the wait a throttled call names", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "Expected available in 1 second." }), {
          status: 429,
          headers: { "Retry-After": "0.01" },
        }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: 2 })));
    await expect(platformFetch("/api/z/")).resolves.toEqual({ ok: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("answers an empty body as nothing", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(platformFetch("/api/z/", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("hands a credits refusal to the page's handler and still throws it (FR-C05)", async () => {
    const details = caught();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Out of credits." }), { status: 402 }),
    );
    await expect(platformFetch("/api/z/")).rejects.toMatchObject({ status: 402 });
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 402 }));
    await expect(platformFetch("/api/z/")).rejects.toMatchObject({ status: 402 });
    // An item paywall's 402, and any other refusal, hand nothing on.
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ has_access: false }), { status: 402 }),
    );
    await expect(platformFetch("/api/z/")).rejects.toMatchObject({ status: 402 });
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 400 }));
    await expect(platformFetch("/api/z/")).rejects.toMatchObject({ status: 400 });
    expect(details).toEqual([
      { type: "credits.exhausted", error: "Out of credits." },
      { type: "credits.exhausted" },
    ]);
  });

  it("asks whether the session ended before a 403 stands, and only for a 403 (auth-21)", async () => {
    vi.stubGlobal("window", {});
    let held = (_ended: boolean) => {};
    check.signInIfSessionEnded.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => (held = resolve)),
    );
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "Invalid token." }), { status: 403 }),
    );
    let settled = false;
    const refused = platformFetch("/api/z/")
      .then(
        () => expect.fail("the call succeeded"),
        (error: unknown) => error,
      )
      .finally(() => (settled = true));
    await vi.waitFor(() => expect(check.signInIfSessionEnded).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(settled).toBe(false);
    held(false);
    expect(await refused).toMatchObject({ status: 403, detail: "Invalid token." });
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    await expect(platformFetch("/api/z/")).rejects.toMatchObject({ status: 500 });
    expect(check.signInIfSessionEnded).toHaveBeenCalledTimes(1);
  });

  it("holds the tab as work in progress while it runs, and a failed call ends its count (R12)", async () => {
    expect(isBusy()).toBe(false);
    let answer = (_response: Response) => {};
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (answer = resolve)));
    const call = platformFetch("/api/x/", { method: "POST" });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(isBusy()).toBe(true);
    answer(new Response("{}"));
    await call;
    expect(isBusy()).toBe(false);
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    await expect(platformFetch("/api/x/")).rejects.toMatchObject({ status: "FETCH_ERROR" });
    expect(isBusy()).toBe(false);
  });

  it("sends no write from a tab left on another platform, and says why where they acted (FR-S06)", async () => {
    const session: Record<string, string> = {
      dm_token: "dm-1",
      tenant: "acme",
      tenants: JSON.stringify([{ key: "acme", platform_name: "Acme University" }]),
    };
    vi.stubGlobal("window", { location: { pathname: "/platform/beta/prospects" } });
    vi.stubGlobal("localStorage", { getItem: (k: string) => session[k] ?? null });
    await expect(platformFetch("/api/x/", { method: "POST", body: {} })).rejects.toEqual({
      status: "STALE",
      detail: "You switched to Acme University in another tab. Go there, or reload, to carry on.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(isBusy()).toBe(false);
    // A read still goes out.
    fetchMock.mockResolvedValueOnce(new Response("{}"));
    await expect(platformFetch("/api/x/")).resolves.toEqual({});
  });
});

describe("the helpers", () => {
  it("reads the platform's status from a failure, and nothing from anything else", () => {
    expect(failedWith({ status: 404 })).toBe(404);
    expect(failedWith({ status: "FETCH_ERROR" })).toBeUndefined();
    expect(failedWith(null)).toBeUndefined();
  });

  it("takes rows from a page or a bare list", () => {
    expect(rowsOf([1, 2])).toEqual([1, 2]);
    expect(rowsOf({ results: [3] })).toEqual([3]);
    expect(rowsOf({})).toEqual([]);
    expect(rowsOf(null)).toEqual([]);
  });
});
