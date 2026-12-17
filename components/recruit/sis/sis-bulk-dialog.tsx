"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { LoadingScreen } from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SisBlock } from "@/lib/recruit/sis";
import type { BulkMiss, useBulkSisInvite } from "@/lib/recruit/use-sis";

/** The skip reasons in the data model's order, as `sis.bulk.reason` words them. */
const REASON = {
  "not-enrolled": "notEnrolled",
  "in-sis": "inSis",
  invited: "invited",
  "no-email": "noEmail",
  "do-not-contact": "doNotContact",
} as const satisfies Record<SisBlock, string>;

/**
 * The bulk invitation (sis-17 to sis-24, sis-36), a view of `useBulkSisInvite`'s run: the Spinner
 * while reading, the counts to confirm, the progress with Stop, then the summary. It doesn't close
 * while sending; Stop ends the run.
 */
export function SisBulkDialog({
  open,
  onOpenChange,
  bulk,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bulk: ReturnType<typeof useBulkSisInvite>;
}) {
  const t = useTranslations("sis");
  const tc = useTranslations("common");
  const tshell = useTranslations("shell");
  const { state, stopAsked } = bulk;
  const sending = state.phase === "sending";

  const why = (miss: BulkMiss) => {
    switch (miss.kind) {
      case "skipped":
        return t(`bulk.reason.${REASON[miss.reason]}`);
      case "waiting":
        return t("bulk.reason.waiting");
      case "in-sis":
        return t("bulk.reason.inSis");
      case "refused":
        return miss.message;
      case "unrecorded":
        return t("bulk.unrecorded", { reason: miss.message });
      case "not-sent":
        return t("bulk.reason.notSent");
    }
  };

  const close = (
    <Button variant="outline" onClick={() => onOpenChange(false)}>
      {tshell("close")}
    </Button>
  );

  let title = t("invite");
  let description: string | undefined;
  let body: ReactNode = null;
  let footer: ReactNode = close;
  switch (state.phase) {
    case "reading":
      body = <LoadingScreen className="h-40 min-h-0" />;
      footer = (
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          {tc("cancel")}
        </Button>
      );
      break;
    case "failed":
      body = (
        <p role="alert" className="text-destructive text-sm">
          {t("bulk.readFailed", { reason: state.message })}
        </p>
      );
      break;
    case "confirming": {
      const { counts } = state.plan;
      const skipped = Object.values(counts.skipped).reduce((n, c) => n + c, 0);
      title = t("bulk.title", { count: counts.invite });
      body = skipped ? (
        <div className="grid gap-1 text-sm text-gray-700">
          <p>{t("bulk.skipped", { count: skipped })}</p>
          <ul className="grid list-disc gap-0.5 pl-5 text-gray-600">
            {(Object.keys(REASON) as SisBlock[])
              .filter((reason) => counts.skipped[reason])
              .map((reason) => (
                <li key={reason}>
                  {t("bulk.reasonLine", {
                    count: counts.skipped[reason],
                    reason: t(`bulk.reason.${REASON[reason]}`),
                  })}
                </li>
              ))}
          </ul>
        </div>
      ) : null;
      footer = (
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tc("cancel")}
          </Button>
          <Button disabled={!counts.invite} onClick={() => void bulk.send()}>
            {t("confirm.submit")}
          </Button>
        </>
      );
      break;
    }
    case "sending": {
      const total = state.plan.invite.length;
      body = (
        <p aria-live="polite" className="flex items-center gap-2 text-sm text-gray-700">
          <Spinner size="sm" className="size-4 text-current" />
          {t("bulk.progress", { done: Math.min(state.done + 1, total), total })}
        </p>
      );
      footer = (
        <Button variant="outline" disabled={stopAsked} onClick={bulk.stop}>
          {stopAsked ? <Spinner size="sm" className="size-4 text-current" /> : null}
          {t("bulk.stop")}
        </Button>
      );
      break;
    }
    case "finished":
    case "stopped": {
      const notSent = state.missed.filter((m) => m.miss.kind === "not-sent").length;
      title = t("bulk.done", { count: state.invited });
      if (state.phase === "stopped")
        description = t("bulk.stopped", {
          reason: state.stoppedBy || t("bulk.left", { count: notSent }),
        });
      body = state.missed.length ? (
        <section aria-labelledby="sis-bulk-missed">
          <h3 id="sis-bulk-missed" className="mb-1 text-xs font-medium text-gray-600">
            {t("bulk.notInvited")}
          </h3>
          <ul className="grid max-h-[40vh] gap-1 overflow-y-auto text-xs text-gray-600">
            {state.missed.map(({ person, name, miss }) => (
              <li key={person}>
                <span className="font-medium text-gray-900">{name}</span>: {why(miss)}
              </li>
            ))}
          </ul>
        </section>
      ) : null;
      break;
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !sending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md" showCloseButton={!sending}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {body}
        <DialogFooter>{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
