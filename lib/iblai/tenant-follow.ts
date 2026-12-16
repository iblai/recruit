/**
 * A tab left behind by a switch made in another tab (spec 002, research R8, R13): when it follows,
 * and which of its writes are refused before they are sent.
 */
import type { CrmApiError } from "@/lib/crm/types";
import { platformName } from "@/lib/iblai/platform-name";
import { findTenant, readStoredTenantKey, tenantKeyFromPath } from "@/lib/iblai/tenant";
import messages from "@/messages/en.json";

/**
 * Whether the stored session is another platform's than the tab's. A switch that only starts clears
 * storage and writes the new platform's key with no session, so only the hand-back's session counts.
 */
export function marksStale({
  token,
  storedTenant,
  tabTenant,
}: {
  token: string | null;
  storedTenant: string;
  tabTenant: string;
}): boolean {
  return !!token && !!storedTenant && storedTenant !== tabTenant;
}

/** What a tab does now: nothing while the switch lock is held, else follow, or say so when busy. */
export function mayFollow({
  stale,
  switchInProgress,
  busy,
}: {
  stale: boolean;
  switchInProgress: boolean;
  busy: boolean;
}): "follow" | "notice" | "wait" {
  if (!stale || switchInProgress) return "wait";
  return busy ? "notice" : "follow";
}

/**
 * A tab's way out: `leave` goes at once, `follow` only when the tab hasn't left in the last `quiet`
 * ms, since a navigation asked for again is cancelled and started over.
 */
export function leaver(go: () => void, quiet = 10_000, now: () => number = Date.now) {
  let left = -Infinity;
  const leave = () => {
    left = now();
    go();
  };
  return {
    leave,
    follow: () => {
      if (now() - left >= quiet) leave();
    },
  };
}

const isWrite = (method = "GET") => method.toUpperCase() !== "GET";

/** A write (any method but GET) from an address on another platform than the session's. */
export function staleWrite({
  method = "GET",
  storedTenant,
  routeTenant,
}: {
  method?: string;
  storedTenant: string;
  routeTenant: string | null;
}): boolean {
  return isWrite(method) && !!storedTenant && !!routeTenant && storedTenant !== routeTenant;
}

/** The refusal of a write from the page at `pathname` that the session no longer serves (FR-S06). */
export function staleWriteRefusal(
  method: string | undefined,
  pathname: string | undefined,
): CrmApiError | undefined {
  // A read goes out as it is, without reading the session.
  if (!isWrite(method)) return undefined;
  const storedTenant = readStoredTenantKey();
  const routeTenant = pathname ? tenantKeyFromPath(pathname) : null;
  if (!staleWrite({ method, storedTenant, routeTenant })) return undefined;
  const platform = platformName(storedTenant, findTenant(storedTenant));
  return { status: "STALE", detail: messages.switch.staleWrite.replace("{platform}", platform) };
}
