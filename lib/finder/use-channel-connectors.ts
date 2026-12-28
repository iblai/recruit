"use client";

/**
 * The Finding card's hold on finder's connectors: their status, read when the card opens and after
 * every press, and one press at a time, each over finder's settings as the platform holds them then.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useDispatch } from "react-redux";
import { tenantApiSlice } from "@iblai/iblai-js/data-layer";
import { useSession } from "@/hooks/use-session";
import { platformFetch } from "@/lib/iblai/platform";
import { channelsStatus, type ChannelsStatus, type Press } from "@/lib/finder/channel-connectors";
import type { FoundPlatform } from "@/lib/finder/found";
import { readFinderSettings } from "@/lib/finder/org-settings";

/** Where a press was made: a channel's switch, or one of the two keys. */
export type Pressed = FoundPlatform | "apify" | "firecrawl";

// The press that is running, for the whole page: it goes on when the tab is left, and every press
// writes the same list on the Chief of Staff.
let running: Pressed | null = null;
const watchers = new Set<() => void>();
const setRunning = (at: Pressed | null) => {
  running = at;
  for (const tell of watchers) tell();
};
const watch = (tell: () => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};

export function useChannelConnectors(chief: string) {
  const { tenantKey, username } = useSession();
  const dispatch = useDispatch();
  const [status, setStatus] = useState<ChannelsStatus | null>(null);
  const [statusError, setStatusError] = useState<unknown>(null);
  const busy = useSyncExternalStore(
    watch,
    () => running,
    () => null,
  );
  const shown = useRef(false);
  const mine = useRef(false);

  const press = useCallback(async (): Promise<Press> => {
    const { metadata } = await platformFetch<{ metadata?: unknown }>(
      `/api/core/orgs/${encodeURIComponent(tenantKey)}/metadata/`,
    );
    const settings = readFinderSettings(metadata);
    return { fetch: platformFetch, platform: tenantKey, username, chief, settings };
  }, [tenantKey, username, chief]);

  const read = useCallback(async () => {
    let now: ChannelsStatus | null = null;
    let error: unknown = null;
    try {
      now = await channelsStatus(await press());
    } catch (e) {
      error = e;
    }
    if (!shown.current) return;
    // Not known is said, never shown as it was before (conn-11).
    setStatus(now);
    setStatusError(error);
  }, [press]);

  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);
  // On opening, and after a press made before the tab was left; a press of this card reads for itself.
  useEffect(() => {
    if (busy) return;
    if (mine.current) mine.current = false;
    else void read();
  }, [busy, read]);

  /** Runs `act` as the one press on the page; null when another is running. */
  const hold = async <T>(at: Pressed, act: () => Promise<T>): Promise<T | null> => {
    if (running) return null;
    mine.current = true;
    setRunning(at);
    try {
      return await act();
    } finally {
      setRunning(null);
    }
  };

  /** One press on the platform, then the card's status again. */
  const run = <T>(at: Pressed, act: (press: Press) => Promise<T>) =>
    hold(at, async () => {
      try {
        return await act(await press());
      } finally {
        // The saved searches' form and the rest of the page read finder's settings through the SDK.
        dispatch(tenantApiSlice.util.invalidateTags(["TenantMetadata"]));
        if (shown.current) await read();
      }
    });

  return { status, statusError, busy, hold, run, isShown: () => shown.current };
}
