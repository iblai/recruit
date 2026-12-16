/**
 * Dates, numbers and amounts in English whatever the browser's language (FR-242): `Intl` is
 * always told `"en"`, and date-fns formats with its own English.
 */
import {
  format,
  formatDistanceToNowStrict,
  isPast,
  isToday,
  isTomorrow,
  parseISO,
  startOfDay,
} from "date-fns";
import type { Deal, PipelineStage, TagChip } from "@/lib/crm/types";

/** A count the English way: 1,234. */
export function formatNumber(value: number) {
  return new Intl.NumberFormat("en").format(value);
}

export function formatCurrency(value: string | number | null | undefined, currency = "USD") {
  const n = typeof value === "string" ? parseFloat(value) : (value ?? 0);
  if (!Number.isFinite(n)) return "—";
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: n % 1 === 0 ? 0 : 2,
    }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

export function formatCompactCurrency(value: number, currency = "USD") {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: currency || "USD",
      notation: "compact",
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(0)}`;
  }
}

export function toDate(value?: string | null): Date | null {
  const d = value ? parseISO(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

export function formatDate(value?: string | null, pattern = "MMM d, yyyy") {
  const d = toDate(value);
  return d ? format(d, pattern) : "—";
}

export function formatDateTime(value?: string | null) {
  return formatDate(value, "MMM d, yyyy · h:mm a");
}

export function formatRelative(value?: string | null) {
  const d = toDate(value);
  return d ? formatDistanceToNowStrict(d, { addSuffix: true }) : "—";
}

export type ScheduleState = "unscheduled" | "today" | "tomorrow" | "overdue" | "date";

/** Where scheduled work stands; the caller words it from the catalog. */
export function scheduleState(value?: string | null, done = false): ScheduleState {
  const d = toDate(value);
  if (!d) return "unscheduled";
  if (isToday(d)) return "today";
  if (isTomorrow(d)) return "tomorrow";
  return !done && isPast(d) ? "overdue" : "date";
}

export function initials(name?: string | null) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_PALETTE = [
  "#0058cc",
  "#00b0ef",
  "#7c3aed",
  "#db2777",
  "#ea580c",
  "#059669",
  "#0891b2",
  "#4f46e5",
];

/** Stable brand-palette color for an entity, from its id or name. */
export function avatarColor(seed?: string | number | null) {
  const s = String(seed ?? "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
}

/** Soft chip styling for a tag: tinted background + strong text. */
export function tagStyle(tag: Pick<TagChip, "color">) {
  const color = tag.color && /^#[0-9a-f]{6}$/i.test(tag.color) ? tag.color : "#888888";
  return { backgroundColor: `${color}1f`, color, borderColor: `${color}55` };
}

export function dealValue(deal: Pick<Deal, "lead_value">) {
  const n = parseFloat(deal.lead_value ?? "0");
  return Number.isFinite(n) ? n : 0;
}

export function sortStages<T extends Pick<PipelineStage, "sort_order" | "id">>(stages: T[]) {
  return [...stages].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id);
}

/** A record's tags by name: the platform returns them in no set order. */
export function sortTags<T extends Pick<TagChip, "id" | "name">>(tags: T[]) {
  return [...tags].sort(
    (a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || a.id - b.id,
  );
}

export function truncate(s: string | undefined | null, max = 60) {
  if (!s) return "";
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** An open deal whose decision date is a day before today: the deadline day itself isn't overdue. */
export function isOverdue(
  expectedCloseDate?: string | null,
  status?: string,
  now: Date = new Date(),
) {
  if (status && status !== "open") return false;
  const d = toDate(expectedCloseDate);
  return !!d && d.getTime() < startOfDay(now).getTime();
}
