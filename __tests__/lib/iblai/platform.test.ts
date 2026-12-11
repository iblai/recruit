import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import config from "@/lib/iblai/config";
import { failedWith, platformFetch, rowsOf, sessionAuthorization } from "@/lib/iblai/platform";

// Whether a refusal came from a session that ended (lib/iblai/session-check.ts): it held, by default.
const check = vi.hoisted(() => ({
  signInIfSessionEnded: vi.fn<() => Promise<boolean>>(async () => false),
}));
vi.mock("@/lib/iblai/session-check", () => check);

const fetchMock = vi.fn<typeof fetch>();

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
