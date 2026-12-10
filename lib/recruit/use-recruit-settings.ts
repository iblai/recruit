"use client";

/**
 * Recruit's settings in the browser for the platform in the address: `apps.recruit` of its public
 * metadata, read and written through the SDK, and the sample's on the community platform (smp-15).
 */
import { useDispatch } from "react-redux";
import { tenantApiSlice, useGetTenantMetadataQuery } from "@iblai/iblai-js/data-layer";
import { setOpenPricingModal } from "@iblai/iblai-js/web-utils";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import config from "@/lib/iblai/config";
import { platformFetch } from "@/lib/iblai/platform";
import { readRecruitSettings, recruitWrite } from "@/lib/recruit/org-settings";
import { pageBranding } from "@/lib/recruit/public-page";
import { samplePublicSettings } from "@/lib/recruit/sample/respond";
import type { PublicSettings } from "@/lib/security/policy";

export function useRecruitSettings() {
  const { tenantKey } = useSession();
  const sample = useSampleMode();
  const dispatch = useDispatch();
  const query = useGetTenantMetadataQuery([{ org: tenantKey }], { skip: !tenantKey || sample });
  const settings = sample ? samplePublicSettings(tenantKey) : (query.data as PublicSettings);
  const recruit = readRecruitSettings(settings?.metadata);
  return {
    settings: recruit,
    /** The Chief of Staff: one pinned at build time, else the platform's; none on the community platform. */
    agentId: sample ? "" : config.defaultAgentId() || recruit.agentId || "",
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
        dispatch(setOpenPricingModal(true));
        return false;
      }
      // Not through the SDK's mutation: its failures reach here as `{}`, and a refusal must keep
      // the platform's words (rec-36). Its reads refresh as after its own write.
      await platformFetch(`/api/core/orgs/${encodeURIComponent(tenantKey)}/metadata/`, {
        method: "PUT",
        body: recruitWrite(patch),
      });
      dispatch(tenantApiSlice.util.invalidateTags(["TenantMetadata"]));
      return true;
    },
  };
}
