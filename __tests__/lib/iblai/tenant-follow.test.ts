import { afterEach, describe, expect, it, vi } from "vitest";
import {
  leaver,
  marksStale,
  mayFollow,
  staleWrite,
  staleWriteRefusal,
} from "@/lib/iblai/tenant-follow";

/** The browser with this stored session. */
function stored(session: Record<string, string>) {
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", { getItem: (k: string) => session[k] ?? null });
}

afterEach(() => vi.unstubAllGlobals());

describe("marksStale (R8, FR-S03)", () => {
  it("is true once a session is stored on another platform than the tab's", () => {
    expect(marksStale({ token: "t", storedTenant: "acme", tabTenant: "beta" })).toBe(true);
  });

  it("is false while a switch only starts: storage cleared, the new key written with no session", () => {
    expect(marksStale({ token: null, storedTenant: "acme", tabTenant: "beta" })).toBe(false);
    expect(marksStale({ token: "", storedTenant: "acme", tabTenant: "beta" })).toBe(false);
  });

  it("is false on the tab's own platform, or with no platform stored", () => {
    expect(marksStale({ token: "t", storedTenant: "beta", tabTenant: "beta" })).toBe(false);
    expect(marksStale({ token: "t", storedTenant: "", tabTenant: "beta" })).toBe(false);
  });
});

describe("mayFollow (FR-S03, FR-S05)", () => {
  it("waits while the tab isn't stale or the switch lock is held, busy or not", () => {
    for (const busy of [false, true]) {
      expect(mayFollow({ stale: false, switchInProgress: false, busy })).toBe("wait");
      expect(mayFollow({ stale: true, switchInProgress: true, busy })).toBe("wait");
    }
  });

  it("follows from an idle stale tab; a busy one shows the notice", () => {
    expect(mayFollow({ stale: true, switchInProgress: false, busy: false })).toBe("follow");
    expect(mayFollow({ stale: true, switchInProgress: false, busy: true })).toBe("notice");
  });
});

describe("leaver (FR-S03)", () => {
  /** A way out on a clock the test moves. */
  function out(quiet?: number) {
    const go = vi.fn<() => void>();
    const clock = { at: 1_000_000 };
    return { go, clock, home: leaver(go, quiet, () => clock.at) };
  }

  it("follows once however many checks say so while that navigation is under way", () => {
    const { go, clock, home } = out();
    home.follow();
    home.follow();
    clock.at += 9_999;
    home.follow();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("follows again once the quiet time is over: a navigation that never came", () => {
    const { go, clock, home } = out(500);
    home.follow();
    clock.at += 500;
    home.follow();
    expect(go).toHaveBeenCalledTimes(2);
  });

  it("leaves at once whenever asked, and a follow right after it waits", () => {
    const { go, clock, home } = out();
    home.follow();
    home.leave();
    home.leave();
    expect(go).toHaveBeenCalledTimes(3);
    clock.at += 5_000;
    home.follow();
    expect(go).toHaveBeenCalledTimes(3);
  });

  it("reads the time itself when given no clock", () => {
    const go = vi.fn<() => void>();
    const home = leaver(go);
    home.follow();
    home.follow();
    expect(go).toHaveBeenCalledTimes(1);
  });
});

describe("staleWrite (R13, FR-S06)", () => {
  it("is true for any method but GET when the session's platform isn't the address's", () => {
    for (const method of ["POST", "PATCH", "PUT", "DELETE", "post"])
      expect(staleWrite({ method, storedTenant: "acme", routeTenant: "beta" })).toBe(true);
  });

  it("leaves reads alone", () => {
    for (const method of ["GET", "get", undefined])
      expect(staleWrite({ method, storedTenant: "acme", routeTenant: "beta" })).toBe(false);
  });

  it("is false on the session's platform, off the platform pages, or with no platform stored", () => {
    expect(staleWrite({ method: "POST", storedTenant: "beta", routeTenant: "beta" })).toBe(false);
    expect(staleWrite({ method: "POST", storedTenant: "acme", routeTenant: null })).toBe(false);
    expect(staleWrite({ method: "POST", storedTenant: "", routeTenant: "beta" })).toBe(false);
  });
});

describe("staleWriteRefusal", () => {
  const tenants = JSON.stringify([{ key: "acme", platform_name: "Acme University" }]);

  it("refuses a stale tab's write in the switch's words, naming the session's platform", () => {
    stored({ tenant: "acme", tenants });
    expect(staleWriteRefusal("POST", "/platform/beta/prospects")).toEqual({
      status: "STALE",
      detail: "You switched to Acme University in another tab. Go there, or reload, to carry on.",
    });
  });

  it("names a platform the stored list lacks by its key", () => {
    stored({ tenant: "acme" });
    expect(staleWriteRefusal("PATCH", "/platform/beta")?.detail).toBe(
      "You switched to acme in another tab. Go there, or reload, to carry on.",
    );
  });

  it("refuses nothing else: a read, the session's own platform, no address, no browser", () => {
    stored({ tenant: "acme", tenants });
    expect(staleWriteRefusal("GET", "/platform/beta")).toBeUndefined();
    expect(staleWriteRefusal("POST", "/platform/acme/prospects")).toBeUndefined();
    expect(staleWriteRefusal("POST", undefined)).toBeUndefined();
    vi.unstubAllGlobals();
    expect(staleWriteRefusal("POST", "/platform/beta")).toBeUndefined();
  });

  it("lets a read go without reading the session", () => {
    const getItem = vi.fn<(key: string) => string | null>(() => "acme");
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", { getItem });
    expect(staleWriteRefusal("GET", "/platform/beta")).toBeUndefined();
    expect(staleWriteRefusal(undefined, "/platform/beta")).toBeUndefined();
    expect(getItem).not.toHaveBeenCalled();
  });
});
