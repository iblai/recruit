"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { LostDialog } from "@/components/crm/deals/lost-dialog";
import {
  useMarkDealLostMutation,
  useMarkDealWonMutation,
  useMoveDealStageMutation,
  useUpdatePersonMutation,
} from "@/lib/crm/api";
import { stageTransition } from "@/lib/crm/deals";
import { apiErrorMessage } from "@/lib/crm/errors";
import { dealValue, formatCurrency } from "@/lib/crm/format";
import type { Deal, PipelineStage } from "@/lib/crm/types";

/**
 * Sends one call that puts `deal` in `stage` (none: the platform picks its Enrolled or Withdrawn
 * stage) and resolves true once the platform took it. `done` is what to say when it did.
 */
export type RunMove = (
  deal: Deal,
  stage: PipelineStage | null,
  request: () => Promise<unknown>,
  done: string,
) => Promise<boolean>;

type Ask =
  | { kind: "won" | "reopen"; deal: Deal; stage: PipelineStage }
  | { kind: "lost"; deal: Deal; stage: PipelineStage | null }
  | { kind: "enroll"; deal: Deal; stage: null };

/**
 * Every move of an application, on the board and the record alike (FR-052): an open stage at
 * once; Withdrawn asks a reason, Enrolled and a reopen ask first. Enrolled makes its prospect
 * Enrolled too (FR-053), and says so when the platform refuses that.
 */
export function useStageMoves(run: RunMove): {
  move: (deal: Deal, stage: PipelineStage) => void;
  withdraw: (deal: Deal) => void;
  enroll: (deal: Deal) => void;
  busy: boolean;
  dialogs: ReactNode;
} {
  const t = useTranslations("applications.moves");
  const [moveStage, { isLoading: moving }] = useMoveDealStageMutation();
  const [markWon, { isLoading: winning }] = useMarkDealWonMutation();
  const [markLost, { isLoading: losing }] = useMarkDealLostMutation();
  const [updatePerson] = useUpdatePersonMutation();
  // Kept while its dialog closes, so the words don't change on the way out.
  const [ask, setAsk] = useState<Ask>();
  const [open, setOpen] = useState(false);
  const asking = (next: Ask) => {
    setAsk(next);
    setOpen(true);
  };

  const moveTo = (deal: Deal, stage: PipelineStage) => () =>
    moveStage({ id: deal.id, stage_id: stage.id }).unwrap();

  const enrollProspect = async (deal: Deal) => {
    try {
      await updatePerson({ id: deal.person, body: { lifecycle_stage: "customer" } }).unwrap();
    } catch (err) {
      toast.error(t("prospectNotEnrolled", { detail: apiErrorMessage(err) }));
    }
  };

  const move = (deal: Deal, stage: PipelineStage) => {
    const kind = stageTransition(deal, stage);
    if (kind === "none") return;
    if (kind === "move")
      void run(deal, stage, moveTo(deal, stage), t("movedTo", { stage: stage.name }));
    else asking({ kind, deal, stage });
  };

  const confirm = async () => {
    if (!ask || ask.kind === "lost") return;
    const { deal } = ask;
    const done =
      ask.kind === "enroll"
        ? await run(deal, null, () => markWon({ id: deal.id }).unwrap(), t("enrolled"))
        : await run(
            deal,
            ask.stage,
            moveTo(deal, ask.stage),
            ask.kind === "reopen" ? t("reopened") : t("movedTo", { stage: ask.stage.name }),
          );
    if (!done) return;
    setOpen(false);
    if (ask.kind !== "reopen") await enrollProspect(deal);
  };

  const confirmWithdraw = async (reason: string) => {
    if (ask?.kind !== "lost") return;
    const { deal, stage } = ask;
    const request = () =>
      markLost({ id: deal.id, lost_reason: reason, stage_code: stage?.code }).unwrap();
    if (await run(deal, stage, request, t("withdrawn"))) setOpen(false);
  };

  const confirmText = () => {
    if (!ask || ask.kind === "lost") return { title: "", description: "", label: "" };
    const title = ask.deal.title;
    if (ask.kind === "reopen")
      return {
        title: t("reopenTitle"),
        description: t("reopenDescription", { stage: ask.stage.name }),
        label: t("reopen"),
      };
    if (ask.kind === "won")
      return {
        title: t("moveTitle", { stage: ask.stage.name }),
        description: t("moveWon", { title, stage: ask.stage.name }),
        label: t("move"),
      };
    return {
      title: t("enrollTitle"),
      description:
        dealValue(ask.deal) > 0
          ? t("enrollDescriptionValue", {
              title,
              amount: formatCurrency(ask.deal.lead_value, ask.deal.currency),
            })
          : t("enrollDescription", { title }),
      label: t("enroll"),
    };
  };
  const text = confirmText();

  return {
    move,
    withdraw: (deal) => asking({ kind: "lost", deal, stage: null }),
    enroll: (deal) => asking({ kind: "enroll", deal, stage: null }),
    busy: moving || winning || losing,
    dialogs: (
      <>
        <LostDialog
          open={open && ask?.kind === "lost"}
          onOpenChange={setOpen}
          loading={losing}
          onConfirm={confirmWithdraw}
        />
        <ConfirmDialog
          open={open && !!ask && ask.kind !== "lost"}
          onOpenChange={setOpen}
          title={text.title}
          description={text.description}
          confirmLabel={text.label}
          loading={moving || winning}
          onConfirm={confirm}
        />
      </>
    ),
  };
}
