"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { MessagesSquare } from "lucide-react";
import { AgentHistoryTab } from "@iblai/iblai-js/web-containers/next";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { EmptyState } from "@/components/crm/empty-state";
import { PageHeader } from "@/components/crm/page-header";
import { LoadingScreen } from "@/components/loading-screen";
import { AgentFrame } from "@/components/recruit/agent-frame";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import { formatDateTime } from "@/lib/crm/format";
import { sampleChats } from "@/lib/recruit/sample/chats";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";

/** Conversations (FR-210, conv-01 to conv-04): every chat Recruit had, as the platform lists them. */
export default function ConversationsPage() {
  const t = useTranslations("conversations");
  const tn = useTranslations("nav");
  const { href } = useSession();
  const sample = useSampleMode();
  const { settings, isLoading } = useRecruitSettings();
  const [chats] = useState(() => sampleChats(new Date()));
  useBreadcrumbs([{ label: tn("conversations"), href: href("/conversations") }]);
  const agentId = settings.studentAgentId ?? "";

  return (
    <>
      <PageHeader icon={<MessagesSquare />} title={tn("conversations")} />
      {sample ? (
        // The community platform's own chats are not the sample's to show (conv-04).
        <div className="flex-1 overflow-auto p-4 md:p-6">
          <ul className="divide-y divide-gray-100 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
            {chats.map((chat) => (
              <li
                key={chat.session_id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <Link
                  href={href(`/conversations/${chat.session_id}`)}
                  className="min-w-0 truncate text-sm font-medium text-gray-900 hover:underline"
                >
                  {chat.title}
                </Link>
                <span className="text-muted-foreground shrink-0 text-xs">
                  {formatDateTime(chat.created_at)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : isLoading ? (
        <LoadingScreen className="min-h-0 flex-1" />
      ) : agentId ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-auto bg-white">
          <AgentFrame agentId={agentId}>
            <AgentHistoryTab currentSPA="recruit" />
          </AgentFrame>
        </div>
      ) : (
        <div className="flex-1 overflow-auto p-4 md:p-6">
          <EmptyState
            icon={<MessagesSquare aria-hidden />}
            title={t("noAgent")}
            description={t("noAgentBody")}
          />
        </div>
      )}
    </>
  );
}
