"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAdminMode } from "@/components/crm/admin-mode";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import {
  useGetPersonQuery,
  useMarkActivityDoneMutation,
  useUpdateActivityMutation,
} from "@/lib/crm/api";
import type { Activity } from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import {
  addedLine,
  contactProblem,
  followUpOf,
  sendLink,
  shownDraft,
  withLine,
} from "@/lib/recruit/follow-ups";
import { CHANNELS, DM_MAX, foundOf } from "@/lib/recruit/found";
import { NotSent } from "@/lib/recruit/outbox";
import { sendCheck } from "@/lib/recruit/quiet-hours";
import { useOutbox } from "@/lib/recruit/use-outbox";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";
import { cn } from "@/lib/utils";

type FollowUpRecord = { approved?: unknown; unknown?: unknown };

/**
 * A message an agent wrote, for a person to read, change and send (out-17 to out-30, out-39): from
 * their own mail or phone, or, for an admin in Admin mode with the school's mail connected, by
 * Approve and send. Nothing leaves without that press.
 */
export function FollowUpDialog({
  activity,
  onClose,
}: {
  activity: Activity | null;
  onClose: () => void;
}) {
  const t = useTranslations("followUp");
  const tc = useTranslations("contact");
  const { username } = useSession();
  const { adminMode } = useAdminMode();
  const { settings, branding, isLoading: settingsLoading } = useRecruitSettings();
  const { send, quiet } = useOutbox();
  // `currentData`: the dialog stays mounted, and `data` would hold the last draft's person meanwhile.
  const { currentData: person } = useGetPersonQuery(activity?.person ?? "", {
    skip: !activity?.person,
  });
  const [update] = useUpdateActivityMutation();
  const [markDone, done] = useMarkActivityDoneMutation();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  // Approved with no outcome on record: it may have gone out, so it isn't offered again (out-28).
  const [unknown, setUnknown] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setSubject(activity?.title ?? "");
    setBody(activity?.comment ?? "");
    setProblem("");
    const record = activity?.metadata?.follow_up as FollowUpRecord | undefined;
    setUnknown(!!record?.approved || !!record?.unknown);
  }, [activity]);
  const stored = activity?.comment ?? "";
  const channel = (activity ? followUpOf(activity)?.channel : undefined) ?? "email";
  // Asked again here: consent can change between the draft and the send (out-23).
  // Someone the school found always gets the line saying who writes and how to stop (FR-178).
  const added = person ? addedLine(person, channel, branding.name, settings.mailingAddress) : "";
  const line = added ?? "";
  // The text is whole once the person and recruit's settings are read (FR-178).
  const whole = !!person && !settingsLoading;
  // A draft queued with the closing line as it read before shows the line it gets now (srch-11).
  const shown = whole ? shownDraft(stored, line) : stored;
  useEffect(() => {
    setBody((current) => (current === stored ? shown : current));
  }, [stored, shown]);
  useHoldsEdits(
    !!activity && (subject !== (activity.title ?? "") || (body !== stored && body !== shown)),
  );

  if (!activity) return null;
  const found = person ? foundOf(person) : null;
  const dm = channel === "dm" && found?.platform && found.handle ? found : null;
  const to =
    channel === "email"
      ? (person?.primary_email ?? "")
      : dm
        ? t("handleOn", { handle: dm.handle!, channel: CHANNELS[dm.platform!].label })
        : channel === "text"
          ? (person?.contact_numbers?.[0] ?? "")
          : "";
  const blocked = person ? contactProblem(person, channel) : null;
  const refusal = blocked
    ? tc(blocked, { channel: found?.platform ? CHANNELS[found.platform].label : "" })
    : added === null
      ? t("left.noPostal")
      : "";
  const text = withLine(body, line);
  const tooLong = !!dm && text.length > DM_MAX;
  const window = sendCheck(settings);
  const via =
    channel === "email" && adminMode && config.agentTurns()
      ? (settings.mailConnector?.name ?? "")
      : "";
  const turnsOff =
    channel === "email" && adminMode && !!settings.mailConnector && !config.agentTurns();

  const approve = async () => {
    setSending(true);
    setProblem("");
    try {
      const result = await send(activity.id, { subject, body: text, to });
      if (result.sent === null) return setUnknown(true);
      if (!result.sent) return setProblem(t("notSent", { why: result.detail }));
      toast.success(t("sentVia", { connector: result.via }));
      onClose();
    } catch (e) {
      setProblem(t("notSent", { why: e instanceof NotSent ? e.message : t("failed") }));
    } finally {
      setSending(false);
    }
  };

  const close = async (patch: Record<string, unknown>, done: string) => {
    try {
      await update({ id: activity.id, body: patch }).unwrap();
      await markDone(activity.id).unwrap();
      toast.success(done);
      onClose();
    } catch {
      toast.error(t("failed"));
    }
  };
  const followUp = activity.metadata?.follow_up as object | undefined;
  const markSent = () =>
    close(
      {
        title: subject,
        comment: text,
        metadata: {
          ...activity.metadata,
          follow_up: { ...followUp, sent: { at: new Date().toISOString(), by: username } },
        },
      },
      t("markedSent"),
    );
  // Kept as a done note, so the step counts as decided and is never drafted again (out-21).
  const discard = () =>
    close(
      {
        type: "note",
        title: `${t("notSentPrefix")} ${activity.title}`.slice(0, 255),
        comment: activity.comment,
        metadata: {
          ...activity.metadata,
          follow_up: { ...followUp, discarded: { at: new Date().toISOString(), by: username } },
        },
      },
      t("discarded"),
    );

  const description = refusal
    ? t("cantSend", { why: refusal })
    : unknown
      ? t("unknown")
      : dm
        ? t("byHandDm")
        : via
          ? t("sendsVia", { connector: via })
          : turnsOff
            ? t("turnsOff")
            : t("byHand");
  const open = channel === "email" ? t("openMail") : t("openText");

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg" initialFocus={bodyRef}>
        <DialogHeader>
          <DialogTitle>{person?.name ?? activity.title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="fu-to">{t("to")}</Label>
            <Input id="fu-to" value={to} readOnly className="h-9" />
          </div>
          {channel === "email" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="fu-subject">{t("subject")}</Label>
              <Input
                id="fu-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-9"
              />
            </div>
          ) : null}
          <div className="grid gap-1.5">
            <Label htmlFor="fu-body">{t("message")}</Label>
            <Textarea
              id="fu-body"
              ref={bodyRef}
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            {line ? (
              <p className="text-muted-foreground text-xs">{t("lineAdded", { line })}</p>
            ) : null}
            {dm ? (
              <p className={cn("text-xs", tooLong ? "text-destructive" : "text-muted-foreground")}>
                {t("characters", { count: text.length, max: DM_MAX })}
              </p>
            ) : null}
          </div>
          {!window.ok && !dm ? (
            <p className="text-muted-foreground text-sm">{quiet(window)}</p>
          ) : null}
          {problem ? (
            <p role="alert" className="text-destructive text-sm">
              {problem}
            </p>
          ) : null}
        </div>
        <DialogFooter className="flex-wrap">
          <Button
            variant="outline"
            onClick={() => void discard()}
            disabled={unknown || done.isLoading || sending}
            className="sm:mr-auto"
          >
            {t("discard")}
          </Button>
          <Button
            variant="outline"
            disabled={!whole || !!refusal}
            onClick={async () => {
              await navigator.clipboard.writeText(text);
              toast.success(t("copied"));
            }}
          >
            {t("copy")}
          </Button>
          {dm ? (
            <Button
              variant="outline"
              render={
                <a
                  href={dm.profile_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t("openProfile")}
                />
              }
            >
              {t("openProfile")}
            </Button>
          ) : channel !== "dm" ? (
            <Button
              variant="outline"
              disabled={!to || !!refusal}
              render={<a href={sendLink(channel, to, subject, text)} aria-label={open} />}
            >
              {open}
            </Button>
          ) : null}
          <Button
            variant={via && !unknown ? "outline" : undefined}
            className={via && !unknown ? undefined : "ibl-button-primary"}
            onClick={() => void markSent()}
            disabled={!whole || done.isLoading || sending || !!refusal || tooLong}
          >
            {t("markSent")}
          </Button>
          {via && !unknown ? (
            <Button
              className="ibl-button-primary"
              onClick={() => void approve()}
              disabled={sending || done.isLoading || !to || !!refusal}
            >
              {sending ? t("sending") : t("approveSend")}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
