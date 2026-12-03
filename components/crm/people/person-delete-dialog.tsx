"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useSession } from "@/hooks/use-session";
import { useDeletePersonMutation, useListDealsQuery } from "@/lib/crm/api";
import { apiErrorMessage, toastApiError } from "@/lib/crm/errors";
import type { Person } from "@/lib/crm/types";

/**
 * Delete prospect (pro-41, pro-42): the platform refuses a prospect with applications, so the
 * dialog asks it first and says to delete or move them; otherwise the prospect and its activities go.
 */
export function PersonDeleteDialog({
  open,
  onOpenChange,
  person,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Person;
}) {
  const t = useTranslations("prospects.delete");
  const tc = useTranslations("common");
  const router = useRouter();
  const { href } = useSession();
  const [remove, { isLoading: deleting }] = useDeletePersonMutation();
  const applications = useListDealsQuery({ person: person.id, page_size: 1 }, { skip: !open });
  const count = applications.currentData?.count ?? 0;
  // A failed check says why and leaves the platform to refuse.
  const checking = !applications.currentData && !applications.error;

  const confirm = async () => {
    try {
      await remove(person.id).unwrap();
      onOpenChange(false);
      toast.success(t("deleted", { name: person.name }));
      router.push(href("/prospects"));
    } catch (err) {
      toastApiError(err, t("failed"));
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title", { name: person.name })}</AlertDialogTitle>
          <AlertDialogDescription>
            {applications.error
              ? apiErrorMessage(applications.error)
              : count
                ? t("blocked", { name: person.name, count })
                : t("body", { name: person.name })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>{tc("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={checking || count > 0 || deleting}
            onClick={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            {checking || deleting ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {t("confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
