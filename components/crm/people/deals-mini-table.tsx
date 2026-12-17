"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/crm/empty-state";
import { LoadError } from "@/components/crm/load-error";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import { useGetPipelineQuery, useListDealsQuery } from "@/lib/crm/api";
import { formatCurrency, formatDate } from "@/lib/crm/format";
import type { Deal } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;

const th =
  "text-muted-foreground h-9 border-b border-gray-100 px-4 text-left text-xs font-medium whitespace-nowrap";
const td = "border-b border-gray-100 px-4 py-2 align-middle";

/** A stage's name, read from its funnel (one read per funnel, never a capped list of them). */
function StageName({ deal }: { deal: Deal }) {
  const t = useTranslations("prospects.applications");
  const { currentData, isError } = useGetPipelineQuery(deal.pipeline);
  const name = currentData?.stages.find((s) => s.id === deal.stage)?.name;
  return <>{name ?? (currentData || isError ? t("stageId", { id: String(deal.stage) }) : null)}</>;
}

/** An application's status: a grey chip, its dot green once enrolled. */
function StatusChip({ status }: { status: Deal["status"] }) {
  const t = useTranslations("prospects.applications.status");
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-gray-700">
      <span
        className={cn("size-1.5 rounded-full", status === "won" ? "bg-emerald-500" : "bg-gray-400")}
        aria-hidden
      />
      {t(status)}
    </span>
  );
}

/**
 * A prospect's or a school's applications, paged by the platform (pro-30), with New application
 * prefilled with the record.
 */
export function DealsMiniTable({
  person,
  organization,
  emptyDescription,
}: {
  person?: string;
  organization?: string;
  emptyDescription: string;
}) {
  const t = useTranslations("prospects.applications");
  const router = useRouter();
  const { href } = useSession();
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useListDealsQuery({
    person,
    organization,
    page,
    page_size: PAGE_SIZE,
  });
  const newHref = href(
    `/applications?new=1&${person ? `person=${person}` : `organization=${organization}`}`,
  );
  const newButton = (size: "sm" | "default") => (
    <Button
      size={size}
      variant={size === "sm" ? "outline" : "default"}
      className={size === "sm" ? undefined : "ibl-button-primary"}
      render={<Link href={newHref} />}
    >
      <Plus data-icon="inline-start" aria-hidden /> {t("new")}
    </Button>
  );

  if (isLoading) return <LoadingScreen className="h-40 min-h-0 bg-transparent" />;
  if (error) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data?.count)
    return (
      <EmptyState
        icon={<FileText aria-hidden />}
        title={t("emptyTitle")}
        description={emptyDescription}
        action={newButton("default")}
      />
    );

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-2">
        <span className="text-muted-foreground text-xs font-medium">
          {t("count", { count: data.count })}
        </span>
        {newButton("sm")}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[42rem] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              {(["application", "status", "value", "stage", "deadline"] as const).map((column) => (
                <th key={column} scope="col" className={th}>
                  {t(`columns.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.results.map((deal) => {
              const record = href(`/applications/${deal.id}`);
              return (
                <tr
                  key={deal.id}
                  onClick={() => router.push(record)}
                  className="cursor-pointer transition-colors hover:bg-gray-50"
                >
                  <td className={td}>
                    <Link
                      href={record}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium text-gray-900 underline-offset-4 hover:underline"
                    >
                      {deal.title}
                    </Link>
                  </td>
                  <td className={td}>
                    <StatusChip status={deal.status} />
                  </td>
                  <td className={cn(td, "text-gray-700 tabular-nums")}>
                    {deal.lead_value ? formatCurrency(deal.lead_value, deal.currency) : "—"}
                  </td>
                  <td className={cn(td, "text-gray-700")}>
                    <StageName deal={deal} />
                  </td>
                  <td className={cn(td, "text-muted-foreground")}>
                    {formatDate(deal.expected_close_date)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {data.count > PAGE_SIZE ? (
        <PaginationBar
          data={data}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          className="border-t border-gray-100 px-4 py-2"
        />
      ) : null}
    </div>
  );
}
