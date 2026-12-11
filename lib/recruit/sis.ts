/**
 * Admission into the SIS (spec 003): the invitation recruit records on an application, the
 * student's status, what holds an invitation back, and who may invite. Pure; the reads and the
 * invitation are `use-sis.ts`'s.
 */
import { errorStatus } from "@/lib/crm/api";
import type { Deal, Person } from "@/lib/crm/types";

/** The application's metadata key recruit records an invitation under. */
export const SIS_KEY = "sis_invitation";

/** The RBAC flag behind `Ibl.CRM/Invite/action`: CRM Managers and admins hold it. */
export const INVITE = "can_crm_invite";
/** The RBAC flag behind `Ibl.CRM/Deals/list`: a CRM Inviter lacks it. */
export const LIST_APPLICATIONS = "can_view_crm_deals";

/** The invitation's `redirect_to` is a 255-character field the email pastes in unencoded. */
const MAX_REDIRECT = 255;

export interface SisRecord {
  email: string;
  sent_at: string | null;
  sent_by: number | null;
  sent_by_name: string | null;
}

export type SisStatus =
  | { kind: "in-sis" }
  | { kind: "invited"; record: SisRecord }
  | { kind: "not-invited"; stale?: SisRecord };

export type SisBlock = "not-enrolled" | "in-sis" | "invited" | "no-email" | "do-not-contact";

export type InviteOutcome = "sent" | "waiting" | "in-sis" | "forbidden" | "failed";

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

/** The record in an application's metadata: an object with a non-empty `email`, else none. */
export function readSisRecord(metadata: Record<string, unknown> | undefined): SisRecord | null {
  const raw = metadata?.[SIS_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const email = typeof r.email === "string" ? r.email.trim() : "";
  if (!email) return null;
  const sentAt = text(r.sent_at);
  return {
    email,
    // A date that doesn't parse shows without one, and counts as the oldest.
    sent_at: sentAt && !Number.isNaN(Date.parse(sentAt)) ? sentAt : null,
    sent_by: typeof r.sent_by === "number" ? r.sent_by : null,
    sent_by_name: text(r.sent_by_name),
  };
}

/** The metadata merge recording an invitation: every field, so the merge keeps no stale one. */
export function sisRecordPatch(
  email: string,
  sent?: { at: string; by: number | null; byName: string | null },
): { [SIS_KEY]: SisRecord } {
  return {
    [SIS_KEY]: {
      email,
      sent_at: sent?.at ?? null,
      sent_by: sent?.by ?? null,
      sent_by_name: sent?.byName ?? null,
    },
  };
}

const sameEmail = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const sentTime = (r: SisRecord) => (r.sent_at ? Date.parse(r.sent_at) : -Infinity);
const newest = (records: SisRecord[]) =>
  records.reduce<SisRecord | undefined>(
    (found, r) => (!found || sentTime(r) > sentTime(found) ? r : found),
    undefined,
  );

/** In the SIS once linked; Invited by a record for the current email; Not invited otherwise. */
export function sisStatus(
  person: Pick<Person, "platform_user" | "primary_email">,
  records: SisRecord[],
): SisStatus {
  if (person.platform_user != null) return { kind: "in-sis" };
  const email = person.primary_email?.trim() ?? "";
  const current = email ? newest(records.filter((r) => sameEmail(r.email, email))) : undefined;
  if (current) return { kind: "invited", record: current };
  const stale = newest(records);
  return stale ? { kind: "not-invited", stale } : { kind: "not-invited" };
}

/** The first reason no invitation is offered, in the data model's order, or null. */
export function sisBlock(
  deal: Pick<Deal, "status">,
  person: Pick<Person, "primary_email" | "metadata">,
  status: SisStatus,
): SisBlock | null {
  if (deal.status !== "won") return "not-enrolled";
  if (status.kind === "in-sis") return "in-sis";
  if (status.kind === "invited") return "invited";
  if (!person.primary_email?.trim()) return "no-email";
  if (person.metadata?.opted_out === true) return "do-not-contact";
  return null;
}

function hasFlag(
  permissions: object | undefined,
  tenantKey: string,
  isAdmin: boolean,
  flag: string,
): boolean | undefined {
  if (isAdmin) return true;
  // The store starts the map empty, and a failed read leaves it so: no entry isn't a refusal.
  const flags = (permissions as Record<string, Record<string, unknown> | undefined> | undefined)?.[
    `/platforms/${tenantKey}/`
  ];
  return flags ? flags[flag] === true : undefined;
}

/** Whether the platform lets the user invite: the enroll box mirrors it; undefined until the map is in. */
export const canInvite = (permissions: object | undefined, tenantKey: string, isAdmin: boolean) =>
  hasFlag(permissions, tenantKey, isAdmin, INVITE);

/** Whether the platform lets the user list applications: the status reads records only then. */
export const canListApplications = (
  permissions: object | undefined,
  tenantKey: string,
  isAdmin: boolean,
) => hasFlag(permissions, tenantKey, isAdmin, LIST_APPLICATIONS);

/** What a refused invitation came to, from the platform's answer. */
export function inviteOutcome(err: unknown): Exclude<InviteOutcome, "sent"> {
  switch (errorStatus(err)) {
    case 409:
      return "waiting";
    case 422:
      return "in-sis";
    case 403:
      return "forbidden";
    default:
      return "failed";
  }
}

/** A selected application, as the table's rows or its every-page read give it. */
export type BulkRow = Pick<Deal, "id" | "person" | "person_name" | "status">;

/** A student as the bulk run reads them: the prospect and their records. */
export interface BulkStudent {
  person: Pick<Person, "id" | "name" | "primary_email" | "metadata" | "platform_user">;
  records: SisRecord[];
}

export interface BulkPlan {
  /** One per student, with their selected enrolled applications, the ones the record goes on. */
  invite: { person: string; name: string; email: string; deals: number[] }[];
  skipped: { person: string; name: string; reason: SisBlock }[];
  counts: { invite: number; skipped: Record<SisBlock, number> };
}

/**
 * The bulk invitation's plan (sis-18, sis-21): each student once, in the selection's order, invited
 * on their selected enrolled applications or skipped with the first reason that applies. Only a
 * student with a selected enrolled application needs a read.
 */
export function planBulk(rows: BulkRow[], students: Map<string, BulkStudent>): BulkPlan {
  const selected = new Map<string, BulkRow[]>();
  for (const row of rows) selected.set(row.person, [...(selected.get(row.person) ?? []), row]);
  const plan: BulkPlan = {
    invite: [],
    skipped: [],
    counts: {
      invite: 0,
      skipped: { "not-enrolled": 0, "in-sis": 0, invited: 0, "no-email": 0, "do-not-contact": 0 },
    },
  };
  for (const [id, own] of selected) {
    const deals = own.filter((d) => d.status === "won").map((d) => d.id);
    const read = deals.length ? students.get(id) : undefined;
    if (deals.length && !read) throw new Error(`planBulk: student ${id} was not read`);
    // The id, where neither the read nor the row names the student.
    const name = read?.person.name || own[0].person_name || id;
    const reason = read
      ? sisBlock({ status: "won" }, read.person, sisStatus(read.person, read.records))
      : "not-enrolled";
    if (reason) {
      plan.skipped.push({ person: id, name, reason });
      plan.counts.skipped[reason]++;
    } else {
      plan.invite.push({ person: id, name, email: read!.person.primary_email!.trim(), deals });
      plan.counts.invite++;
    }
  }
  return plan;
}

const base = (sisUrl: string) => sisUrl.replace(/\/+$/, "");

/** The SIS's page for the platform, the invitation's `redirect_to`; none where the email would break it. */
export function sisRedirect(sisUrl: string, tenantKey: string): string | undefined {
  if (!base(sisUrl)) return undefined;
  const url = `${base(sisUrl)}/platform/${tenantKey}`;
  return url.length <= MAX_REDIRECT && !/[?&#]/.test(url) ? url : undefined;
}

/** The SIS's Students page for the platform, which Open in the SIS opens; none without an address. */
export function sisStudentsUrl(sisUrl: string, tenantKey: string): string | undefined {
  return base(sisUrl) ? `${base(sisUrl)}/platform/${tenantKey}/students` : undefined;
}
