/** The rules behind a person's review: what a shortlist keeps, and which drafts a batch sends. Pure. */
import type { Activity, Person } from "@/lib/crm/types";
import {
  addedLine,
  contactProblem,
  followUpOf,
  withLine,
  type ContactProblem,
} from "@/lib/recruit/follow-ups";
import type { Shortlist } from "@/lib/recruit/found";

/**
 * A shortlist's metadata once reviewed: the request and the counts, nobody's details. `passed`
 * holds the handles (`platform:handle`) of those a person passed over, so new shortlists leave
 * them out for the days `PASSED_DAYS` names.
 */
export function closedShortlist(
  list: Shortlist,
  kept: number,
  by: string,
  now = new Date(),
  passed: string[] = [],
) {
  const { criteria, source, basis, at, proposed } = list;
  return {
    shortlist: {
      criteria,
      source,
      basis,
      at,
      proposed,
      people: [],
      kept,
      reviewed: { at: now.toISOString(), by },
    },
    ...(passed.length && { passed }),
  };
}

/** The platform's 400 for a second person with the same `unique_id`. */
export function uniqueIdTaken(err: unknown): boolean {
  const e = err as { status?: unknown; data?: { unique_id?: unknown } } | null;
  return e?.status === 400 && Array.isArray(e.data?.unique_id);
}

export type LeftOut = "notEmail" | "approved" | "noPostal" | ContactProblem;

export interface Outgoing {
  id: number;
  name: string;
  to: string;
  subject: string;
  body: string;
}

/** Which email drafts a batch sends, exactly as the single dialog would, and why the rest stay (out-31). */
export function batchPlan(
  drafts: { activity: Activity; person: Person }[],
  institution: string,
  mailingAddress?: string,
) {
  const go: Outgoing[] = [];
  const left: { id: number; name: string; reason: LeftOut }[] = [];
  for (const { activity, person } of drafts) {
    const name = person.name;
    const record = activity.metadata?.follow_up as
      | { approved?: unknown; unknown?: unknown }
      | undefined;
    const line = addedLine(person, "email", institution, mailingAddress);
    const reason: LeftOut | null =
      followUpOf(activity)?.channel !== "email"
        ? "notEmail"
        : record?.approved || record?.unknown
          ? "approved"
          : (contactProblem(person, "email") ?? (line === null ? "noPostal" : null));
    if (reason) {
      left.push({ id: activity.id, name, reason });
      continue;
    }
    go.push({
      id: activity.id,
      name,
      to: person.primary_email ?? "",
      subject: activity.title,
      body: withLine(activity.comment ?? "", line ?? ""),
    });
  }
  return { go, left };
}

export type Outcome = { id: number; name: string; sent: boolean | null; detail: string };

/** Sent, not sent (with why), and not known (out-32). */
export function tally(outcomes: Outcome[]) {
  return {
    sent: outcomes.filter((o) => o.sent === true).length,
    failed: outcomes.filter((o) => o.sent === false),
    unknown: outcomes.filter((o) => o.sent === null).length,
  };
}
