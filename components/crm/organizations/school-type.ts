import type { Address } from "@/lib/crm/types";

/** The kinds of school or partner, as `metadata.school_type` stores them; the catalog words them. */
export const SCHOOL_TYPES = [
  "high_school",
  "community_college",
  "university",
  "community_organization",
  "agency",
  "employer",
  "other",
] as const;

export type SchoolType = (typeof SCHOOL_TYPES)[number];

/** A school's type in words: the catalog's for a known one, else the value as stored, else "". */
export function schoolTypeLabel(
  metadata: Record<string, unknown> | null | undefined,
  label: (type: SchoolType) => string,
): string {
  const value = metadata?.school_type;
  const stored = typeof value === "string" ? value.trim() : "";
  return (SCHOOL_TYPES as readonly string[]).includes(stored)
    ? label(stored as SchoolType)
    : stored;
}

/** The address lines a school keeps, in the order they show. */
export const ADDRESS_KEYS = ["street", "city", "state", "postal_code", "country"] as const;

export type AddressKey = (typeof ADDRESS_KEYS)[number];

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** "City, State", else the country: the one line a row shows. */
export function locationLabel(address?: Address | null): string {
  const parts = [text(address?.city), text(address?.state)].filter(Boolean);
  return parts.length ? parts.join(", ") : text(address?.country);
}

/** The address with one line set, trimmed; a cleared line is removed. */
export function withAddressLine(
  address: Address | null | undefined,
  key: AddressKey,
  value: string,
): Address {
  const next: Address = { ...address };
  if (value.trim()) next[key] = value.trim();
  else delete next[key];
  return next;
}
