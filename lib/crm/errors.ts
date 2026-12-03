import { toast } from "sonner";
import { errorMessage, errorStatus } from "@/lib/crm/api";
import messages from "@/messages/en.json";

/** A failed CRM call in the user's words: no connection, a 403 as a permission error, else the platform's, else `fallback`. */
export function apiErrorMessage(err: unknown, fallback?: string): string {
  const status = errorStatus(err);
  if (status === "FETCH_ERROR") return messages.crm.network;
  return status === 403 ? messages.crm.forbidden : errorMessage(err, fallback);
}

/** Toasts a failed CRM call where the user acted; a sample write says nothing, the upgrade dialog is open. */
export function toastApiError(err: unknown, fallback?: string) {
  if (errorStatus(err) !== "SAMPLE") toast.error(apiErrorMessage(err, fallback));
}

/** The platform refused `field` because another record holds the value (its 400 "already exists"). */
export function isTaken(err: unknown, field = "name"): boolean {
  if (errorStatus(err) !== 400) return false;
  const said = (err as { data?: Record<string, unknown> }).data?.[field];
  return /already exists/i.test([said].flat().join(" "));
}
