"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, MessagesSquare } from "lucide-react";
import { useGetTranscriptsMessagesDetailsQuery } from "@iblai/iblai-js/data-layer";
import { Button } from "@/components/ui/button";
import { useAdminMode } from "@/components/crm/admin-mode";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { EmptyState } from "@/components/crm/empty-state";
import { PageHeader } from "@/components/crm/page-header";
import { LoadingScreen } from "@/components/loading-screen";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import { formatDateTime } from "@/lib/crm/format";
import { sampleChat, type SampleTurn } from "@/lib/recruit/sample/chats";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";

// The platform keeps the context it appended to a visitor's message; a reader doesn't need it (conv-05).
const said = (text: string) =>
  text.replace(/\s*<CONTEXT METADATA>[\s\S]*?<\/END CONTEXT METADATA>/g, "").trim();
const named = (list: { title?: string | null; source?: string | null; name?: string | null }[]) =>
  [...new Set(list.map((x) => x.title || x.source || x.name).filter(Boolean))].join(" · ");

/**
 * One conversation as a counselor reads it before stepping in (conv-05 to conv-09): what was asked,
 * what Recruit answered, from which sources, and what it did.
 */
export default function ConversationPage() {
  const t = useTranslations("conversations");
  const tn = useTranslations("nav");
  const params = useParams<{ sessionId: string }>();
  const sessionId = params?.sessionId ? decodeURIComponent(params.sessionId) : "";
  const { tenantKey, href } = useSession();
  const { adminMode } = useAdminMode();
  const sample = useSampleMode();
  const { settings } = useRecruitSettings();
  const read = useGetTranscriptsMessagesDetailsQuery(
    {
      session_id: sessionId,
      platform_key: tenantKey,
      ...(settings.studentAgentId && { mentor_unique_id: settings.studentAgentId }),
    },
    { skip: sample || !sessionId || !tenantKey },
  );
  const [now] = useState(() => new Date());
  // The community platform answers from the sample, never the platform's chats (conv-09).
  const local = sample ? sampleChat(sessionId, now) : null;
  const data = sample
    ? local && { summary: { created_at: local.created_at }, messages: local.messages }
    : read.data;
  // The list is for admins in Admin mode; anyone else goes back Home (conv-08).
  const back = adminMode ? href("/conversations") : href();
  useBreadcrumbs([{ label: tn("conversations"), href: back }, { label: t("transcript") }]);
  const started = data?.summary?.created_at;

  return (
    <>
      <PageHeader
        icon={<MessagesSquare />}
        title={t("transcript")}
        description={started ? t("started", { when: formatDateTime(started) }) : undefined}
      />
      <div className="flex-1 overflow-auto p-4 md:p-6">
        {!sample && read.isLoading ? (
          <LoadingScreen className="min-h-48 bg-transparent" />
        ) : !data?.messages?.length ? (
          <EmptyState
            icon={<MessagesSquare aria-hidden />}
            title={t("notFound")}
            description={t("notFoundBody")}
            action={
              <Button variant="outline" render={<Link href={back} />}>
                <ArrowLeft aria-hidden /> {t("back")}
              </Button>
            }
          />
        ) : (
          <ol className="mx-auto grid max-w-3xl gap-4">
            {(data.messages as SampleTurn[]).map((turn, i) => (
              <li key={i} className="grid gap-2 text-sm leading-6">
                {said(turn.human ?? "") ? (
                  <div>
                    <p className="text-muted-foreground text-xs font-medium">{t("visitor")}</p>
                    <p className="whitespace-pre-wrap text-gray-900">{said(turn.human)}</p>
                  </div>
                ) : null}
                {turn.ai ? (
                  <div className="rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-3">
                    <p className="text-muted-foreground text-xs font-medium">{t("agent")}</p>
                    <p className="whitespace-pre-wrap text-gray-900">{turn.ai}</p>
                    {turn.documents?.length ? (
                      <p className="text-muted-foreground mt-2 text-xs">
                        {t("sources", { sources: named(turn.documents) })}
                      </p>
                    ) : null}
                    {turn.tool_calls?.length ? (
                      <p className="text-muted-foreground mt-1 text-xs">
                        {t("did", { actions: named(turn.tool_calls) })}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
