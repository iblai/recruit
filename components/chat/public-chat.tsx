"use client";

import { useCallback, useEffect, useState } from "react";
import { Provider as ReduxProvider, useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import { Toaster } from "sonner";
import { initializeDataLayer } from "@iblai/iblai-js/data-layer";
import {
  Chat,
  WebContainersI18nProvider,
  type ChatConfig,
} from "@iblai/iblai-js/web-containers/next";
import {
  AuthContextProvider,
  LOCAL_STORAGE_KEYS,
  TenantContextProvider,
  chatActions,
  markMentorPermissionsLoaded,
  sessionCacheKey,
} from "@iblai/iblai-js/web-utils";
import { BrandBand } from "@/components/landing/landing-page-view";
import { LoadingScreen } from "@/components/loading-screen";
import config from "@/lib/iblai/config";
import type { Branding } from "@/lib/recruit/public-page";
import { iblaiStore } from "@/store/iblai-store";

export interface PublicChatProps {
  platform: string;
  agentId: string;
  branding: Branding;
  /** The platform's public metadata, which the SDK's chat reads for its own chrome. */
  metadata: Record<string, unknown>;
  /** Its tools are connected: the notice offers a counselor (chat-01, chat-02). */
  tools: boolean;
  /** What Recruit is told about where the visitor is, and the page's address if any. */
  pageContent: string;
  page?: string;
  /** Sites that may show the chat in a frame. */
  websiteOrigins: string[];
  /** Inside one of recruit's landing pages, which already carries the band (chat-15). */
  framed?: boolean;
}

// A visitor holds no session: a staff sign-in in the same browser must not ride along (chat-08).
const visitorStorage = {
  getItem: async () => null,
  setItem: async () => {},
  removeItem: async () => {},
};
/** A returning visitor starts a new conversation: the SDK would reopen the one it kept (chat-09). */
function forgetConversation(platform: string, agentId: string) {
  try {
    const kept = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.SESSION_ID) ?? "{}") as Record<
      string,
      string
    >;
    delete kept[sessionCacheKey(platform, agentId)];
    localStorage.setItem(LOCAL_STORAGE_KEYS.SESSION_ID, JSON.stringify(kept));
  } catch {
    // Storage blocked, so nothing was kept either.
  }
}

const nothing = () => {};
const visitor = {
  userIsAccessingPublicRoute: true,
  isLoggedIn: false,
  setUserIsAccessingPublicRoute: nothing,
};

/**
 * Recruit for a visitor who isn't signed in (FR-131): the SDK's `Chat` under the school's band,
 * every extra feature off. The app's own providers would send a visitor to sign in, so this gives
 * the chat the two contexts it reads and nothing else, in English (chat-18).
 */
export function PublicChat(props: PublicChatProps) {
  return (
    <ReduxProvider store={iblaiStore}>
      <WebContainersI18nProvider locale="en">
        <Visitor {...props} />
      </WebContainersI18nProvider>
    </ReduxProvider>
  );
}

function Visitor({
  platform,
  agentId,
  branding,
  metadata,
  tools,
  pageContent,
  page,
  websiteOrigins,
  framed = false,
}: PublicChatProps) {
  const t = useTranslations("chat");
  const dispatch = useDispatch();
  const [ready, setReady] = useState(false);
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    initializeDataLayer(config.dmUrl(), config.lmsUrl(), config.legacyLmsUrl(), visitorStorage, {});
    // Without it the composer waits for permissions a visitor never has.
    dispatch(markMentorPermissionsLoaded());
    forgetConversation(platform, agentId);
    setReady(true);
  }, [dispatch, platform, agentId]);

  // Recruit reads this on every turn and hands `conversation` to its tools (chat-16).
  const onSessionChange = useCallback(
    (conversation: string) => {
      const embedded = window.self !== window.top;
      dispatch(
        chatActions.setIframeContext({
          hostInfo: { title: document.title, href: window.location.origin },
          pageContent,
          metadata: {
            conversation,
            source: framed ? "landing-page" : embedded ? "site-widget" : "chat-page",
            ...(page && { page }),
          },
        }),
      );
    },
    [dispatch, pageContent, page, framed],
  );

  if (!ready) return <LoadingScreen />;

  const chatConfig: ChatConfig = {
    baseWsUrl: () => config.baseWsUrl(),
    supportEmail: () => branding.contactEmail || config.supportEmail(),
    authUrl: () => config.authUrl(),
    mainTenantKey: config.mainTenantKey(),
    navigateToAdminBilling: nothing,
    navigateToExplore: nothing,
    navigateToMentor: nothing,
    // Nothing a visitor could start or leave behind (chat-06).
    features: {
      voiceCall: false,
      dictation: false,
      screenShare: false,
      fileUpload: false,
      camera: false,
      canvas: false,
      memory: false,
      prompts: false,
      skills: false,
      cowork: false,
    },
    onSessionChange,
    on402Error: () => setRefused(true),
    freeTrialDialog: null,
    allowedParentOrigins: websiteOrigins,
  };

  return (
    <AuthContextProvider value={visitor}>
      <TenantContextProvider
        value={{
          determineUserPath: false,
          setDetermineUserPath: nothing,
          tenantKey: platform,
          setTenantKey: nothing,
          metadata,
          setMetadata: nothing,
        }}
      >
        <Toaster position="bottom-right" closeButton />
        <div className="flex h-dvh flex-col bg-white">
          {framed ? null : <BrandBand branding={branding} />}
          <p className="border-b border-[var(--border-color,#e5e7eb)] px-4 py-2 text-center text-xs text-gray-600">
            {refused
              ? t("busy")
              : t(tools ? "notice" : "noticeAnswers", { institution: branding.name })}
          </p>
          <main className="flex min-h-0 flex-1 flex-col">
            <Chat
              embed
              isPublicRoute
              isPreviewMode={false}
              mentorId={agentId}
              tenantKey={platform}
              config={chatConfig}
              redirectToAuthSpa={nothing}
              username={null}
              userTenants={[]}
              axdToken=""
              userIsStudent
              showConversationStarters
              showExploreMentors={false}
              slashSkillsEnabled={false}
            />
          </main>
        </div>
      </TenantContextProvider>
    </AuthContextProvider>
  );
}
