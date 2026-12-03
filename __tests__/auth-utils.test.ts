import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  redirectToAuthSpa: vi.fn<(options: Record<string, unknown>) => Promise<void>>(async () => {}),
  handleLogout: vi.fn<(options: Record<string, unknown>) => void>(),
  handleTenantSwitch: vi.fn<(key: string, options: Record<string, unknown>) => Promise<void>>(
    async () => {},
  ),
  clearCurrentTenantCookie: vi.fn<() => void>(),
}));
vi.mock("@iblai/iblai-js/web-utils", () => sdk);

let store: Record<string, string> = {};

async function load() {
  vi.resetModules();
  return import("@/lib/iblai/auth-utils");
}

beforeEach(() => {
  store = {};
  const localStorage = { getItem: (k: string) => store[k] ?? null };
  vi.stubGlobal("window", { localStorage });
  vi.stubGlobal("localStorage", localStorage);
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://recruit.example.edu/");
  vi.stubEnv("NEXT_PUBLIC_AUTH_URL", "");
  for (const fn of Object.values(sdk)) fn.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.doUnmock("@/lib/iblai/native");
});

describe("hasNonExpiredAuthToken", () => {
  it("needs a token whose expiry, when there is one, is still ahead", async () => {
    const { hasNonExpiredAuthToken } = await load();
    expect(hasNonExpiredAuthToken()).toBe(false);
    store.axd_token = "t";
    expect(hasNonExpiredAuthToken()).toBe(true);
    store.axd_token_expires = new Date(Date.now() + 60_000).toISOString();
    expect(hasNonExpiredAuthToken()).toBe(true);
    store.axd_token_expires = new Date(Date.now() - 60_000).toISOString();
    expect(hasNonExpiredAuthToken()).toBe(false);
  });

  it("is false with no browser", async () => {
    vi.unstubAllGlobals();
    const { hasNonExpiredAuthToken } = await load();
    expect(hasNonExpiredAuthToken()).toBe(false);
  });
});

describe("the sign-in round trips", () => {
  it("sends the browser straight to the sign-in app, with no hop through recruit's server", async () => {
    const { redirectToAuthSpa } = await load();
    await redirectToAuthSpa("/platform/acme", "acme", true, false, true);
    const options = sdk.redirectToAuthSpa.mock.calls[0][0];
    expect(options).toMatchObject({
      redirectTo: "/platform/acme",
      platformKey: "acme",
      logout: true,
      saveRedirect: false,
      forceRedirect: true,
      authUrl: "https://login.iblai.app",
      appName: "mentor",
      redirectPathStorageKey: "redirect-to",
      scheme: "iblai-recruit",
    });
    expect(options).not.toHaveProperty("authRedirectProxy");
  });

  it("signs a locked build in to its own platform, whatever was asked (nat-21)", async () => {
    vi.doMock("@/lib/iblai/native", () => ({
      isTauri: () => true,
      readShell: async () => ({ locked: "acme", noCheckout: false }),
    }));
    const { redirectToAuthSpa } = await load();
    await redirectToAuthSpa("/platform/globex", "globex");
    expect(sdk.redirectToAuthSpa.mock.calls[0][0]).toMatchObject({ platformKey: "acme" });
  });

  it("signs out and switches back to recruit's one address", async () => {
    const { handleLogout, handleTenantSwitch } = await load();
    handleLogout();
    expect(sdk.handleLogout).toHaveBeenCalledWith(
      expect.objectContaining({
        redirectUrl: "https://recruit.example.edu",
        tenantStorageKey: "tenant",
      }),
    );
    await handleTenantSwitch("globex", true);
    expect(sdk.handleTenantSwitch).toHaveBeenCalledWith(
      "globex",
      expect.objectContaining({
        redirectUrl: "https://recruit.example.edu",
        saveRedirect: true,
        clearCurrentTenantCookie: sdk.clearCurrentTenantCookie,
      }),
    );
  });
});
