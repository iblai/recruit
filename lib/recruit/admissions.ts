/**
 * The admissions template (reference: The admissions template) and its one-press setup (FR-055),
 * with an application's own fields and title (FR-050). The platform's own CRM defaults are not
 * recruit's: recruit's scope starts with no funnel and no sources.
 */
import type { LeadSourceInput, Pipeline, PipelineInput, PipelineStageInput } from "@/lib/crm/types";
import { ENTRY_TYPES, entryTerms, type MetaField } from "@/lib/recruit/fields";
import messages from "@/messages/en.json";

type Named = { code: string; name: string };

export const ADMISSIONS_FUNNEL: PipelineInput & Named = {
  name: "Admissions",
  code: "admissions",
  rotten_days: 14,
};

export const ADMISSIONS_STAGES: (PipelineStageInput & Named)[] = [
  { code: "inquiry", name: "Inquiry", probability: 10 },
  { code: "engaged", name: "Engaged", probability: 25 },
  { code: "applied", name: "Applied", probability: 45 },
  { code: "admitted", name: "Admitted", probability: 65 },
  { code: "deposited", name: "Deposited", probability: 90 },
  { code: "enrolled", name: "Enrolled", probability: 100, is_won: true },
  { code: "withdrawn", name: "Withdrawn", probability: 0, is_lost: true },
];

export const ADMISSIONS_SOURCES: (LeadSourceInput & Named)[] = [
  { code: "college_fair", name: "College fair" },
  { code: "school_visit", name: "School visit" },
  { code: "campus_tour", name: "Campus tour" },
  { code: "common_app", name: "Common App" },
  { code: "referral", name: "Referral" },
  { code: "web", name: "Website" },
];

/** An application's fields in its metadata (data-model.md Application), in the record's order. */
export function applicationFields(now = new Date()): MetaField[] {
  return [
    { key: "program", type: "text" },
    { key: "term", type: "select", options: entryTerms(now) },
    { key: "entry_type", type: "select", options: ENTRY_TYPES, worded: true },
    { key: "financial_aid", type: "boolean" },
    { key: "scholarship", type: "text" },
  ];
}

/** The title an application writes for itself: "<Prospect> — <Program> · <Term>" (app-22). */
export function applicationTitle(name: string, program = "", term = ""): string {
  const parts = [program.trim(), term.trim()].filter(Boolean);
  return `${name} — ${parts.join(" · ") || messages.applications.dialog.titleFallback}`;
}

/** A setup step: what it makes, by the template's name. */
export interface SetupStep {
  kind: "funnel" | "stage" | "source";
  name: string;
}

/** A step the platform refused, and the platform's reason. */
export class SetupError extends Error {
  constructor(
    readonly step: SetupStep,
    readonly reason: unknown,
  ) {
    super(`${step.kind} ${step.name}`);
  }
}

/** The platform calls the setup makes: a lookup by code before each write. */
export interface AdmissionsCalls {
  /** Recruit's funnel with this code, with its stages, if an earlier press made it. */
  findFunnel: (code: string) => Promise<Pipeline | undefined>;
  createFunnel: (body: PipelineInput) => Promise<Pipeline>;
  createStage: (funnel: number, body: PipelineStageInput) => Promise<unknown>;
  hasSource: (code: string) => Promise<boolean>;
  createSource: (body: LeadSourceInput) => Promise<unknown>;
}

/**
 * Makes the default funnel "Admissions" with its stages in order, and the sources the platform
 * lacks. A refused step stops the run with its name; what was made stays, so a second press
 * finds it by code and makes only the rest.
 */
export async function setUpAdmissions(calls: AdmissionsCalls): Promise<void> {
  const step = async <T>(at: SetupStep, run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (reason) {
      throw new SetupError(at, reason);
    }
  };
  const funnel = await step({ kind: "funnel", name: ADMISSIONS_FUNNEL.name }, async () => {
    const made = await calls.findFunnel(ADMISSIONS_FUNNEL.code);
    return made ?? calls.createFunnel({ ...ADMISSIONS_FUNNEL, is_default: true });
  });
  const stages = new Set((funnel.stages ?? []).map((s) => s.code));
  for (const [i, stage] of ADMISSIONS_STAGES.entries()) {
    if (stages.has(stage.code)) continue;
    await step({ kind: "stage", name: stage.name }, () =>
      calls.createStage(funnel.id, { ...stage, sort_order: i }),
    );
  }
  for (const source of ADMISSIONS_SOURCES)
    await step({ kind: "source", name: source.name }, async () => {
      if (!(await calls.hasSource(source.code))) await calls.createSource(source);
    });
}
