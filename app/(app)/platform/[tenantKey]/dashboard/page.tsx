"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  ChartColumn,
  CircleAlert,
  ClipboardList,
  Gauge,
  GraduationCap,
  Inbox,
  UserPlus,
  Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DealsByStageChart } from "@/components/crm/dashboard/deals-by-stage-chart";
import { OnboardingCard } from "@/components/crm/dashboard/onboarding-card";
import { RecentApplications, RecentProspects } from "@/components/crm/dashboard/recent-lists";
import { UpNextList } from "@/components/crm/dashboard/up-next-list";
import { WonLostChart } from "@/components/crm/dashboard/won-lost-chart";
import { EmptyState } from "@/components/crm/empty-state";
import { InfoTip } from "@/components/crm/info-tip";
import { LoadError } from "@/components/crm/load-error";
import { PageHeader } from "@/components/crm/page-header";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import {
  useGetOverviewQuery,
  useListActivitiesQuery,
  useListDealsQuery,
  useListPersonsQuery,
} from "@/lib/crm/api";
import { dashboardReads, isEmptyPlatform, monthBars, stageBars, tiles } from "@/lib/crm/dashboard";
import { apiErrorMessage } from "@/lib/crm/errors";
import { formatCompactCurrency, formatCurrency, formatNumber } from "@/lib/crm/format";
import config from "@/lib/iblai/config";
import { cn } from "@/lib/utils";

/** Funnel (US7): the platform's own numbers for this cycle, full-bleed on the analytics ground. */
export default function FunnelPage() {
  const t = useTranslations("dashboard");
  const tn = useTranslations("nav");
  const tf = useTranslations("fields");
  const tc = useTranslations("common");
  const { href } = useSession();
  // One month for the visit.
  const [reads] = useState(() => dashboardReads(new Date()));
  const overview = useGetOverviewQuery();
  const inquiries = useListPersonsQuery(reads.inquiries);
  const prospects = useListPersonsQuery(reads.prospects);
  const applications = useListDealsQuery(reads.applications);
  const upNext = useListActivitiesQuery(reads.upNext);

  // Nothing paints until every read has answered (fun-04).
  const loading = [overview, inquiries, prospects, applications, upNext].some((q) => q.isLoading);
  const totalsError = overview.error ?? inquiries.error;
  const empty =
    !!overview.data &&
    !!applications.data &&
    isEmptyPlatform(overview.data, applications.data.count);

  const figures = overview.data && tiles(overview.data, config.defaultCurrency());
  const bars = overview.data ? stageBars(overview.data) : [];
  const months = overview.data ? monthBars(overview.data) : [];
  const money = (value: number | undefined, compact = false) =>
    value === undefined || !figures
      ? "—"
      : (compact ? formatCompactCurrency : formatCurrency)(value, figures.currency);
  const count = (value: number | undefined) => (value === undefined ? "—" : formatNumber(value));

  const actions = (
    <>
      <Action
        href={href("/prospects?new=1")}
        icon={<UserPlus aria-hidden />}
        label={t("newProspect")}
        hint={t("newProspectHint")}
      />
      <Action
        href={href("/activities?new=1")}
        icon={<CalendarPlus aria-hidden />}
        label={t("logActivity")}
        hint={t("logActivityHint")}
      />
      <Action
        href={href("/applications?new=1")}
        icon={<ClipboardList aria-hidden />}
        label={t("newApplication")}
        hint={t("newApplicationHint")}
        primary
      />
    </>
  );

  return (
    <>
      <PageHeader
        icon={<ChartColumn />}
        title={tn("funnel")}
        description={t("description")}
        actions={actions}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-auto bg-[#f5f7fb]">
        {loading ? (
          <LoadingScreen className="min-h-0 flex-1 bg-transparent" />
        ) : empty ? (
          <div className="p-4 md:p-6">
            <OnboardingCard />
          </div>
        ) : (
          <div className="space-y-4 p-4 md:p-6">
            {totalsError || !figures ? (
              <EmptyState
                icon={<CircleAlert aria-hidden />}
                title={t("totalsFailed")}
                description={apiErrorMessage(totalsError)}
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      void overview.refetch();
                      void inquiries.refetch();
                    }}
                  >
                    {tc("tryAgain")}
                  </Button>
                }
              />
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
                  <Tile
                    label={t("open")}
                    tip={t("openTip")}
                    icon={<ClipboardList />}
                    value={count(figures.open)}
                    hint={t("openHint")}
                  />
                  <Tile
                    label={t("inquiries")}
                    tip={t("inquiriesTip")}
                    icon={<Inbox />}
                    value={count(inquiries.data?.count)}
                    hint={
                      figures.prospects === undefined
                        ? undefined
                        : t("inquiriesHint", { count: figures.prospects })
                    }
                  />
                  <Tile
                    label={t("value")}
                    tip={t("valueTip")}
                    icon={<Wallet />}
                    value={money(figures.value, true)}
                    hint={
                      figures.value
                        ? t("valueHint", { value: money(figures.value) })
                        : t("valueNone")
                    }
                  />
                  <Tile
                    label={t("weighted")}
                    tip={t("weightedTip")}
                    icon={<Gauge />}
                    value={money(figures.weighted, true)}
                    hint={t("weightedHint")}
                  />
                  <Tile
                    label={t("enrolled")}
                    tip={t("enrolledTip")}
                    icon={<GraduationCap />}
                    value={count(figures.enrolled)}
                    hint={figures.enrolledValue ? money(figures.enrolledValue) : t("enrolledNone")}
                  />
                  <Tile
                    label={t("due")}
                    tip={t("dueTip")}
                    icon={<CalendarClock />}
                    value={count(figures.dueToday)}
                    hint={
                      figures.overdue ? (
                        <span className="font-medium text-[#b45309]">
                          {t("dueOverdue", { count: figures.overdue })}
                        </span>
                      ) : (
                        t("dueNone")
                      )
                    }
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <Panel
                    title={t("byStage.title")}
                    tip={t("byStage.tip")}
                    tipLabel={tf("about", { label: t("byStage.title") })}
                    description={overview.data?.deals?.pipeline?.name ?? t("byStage.noFunnel")}
                    link={{ href: href("/applications"), label: t("byStage.link") }}
                  >
                    <DealsByStageChart data={bars} currency={figures.currency} />
                  </Panel>
                  <Panel
                    title={t("wonLost.title")}
                    tip={t("wonLost.tip")}
                    tipLabel={tf("about", { label: t("wonLost.title") })}
                    description={t("wonLost.description")}
                  >
                    <WonLostChart data={months} currency={figures.currency} />
                  </Panel>
                </div>
              </>
            )}

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <Panel
                title={t("upNext.title")}
                tip={t("upNext.tip")}
                tipLabel={tf("about", { label: t("upNext.title") })}
                description={t("upNext.description")}
                link={{ href: href("/activities"), label: t("viewAll") }}
              >
                {upNext.error ? (
                  <LoadError error={upNext.error} onRetry={() => void upNext.refetch()} />
                ) : (
                  <UpNextList activities={upNext.data?.results ?? []} />
                )}
              </Panel>
              <div className="grid min-w-0 content-start gap-4">
                <Panel
                  title={t("prospects.title")}
                  link={{ href: href("/prospects"), label: t("viewAll") }}
                >
                  {prospects.error ? (
                    <LoadError error={prospects.error} onRetry={() => void prospects.refetch()} />
                  ) : (
                    <RecentProspects people={prospects.data?.results ?? []} />
                  )}
                </Panel>
                <Panel
                  title={t("applications.title")}
                  link={{ href: href("/applications"), label: t("viewAll") }}
                >
                  {applications.error ? (
                    <LoadError
                      error={applications.error}
                      onRetry={() => void applications.refetch()}
                    />
                  ) : (
                    <RecentApplications deals={applications.data?.results ?? []} />
                  )}
                </Panel>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/** A header link to a page that opens its New dialog; on a phone, the icon alone. */
function Action({
  href,
  icon,
  label,
  hint,
  primary = false,
}: {
  href: string;
  icon: ReactNode;
  label: string;
  hint: string;
  primary?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant={primary ? "default" : "outline"}
            size="sm"
            className={cn(primary && "ibl-button-primary")}
            aria-label={label}
            render={<Link href={href} />}
          />
        }
      >
        {icon}
        <span className="hidden sm:inline">{label}</span>
      </TooltipTrigger>
      <TooltipContent side="bottom">{hint}</TooltipContent>
    </Tooltip>
  );
}

/** One figure, neutral: its label and tip, the number, and a line under it. */
function Tile({
  label,
  tip,
  icon,
  value,
  hint,
}: {
  label: string;
  tip: string;
  icon: ReactNode;
  value: string;
  hint?: ReactNode;
}) {
  const tf = useTranslations("fields");
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4">
      <dl className="min-w-0">
        <dt className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
          <span>{label}</span>
          <InfoTip label={tf("about", { label })}>{tip}</InfoTip>
        </dt>
        <dd className="mt-1.5 truncate text-2xl font-semibold tracking-tight text-gray-900">
          {value}
        </dd>
        {hint ? <dd className="text-muted-foreground mt-1 text-xs">{hint}</dd> : null}
      </dl>
      <span className="shrink-0 text-gray-400 [&_svg]:size-4" aria-hidden>
        {icon}
      </span>
    </div>
  );
}

/** A white panel: its title with a tip, a line under it, an optional link, and its body. */
function Panel({
  title,
  tip,
  tipLabel,
  description,
  link,
  children,
}: {
  title: string;
  tip?: string;
  tipLabel?: string;
  description?: string;
  link?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 px-4 py-2.5">
        <div className="min-w-0">
          {/* The tip beside the heading, not in it: its name stays the title. */}
          <div className="flex items-center gap-1">
            <h2 className="truncate text-sm font-semibold text-gray-900">{title}</h2>
            {tip && tipLabel ? <InfoTip label={tipLabel}>{tip}</InfoTip> : null}
          </div>
          {description ? (
            <p className="text-muted-foreground truncate text-xs">{description}</p>
          ) : null}
        </div>
        {link ? (
          <Link
            href={link.href}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#0058cc] hover:underline"
          >
            {link.label} <ArrowRight className="size-3" aria-hidden />
          </Link>
        ) : null}
      </header>
      <div className="min-w-0 flex-1 p-4">{children}</div>
    </section>
  );
}
