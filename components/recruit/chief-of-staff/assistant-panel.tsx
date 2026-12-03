"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { MessageSquarePlus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ChiefOfStaffChat, startNewConversation } from "@/components/recruit/chief-of-staff/chat";
import { ChiefOfStaffSetupCard } from "@/components/recruit/chief-of-staff/setup-card";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";

/** Open or closed, remembered in this browser (data-model.md, On the device). */
const STORAGE_KEY = "recruit.assistant.open";

type Panel = { open: boolean; setOpen: (open: boolean) => void; onHome: boolean };

const PanelContext = createContext<Panel>({ open: false, setOpen: () => {}, onHome: false });

export const useAssistantPanel = () => useContext(PanelContext);

/** The Chief of Staff beside every page; Home holds the whole conversation instead (FR-150). */
export function AssistantPanelProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const { href } = useSession();
  const onHome = pathname.replace(/\/$/, "") === href();
  const [open, setOpenState] = useState(false);

  useEffect(() => {
    try {
      setOpenState(localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      // Closed, then.
    }
  }, []);

  const setOpen = useCallback((next: boolean) => {
    setOpenState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Kept for this page only.
    }
  }, []);

  const value = useMemo(() => ({ open, setOpen, onHome }), [open, setOpen, onHome]);
  return <PanelContext.Provider value={value}>{children}</PanelContext.Provider>;
}

/** The top bar's Chief of Staff button; absent on Home (home-19, home-22). */
export function AssistantToggle() {
  const t = useTranslations("chiefOfStaff");
  const { open, setOpen, onHome } = useAssistantPanel();
  if (onHome) return null;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="text-[#646464]"
            aria-pressed={open}
            aria-label={t("title")}
            onClick={() => setOpen(!open)}
          />
        }
      >
        <Sparkles aria-hidden />
        <span className="hidden sm:inline">{t("title")}</span>
      </TooltipTrigger>
      <TooltipContent side="bottom">{open ? t("hidePanel") : t("showPanel")}</TooltipContent>
    </Tooltip>
  );
}

/** The panel itself, to the right of the page; on a phone it covers the page from the right (home-21). */
export function AssistantPanel() {
  const t = useTranslations("chiefOfStaff");
  const { open, setOpen, onHome } = useAssistantPanel();
  // None on the community platform (home-23).
  const { agentId, isLoading } = useRecruitSettings();
  if (onHome || !open) return null;

  return (
    <aside
      aria-label={t("title")}
      className="fixed inset-y-0 right-0 z-30 flex w-full max-w-[28rem] shrink-0 flex-col border-l border-[var(--border-color,#e5e7eb)] bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl md:static md:z-auto md:w-[26rem] md:max-w-none md:py-0 md:shadow-none xl:w-[30rem]"
    >
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-gray-100 px-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          <Sparkles className="size-4 text-[#0058cc]" aria-hidden />
          {t("title")}
        </h2>
        <span className="flex items-center gap-1">
          {agentId ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("newConversation")}
                    onClick={startNewConversation}
                  />
                }
              >
                <MessageSquarePlus aria-hidden />
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("newConversationTip")}</TooltipContent>
            </Tooltip>
          ) : null}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("close")}
                  onClick={() => setOpen(false)}
                />
              }
            >
              <X aria-hidden />
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("closeTip")}</TooltipContent>
          </Tooltip>
        </span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {isLoading ? (
          <LoadingScreen className="min-h-0 flex-1" />
        ) : agentId ? (
          <ChiefOfStaffChat agentId={agentId} />
        ) : (
          <div className="overflow-auto">
            <ChiefOfStaffSetupCard compact />
          </div>
        )}
      </div>
    </aside>
  );
}
