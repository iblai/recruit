"use client";

/**
 * Finder's settings in the browser for the platform in the address: `apps.finder` of its public
 * metadata, read and written through the SDK, and the sample's on the community platform (smp-15).
 */
import { useDispatch } from "react-redux";
import { tenantApiSlice, useGetTenantMetadataQuery } from "@iblai/iblai-js/data-layer";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import { platformFetch } from "@/lib/iblai/platform";
import { readFinderSettings, finderWrite } from "@/lib/finder/org-settings";
import { pageBranding } from "@/lib/finder/public-page";
import { samplePublicSettings } from "@/lib/finder/sample/respond";
import type { PublicSettings } from "@/lib/security/policy";
import { openHouseUpgrade } from "@/store/upgrade-reason";

export function useFinderSettings() {
  const { tenantKey } = useSession();
  const sample = useSampleMode();
  const dispatch = useDispatch();
  const query = useGetTenantMetadataQuery([{ org: tenantKey }], { skip: !tenantKey || sample });
  const settings = sample ? samplePublicSettings(tenantKey) : (query.data as PublicSettings);
  const finder = readFinderSettings(settings?.metadata);
  return {
    settings: finder,
    /** The Chief of Staff: one pinned at build time, else the platform's; none on the community platform. */
    agentId: sample ? "" : config.defaultAgentId() || finder.agentId || "",
    branding: pageBranding(settings ?? null, tenantKey),
    /** The platform's public settings as read: a preview brands from them. */
    publicSettings: settings,
    /** False once a read failed, even while it is asked again: a reader remounted on it would ask again, in a loop. */
    isLoading: !sample && query.isLoading && !query.error,
    error: sample ? undefined : query.error,
    refetch: query.refetch,
    /** Writes `patch` (an emptied value unsets its key); false when the sample opened the upgrade dialog instead. */
    update: async (patch: Record<string, unknown>) => {
      if (sample) {
        openHouseUpgrade(dispatch);
        return false;
      }
      // Not through the SDK's mutation: its failures reach here as `{}`, and a refusal must keep
      // the platform's words (rec-36). Its reads refresh as after its own write.
      await platformFetch(`/api/core/orgs/${encodeURIComponent(tenantKey)}/metadata/`, {
        method: "PUT",
        body: finderWrite(patch),
      });
      dispatch(tenantApiSlice.util.invalidateTags(["TenantMetadata"]));
      return true;
    },
  };
}
