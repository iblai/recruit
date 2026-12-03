"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ChartColumn,
  MessageSquarePlus,
  PanelRightClose,
  PanelRightOpen,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PageHeader } from "@/components/crm/page-header";
import { LoadingScreen } from "@/components/loading-screen";
import { TodayBrief } from "@/components/recruit/chief-of-staff/brief";
import { ChiefOfStaffChat, startNewConversation } from "@/components/recruit/chief-of-staff/chat";
import { ChiefOfStaffSetupCard } from "@/components/recruit/chief-of-staff/setup-card";
import { useSession } from "@/hooks/use-session";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";
import { cn } from "@/lib/utils";

/** Whether the brief shows, remembered in this browser (data-model.md, On the device). */
const BRIEF_KEY = "recruit.home.brief";

/** Home (FR-150): the conversation with the Chief of Staff, today's brief beside it on wide screens. */
export default function HomePage() {
  const t = useTranslations("chiefOfStaff");
  const tn = useTranslations("nav");
  const { href, displayName } = useSession();
  const { agentId, isLoading } = useRecruitSettings();
  const [showBrief, setShowBrief] = useState(true);

  useEffect(() => {
    try {
      setShowBrief(localStorage.getItem(BRIEF_KEY) !== "0");
    } catch {
      // Shown, then.
    }
  }, []);
  const toggleBrief = () => {
    try {
      localStorage.setItem(BRIEF_KEY, showBrief ? "0" : "1");
    } catch {
      // Kept for this page only.
    }
    setShowBrief(!showBrief);
  };

  const first = displayName.split(" ")[0];
  return (
    <>
      <PageHeader
        icon={<Sparkles />}
        title={t("title")}
        description={first ? t("greeting", { name: first }) : t("greetingNoName")}
        actions={
          <>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button variant="outline" size="sm" render={<Link href={href("/dashboard")} />} />
                }
              >
                <ChartColumn aria-hidden /> {tn("funnel")}
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("funnelTip")}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    className="hidden xl:inline-flex"
                    aria-pressed={showBrief}
                    onClick={toggleBrief}
                  />
                }
              >
                {showBrief ? <PanelRightClose aria-hidden /> : <PanelRightOpen aria-hidden />}
                {t("today")}
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("todayTip")}</TooltipContent>
            </Tooltip>
            {agentId ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      size="sm"
                      className="ibl-button-primary"
                      onClick={startNewConversation}
                    />
                  }
                >
                  <MessageSquarePlus aria-hidden /> {t("newConversation")}
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("newConversationTip")}</TooltipContent>
              </Tooltip>
            ) : null}
          </>
        }
      />
      <div className="flex min-h-0 flex-1">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
          {isLoading ? (
            <LoadingScreen className="min-h-0 flex-1" />
          ) : agentId ? (
            <ChiefOfStaffChat agentId={agentId} onHome />
          ) : (
            <div className="flex-1 overflow-auto">
              <ChiefOfStaffSetupCard />
            </div>
          )}
        </div>
        <aside
          aria-label={t("briefLabel")}
          className={cn(
            "hidden w-80 shrink-0 overflow-auto border-l border-[var(--border-color,#e5e7eb)] bg-[var(--sidebar-bg,#fafbfc)]",
            showBrief && "xl:block",
          )}
        >
          <TodayBrief />
        </aside>
      </div>
    </>
  );
}
