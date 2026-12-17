/**
 * The platform's per-user throttle (DRF's 429 "Expected available in N seconds"): a throttled call is
 * asked again after the wait the platform names, as the SIS does.
 */

/** How long a throttled call waits: `Retry-After`, else DRF's "available in N seconds", else 1 s; at most 10 s. */
export function throttleWaitMs(retryAfter: string | null | undefined, detail: string): number {
  const header = Number(retryAfter);
  const seconds =
    Number.isFinite(header) && header > 0
      ? header
      : Number(detail.match(/available in (\d+) second/)?.[1] ?? 1);
  return Math.min(seconds, 10) * 1000;
}

/** Sends again while `throttled` names a wait, twice at most: that wait, then twice it. */
export async function retryThrottled<R>(
  send: () => R | PromiseLike<R>,
  throttled: (result: R) => number | undefined,
): Promise<R> {
  let result = await send();
  for (let attempt = 1; attempt <= 2; attempt++) {
    const wait = throttled(result);
    if (wait === undefined) break;
    await new Promise((resolve) => setTimeout(resolve, wait * attempt));
    result = await send();
  }
  return result;
}

/** A plain `fetch` answer's wait: DRF names it in `Retry-After`. */
export const throttledWait = (response: Response): number | undefined =>
  response.status === 429 ? throttleWaitMs(response.headers.get("Retry-After"), "") : undefined;
