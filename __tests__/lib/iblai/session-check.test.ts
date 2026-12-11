import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import config from "@/lib/iblai/config";

const auth = vi.hoisted(() => ({
  LOCAL_STORAGE_KEYS: { DM_TOKEN: "dm_token" },
  redirectToAuthSpa: vi.fn<(...args: unknown[]) => Promise<void>>(async () => {}),
}));
vi.mock("@/lib/iblai/auth-utils", () => auth);

const SIGNED_IN: Record<string, string> = {
  dm_token: "tok",
  userData: JSON.stringify({ user_nicename: "ada" }),
  current_tenant: JSON.stringify({ key: "acme" }),
};
const CHECK = `${config.dmUrl()}/api/ai-mentor/orgs/acme/users/ada/recently-accessed-mentors/`;

/** A fresh module (the ask in flight is its state) in a tab holding `stored`, the DM answering the check `answer`. */
async function tab(answer: number | Error, stored = SIGNED_IN) {
  vi.resetModules();
  const localStorage = { getItem: (k: string) => stored[k] ?? null };
  vi.stubGlobal("window", { localStorage });
  vi.stubGlobal("localStorage", localStorage);
  const ask = vi.fn<typeof fetch>(async () => {
    if (answer instanceof Error) throw answer;
    return new Response(null, { status: answer });
  });
  vi.stubGlobal("fetch", ask);
  return { ...(await import("@/lib/iblai/session-check")), ask };
}

beforeEach(() => auth.redirectToAuthSpa.mockClear());
afterEach(() => vi.unstubAllGlobals());

describe("signInIfSessionEnded", () => {
  it("signs in again, past the SDK's skip for a recent sign-in, when the check answers 401", async () => {
    const { signInIfSessionEnded, ask } = await tab(401);
    await expect(signInIfSessionEnded()).resolves.toBe(true);
    expect(auth.redirectToAuthSpa).toHaveBeenCalledTimes(1);
    expect(auth.redirectToAuthSpa).toHaveBeenCalledWith(undefined, undefined, true, true, true);
    expect(ask).toHaveBeenCalledTimes(1);
    const [url, init] = ask.mock.calls[0];
    expect(url).toBe(CHECK);
    expect(init).toMatchObject({ credentials: "omit", headers: { Authorization: "Token tok" } });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("leaves the refusal standing when the session holds or the check is refused itself", async () => {
    for (const status of [200, 204, 403, 404, 429, 500]) {
      const { signInIfSessionEnded } = await tab(status);
      await expect(signInIfSessionEnded()).resolves.toBe(false);
    }
    expect(auth.redirectToAuthSpa).not.toHaveBeenCalled();
  });

  it("leaves the refusal standing when the check gets no answer", async () => {
    const { signInIfSessionEnded } = await tab(new TypeError("Failed to fetch"));
    await expect(signInIfSessionEnded()).resolves.toBe(false);
    expect(auth.redirectToAuthSpa).not.toHaveBeenCalled();
  });

  it("asks once for refusals that arrive together, and again for a later one while the session holds", async () => {
    const { signInIfSessionEnded, ask } = await tab(200);
    const together = [signInIfSessionEnded(), signInIfSessionEnded(), signInIfSessionEnded()];
    expect(await Promise.all(together)).toEqual([false, false, false]);
    expect(ask).toHaveBeenCalledTimes(1);
    await signInIfSessionEnded();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("signs in once: after an ended session, later refusals neither ask nor sign in again", async () => {
    const { signInIfSessionEnded, ask } = await tab(401);
    expect(await Promise.all([signInIfSessionEnded(), signInIfSessionEnded()])).toEqual([
      true,
      true,
    ]);
    await expect(signInIfSessionEnded()).resolves.toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(auth.redirectToAuthSpa).toHaveBeenCalledTimes(1);
  });

  it("names the person and the session's platform in the path, encoded", async () => {
    const { signInIfSessionEnded, ask } = await tab(200, {
      dm_token: "tok",
      userData: JSON.stringify({ user_nicename: "a b/c" }),
      tenant: "x&y",
    });
    await signInIfSessionEnded();
    expect(ask.mock.calls[0][0]).toBe(
      `${config.dmUrl()}/api/ai-mentor/orgs/x%26y/users/a%20b%2Fc/recently-accessed-mentors/`,
    );
  });

  it("asks nothing without a person or a platform to name", async () => {
    const noPerson = { dm_token: "tok", current_tenant: SIGNED_IN.current_tenant };
    const noPlatform = { dm_token: "tok", userData: SIGNED_IN.userData };
    for (const stored of [noPerson, noPlatform]) {
      const { signInIfSessionEnded, ask } = await tab(401, stored);
      await expect(signInIfSessionEnded()).resolves.toBe(false);
      expect(ask).not.toHaveBeenCalled();
    }
    expect(auth.redirectToAuthSpa).not.toHaveBeenCalled();
  });

  it("sends no credential when the session holds no token, and signs in on the DM's 401", async () => {
    const { signInIfSessionEnded, ask } = await tab(401, {
      userData: SIGNED_IN.userData,
      current_tenant: SIGNED_IN.current_tenant,
    });
    await expect(signInIfSessionEnded()).resolves.toBe(true);
    expect(ask.mock.calls[0][1]?.headers).toEqual({});
    expect(auth.redirectToAuthSpa).toHaveBeenCalledTimes(1);
  });
});
