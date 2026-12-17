/**
 * Funnel's numbers (FR-085): the platform's overview and four short reads, each counted, summed
 * and ordered by the platform; nothing here counts or sorts a list.
 */
import { startOfMonth } from "date-fns";
import { timelineParams } from "@/lib/crm/activities";
import type {
  ActivityListParams,
  CrmOverview,
  DealListParams,
  PersonListParams,
} from "@/lib/crm/types";

/** The reads beside the overview; `now` fixes the month. */
export function dashboardReads(now: Date) {
  const inquiries: PersonListParams = {
    active: true,
    created_at__gte: startOfMonth(now).toISOString(),
    // Only the count is read.
    page_size: 1,
  };
  const prospects: PersonListParams = { active: true, ordering: "-created_at", page_size: 5 };
  const applications: DealListParams = { ordering: "-created_at", page_size: 5 };
  const upNext: ActivityListParams = { ...timelineParams("open"), page_size: 6 };
  return { inquiries, prospects, applications, upNext };
}

/** The tiles' figures; a section the caller may not list stays `undefined`, never 0. */
export function tiles(overview: CrmOverview, fallbackCurrency: string) {
  const deals = overview.deals;
  const amount = (value?: string) => (value === undefined ? undefined : Number(value));
  return {
    currency: deals?.currency || fallbackCurrency,
    open: deals?.open_count,
    value: amount(deals?.pipeline_value),
    weighted: amount(deals?.weighted_value),
    enrolled: deals?.won_this_month_count,
    enrolledValue: amount(deals?.won_this_month_value),
    prospects: overview.persons?.count,
    dueToday: overview.activities?.due_today,
    overdue: overview.activities?.overdue,
  };
}

/** The default funnel's open stages, in its order. */
export function stageBars(overview: CrmOverview) {
  return (overview.deals?.by_stage ?? [])
    .filter(({ stage }) => !stage.is_won && !stage.is_lost)
    .map(({ stage, count, total_value }) => ({
      name: stage.name,
      count,
      value: Number(total_value),
    }));
}

const MONTH = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });

/** The platform's six months (`YYYY-MM`), labelled in English. */
export function monthBars(overview: CrmOverview) {
  return (overview.deals?.won_lost_by_month ?? []).map((m) => {
    const [year, month] = m.month.split("-").map(Number);
    return {
      key: m.month,
      label: MONTH.format(Date.UTC(year, month - 1, 1)),
      won: m.won_count,
      lost: m.lost_count,
      wonValue: Number(m.won_value),
      lostValue: Number(m.lost_value),
    };
  });
}

/** No prospects and no applications: the getting-started card instead of the numbers. */
export const isEmptyPlatform = (overview: CrmOverview, applications: number) =>
  overview.persons?.count === 0 && applications === 0;
