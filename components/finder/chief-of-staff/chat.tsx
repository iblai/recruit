"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleAlert } from "lucide-react";
import { Chat, type ChatConfig } from "@iblai/iblai-js/web-containers/next";
import {
  RemoteEvents,
  eventBus,
  sessionCacheKey,
  useAxdToken,
  useCachedSessionId,
  useUserTenants,
  useUsername,
  useSubscriptionConfig,
  useVisitingTenant,
} from "@iblai/iblai-js/web-utils";
import { useAdminMode } from "@/components/crm/admin-mode";
import { EmptyState } from "@/components/crm/empty-state";
import { useOpenBilling } from "@/components/house/credit-exhaustion";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import { redirectToAuthSpa } from "@/lib/iblai/auth-utils";
import config from "@/lib/iblai/config";
import { dispatchCreditsExhausted } from "@/lib/iblai/credits";
import { useAgentAccess } from "@/lib/finder/use-agent-permissions";

/** A fresh thread in the chat on screen, through the SDK's own New chat (home-03, home-20). */
export const startNewConversation = () => eventBus.emit(RemoteEvents.newChat);

/**
 * The conversation with the Chief of Staff: the SDK's `Chat` as shipped, mounted once the member's
 * permission to chat is in. On Home, `?session=<id>` resumes a thread (home-04) and `?new=<nonce>`
 * starts one (home-24).
 */
export function ChiefOfStaffChat({
  agentId,
  onHome = false,
}: {
  agentId: string;
  onHome?: boolean;
}) {
  return (
    <Suspense fallback={<LoadingScreen className="min-h-0 flex-1" />}>
      <ChatInner agentId={agentId} onHome={onHome} />
    </Suspense>
  );
}

function ChatInner({ agentId, onHome }: { agentId: string; onHome: boolean }) {
  const t = useTranslations("chiefOfStaff");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { tenantKey, href } = useSession();
  const { adminMode } = useAdminMode();
  const { mainTenantKey } = useSubscriptionConfig();
  const openBilling = useOpenBilling();
  const access = useAgentAccess(agentId, tenantKey);
  const username = useUsername();
  const axdToken = useAxdToken();
  const { userTenants } = useUserTenants();
  const { visitingTenant } = useVisitingTenant();
  const [cachedSessionId, saveCachedSessionId] = useCachedSessionId();

  // The SDK reads its session map (`<platform>:<agent>`) once, at mount: a linked thread goes first.
  const resume = onHome ? searchParams.get("session") : null;
  const [seeded, setSeeded] = useState(!resume);
  useEffect(() => {
    if (!resume) return;
    const map = { ...((cachedSessionId ?? {}) as Record<string, string>) };
    const key = sessionCacheKey(tenantKey, agentId);
    if (map[key] !== resume) saveCachedSessionId({ ...map, [key]: resume });
    setSeeded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, [resume, agentId, tenantKey]);

  // `?new`: a fresh thread once the chat holds a session; the address loses the marker once it's in.
  const fresh = onHome ? searchParams.get("new") : null;
  // The session the fresh thread replaces; the SDK calls back on every render, not only on a change.
  const pending = useRef<{ from?: string } | null>(null);
  const holds = useRef<string | undefined>(undefined);
  useEffect(() => {
    pending.current = fresh ? { from: holds.current } : null;
    // A chat already on screen starts it now: its next callback may be the one a message sets off.
    if (fresh && holds.current) startNewConversation();
  }, [fresh]);
  const onSessionChange = (sessionId: string) => {
    holds.current = sessionId;
    const wait = pending.current;
    if (!wait) return;
    if (wait.from === undefined) {
      wait.from = sessionId;
      startNewConversation();
    } else if (sessionId !== wait.from) {
      pending.current = null;
      router.replace(pathname);
    }
  };

  if (access === "loading" || !seeded) return <LoadingScreen className="min-h-0 flex-1" />;
  if (access !== "allowed")
    return (
      <EmptyState
        className="m-4"
        icon={<CircleAlert aria-hidden />}
        title={access === "refused" ? t("refusedTitle") : t("failedTitle")}
        description={access === "refused" ? t("refusedBody") : t("failedBody")}
      />
    );

  const chatConfig: ChatConfig = {
    baseWsUrl: () => config.baseWsUrl(),
    supportEmail: () => config.supportEmail(),
    authUrl: () => config.authUrl(),
    dmUrl: () => config.dmUrl(),
    mainTenantKey,
    // Through the page's handler, whose repeat gate also sees the data layer's copy of a refusal.
    on402Error: (data: unknown) => dispatchCreditsExhausted(data),
    navigateToAdminBilling: openBilling,
    navigateToExplore: () => router.push(href()),
    navigateToMentor: () => router.push(href()),
    onSessionChange,
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Chat
        isPreviewMode={false}
        mentorId={agentId}
        tenantKey={tenantKey}
        config={chatConfig}
        redirectToAuthSpa={(to, key, logout) => void redirectToAuthSpa(to, key, logout)}
        username={username ?? null}
        userTenants={userTenants ?? []}
        visitingTenant={visitingTenant}
        axdToken={axdToken ?? ""}
        userIsStudent={!adminMode}
        showConversationStarters
        showExploreMentors={false}
      />
    </div>
  );
}
