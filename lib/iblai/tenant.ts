/**
 * The session the sign-in stored in localStorage, read for the platform in the address
 * (`/platform/[tenantKey]/…`). The SDK names the keys:
 *
 *   - `tenants`         every platform the user belongs to (`key`, `is_admin`, …)
 *   - `current_tenant`  the platform the session is scoped to (an object, or a bare key)
 *   - `tenant`          the platform the SDK last signed in to
 *   - `userData`        the signed-in user (`user_nicename`, `user_email`, …)
 */

export type TenantEntry = {
  key: string;
  is_admin?: boolean;
  org?: string;
  name?: string;
  platform_name?: string;
  show_paywall?: boolean;
  [k: string]: unknown;
};

export type UserData = {
  user_id?: number;
  user_nicename?: string;
  user_email?: string;
  user_display_name?: string;
  user_fullname?: string | null;
  [k: string]: unknown;
};

/** A stored JSON value, or `fallback` when it is missing or unreadable. */
function readJson(key: string, fallback: unknown): unknown {
  if (typeof window === "undefined") return fallback;
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}

/** The platforms the sign-in handed the browser, or [] when signed out. */
export function readTenants(): TenantEntry[] {
  const parsed = readJson("tenants", []);
  return Array.isArray(parsed) ? parsed : [];
}

/** The signed-in user, or null. */
export function readUserData(): UserData | null {
  const parsed = readJson("userData", null);
  return parsed && typeof parsed === "object" ? (parsed as UserData) : null;
}

export const readUsername = (): string => readUserData()?.user_nicename ?? "";

export const readUserEmail = (): string => readUserData()?.user_email ?? "";

export function readUserId(): number | null {
  const id = readUserData()?.user_id;
  return typeof id === "number" ? id : null;
}

/** The platform the session is scoped to: `current_tenant` (an object or a bare key), else `tenant`. */
export function readCurrentTenantKey(): string {
  if (typeof window === "undefined") return "";
  const raw = localStorage.getItem("current_tenant");
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.key === "string") return parsed.key;
      if (typeof parsed === "string") return parsed;
    } catch {
      return raw;
    }
  }
  return localStorage.getItem("tenant") ?? "";
}

/** The platform the SDK remembers (`tenant`, then `current_tenant`), "" when none. */
export function readStoredTenantKey(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("tenant") || readCurrentTenantKey();
}

/** The `tenants` entry for a platform, if the user belongs to it. */
export const findTenant = (tenantKey: string): TenantEntry | undefined =>
  readTenants().find((t) => t.key === tenantKey);

/** Whether the signed-in user administers `tenantKey`. */
export const isTenantAdmin = (tenantKey: string): boolean => !!findTenant(tenantKey)?.is_admin;

/** A page inside a platform: `/platform/<key>/<path>`. */
export function tenantHref(tenantKey: string, path = ""): string {
  const clean = path && !path.startsWith("/") ? `/${path}` : path;
  return `/platform/${encodeURIComponent(tenantKey)}${clean}`;
}

/** The platform an address names, or null off the platform routes. */
export function tenantKeyFromPath(pathname: string): string | null {
  const m = pathname.match(/^\/platform\/([^/]+)/);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

/** A generated key (`2c0da5f7…`, a UUID) is an identifier, never a name. */
export function isHashLike(value?: string | null): boolean {
  if (!value) return false;
  return (
    /^[0-9a-f]{20,}$/i.test(value) ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

/** A short, readable id for a platform key (`2c0da5f7`), for secondary lines. */
export function shortTenantKey(key?: string | null): string {
  if (!key) return "";
  return isHashLike(key) ? key.slice(0, 8) : key;
}

/** A platform's own name, or "" when it has none: callers show the catalog's "Platform <key>". */
export function tenantDisplayName(t?: TenantEntry | null): string {
  if (!t) return "";
  return [t.platform_name, t.name, t.org, t.key].find((c) => c && !isHashLike(c)) ?? "";
}

/** Whether a platform has no name of its own. */
export const isUnnamedTenant = (t?: TenantEntry | null): boolean => !!t && !tenantDisplayName(t);
