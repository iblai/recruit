"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TagChip } from "@/components/crm/tag-chip";
import { TagColorSwatches, isValidHex } from "@/components/crm/tags/tag-color-picker";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useCreateTagMutation } from "@/lib/crm/api";
import { isTaken, toastApiError } from "@/lib/crm/errors";

/** New tag: a name no other tag holds (64 characters at most) and a color. */
export function TagDialog({
  open,
  onOpenChange,
  defaultColor,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The palette's next color. */
  defaultColor: string;
}) {
  const t = useTranslations("tags.dialog");
  const tc = useTranslations("common");
  const tm = useTranslations("crm");
  const [create, { isLoading }] = useCreateTagMutation();
  const [name, setName] = useState("");
  // The palette's next color until one is picked: the list may arrive after the dialog opened.
  const [picked, setPicked] = useState<string | null>(null);
  const color = picked ?? defaultColor;
  const [touched, setTouched] = useState(false);
  const [taken, setTaken] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setPicked(null);
    setTouched(false);
    setTaken(false);
  }, [open]);
  useHoldsEdits(open && (name !== "" || picked !== null));

  const missing = !name.trim();
  const problem = touched && missing ? t("nameRequired") : taken ? tm("taken") : null;

  const submit = async () => {
    setTouched(true);
    if (missing || !isValidHex(color) || isLoading) return;
    try {
      const tag = await create({ name: name.trim(), color }).unwrap();
      toast.success(t("created", { name: tag.name }));
      onOpenChange(false);
    } catch (err) {
      if (isTaken(err)) setTaken(true);
      else toastApiError(err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 px-4 pb-4">
          <div className="grid gap-1.5">
            <Label htmlFor="tag-name">{t("name")}</Label>
            <Input
              id="tag-name"
              value={name}
              maxLength={64}
              onChange={(e) => {
                setName(e.target.value);
                setTaken(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void submit();
                }
              }}
              placeholder={t("namePlaceholder")}
              className="h-8 text-sm"
              aria-invalid={!!problem}
              aria-describedby={problem ? "tag-name-problem" : undefined}
            />
            {problem ? (
              <p id="tag-name-problem" className="text-destructive text-xs">
                {problem}
              </p>
            ) : null}
          </div>
          <div className="grid gap-2">
            <p className="text-sm leading-none font-medium text-gray-700">{t("color")}</p>
            <TagColorSwatches color={color} onChange={setPicked} />
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2.5">
            <span className="text-muted-foreground text-xs">{t("preview")}</span>
            <TagChip tag={{ name: name.trim() || t("previewPlaceholder"), color }} />
          </div>
        </div>
        <DialogFooter className="mx-0 mb-0 rounded-b-xl">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            {tc("cancel")}
          </Button>
          <Button className="ibl-button-primary" onClick={() => void submit()} disabled={isLoading}>
            {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {t("create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
