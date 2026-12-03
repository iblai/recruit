import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const host = vi.hoisted(() => ({
  invoke: vi.fn<(command: string) => Promise<unknown>>(),
  platform: vi.fn<() => string>(),
  isInAppPurchaseAllowed: vi.fn<() => Promise<boolean>>(),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: host.invoke }));
vi.mock("@tauri-apps/plugin-os", () => ({ platform: host.platform }));
vi.mock("@iblai/iblai-js/web-utils", () => ({
  isInAppPurchaseAllowed: host.isInAppPurchaseAllowed,
}));

async function load() {
  vi.resetModules();
  return import("@/lib/iblai/native");
}

const inShell = () => vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
const browser = { locked: "", noCheckout: false };

beforeEach(() => {
  host.invoke.mockReset().mockResolvedValue("");
  host.platform.mockReset().mockReturnValue("windows");
  host.isInAppPurchaseAllowed.mockReset().mockResolvedValue(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("isTauri", () => {
  it("is the shell's own globals", async () => {
    const { isTauri } = await load();
    expect(isTauri()).toBe(false);
    vi.stubGlobal("window", {});
    expect(isTauri()).toBe(false);
    vi.stubGlobal("window", { __TAURI__: {} });
    expect(isTauri()).toBe(true);
    inShell();
    expect(isTauri()).toBe(true);
  });
});

describe("readShell", () => {
  it("gives a browser neither rule, asking nothing", async () => {
    vi.stubGlobal("window", {});
    const { readShell, shell } = await load();
    expect(await readShell()).toEqual(browser);
    expect(shell()).toEqual(browser);
    expect(host.invoke).not.toHaveBeenCalled();
  });

  it("reads the lock once and keeps it (nat-21 to nat-24)", async () => {
    inShell();
    host.invoke.mockResolvedValue(" acme\n");
    const { readShell, shell } = await load();
    expect(shell()).toEqual(browser);
    expect(await readShell()).toMatchObject({ locked: "acme" });
    await readShell();
    expect(host.invoke).toHaveBeenCalledTimes(1);
    expect(host.invoke).toHaveBeenCalledWith("get_locked_tenant");
    expect(shell().locked).toBe("acme");
  });

  it("keeps an iOS build without in-app purchase from every checkout, and no other build (nat-25, nat-26)", async () => {
    inShell();
    const builds: [string, boolean, boolean][] = [
      ["ios", false, true],
      ["ios", true, false],
      ["macos", false, false],
      ["android", false, false],
      ["windows", false, false],
    ];
    for (const [os, purchase, noCheckout] of builds) {
      host.platform.mockReturnValue(os);
      host.isInAppPurchaseAllowed.mockResolvedValue(purchase);
      const { readShell } = await load();
      expect((await readShell()).noCheckout, `${os}, purchase ${purchase}`).toBe(noCheckout);
    }
  });

  it("logs a shell that can't answer and gives it a browser's rules", async () => {
    inShell();
    host.invoke.mockRejectedValue(new Error("unknown command"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { readShell } = await load();
    expect(await readShell()).toEqual(browser);
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining("could not be read"),
      expect.any(Error),
    );
  });
});
