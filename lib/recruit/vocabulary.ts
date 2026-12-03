/**
 * Recruit's words for the CRM API's names (constitution V): a person's `lifecycle_stage` reads
 * Inquiry → Engaged → Applicant → Enrolled · Withdrawn. The words are the catalog's, typed against
 * the API's values, so a stage the catalog lacks fails the build.
 */
import { LIFECYCLE_STAGES, type LifecycleStage } from "@/lib/crm/types";
import messages from "@/messages/en.json";

export const LIFECYCLE_LABELS: Record<LifecycleStage, string> = messages.prospects.stages;

/** A stage in words: none is the platform's default, Inquiry; an unknown one reads as sent. */
export function lifecycleLabel(stage?: string | null): string {
  return LIFECYCLE_LABELS[(stage || "lead") as LifecycleStage] ?? String(stage);
}

/** The stage pickers' choices, in the funnel's order. */
export const LIFECYCLE_OPTIONS = LIFECYCLE_STAGES.map((value) => ({
  value,
  label: LIFECYCLE_LABELS[value],
}));
