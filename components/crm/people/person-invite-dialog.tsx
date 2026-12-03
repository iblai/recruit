"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { useAdminMode } from "@/components/crm/admin-mode";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { errorStatus, useInvitePersonMutation } from "@/lib/crm/api";
import { toastApiError } from "@/lib/crm/errors";
import type { Person } from "@/lib/crm/types";

/**
 * Invite to platform (pro-34 to pro-36): the platform emails an invitation to the primary email
 * and links the account to the prospect once they accept. Making them an admin is offered to an
 * admin in Admin mode only.
 */
export function PersonInviteDialog({
  open,
  onOpenChange,
  person,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Person;
}) {
  const t = useTranslations("prospects.invite");
  const [invite, { isLoading }] = useInvitePersonMutation();
  const { adminMode } = useAdminMode();
  const [asAdmin, setAsAdmin] = useState(false);

  useEffect(() => {
    if (open) setAsAdmin(false);
  }, [open]);

  const confirm = async () => {
    try {
      const sent = await invite({
        id: person.id,
        body: { is_admin: adminMode && asAdmin },
      }).unwrap();
      onOpenChange(false);
      toast.success(t("sent", { email: sent.invitation_email || person.primary_email || "" }));
    } catch (err) {
      const status = errorStatus(err);
      if (status === 409) toast.error(t("exists"));
      else if (status === 422) toast.error(t("alreadyLinked"));
      else toastApiError(err, t("failed"));
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("title", { name: person.name })}
      description={
        <>
          <span className="block">
            {t.rich("body", {
              email: person.primary_email ?? "",
              b: (chunks) => <span className="font-medium text-gray-900">{chunks}</span>,
            })}
          </span>
          {adminMode ? (
            <label
              htmlFor="invite-as-admin"
              className="mt-3 inline-flex items-center gap-2 text-sm text-gray-900"
            >
              <Checkbox
                id="invite-as-admin"
                checked={asAdmin}
                onCheckedChange={(checked) => setAsAdmin(checked === true)}
                disabled={isLoading}
              />
              {t("asAdmin")}
            </label>
          ) : null}
        </>
      }
      confirmLabel={t("submit")}
      loading={isLoading}
      onConfirm={confirm}
    />
  );
}
