/**
 * The sign-in landings (FR-011). The SDK's SsoLogin resolves the page to open (the saved
 * `redirect-to`, else the return's `?redirect-path=`, else `/`); both come from the browser, so only
 * a plain path on this site opens, and one naming another platform than the one signed in to opens
 * `/`, which picks the session's own.
 */
import { tenantKeyFromPath } from "@/lib/iblai/tenant";

/** What a sign-in may store: the session, never a platform list or a page to open (auth-19). */
const SESSION_KEYS = new Set([
  "axd_token",
  "axd_token_expires",
  "dm_token",
  "dm_token_expires",
  "edx_jwt_token",
  "userData",
  "user_metadata",
  "tenant",
  "current_tenant",
]);

const decodes = (path: string) => {
  try {
    decodeURIComponent(path);
    return true;
  } catch {
    return false;
  }
};

/** One leading slash, no `//` or `/\` authority, no control character, escapes that decode. */
const isPlainPath = (path: string) =>
  /^\/(?![/\\])/.test(path) && !/\p{Cc}/u.test(path) && decodes(path);

export function resolveSsoRedirectPath(path: string, data: Record<string, string>): string {
  if (!isPlainPath(path)) return "/";
  const signedInTo = data?.tenant;
  return path.startsWith("/platform/") && signedInTo && tenantKeyFromPath(path) !== signedInTo
    ? "/"
    : path;
}

/** The session a return hands over in `?data=`, or null when it is missing, broken or holds no tokens. */
export function parseSsoData(raw: string | null): Record<string, string> | null {
  try {
    const data: unknown = JSON.parse(raw ?? "");
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const { axd_token, dm_token } = data as Record<string, unknown>;
    return typeof axd_token === "string" && axd_token && typeof dm_token === "string" && dm_token
      ? (data as Record<string, string>)
      : null;
  } catch {
    return null;
  }
}

/** The payload's session keys only. */
export const sessionOnly = (data: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(data).filter(([key]) => SESSION_KEYS.has(key)));
