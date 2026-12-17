"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Gauge } from "lucide-react";
import {
  useGetLlmUsageMetricsQuery,
  useGetTranscriptsMessagesQuery,
} from "@iblai/iblai-js/data-layer";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { PageHeader } from "@/components/crm/page-header";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import {
  useGetOverviewQuery,
  useListActivitiesQuery,
  useListDealsQuery,
  useListPersonsQuery,
} from "@/lib/crm/api";
import { apiErrorMessage } from "@/lib/crm/errors";
import { SAMPLE_LATENCY_MS, sampleChats } from "@/lib/recruit/sample/chats";
import {
  STAGE_CHANGED,
  chatter,
  lastDays,
  lostFrom,
  medianSeconds,
  outsideOfficeHours,
  reached,
  windows,
} from "@/lib/recruit/scoreboard";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";

type Window = { start_date: string; end_date: string };

/**
 * The Scoreboard (FR-211, score-01 to score-09): the numbers the platform records about recruiting.
 * A figure it can't back reads "Not recorded", a read that fails says why, never an estimate.
 */
export default function ScoreboardPage() {
  const t = useTranslations("scoreboard");
  const tn = useTranslations("nav");
  const { tenantKey, href } = useSession();
  const sample = useSampleMode();
  const { settings } = useRecruitSettings();
  useBreadcrumbs([{ label: tn("scoreboard"), href: href("/scoreboard") }]);
  const agent = sample ? "" : (settings.studentAgentId ?? "");
  const scope = { platform_key: tenantKey, mentor_unique_id: agent };
  const [[now, ago]] = useState(() => windows(new Date()));
  const [quarter] = useState(() => lastDays(new Date(), 90));
  const [chats] = useState(() => sampleChats(new Date()));

  // ponytail: office hours are read off the latest hundred; a dated count when the platform offers one by hour.
  const talks = useGetTranscriptsMessagesQuery({ ...scope, page: 1, limit: 100 }, { skip: !agent });
  const overview = useGetOverviewQuery();
  const stages = overview.data?.deals?.by_stage ?? [];

  /** Each figure the platform counts in one window. */
  function useWindow(w: Window) {
    const latency = useGetLlmUsageMetricsQuery(
      { ...scope, date_filter: "custom", ...w, measures: ["latency"], aggregation: "p50" },
      { skip: !agent },
    );
    const booked = useListDealsQuery({
      metadata__has_key: "event",
      created_at__gte: `${w.start_date}T00:00:00`,
      created_at__lte: `${w.end_date}T23:59:59.999`,
      page_size: 1,
    });
    // ponytail: the latest hundred stage moves a window; a dated count when the platform offers one.
    const notes = useListActivitiesQuery({
      type: "note",
      search: STAGE_CHANGED,
      ...w,
      ordering: "-created_at",
      page_size: 100,
    });
    const moved = notes.data?.results ?? [];
    const failed = notes.error ?? overview.error;
    const counted = (n: number | null) => (notes.data && overview.data ? n : null);
    return {
      seconds: sample ? SAMPLE_LATENCY_MS / 1000 : medianSeconds(latency.data?.data),
      secondsError: latency.error,
      booked: booked.data?.count ?? null,
      bookedError: booked.error,
      applications: counted(reached(moved, stages, "applied")),
      deposits: counted(reached(moved, stages, "deposited")),
      melt: counted(lostFrom(moved, stages, "deposited")),
      movesError: failed,
      partial: notes.data && notes.data.count > moved.length ? moved.length : null,
    };
  }
  const cur = useWindow(now);
  const old = useWindow(ago);

  // Where students are talking: the shortlists and kept students of the last 90 days (score-08).
  const lists = useListActivitiesQuery({
    metadata__has_key: "shortlist",
    ...quarter,
    ordering: "-created_at",
    page_size: 100,
  });
  const keptPeople = useListPersonsQuery({
    metadata__has_key: "found",
    created_at__gte: `${quarter.start_date}T00:00:00`,
    page_size: 100,
  });
  const where =
    lists.data && keptPeople.data ? chatter(lists.data.results, keptPeople.data.results) : null;
  // ponytail: the latest hundred of each; a dated count when the platform offers one.
  const wherePartial =
    (lists.data?.count ?? 0) > (lists.data?.results.length ?? 0) ||
    (keptPeople.data?.count ?? 0) > (keptPeople.data?.results.length ?? 0);

  const latest = sample ? chats : (talks.data?.results ?? []);
  const total = sample ? chats.length : talks.data?.summary?.total_conversations;
  const outside =
    sample || talks.data
      ? outsideOfficeHours(
          latest.map((c) => c.created_at),
          settings.timeZone,
        )
      : null;
  const count = (n: number | null | undefined) => (typeof n === "number" ? String(n) : null);
  const lastYear = (n: number | string | null) => (n === null ? undefined : t("lastYear", { n }));
  const movesNote = (key: "applications" | "deposits" | "melt") =>
    [
      lastYear(old.partial === null ? old[key] : null),
      cur.partial === null ? t("movesNote") : t("partialMoves", { n: cur.partial }),
    ]
      .filter(Boolean)
      .join(" · ");

  const tiles: {
    id: string;
    label: string;
    value: string | null;
    note?: string;
    error?: unknown;
  }[] = [
    {
      id: "reply-time",
      label: t("replyTime"),
      value: cur.seconds === null ? null : t("seconds", { n: cur.seconds }),
      error: cur.secondsError,
      note: [
        t("period"),
        t("replyNote"),
        lastYear(old.seconds === null ? null : t("seconds", { n: old.seconds })),
      ]
        .filter(Boolean)
        .join(" · "),
    },
    { id: "conversations", label: t("conversations"), value: count(total), error: talks.error },
    {
      id: "after-hours",
      label: t("afterHours"),
      value: count(outside),
      error: talks.error,
      // Nothing to count from without Recruit's history: no note.
      note:
        outside !== null
          ? `${t("partial", { n: latest.length })} ${t("afterHoursNote")}`
          : sample || talks.data
            ? t("needsZone")
            : undefined,
    },
    {
      id: "applications",
      label: t("applications"),
      value: count(cur.applications),
      error: cur.movesError,
      note: movesNote("applications"),
    },
    {
      id: "booked",
      label: t("booked"),
      value: count(cur.booked),
      error: cur.bookedError,
      note: [t("period"), lastYear(old.booked)].filter(Boolean).join(" · "),
    },
    // The funnel has no aid stage, and its aid field records a request, not a finished form (score-06).
    { id: "aid", label: t("aid"), value: null },
    {
      id: "deposits",
      label: t("deposits"),
      value: count(cur.deposits),
      error: cur.movesError,
      note: movesNote("deposits"),
    },
    {
      id: "melt",
      label: t("melt"),
      value: count(cur.melt),
      error: cur.movesError,
      note: movesNote("melt"),
    },
  ];

  return (
    <>
      <PageHeader icon={<Gauge />} title={tn("scoreboard")} description={t("description")} />
      {/* Holds nothing focusable, so it takes focus itself for keyboard scrolling. */}
      <section
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- axe scrollable-region-focusable
        tabIndex={0}
        aria-label={tn("scoreboard")}
        className="focus-visible:ring-ring/50 flex-1 overflow-auto p-4 outline-none focus-visible:ring-2 md:p-6"
      >
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {tiles.map((tile) => (
            <div
              key={tile.id}
              className="rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4"
            >
              <dt className="text-xs font-medium text-gray-600">{tile.label}</dt>
              <dd className="mt-1 text-2xl font-semibold text-gray-900 tabular-nums">
                {tile.error ? (
                  <span role="alert" className="text-destructive text-sm font-normal">
                    {apiErrorMessage(tile.error)}
                  </span>
                ) : (
                  (tile.value ?? (
                    <span className="text-muted-foreground text-sm font-normal">
                      {t("notRecorded")}
                    </span>
                  ))
                )}
              </dd>
              {tile.note && !tile.error ? (
                <dd className="text-muted-foreground mt-1 text-xs">{tile.note}</dd>
              ) : null}
            </div>
          ))}
        </dl>
        <section
          aria-labelledby="where-title"
          className="mt-3 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4"
        >
          <h2 id="where-title" className="text-xs font-medium text-gray-600">
            {t("whereTitle")}
          </h2>
          <p className="text-muted-foreground mt-1 text-xs">
            {[t("whereNote"), wherePartial ? t("wherePartial") : null].filter(Boolean).join(" · ")}
          </p>
          {lists.error || keptPeople.error ? (
            <p role="alert" className="text-destructive mt-3 text-sm">
              {apiErrorMessage(lists.error ?? keptPeople.error)}
            </p>
          ) : !where ? null : where.channels.every((c) => !c.proposed) && !where.places.length ? (
            <p className="text-muted-foreground mt-3 text-sm">{t("whereNone")}</p>
          ) : (
            <div className="mt-3 grid gap-4 lg:grid-cols-2">
              <Rows head={t("whereChannel")} rows={where.channels} />
              <Rows head={t("wherePlace")} rows={where.places} />
            </div>
          )}
        </section>
      </section>
    </>
  );
}

function Rows({
  head,
  rows,
}: {
  head: string;
  rows: { label: string; proposed: number; kept: number }[];
}) {
  const t = useTranslations("scoreboard");
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-gray-600">
        <tr>
          <th scope="col" className="py-1.5 font-medium">
            {head}
          </th>
          <th scope="col" className="py-1.5 text-right font-medium">
            {t("whereProposed")}
          </th>
          <th scope="col" className="py-1.5 text-right font-medium">
            {t("whereKept")}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {rows.map((row) => (
          <tr key={row.label}>
            <td className="py-1.5 break-words">{row.label}</td>
            <td className="py-1.5 text-right tabular-nums">{row.proposed}</td>
            <td className="py-1.5 text-right tabular-nums">{row.kept}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
