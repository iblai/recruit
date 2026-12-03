/**
 * A visitor's sign-up on a landing page (FR-105, FR-108): what the form sends besides the answers,
 * and what the platform's answer means. It holds no copy, so the public page's one script stays
 * small; the form words each outcome from its catalog (`landing`).
 */
import type { FormField, LandingPage } from "@/lib/recruit/landing-pages";

/** The system question every page carries (research R11): sent checked, shown to admins locked. */
export const CONSENT_KEY = "email_consent";

export const isConsentField = (field: Pick<FormField, "key">) => field.key === CONSENT_KEY;

/** Whether the form asks for a phone or SMS consent: the texts line shows only then (pub-18). */
export const asksForTexts = (page: Pick<LandingPage, "fields" | "texts">) =>
  page.texts ?? page.fields.some((f) => f.mapTo === "phone" || f.mapTo === "sms_consent");

const CLICK_IDS = ["gclid", "gbraid", "wbraid", "fbclid"];

/**
 * The tags a submission keeps (pub-17): ad click ids first as `utm_<id>`, dropped over 200 since a
 * cut id is another visitor's, then the address's `utm_*` tags, lowercased and cut to 200; eight.
 */
export function pickUtm(params: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of CLICK_IDS) {
    const value = params.get(id);
    if (value && value.length <= 200) out[`utm_${id}`] = value;
  }
  for (const [name, value] of params) {
    if (Object.keys(out).length >= 8) break;
    const key = name.toLowerCase();
    if (value && /^utm_[a-z0-9_]{1,32}$/.test(key) && !(key in out)) out[key] = value.slice(0, 200);
  }
  return out;
}

export interface SubmissionIssue {
  key: string;
  message: string;
}

/** Why a sign-up was not filed, as the form words it (`landing.<error>`). */
export type SubmissionError = "fix" | "closed" | "throttled" | "failedSend";

export type SubmissionOutcome =
  | { ok: true; created: boolean }
  | { ok: false; error: SubmissionError; detail: string; issues: SubmissionIssue[] };

/** The platform's answer to a sign-up (pub-08 to pub-14); `detail` is its own words above the button. */
export function submissionOutcome(status: number, body: unknown): SubmissionOutcome {
  if (status === 200 || status === 201)
    return { ok: true, created: (body as { created?: unknown } | null)?.created !== false };
  const fail = (error: SubmissionError, detail = "", issues: SubmissionIssue[] = []) =>
    ({ ok: false, error, detail, issues }) as const;
  if (status === 400) {
    const raw = (body as { issues?: unknown } | null)?.issues;
    const issues: SubmissionIssue[] = [];
    let general = "";
    for (const [key, value] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
      const message = String(Array.isArray(value) ? (value[0] ?? "") : value);
      if (key === "non_field_errors") general = message;
      else issues.push({ key, message });
    }
    return fail("fix", general, issues);
  }
  if (status === 404) return fail("closed");
  if (status === 429) return fail("throttled");
  return fail("failedSend");
}
