"use client";

/**
 * Whether the signed-in member may chat with an agent, asked before the SDK's chat mounts: the
 * chat signs a member out when the platform refuses their session (FR-156, home-25), and its
 * composer waits for these permissions, which only the SDK's `MentorProvider` would load.
 */
import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { useGetRbacPermissionsMutation } from "@iblai/iblai-js/data-layer";
import {
  checkRbacPermission,
  markMentorPermissionsLoaded,
  updateRbacPermissions,
  useMentorSettings,
} from "@iblai/iblai-js/web-utils";

export type AgentAccess = "loading" | "allowed" | "refused" | "failed";

export function useAgentAccess(agentId: string, tenantKey: string): AgentAccess {
  const dispatch = useDispatch();
  const settings = useMentorSettings({ mentorId: agentId, tenantKey });
  const mentorDbId = settings.data.mentorDbId;
  const [getRbacPermissions] = useGetRbacPermissionsMutation();
  const [access, setAccess] = useState<AgentAccess>("loading");

  useEffect(() => {
    if (!mentorDbId) return;
    let live = true;
    const resource = `/mentors/${mentorDbId}/`;
    getRbacPermissions({ requestBody: { platform_key: tenantKey, resources: [resource] } })
      .unwrap()
      .then((permissions) => {
        const granted = (permissions ?? {}) as Parameters<typeof updateRbacPermissions>[0];
        dispatch(updateRbacPermissions(granted));
        // No answer for the agent: the platform applies no role here, as the SDK reads it.
        const allowed = !(resource in granted) || checkRbacPermission(granted, `${resource}#chat`);
        if (live) setAccess(allowed ? "allowed" : "refused");
      })
      .catch(() => live && setAccess("failed"))
      .finally(() => dispatch(markMentorPermissionsLoaded()));
    return () => {
      live = false;
    };
  }, [dispatch, getRbacPermissions, mentorDbId, tenantKey]);

  // The agent's settings answered without it: it can't be found on this platform.
  if (!mentorDbId) return settings.isLoading ? "loading" : "failed";
  return access;
}
