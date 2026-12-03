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
import { OwnerSelect } from "@/components/crm/owner-select";
import { errorMessage, errorStatus, useLinkPersonUserMutation } from "@/lib/crm/api";
import { toastApiError } from "@/lib/crm/errors";
import type { Person } from "@/lib/crm/types";

/** Link to user (pro-37): a member searched on the platform, or a user id typed in. */
export function PersonLinkUserDialog({
  open,
  onOpenChange,
  person,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Person;
}) {
  const t = useTranslations("prospects.link");
  const tc = useTranslations("common");
  const ti = useTranslations("prospects.invite");
  const [link, { isLoading }] = useLinkPersonUserMutation();
  const [member, setMember] = useState<number | null>(null);
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (!open) return;
    setMember(null);
    setTyped("");
  }, [open]);

  const userId = Number(typed || member);
  const valid = Number.isInteger(userId) && userId > 0;

  const submit = async () => {
    if (!valid || isLoading) return;
    try {
      const linked = await link({ id: person.id, user_id: userId }).unwrap();
      // The platform answers a prospect linked to someone else unchanged.
      if (linked.platform_user !== userId) {
        toast.error(ti("alreadyLinked"));
        return;
      }
      onOpenChange(false);
      toast.success(t("linked", { name: person.name, id: String(userId) }));
    } catch (err) {
      // Two 403s: someone who isn't a member, and a role that may not link.
      if (errorStatus(err) === 403 && /UserPlatformLink/.test(errorMessage(err, "")))
        toast.error(t("notMember"));
      else toastApiError(err, t("failed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description", { name: person.name })}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-3 px-4 pb-4">
            <div className="grid gap-1.5">
              <Label htmlFor="link-member">{t("member")}</Label>
              <OwnerSelect
                id="link-member"
                value={member}
                noneLabel={t("chooseMember")}
                onChange={(id) => {
                  setMember(id);
                  setTyped("");
                }}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="link-user-id">{t("manual")}</Label>
              <Input
                id="link-user-id"
                inputMode="numeric"
                value={typed}
                onChange={(e) => setTyped(e.target.value.replace(/\D/g, ""))}
                placeholder={t("manualPlaceholder")}
                aria-describedby="link-user-id-hint"
                className="h-8 text-sm"
              />
              <p id="link-user-id-hint" className="text-muted-foreground text-xs">
                {t("manualHint")}
              </p>
            </div>
          </div>
          <DialogFooter className="mx-0 mb-0 rounded-b-xl">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              {tc("cancel")}
            </Button>
            <Button type="submit" className="ibl-button-primary" disabled={!valid || isLoading}>
              {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
              {t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
