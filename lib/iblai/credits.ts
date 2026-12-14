/**
 * Refusals for spent credits, wherever they come from, as one DOM event the platform page's
 * `CreditsProvider` handles (spec 002, FR-C01). No SDK import: `platformFetch` dispatches through
 * this file, and the journeys' fixtures load that one in Node.
 */

/** The event, as the SDK's embedded agent names it (`CREDIT_EXHAUSTION_EVENT`). */
export const CREDITS_EVENT = "creditsexhausted";

/** One REST refusal reaches the data layer's handler twice: two events this close are one. */
export const REPEAT_WINDOW_MS = 1000;

/** The pricing table a refusal hands the account owner on a trial. */
export interface PricingTable {
  pricing_table_id?: string;
  publishable_key?: string;
  client_reference_id?: string;
}

/** The event's `detail`: what the SDK's `handle402Error` takes. */
export interface CreditsExhausted {
  type: "credits.exhausted";
  error?: string;
  message?: string;
  pricing_table?: PricingTable;
}

type Body = Record<string, unknown>;

const isRecord = (value: unknown): value is Body =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** The refusal's body from what the data layer hands its handler: the body spread, or `{ status, body, message }`. */
export function bodyOf(error: unknown): Body {
  if (!isRecord(error)) return {};
  if (typeof error.status !== "number" || !("body" in error)) return error;
  const body = typeof error.body === "string" ? parsed(error.body) : error.body;
  return isRecord(body) ? body : {};
}

/** Whether a 402's body is spent credits: an item paywall's names the item or its access (FR-C07). */
export const isCreditsRefusal = (body: Body) =>
  !("has_access" in body || "item_type" in body || "pricing" in body);

const text = (value: unknown) => (typeof value === "string" ? value : undefined);

/** Hands a credits refusal's body to the page's handler; nothing happens where there is no page. */
export function dispatchCreditsExhausted(
  refusal: unknown,
  target: EventTarget | undefined = globalThis.document,
): void {
  const body = isRecord(refusal) ? refusal : {};
  if (!target || !isCreditsRefusal(body)) return;
  const error = text(body.error) ?? text(body.detail);
  const message = text(body.message);
  const table = isRecord(body.pricing_table) ? (body.pricing_table as PricingTable) : undefined;
  const detail: CreditsExhausted = {
    type: "credits.exhausted",
    ...(error === undefined ? {} : { error }),
    ...(message === undefined ? {} : { message }),
    ...(table ? { pricing_table: table } : {}),
  };
  target.dispatchEvent(new CustomEvent(CREDITS_EVENT, { detail }));
}

/** `true` for a refusal to handle, `false` for one within `windowMs` of the last handled (FR-C06). */
export function repeatGate(windowMs: number): (now: number) => boolean {
  let last = Number.NEGATIVE_INFINITY;
  return (now) => {
    if (now - last < windowMs) return false;
    last = now;
    return true;
  };
}

/** The platform's billing answer, as far as the plan picker reads it. */
export interface PlatformPlan {
  plan_key?: string | null;
  free_trial?: boolean;
  platform_key?: string;
}

/** The plan the change-mode picker marks: none on the main platform's free trial (the SDK credit badge's rule). */
export function currentPlanKey(billing: PlatformPlan | undefined, mainKey: string): string | null {
  if (!billing) return null;
  if (billing.free_trial && billing.platform_key === mainKey) return null;
  return billing.plan_key || null;
}

/** Whether billing is on for a platform: the SDK's `isStripeActivated` (a paywall, or `main`). */
export const billingOn = (
  tenant: { key?: string; show_paywall?: boolean } | null | undefined,
  stripeEnabled: boolean,
) => Boolean(stripeEnabled && (tenant?.show_paywall || tenant?.key === "main"));
