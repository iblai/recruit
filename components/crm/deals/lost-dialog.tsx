"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useHoldsEdits } from "@/hooks/use-holds-edits";

const REASONS = ["elsewhere", "cost", "denied", "incomplete", "plans", "deferred"] as const;

/** Withdrawing asks why: the platform requires a reason, 255 characters at most (app-35). */
export function LostDialog({
  open,
  onOpenChange,
  onConfirm,
  loading,
  confirmDisabled = false,
  note,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void | Promise<void>;
  loading?: boolean;
  /** Disables Confirm alone; `loading` disables Cancel too. */
  confirmDisabled?: boolean;
  /** Under the description. */
  note?: ReactNode;
}) {
  const t = useTranslations("applications.lost");
  const tc = useTranslations("common");
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (open) setReason("");
  }, [open]);
  useHoldsEdits(open && reason !== "");
  const given = reason.trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        {note}
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (given && !loading && !confirmDisabled) void onConfirm(given);
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="lost-reason">{t("reason")}</Label>
            <Textarea
              id="lost-reason"
              rows={3}
              maxLength={255}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("placeholder")}
            />
            <fieldset className="flex flex-wrap gap-1.5">
              <legend className="sr-only">{t("suggestions")}</legend>
              {REASONS.map((key) => (
                <Button
                  key={key}
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setReason(t(`reasons.${key}`))}
                >
                  {t(`reasons.${key}`)}
                </Button>
              ))}
            </fieldset>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              {tc("cancel")}
            </Button>
            <Button type="submit" disabled={!given || loading || confirmDisabled}>
              {loading ? <Spinner size="sm" className="size-4 text-current" /> : null}
              {t("confirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
