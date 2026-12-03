/**
 * Funnels and their stages (FR-056) and who may change them (FR-090): the rules Settings keeps.
 */
import { errorStatus } from "@/lib/crm/api";
import type { Pipeline, PipelineStage } from "@/lib/crm/types";

/** The DM's flag behind `Ibl.CRM/Pipelines/write`: CRM Managers hold it, admins every flag. */
export const CHANGE_FUNNELS = "can_write_crm_pipelines";

/** Every tab, or Funnels, Sources and About, or Home. */
export type SettingsAccess = "all" | "funnels" | "none";

/**
 * An admin's Admin mode decides alone; a member needs the CRM Manager's flag in the SDK store's
 * RBAC map, and is `undefined` until the platform's answer is in.
 */
export function settingsAccess(
  permissions: object | undefined,
  tenantKey: string,
  { isAdmin, adminMode }: { isAdmin: boolean; adminMode: boolean },
): SettingsAccess | undefined {
  if (isAdmin) return adminMode ? "all" : "none";
  const flags = (permissions as Record<string, Record<string, unknown> | undefined> | undefined)?.[
    `/platforms/${tenantKey}/`
  ];
  if (!flags) return undefined;
  return flags[CHANGE_FUNNELS] === true ? "funnels" : "none";
}

/** The funnel picked while it exists, else the default, else the first. */
export function pickFunnel(funnels: Pipeline[], picked: number | null): Pipeline | undefined {
  return funnels.find((f) => f.id === picked) ?? funnels.find((f) => f.is_default) ?? funnels[0];
}

/**
 * The platform keeps one default and refuses a second: unflag the old one, flag `to`, and flag the
 * old one again when `to` is refused. A failed restore leaves no default, and its error speaks.
 */
export async function makeDefault(
  setDefault: (id: number, on: boolean) => Promise<unknown>,
  to: Pipeline,
  from?: Pipeline,
) {
  if (!from || from.id === to.id) {
    await setDefault(to.id, true);
    return;
  }
  await setDefault(from.id, false);
  try {
    await setDefault(to.id, true);
  } catch (err) {
    await setDefault(from.id, true);
    throw err;
  }
}

/** In progress, Enrolled or Withdrawn. */
export type Outcome = "open" | "won" | "lost";
export const OUTCOMES: readonly Outcome[] = ["open", "won", "lost"];

export const outcomeOf = (stage: Pick<PipelineStage, "is_won" | "is_lost">): Outcome =>
  stage.is_won ? "won" : stage.is_lost ? "lost" : "open";

/** Both flags, so a stage is never enrolled and withdrawn at once. */
export const outcomeBody = (outcome: Outcome) => ({
  is_won: outcome === "won",
  is_lost: outcome === "lost",
});

/** Where an added stage goes: after the last one. */
export const nextSortOrder = (stages: Pick<PipelineStage, "sort_order">[]) =>
  stages.reduce((max, s) => Math.max(max, (s.sort_order ?? 0) + 1), 0);

/** A whole number from `min` to `max`, else `null`: stale days and a stage's probability. */
export function wholeNumber(value: string, min = 0, max = Number.MAX_SAFE_INTEGER): number | null {
  const n = Number(value.trim());
  return value.trim() && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** Stale days: 0 or more (0 is never stale), 30 when left empty. */
export const staleDays = (value: string) => (value.trim() ? wholeNumber(value) : 30);

/** The platform refused a delete because applications still use the funnel or stage. */
export const stillInUse = (err: unknown) => errorStatus(err) === 409;
