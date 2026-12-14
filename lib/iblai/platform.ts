/**
 * The platform's routes outside the CRM client (agent setup, the outbox, agent turns), called from
 * the browser with the signed-in person's session. A refusal throws the platform's status and words
 * in the CRM client's error shape, so `apiErrorMessage` reads it.
 */
import config from "@/lib/iblai/config";
import { dispatchCreditsExhausted } from "@/lib/iblai/credits";
import { staleWriteRefusal } from "@/lib/iblai/tenant-follow";
import { retryThrottled, throttleWaitMs } from "@/lib/iblai/throttle";
import { whileRunning } from "@/lib/iblai/work-in-progress";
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
  // A tab left behind by a switch in another tab writes nothing (FR-S06).
  const stale = staleWriteRefusal(
    init.method,
    typeof window !== "undefined" ? window.location?.pathname : undefined,
  );
  if (stale) throw stale;
  return whileRunning(() => call<T>(path, init));
}

async function call<T>(path: string, init: PlatformInit): Promise<T> {
  const send = async () => {
    const response = await fetch(`${config.dmUrl()}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: init.authorization ?? sessionAuthorization(),
        "Content-Type": "application/json",
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    return { response, data: await response.json().catch(() => undefined) };
  };
  let answer: Awaited<ReturnType<typeof send>>;
  try {
    answer = await retryThrottled(send, ({ response, data }) =>
      response.status === 429
        ? throttleWaitMs(response.headers.get("Retry-After"), detailOf(data))
        : undefined,
    );
  } catch {
    throw { status: "FETCH_ERROR", detail: messages.crm.network } satisfies CrmApiError;
  }
  const { response, data } = answer;
  // The DM answers an ended session 403 too: asked before the refusal stands (auth-21). Loaded here,
  // as the check needs the SDK, which the journeys' fixtures can't load with this file in Node.
  if (response.status === 403 && typeof window !== "undefined")
    await (await import("@/lib/iblai/session-check")).signInIfSessionEnded();
  if (response.status === 402) dispatchCreditsExhausted(data);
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
