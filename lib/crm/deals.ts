/**
 * Applications on the platform's board and table (FR-051, FR-052): the queries the page asks, and
 * what a move to a stage takes. Counts, totals, search and filters are the platform's.
 */
import { sortStages } from "@/lib/crm/format";
import type {
  Deal,
  DealBoard,
  DealBoardParams,
  DealListParams,
  DealStatus,
  PipelineStage,
} from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import { readMeta } from "@/lib/recruit/fields";

/** Cards a board column shows, and each Show more loads after them. */
export const BOARD_LIMIT = 50;
/** Rows a table page holds. */
export const TABLE_PAGE = 50;

/** The filters Board and Table share, each applied by the platform. */
export interface ApplicationFilters {
  search: string;
  owner: number | null;
  source: number | null;
  tag: number | null;
}

export const NO_FILTERS: ApplicationFilters = { search: "", owner: null, source: null, tag: null };

const filterParams = (f: ApplicationFilters) => ({
  search: f.search.trim() || undefined,
  owner: f.owner ?? undefined,
  source: f.source ?? undefined,
  tags: f.tag === null ? undefined : String(f.tag),
});

/** A funnel's board: each stage's newest cards, with the platform's counts and totals. */
export function boardParams(pipeline: number, f: ApplicationFilters): DealBoardParams {
  return { ...filterParams(f), pipeline, limit: BOARD_LIMIT };
}

/** A stage's cards past the board's, a page at a time in the board's order, newest first. */
export function stagePageParams(
  pipeline: number,
  stage: number,
  f: ApplicationFilters,
  page: number,
): DealListParams {
  return { ...filterParams(f), pipeline, stage, page, page_size: BOARD_LIMIT };
}

/** A page of the table; `""` is every status. */
export function tableParams(
  pipeline: number | undefined,
  status: DealStatus | "",
  f: ApplicationFilters,
  page: number,
): DealListParams {
  return { ...filterParams(f), pipeline, status: status || undefined, page, page_size: TABLE_PAGE };
}

/** The board's count: the platform's per stage, never the cards shown (app-11). */
export function boardCount(board: DealBoard): number {
  return board.stages.reduce((n, s) => n + s.count, 0);
}

/** What putting an application in a stage takes; the board and the record both switch on it. */
export type StageTransition = "none" | "move" | "lost" | "won" | "reopen";

/**
 * Withdrawn asks for the reason `lost/` requires, Enrolled or leaving a closed stage asks to
 * confirm, anything else just moves (FR-052).
 */
export function stageTransition(
  deal: Pick<Deal, "stage" | "status">,
  target: Pick<PipelineStage, "id" | "is_won" | "is_lost">,
): StageTransition {
  if (target.id === deal.stage) return "none";
  if (target.is_lost) return "lost";
  if (target.is_won) return "won";
  return deal.status === "open" ? "move" : "reopen";
}

/** The stages an application can start in or reopen into, in the funnel's order. */
export function openStages<
  T extends Pick<PipelineStage, "id" | "sort_order" | "is_won" | "is_lost">,
>(stages: T[] = []): T[] {
  return sortStages(stages).filter((s) => !s.is_won && !s.is_lost);
}

/** "Program · Term" from an application's metadata; "" when it names neither. */
export function programLine(metadata: Deal["metadata"]): string {
  return [readMeta(metadata, "program"), readMeta(metadata, "term")].filter(Boolean).join(" · ");
}

const CURRENCIES = [
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "CHF",
  "JPY",
  "INR",
  "BRL",
  "MXN",
  "SGD",
  "ZAR",
];

/** The currencies offered: the configured default first, and a record's own when it is another. */
export function currencies(current?: string | null): string[] {
  return [...new Set([config.defaultCurrency(), ...CURRENCIES, ...(current ? [current] : [])])];
}
