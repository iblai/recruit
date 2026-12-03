/**
 * The platform's routes outside the CRM client (agent setup, the outbox, agent turns), called from
 * the browser with the signed-in person's session. A refusal throws the platform's status and words
 * in the CRM client's error shape, so `apiErrorMessage` reads it.
 */
import config from "@/lib/iblai/config";
import { detailOf } from "@/lib/crm/detail";
import type { CrmApiError } from "@/lib/crm/types";
import messages from "@/messages/en.json";

/** The session's `Authorization`: the DM token the sign-in stored. */
export const sessionAuthorization = () => `Token ${localStorage.getItem("dm_token") ?? ""}`;

export interface PlatformInit {
  method?: string;
  body?: unknown;
  /** `Token …` or an agent's `Api-Token …`; the session's by default. */
  authorization?: string;
}

/** A call to `<dm>/<path>` answering its JSON; a failure throws `{ status, detail, data }`. */
export async function platformFetch<T>(path: string, init: PlatformInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${config.dmUrl()}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: init.authorization ?? sessionAuthorization(),
        "Content-Type": "application/json",
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw { status: "FETCH_ERROR", detail: messages.crm.network } satisfies CrmApiError;
  }
  const data = await response.json().catch(() => undefined);
  if (!response.ok)
    throw { status: response.status, detail: detailOf(data), data } satisfies CrmApiError;
  return data as T;
}

/** The status a call failed with, when it was the platform's answer. */
export const failedWith = (err: unknown): number | undefined => {
  const status = (err as Partial<CrmApiError> | null)?.status;
  return typeof status === "number" ? status : undefined;
};

/** A page of rows, whether the platform paged it or not. */
export const rowsOf = <T>(page: { results?: T[] } | T[] | null | undefined): T[] =>
  Array.isArray(page) ? page : (page?.results ?? []);
