/**
 * Recruitment fields (reference: Records, fields and the platform's CRM rules): what the CRM has
 * no column for lives in the record's `metadata`. One definition serves the dialogs, the record
 * page, the agents' tools and the landing-page mapping; the words are the catalog's (`fields`).
 */

export type FieldType = "text" | "number" | "email" | "select" | "boolean";

export interface MetaField {
  /** The key inside `metadata`. */
  key: string;
  type: FieldType;
  /** A select's stored values, in order. */
  options?: readonly string[];
  /** The catalog words the options (`fields.options.<key>.<value>`); else a value is its own label. */
  worded?: boolean;
}

export type Metadata = Record<string, unknown>;

export const ENTRY_TYPES = [
  "first_year",
  "transfer",
  "graduate",
  "international",
  "continuing_ed",
] as const;

export const RESIDENCIES = ["in_state", "out_of_state", "international"] as const;

/** Graduation years a picker offers: last year to six years ahead. */
export function graduationYears(now = new Date()): string[] {
  return Array.from({ length: 8 }, (_, i) => String(now.getFullYear() - 1 + i));
}

const SEASONS = ["Spring", "Summer", "Fall"] as const;

/**
 * The next eight terms, "Fall 2027" and so on: Spring in January, Summer from February to May,
 * Fall from June. The stored value is the term as written, shared with pages and the agents.
 */
export function entryTerms(now = new Date()): string[] {
  const month = now.getMonth();
  let season = month < 1 ? 0 : month < 5 ? 1 : 2;
  let year = now.getFullYear();
  return Array.from({ length: 8 }, () => {
    const term = `${SEASONS[season]} ${year}`;
    season = (season + 1) % SEASONS.length;
    if (season === 0) year += 1;
    return term;
  });
}

/** A prospect's recruitment fields (data-model.md Prospect), in the order the record shows them. */
export function prospectFields(now = new Date()): MetaField[] {
  return [
    { key: "graduation_year", type: "select", options: graduationYears(now) },
    { key: "entry_term", type: "select", options: entryTerms(now) },
    { key: "entry_type", type: "select", options: ENTRY_TYPES, worded: true },
    { key: "residency", type: "select", options: RESIDENCIES, worded: true },
    { key: "gpa", type: "number" },
    { key: "city", type: "text" },
    { key: "state", type: "text" },
    { key: "country", type: "text" },
    { key: "parent_name", type: "text" },
    { key: "parent_email", type: "email" },
    { key: "sms_consent", type: "boolean" },
  ];
}

/** A metadata value as a form shows it: "" when unset, "true" or "false" for a boolean. */
export function readMeta(metadata: Metadata | null | undefined, key: string): string {
  const value = metadata?.[key];
  if (value === undefined || value === null) return "";
  return String(value);
}

/** A form value as the field stores it; `undefined` for a cleared or unusable one. */
export function coerceMeta(field: MetaField, raw: string | boolean | number | null | undefined) {
  if (raw === "" || raw === undefined || raw === null) return undefined;
  if (field.type === "number") {
    const n = typeof raw === "number" ? raw : Number(String(raw).trim());
    return Number.isFinite(n) ? n : undefined;
  }
  if (field.type === "boolean")
    return raw === true || raw === 1 || ["true", "on", "yes"].includes(String(raw));
  return String(raw).trim() || undefined;
}

/** One field as a merge patch for `PATCH …/metadata/`: a cleared field is `null`, which removes it. */
export function metaPatch(
  field: MetaField,
  raw: string | boolean | number | null | undefined,
): Metadata {
  return { [field.key]: coerceMeta(field, raw) ?? null };
}

/** Email consent (research R11), shown beside SMS consent; staff save it with `emailConsentPatch`. */
export const EMAIL_CONSENT: MetaField = { key: "email_consent", type: "boolean" };

/** Email consent as staff record it: Yes or No with when and who, or cleared. */
export function emailConsentPatch(value: string, by: number | null, now = new Date()): Metadata {
  if (value === "") return { email_consent: null, email_consent_at: null, email_consent_by: null };
  return {
    email_consent: value === "true",
    email_consent_at: now.toISOString(),
    email_consent_by: by,
  };
}
