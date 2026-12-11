"use client";

import { useState } from "react";
import { useDispatch } from "react-redux";
import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { setOpenPricingModal } from "@iblai/iblai-js/web-utils";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import type { Deal, Person } from "@/lib/crm/types";
import { platformName } from "@/lib/iblai/platform-name";
import type { SisBlock } from "@/lib/recruit/sis";
import { useInviteToSis, type InviteResult } from "@/lib/recruit/use-sis";

/** What an invitation came to, said where the user acted; none of it claims an email went (FR-A04). */
export function useSayInvited() {
  const t = useTranslations("sis");
  return (result: InviteResult, person: Pick<Person, "name">) => {
    const { outcome, email, message, unrecorded } = result;
    if (unrecorded) toast.error(t("unrecorded", { email, reason: unrecorded }));
    else if (outcome === "sent") toast.success(t("sent", { email }));
    else if (outcome === "waiting") toast.success(t("waiting", { email }));
    else if (outcome === "in-sis") toast.success(t("alreadyIn", { name: person.name }));
    else toast.error(message ?? t("failed"));
  };
}

/**
 * Invite to the SIS on an enrolled application whose student is Not invited (sis-01 to sis-13):
 * disabled with the reason when there is no primary email or Do not contact; on the community
 * platform the press opens the upgrade and reads nothing (sis-14).
 */
export function SisInviteButton({
  deal,
  person,
  block,
}: {
  deal: Deal;
  person: Person;
  block: Extract<SisBlock, "no-email" | "do-not-contact"> | null;
}) {
  const t = useTranslations("sis");
  const dispatch = useDispatch();
  const sample = useSampleMode();
  const { tenantKey, currentTenant } = useSession();
  const { invite } = useInviteToSis();
  const say = useSayInvited();
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const hint =
    block === "no-email"
      ? t("blocked.noEmail")
      : block === "do-not-contact"
        ? t("blocked.doNotContact", { name: person.name })
        : t("inviteHint");

  const confirm = async () => {
    setSending(true);
    try {
      say(await invite({ person, deals: [deal.id] }), person);
      setOpen(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              disabled={!!block}
              focusableWhenDisabled
              onClick={() => (sample ? dispatch(setOpenPricingModal(true)) : setOpen(true))}
            />
          }
        >
          <UserPlus data-icon="inline-start" aria-hidden /> {t("invite")}
        </TooltipTrigger>
        <TooltipContent side="bottom">{hint}</TooltipContent>
      </Tooltip>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("confirm.title", { name: person.name })}
        description={t.rich("confirm.body", {
          email: person.primary_email?.trim() ?? "",
          platform: platformName(tenantKey, currentTenant),
          b: (chunks) => <span className="font-medium text-gray-900">{chunks}</span>,
        })}
        confirmLabel={t("confirm.submit")}
        loading={sending}
        onConfirm={confirm}
      />
    </>
  );
}
