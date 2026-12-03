"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AgentSettingsProvider } from "@iblai/iblai-js/web-containers/next";
import { useMentorSettings } from "@iblai/iblai-js/web-utils";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import { platformFetch } from "@/lib/iblai/platform";

/**
 * The SDK's agent tabs read which agent they edit from this provider. The grants are the agent's
 * own: without them a tab renders but its buttons hide, so a failed read says so.
 */
export function AgentFrame({ agentId, children }: { agentId: string; children: ReactNode }) {
  const t = useTranslations("agentFrame");
  const { tenantKey, username } = useSession();
  const { mentorDbId } = useMentorSettings({ mentorId: agentId, tenantKey }).data;
  const [grants, setGrants] = useState<object>({});
  const [failure, setFailure] = useState("");

  useEffect(() => {
    if (!mentorDbId) return;
    let live = true;
    // Not through the SDK's mutation, whose failures arrive as `{}`: a failed read says why (rec-30).
    platformFetch<object>("/api/core/rbac/permissions/check/", {
      method: "POST",
      body: {
        platform_key: tenantKey,
        resources: [
          `/mentors/${mentorDbId}/`,
          `/mentors/${mentorDbId}/documents/`,
          // The connectors tab hides its Add button without these two.
          "/mcpservers/",
          `/mentors/${mentorDbId}/mcpservers/`,
        ],
      },
    })
      .then((permissions) => {
        if (!live) return;
        setGrants({ ...permissions });
        setFailure("");
      })
      .catch((error: unknown) => {
        if (live) setFailure(apiErrorMessage(error));
      });
    return () => {
      live = false;
    };
  }, [mentorDbId, tenantKey]);

  return (
    <AgentSettingsProvider
      tenantKey={tenantKey}
      mentorId={agentId}
      username={username}
      enableRBAC={false}
      rbacPermissions={grants}
    >
      {failure ? (
        <p role="alert" className="text-destructive border-b border-gray-100 px-4 py-2 text-sm">
          {t("grantsFailed", { why: failure })}
        </p>
      ) : null}
      {children}
    </AgentSettingsProvider>
  );
}
