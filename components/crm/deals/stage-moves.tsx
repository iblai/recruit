"use client";

import { useState, type ReactNode } from "react";
import { useSelector } from "react-redux";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { selectRbacPermissions } from "@iblai/iblai-js/web-utils";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { LostDialog } from "@/components/crm/deals/lost-dialog";
import { LoadingScreen } from "@/components/loading-screen";
import { useSayInvited } from "@/components/recruit/sis/sis-invite-button";
import { useSession } from "@/hooks/use-session";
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
import { canInvite, sisBlock } from "@/lib/recruit/sis";
import { useInviteToSis, useSisStatus } from "@/lib/recruit/use-sis";
import { usePermissionsLoaded } from "@/providers/iblai-providers";
import type { IblaiRootState } from "@/store/iblai-store";

const LINE = "text-muted-foreground text-sm text-balance md:text-pretty";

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
 * Enrolled too (FR-053), and says so when the platform refuses that. Each confirmation reads the
 * student's SIS status first: enrolling offers the invitation, and withdrawing or reopening says
 * what stays in the SIS (spec 003).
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
  const ts = useTranslations("sis");
  const { tenantKey, isAdmin } = useSession();
  const permissions = useSelector((s: IblaiRootState) => selectRbacPermissions(s));
  const permissionsLoaded = usePermissionsLoaded();
  const { invite } = useInviteToSis();
  const sayInvited = useSayInvited();
  // Kept while its dialog closes, so the words don't change on the way out.
  const [ask, setAsk] = useState<Ask>();
  const [open, setOpen] = useState(false);
  const [inviteToo, setInviteToo] = useState(true);
  const asking = (next: Ask) => {
    setAsk(next);
    setInviteToo(true);
    setOpen(true);
  };

  // The student's SIS status, and whether the platform lets this user invite (sis-15, sis-33).
  const sis = useSisStatus(ask?.deal.person);
  const enrolling = ask?.kind === "enroll" || ask?.kind === "won";
  const right = canInvite(permissions, tenantKey, isAdmin);
  const reading =
    !!ask && (sis.isLoading || (enrolling && right === undefined && !permissionsLoaded));
  const name = sis.person?.name ?? ask?.deal.person_name ?? "";
  // The application as the move leaves it.
  const block =
    enrolling && sis.person && sis.status
      ? sisBlock({ status: "won" }, sis.person, sis.status)
      : undefined;
  const offered = block === null && right === true ? sis.person : undefined;
  const line = (text: string) => <p className={LINE}>{text}</p>;
  const failed = (error: unknown) => line(ts("statusFailed", { reason: apiErrorMessage(error) }));
  const sisBody = (): ReactNode => {
    if (!ask) return null;
    if (reading) return <LoadingScreen className="h-40 min-h-0" />;
    if (sis.error) return failed(sis.error);
    if (!enrolling)
      return sis.status?.kind === "in-sis"
        ? line(ts("stays.inSis", { name }))
        : sis.status?.kind === "invited"
          ? line(ts("stays.invited", { name }))
          : null;
    if (block === "no-email") return line(ts("blocked.noEmail"));
    if (block === "do-not-contact") return line(ts("blocked.doNotContact", { name }));
    if (block !== null) return null;
    // The platform's rights didn't load: nobody can say who may invite.
    if (right === undefined) return failed(undefined);
    if (!right) return line(ts("enroll.whoInvites", { name }));
    return (
      <label
        htmlFor="enroll-invite"
        className="inline-flex items-center gap-2 text-sm text-gray-900"
      >
        <Checkbox
          id="enroll-invite"
          checked={inviteToo}
          onCheckedChange={(checked) => setInviteToo(checked === true)}
          disabled={moving || winning}
        />
        {ts("enroll.box", { name })}
      </label>
    );
  };

  /** The invitation the box asked for, after the move; a refusal says the move went through without it. */
  const inviteAfter = async (deal: Deal, student: NonNullable<typeof offered>) => {
    try {
      const result = await invite({ person: student, deals: [deal.id] });
      if (result.outcome === "forbidden" || result.outcome === "failed")
        toast.error(ts("enroll.notSent", { reason: result.message ?? ts("failed") }));
      else sayInvited(result, student);
    } catch (err) {
      toast.error(ts("enroll.notSent", { reason: apiErrorMessage(err) }));
    }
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
    const student = enrolling && inviteToo ? offered : undefined;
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
    if (student) await inviteAfter(deal, student);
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
          confirmDisabled={reading}
          note={ask?.kind === "lost" ? sisBody() : null}
          onConfirm={confirmWithdraw}
        />
        <ConfirmDialog
          open={open && !!ask && ask.kind !== "lost"}
          onOpenChange={setOpen}
          title={text.title}
          description={text.description}
          confirmLabel={text.label}
          loading={moving || winning}
          confirmDisabled={reading}
          onConfirm={confirm}
        >
          {ask?.kind !== "lost" ? sisBody() : null}
        </ConfirmDialog>
      </>
    ),
  };
}
