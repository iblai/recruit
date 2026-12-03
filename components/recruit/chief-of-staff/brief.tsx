"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowUpRight, CalendarClock, ClipboardList, Globe, UserPlus, Users } from "lucide-react";
import { useAdminMode } from "@/components/crm/admin-mode";
import { UpNextList } from "@/components/crm/dashboard/up-next-list";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import { useGetOverviewQuery, useListActivitiesQuery, useListPersonsQuery } from "@/lib/crm/api";
import { dashboardReads, stageBars, tiles } from "@/lib/crm/dashboard";
import { apiErrorMessage } from "@/lib/crm/errors";
import { formatNumber } from "@/lib/crm/format";
import config from "@/lib/iblai/config";
import { useEveryLandingPage } from "@/lib/recruit/use-landing-pages";
import { cn } from "@/lib/utils";

const heading = "text-muted-foreground text-[11px] font-semibold tracking-wide uppercase";
const more = "text-[11px] font-medium text-[#0058cc] hover:underline";

/**
 * Today's brief beside the Chief of Staff (FR-151): the platform's own counts and short lists, each
 * part with its own error, never a zero in place of one (home-11).
 */
export function TodayBrief() {
  const t = useTranslations("brief");
  const { href } = useSession();
  const [reads] = useState(() => dashboardReads(new Date()));
  const overview = useGetOverviewQuery();
  // The platform lists pages to admins only.
  const { isAdmin } = useAdminMode();
  const pages = useEveryLandingPage({ skip: !isAdmin });
  const upNext = useListActivitiesQuery({ ...reads.upNext, page_size: 4 });
  const prospects = useListPersonsQuery({ ...reads.prospects, page_size: 4 });

  if ([overview, pages, upNext, prospects].some((q) => q.isLoading))
    return <LoadingScreen className="min-h-48 bg-transparent" />;

  const figures = overview.data && tiles(overview.data, config.defaultCurrency());
  const bars = overview.data ? stageBars(overview.data) : [];
  const max = Math.max(1, ...bars.map((b) => b.count));
  const failed = (error: unknown) => (
    <p role="alert" className="text-destructive mt-2 text-xs">
      {apiErrorMessage(error)}
    </p>
  );

  return (
    <div className="flex flex-col gap-5 p-4">
      <section aria-labelledby="brief-today">
        <h2 id="brief-today" className={heading}>
          {t("today")}
        </h2>
        {figures ? (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Tile
              label={t("open")}
              value={figures.open}
              icon={<ClipboardList />}
              href={href("/applications")}
            />
            <Tile
              label={t("dueToday")}
              value={figures.dueToday}
              hint={figures.overdue ? t("overdue", { count: figures.overdue }) : undefined}
              icon={<CalendarClock />}
              href={href("/activities")}
            />
            <Tile
              label={t("prospects")}
              value={figures.prospects}
              icon={<Users />}
              href={href("/prospects")}
            />
            {!isAdmin ? null : pages.pages ? (
              <Tile
                label={t("pages")}
                value={pages.pages.filter((p) => p.is_published).length}
                icon={<Globe />}
                href={href("/landing-pages")}
              />
            ) : (
              <div className="rounded-lg border border-[var(--border-color,#e5e7eb)] bg-white p-2.5">
                <span className="text-muted-foreground block text-[11px] font-medium">
                  {t("pages")}
                </span>
                {failed(pages.error)}
              </div>
            )}
          </div>
        ) : (
          failed(overview.error)
        )}
      </section>

      {bars.length ? (
        <section aria-labelledby="brief-funnel">
          <div className="flex items-center justify-between">
            <h2 id="brief-funnel" className={heading}>
              {overview.data?.deals?.pipeline?.name}
            </h2>
            <Link href={href("/dashboard")} className={more}>
              {t("fullDashboard")}
            </Link>
          </div>
          <ul className="mt-2 grid gap-1">
            {bars.map((s) => (
              <li
                key={s.name}
                className="grid grid-cols-[minmax(0,1fr)_2.25rem] items-center gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="block truncate text-gray-700">{s.name}</span>
                  <div
                    className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-gray-100"
                    aria-hidden
                  >
                    <div
                      className="h-full rounded-full bg-[#0058cc]"
                      style={{ width: `${(s.count / max) * 100}%` }}
                    />
                  </div>
                </div>
                <span className="text-right font-medium text-gray-900 tabular-nums">
                  {formatNumber(s.count)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="brief-next">
        <div className="flex items-center justify-between">
          <h2 id="brief-next" className={heading}>
            {t("upNext")}
          </h2>
          <Link href={href("/activities")} className={more}>
            {t("allActivities")}
          </Link>
        </div>
        {upNext.data ? (
          <div className="mt-2 text-sm">
            <UpNextList activities={upNext.data.results} />
          </div>
        ) : (
          failed(upNext.error)
        )}
      </section>

      <section aria-labelledby="brief-new">
        <div className="flex items-center justify-between">
          <h2 id="brief-new" className={heading}>
            {t("newProspects")}
          </h2>
          <Link
            href={href("/prospects?new=1")}
            className={cn(more, "inline-flex items-center gap-1")}
          >
            <UserPlus className="size-3" aria-hidden /> {t("add")}
          </Link>
        </div>
        {!prospects.data ? (
          failed(prospects.error)
        ) : prospects.data.results.length ? (
          <ul className="mt-2 divide-y divide-gray-100">
            {prospects.data.results.map((p) => (
              <li key={p.id}>
                <Link
                  href={href(`/prospects/${p.id}`)}
                  className="group -mx-1 flex items-center justify-between gap-2 rounded-md px-1 py-1.5 text-sm hover:bg-gray-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-gray-900">{p.name}</span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {p.job_title || p.primary_email || "—"}
                    </span>
                  </span>
                  <ArrowUpRight
                    className="size-3.5 shrink-0 text-gray-400 group-hover:text-[#0058cc]"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground mt-2 text-xs">{t("noProspects")}</p>
        )}
      </section>
    </div>
  );
}

function Tile({
  label,
  value,
  hint,
  icon,
  href,
}: {
  label: string;
  value: number | undefined;
  hint?: string;
  icon: ReactNode;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-color,#e5e7eb)] bg-white p-2.5 transition-colors hover:border-[#0058cc]/40"
    >
      <span className="min-w-0">
        <span className="text-muted-foreground block truncate text-[11px] font-medium">
          {label}
        </span>
        <span className="mt-0.5 block text-xl font-semibold tracking-tight text-gray-900 tabular-nums">
          {value === undefined ? "—" : formatNumber(value)}
        </span>
        {hint ? <span className="text-muted-foreground block text-[11px]">{hint}</span> : null}
      </span>
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[#eef6fc] text-[#0058cc] [&_svg]:size-3.5">
        {icon}
      </span>
    </Link>
  );
}
