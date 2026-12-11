/**
 * Whether a refusal came from a session the platform ended (auth-21). The DM answers a dead token
 * 403 on most views and 401 only on views that ask for a token first, as this read does. Remove
 * once the DM answers it 401 everywhere (iblai-platform#3111).
 */
import config from "@/lib/iblai/config";
import { LOCAL_STORAGE_KEYS, redirectToAuthSpa } from "@/lib/iblai/auth-utils";
import { readCurrentTenantKey, readUsername } from "@/lib/iblai/tenant";

/** How long the check may take before the refusal stands as it came. */
const CHECK_TIMEOUT_MS = 10_000;

let asking: Promise<boolean> | null = null;
let ended = false;

/**
 * After a 403: whether the session has ended, in which case it signs in again, once a page.
 * Refusals that arrive together share one ask; any answer but 401, or none, leaves them standing.
 */
export function signInIfSessionEnded(): Promise<boolean> {
  if (ended) return Promise.resolve(true);
  asking ??= ask().finally(() => {
    asking = null;
  });
  return asking;
}

async function ask(): Promise<boolean> {
  const platform = readCurrentTenantKey();
  const username = readUsername();
  if (!platform || !username) return false;
  const token = localStorage.getItem(LOCAL_STORAGE_KEYS.DM_TOKEN);
  const enc = encodeURIComponent;
  const status = await fetch(
    `${config.dmUrl()}/api/ai-mentor/orgs/${enc(platform)}/users/${enc(username)}/recently-accessed-mentors/`,
    {
      credentials: "omit",
      headers: token ? { Authorization: `Token ${token}` } : {},
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    },
  ).then(
    (response) => response.status,
    () => 0,
  );
  if (status !== 401) return false;
  ended = true;
  // Forced: the SDK skips an unforced sign-in while a revoked token's stored dates still hold.
  void redirectToAuthSpa(undefined, undefined, true, true, true);
  return true;
}
