"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { skipToken } from "@reduxjs/toolkit/query";
import { CalendarCheck2, ChevronDown, ChevronRight, CircleAlert, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ActivityDialog } from "@/components/crm/activities/activity-dialog";
import { ActivityRow } from "@/components/crm/activity-timeline";
import { EmptyState } from "@/components/crm/empty-state";
import { InfoTip } from "@/components/crm/info-tip";
import { LoadError } from "@/components/crm/load-error";
import { PageHeader } from "@/components/crm/page-header";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { SimpleSelect } from "@/components/crm/simple-select";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import {
  ACTIVITY_PAGE_SIZE,
  RANGES,
  SECTIONS,
  sectionParams,
  type Range,
  type Section,
  type Status,
} from "@/lib/crm/activities";
import { useListActivitiesQuery } from "@/lib/crm/api";
import { formatNumber } from "@/lib/crm/format";
import { ACTIVITY_TYPES, type Activity, type ActivityType, type Paginated } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

type Scope = "mine" | "everyone";

interface Filters {
  scope: Scope;
  status: Status;
  type: ActivityType | "";
  range: Range;
}

const FIRST_PAGES: Record<Section, number> = { overdue: 1, today: 1, upcoming: 1, done: 1 };

const TONES: Record<Section, string> = {
  overdue: "text-destructive",
  today: "text-[#0058cc]",
  upcoming: "text-muted-foreground",
  done: "text-muted-foreground",
};

// A pressed filter reads dark on grey, the others muted: no accent.
const PRESSED = "text-muted-foreground data-pressed:bg-gray-100 data-pressed:text-gray-900";

export default function ActivitiesPage() {
  return (
    <Suspense fallback={<LoadingScreen className="min-h-0 flex-1" />}>
      <Activities />
    </Suspense>
  );
}

/** One section's own query, asked only when the state and the range leave it something. */
function useSection(
  section: Section,
  filters: Filters,
  owner: number | undefined,
  now: Date,
  page: number,
  skip: boolean,
) {
  const params = SECTIONS[filters.status].includes(section)
    ? sectionParams(section, filters.range, now)
    : null;
  const asked = !!params && !skip;
  const query = useListActivitiesQuery(
    asked
      ? {
          ...params,
          owner,
          type: filters.type || undefined,
          page,
          page_size: ACTIVITY_PAGE_SIZE,
        }
      : skipToken,
  );
  return { ...query, section, asked };
}

/** Activities (US5): the counselor's or the team's work, by date, each section the platform's. */
function Activities() {
  const t = useTranslations("activities");
  const tn = useTranslations("nav");
  const tt = useTranslations("activities.types");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { userId, href } = useSession();
  const [now] = useState(() => new Date());
  const [filters, setFilters] = useState<Filters>({
    scope: "mine",
    status: "open",
    type: "",
    range: "all",
  });
  const [pages, setPages] = useState(FIRST_PAGES);
  const [showDone, setShowDone] = useState(false);
  const [dialog, setDialog] = useState<{ open: boolean; activity?: Activity }>({ open: false });

  // `?new=1` (⌘K, a link) opens New activity once.
  useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    setDialog({ open: true });
    router.replace(href("/activities"));
  }, [searchParams, router, href]);

  const filter = (next: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...next }));
    setPages(FIRST_PAGES);
  };
  const newActivity = () => setDialog({ open: true });
  const edit = (activity: Activity) => setDialog({ open: true, activity });

  // Without the session's user id, Mine would list everyone's: it says so instead.
  const meUnknown = filters.scope === "mine" && userId === null;
  const owner = filters.scope === "mine" ? (userId ?? undefined) : undefined;
  const sections = [
    useSection("overdue", filters, owner, now, pages.overdue, meUnknown),
    useSection("today", filters, owner, now, pages.today, meUnknown),
    useSection("upcoming", filters, owner, now, pages.upcoming, meUnknown),
    useSection("done", filters, owner, now, pages.done, meUnknown),
  ].filter((s) => s.asked);
  const loading = sections.some((s) => s.isLoading);
  const failed = sections.find((s) => s.error);
  const refreshing = !loading && sections.some((s) => s.isFetching);
  const total = sections.every((s) => s.data)
    ? sections.reduce((n, s) => n + (s.data?.count ?? 0), 0)
    : null;

  const newButton = (
    <Button size="sm" className="ibl-button-primary" onClick={newActivity}>
      <Plus data-icon="inline-start" aria-hidden /> {t("new")}
    </Button>
  );

  return (
    <>
      <PageHeader
        icon={<CalendarCheck2 />}
        title={tn("activities")}
        count={meUnknown ? null : total}
        description={t("description")}
        actions={
          <Tooltip>
            <TooltipTrigger render={newButton} />
            <TooltipContent side="bottom">{t("newHint")}</TooltipContent>
          </Tooltip>
        }
        toolbar={
          <>
            <ToggleGroup
              value={[filters.scope]}
              onValueChange={(v) => v[0] && filter({ scope: v[0] as Scope })}
              variant="outline"
              size="sm"
              spacing={0}
              aria-label={t("scopeLabel")}
            >
              {(["mine", "everyone"] as const).map((scope) => (
                <Tooltip key={scope}>
                  <TooltipTrigger render={<ToggleGroupItem value={scope} className={PRESSED} />}>
                    {t(scope)}
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t(`${scope}Hint`)}</TooltipContent>
                </Tooltip>
              ))}
            </ToggleGroup>
            <ToggleGroup
              value={[filters.status]}
              onValueChange={(v) => {
                if (!v[0]) return;
                filter({ status: v[0] as Status });
                // Asking for Done opens its section; its heading still folds it.
                setShowDone(v[0] === "done");
              }}
              variant="outline"
              size="sm"
              spacing={0}
              aria-label={t("statusLabel")}
            >
              {(["open", "done", "all"] as const).map((status) => (
                <Tooltip key={status}>
                  <TooltipTrigger render={<ToggleGroupItem value={status} className={PRESSED} />}>
                    {t(`status.${status}`)}
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t(`statusHint.${status}`)}</TooltipContent>
                </Tooltip>
              ))}
            </ToggleGroup>
            <SimpleSelect
              value={filters.type}
              onChange={(v) => filter({ type: v as ActivityType | "" })}
              options={ACTIVITY_TYPES.map((value) => ({ value, label: tt(value) }))}
              emptyLabel={t("allTypes")}
              size="sm"
              className="w-36"
              aria-label={t("typeLabel")}
            />
            <SimpleSelect
              value={filters.range}
              onChange={(v) => filter({ range: v as Range })}
              options={RANGES.map((value) => ({ value, label: t(`ranges.${value}`) }))}
              size="sm"
              className="w-36"
              aria-label={t("rangeLabel")}
            />
            {refreshing ? (
              <output className="text-muted-foreground text-xs">{t("refreshing")}</output>
            ) : null}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        {meUnknown ? (
          <div className="flex flex-1 flex-col p-4 md:p-6">
            <EmptyState
              icon={<CircleAlert aria-hidden />}
              title={t("mineUnknownTitle")}
              description={t("mineUnknown")}
            />
          </div>
        ) : loading ? (
          <LoadingScreen className="min-h-0 flex-1" />
        ) : failed ? (
          <div className="flex flex-1 flex-col p-4 md:p-6">
            <LoadError
              error={failed.error}
              onRetry={() => sections.forEach((s) => s.error && void s.refetch())}
            />
          </div>
        ) : total === 0 ? (
          <div className="flex flex-1 flex-col p-4 md:p-6">
            <EmptyState
              icon={<CalendarCheck2 aria-hidden />}
              title={t("emptyTitle")}
              description={filters.scope === "mine" ? t("emptyMine") : t("emptyEveryone")}
              action={newButton}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-6 p-4 md:p-6">
            {sections.map((s) =>
              s.data?.count ? (
                <section key={s.section}>
                  <h2
                    className={cn(
                      "mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase",
                      TONES[s.section],
                    )}
                  >
                    {s.section === "done" ? (
                      <button
                        type="button"
                        aria-expanded={showDone}
                        onClick={() => setShowDone((open) => !open)}
                        className="flex items-center gap-1.5 uppercase hover:text-gray-900"
                      >
                        {showDone ? (
                          <ChevronDown className="size-3.5" aria-hidden />
                        ) : (
                          <ChevronRight className="size-3.5" aria-hidden />
                        )}
                        {t("sections.done")}
                        <Count value={s.data.count} />
                      </button>
                    ) : (
                      <>
                        {t(`sections.${s.section}`)}
                        <Count value={s.data.count} />
                        <InfoTip label={t(`sectionAbout.${s.section}`)}>
                          {t(`sectionInfo.${s.section}`)}
                        </InfoTip>
                      </>
                    )}
                  </h2>
                  {s.section !== "done" || showDone ? (
                    <Rows
                      data={s.data}
                      page={pages[s.section]}
                      onPage={(page) => setPages((p) => ({ ...p, [s.section]: page }))}
                      onEdit={edit}
                    />
                  ) : null}
                </section>
              ) : null,
            )}
          </div>
        )}
      </div>

      <ActivityDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        activity={dialog.activity}
      />
    </>
  );
}

function Count({ value }: { value: number }) {
  return (
    <span className="rounded-full bg-gray-100 px-1.5 py-px text-[11px] font-medium text-gray-600 normal-case">
      {formatNumber(value)}
    </span>
  );
}

function Rows({
  data,
  page,
  onPage,
  onEdit,
}: {
  data: Paginated<Activity>;
  page: number;
  onPage: (page: number) => void;
  onEdit: (activity: Activity) => void;
}) {
  return (
    <>
      <ul className="space-y-2">
        {data.results.map((activity) => (
          <ActivityRow key={activity.id} activity={activity} onEdit={onEdit} />
        ))}
      </ul>
      {data.count > ACTIVITY_PAGE_SIZE ? (
        <PaginationBar
          data={data}
          page={page}
          pageSize={ACTIVITY_PAGE_SIZE}
          onPageChange={onPage}
          className="mt-2"
        />
      ) : null}
    </>
  );
}
