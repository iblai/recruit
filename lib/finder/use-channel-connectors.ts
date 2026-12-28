"use client";

/**
 * The Finding card's hold on finder's connectors: their status, read when the card opens and after
 * every press, and one press at a time, each over finder's settings as the platform holds them then.
 */
import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import { platformFetch } from "@/lib/iblai/platform";
import {
  channelsStatus,
  type ChannelsStatus,
  type Press,
  type Stopped,
} from "@/lib/finder/channel-connectors";
import type { FoundPlatform } from "@/lib/finder/found";
import { readFinderSettings } from "@/lib/finder/org-settings";
import { useFinderSettings } from "@/lib/finder/use-finder-settings";

/** Where a press was made: a channel's switch, or one of the two keys. */
export type Pressed = FoundPlatform | "apify" | "firecrawl";

export function useChannelConnectors(chief: string) {
  const { tenantKey, username } = useSession();
  const { refetch } = useFinderSettings();
  const [status, setStatus] = useState<ChannelsStatus | null>(null);
  const [statusError, setStatusError] = useState<unknown>(null);
  const [busy, setBusy] = useState<Pressed | null>(null);

  const press = useCallback(async (): Promise<Press> => {
    const { metadata } = await platformFetch<{ metadata?: unknown }>(
      `/api/core/orgs/${encodeURIComponent(tenantKey)}/metadata/`,
    );
    const settings = readFinderSettings(metadata);
    return { fetch: platformFetch, platform: tenantKey, username, chief, settings };
  }, [tenantKey, username, chief]);

  const read = useCallback(async () => channelsStatus(await press()), [press]);

  useEffect(() => {
    let live = true;
    read().then(
      (now) => live && setStatus(now),
      // Not known is said, never shown as off (conn-11).
      (e: unknown) => live && setStatusError(e),
    );
    return () => {
      live = false;
    };
  }, [read]);

  /** One press, then the card's status again; the platform's refusal comes back as a reason. */
  const run = async <T>(at: Pressed, act: (press: Press) => Promise<T>): Promise<T | Stopped> => {
    setBusy(at);
    try {
      return await act(await press());
    } catch (e) {
      return { ok: false, why: { kind: "platform", detail: apiErrorMessage(e) } };
    } finally {
      try {
        setStatus(await read());
        setStatusError(null);
      } catch (e) {
        setStatusError(e);
      }
      // The saved searches' form and the rest of the page read these through the SDK.
      void refetch();
      setBusy(null);
    }
  };

  return { status, statusError, busy, run };
}
