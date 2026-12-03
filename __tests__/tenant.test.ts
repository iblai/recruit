import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  findTenant,
  isHashLike,
  isTenantAdmin,
  isUnnamedTenant,
  readCurrentTenantKey,
  readStoredTenantKey,
  readTenants,
  readUserData,
  readUserEmail,
  readUserId,
  readUsername,
  shortTenantKey,
  tenantDisplayName,
  tenantHref,
  tenantKeyFromPath,
} from "@/lib/iblai/tenant";

// The session the sign-in stores, in a stub localStorage.
let store: Record<string, string> = {};

beforeEach(() => {
  store = {};
  const localStorage = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => void (store[k] = v),
    removeItem: (k: string) => void delete store[k],
  };
  vi.stubGlobal("window", { localStorage });
  vi.stubGlobal("localStorage", localStorage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readTenants", () => {
  it("returns the stored platforms", () => {
    store.tenants = JSON.stringify([{ key: "acme" }, { key: "globex" }]);
    expect(readTenants().map((t) => t.key)).toEqual(["acme", "globex"]);
  });

  it("returns [] when nothing, something broken or a non-list is stored", () => {
    expect(readTenants()).toEqual([]);
    store.tenants = "{not json";
    expect(readTenants()).toEqual([]);
    store.tenants = JSON.stringify({ key: "acme" });
    expect(readTenants()).toEqual([]);
  });

  it("returns [] with no browser at all", () => {
    vi.unstubAllGlobals();
    expect(readTenants()).toEqual([]);
    expect(readCurrentTenantKey()).toBe("");
    expect(readStoredTenantKey()).toBe("");
  });
});

describe("the signed-in user", () => {
  it("reads the user's name, email and id", () => {
    store.userData = JSON.stringify({
      user_nicename: "ana",
      user_email: "ana@example.edu",
      user_id: 7,
    });
    expect(readUserData()?.user_nicename).toBe("ana");
    expect(readUsername()).toBe("ana");
    expect(readUserEmail()).toBe("ana@example.edu");
    expect(readUserId()).toBe(7);
  });

  it("is empty when signed out or the stored user is broken", () => {
    expect(readUserData()).toBeNull();
    expect(readUsername()).toBe("");
    expect(readUserEmail()).toBe("");
    expect(readUserId()).toBeNull();
    store.userData = JSON.stringify("ana");
    expect(readUserData()).toBeNull();
    store.userData = JSON.stringify({ user_id: "7" });
    expect(readUserId()).toBeNull();
  });
});

describe("membership", () => {
  beforeEach(() => {
    store.tenants = JSON.stringify([
      { key: "acme", is_admin: true },
      { key: "globex", is_admin: false },
    ]);
  });

  it("finds a platform the user belongs to", () => {
    expect(findTenant("globex")?.key).toBe("globex");
    expect(findTenant("nope")).toBeUndefined();
  });

  it("is admin only where the session says so", () => {
    expect(isTenantAdmin("acme")).toBe(true);
    expect(isTenantAdmin("globex")).toBe(false);
    expect(isTenantAdmin("nope")).toBe(false);
  });
});

describe("readCurrentTenantKey", () => {
  it("reads the key out of the object the SDK writes, a JSON string or a bare key", () => {
    store.current_tenant = JSON.stringify({ key: "acme", name: "Acme Inc" });
    expect(readCurrentTenantKey()).toBe("acme");
    store.current_tenant = JSON.stringify("acme");
    expect(readCurrentTenantKey()).toBe("acme");
    store.current_tenant = "acme";
    expect(readCurrentTenantKey()).toBe("acme");
  });

  it("falls back to the SDK's `tenant`, then to nothing", () => {
    expect(readCurrentTenantKey()).toBe("");
    store.tenant = "globex";
    expect(readCurrentTenantKey()).toBe("globex");
    store.current_tenant = JSON.stringify({ name: "No key here" });
    expect(readCurrentTenantKey()).toBe("globex");
  });
});

describe("readStoredTenantKey", () => {
  it("prefers the SDK's `tenant`, then the current platform", () => {
    store.tenant = "globex";
    store.current_tenant = JSON.stringify({ key: "acme" });
    expect(readStoredTenantKey()).toBe("globex");
    delete store.tenant;
    expect(readStoredTenantKey()).toBe("acme");
  });
});

describe("addresses", () => {
  it("builds a platform's path, encoding the key", () => {
    expect(tenantHref("acme", "/activities")).toBe("/platform/acme/activities");
    expect(tenantHref("acme", "activities")).toBe("/platform/acme/activities");
    expect(tenantHref("acme")).toBe("/platform/acme");
    expect(tenantHref("my org", "/tags")).toBe("/platform/my%20org/tags");
    expect(tenantHref("a/b")).toBe("/platform/a%2Fb");
  });

  it("reads the platform out of an address, decoded", () => {
    expect(tenantKeyFromPath("/platform/acme")).toBe("acme");
    expect(tenantKeyFromPath("/platform/acme/applications/12")).toBe("acme");
    expect(tenantKeyFromPath("/platform/my%20org/tags")).toBe("my org");
  });

  it("is null off the platform routes and for a key that doesn't decode", () => {
    expect(tenantKeyFromPath("/")).toBeNull();
    expect(tenantKeyFromPath("/platform/")).toBeNull();
    expect(tenantKeyFromPath("/error/403")).toBeNull();
    expect(tenantKeyFromPath("/platform/%E0%A4%A")).toBeNull();
  });
});

describe("names", () => {
  const hash = "2c0da5f7216d4b639f7a2b200307ebd2";

  it("treats generated keys as identifiers", () => {
    expect(isHashLike(hash)).toBe(true);
    expect(isHashLike("f11cbe65-0d6b-49cd-806f-406f635cfe2d")).toBe(true);
    expect(isHashLike("sfbu")).toBe(false);
    expect(isHashLike("")).toBe(false);
    expect(shortTenantKey(hash)).toBe("2c0da5f7");
    expect(shortTenantKey("sfbu")).toBe("sfbu");
    expect(shortTenantKey(null)).toBe("");
  });

  it("prefers the platform name, then name, then org, then a readable key", () => {
    expect(
      tenantDisplayName({ key: "acme", org: "ACME", name: "Acme", platform_name: "Acme Inc" }),
    ).toBe("Acme Inc");
    expect(tenantDisplayName({ key: "acme", org: "ACME", name: "Acme" })).toBe("Acme");
    expect(tenantDisplayName({ key: "acme", org: "ACME" })).toBe("ACME");
    expect(tenantDisplayName({ key: "acme" })).toBe("acme");
    expect(tenantDisplayName({ key: hash, platform_name: "Acme" })).toBe("Acme");
  });

  it("has no name for a platform named only by its key, nor for none", () => {
    const unnamed = { key: hash, org: hash, platform_name: hash };
    expect(tenantDisplayName(unnamed)).toBe("");
    expect(isUnnamedTenant(unnamed)).toBe(true);
    expect(isUnnamedTenant({ key: "sfbu", platform_name: "SFBU" })).toBe(false);
    expect(tenantDisplayName(null)).toBe("");
    expect(isUnnamedTenant(undefined)).toBe(false);
  });
});
