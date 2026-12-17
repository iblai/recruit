"use client";

import { Fragment } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { OUTCOME_DOT } from "@/components/crm/deals/deal-card";
import { OwnerName } from "@/components/crm/owner-select";
import { Checkbox } from "@/components/ui/checkbox";
import { useSession } from "@/hooks/use-session";
import { useGetPipelineQuery } from "@/lib/crm/api";
import { dealValue, formatCurrency, formatDate, isOverdue } from "@/lib/crm/format";
import type { Deal, DealStatus } from "@/lib/crm/types";
import { readMeta } from "@/lib/recruit/fields";
import { readSisRecord } from "@/lib/recruit/sis";
import { cn } from "@/lib/utils";

const COLUMNS = [
  "application",
  "prospect",
  "school",
  "program",
  "term",
  "stage",
  "status",
  "counselor",
  "deadline",
  "tuition",
] as const;

const th =
  "text-muted-foreground h-9 border-b border-[var(--border-color,#e5e7eb)] px-4 text-left text-xs font-medium whitespace-nowrap";
const td = "border-b border-gray-100 px-4 py-2 align-middle";
/** The outer columns' outer padding: the page's gutter, as the toolbar and the pagination keep it. */
const first = "md:pl-6";
const last = "md:pr-6";
/** The selection column's cell: its checkbox alone, never the row's open. */
const pick = "w-10 pr-0";
const stay = {
  onClick: (e: { stopPropagation: () => void }) => e.stopPropagation(),
  onKeyDown: (e: { stopPropagation: () => void }) => e.stopPropagation(),
};
const none = <span className="text-muted-foreground">—</span>;

/** A stage's name, read from its funnel: one cached read per funnel, never a capped list. */
export function StageName({ pipeline, stage }: { pipeline: number; stage: number }) {
  const t = useTranslations("applications.table");
  const { currentData, isError } = useGetPipelineQuery(pipeline);
  const name = currentData?.stages.find((s) => s.id === stage)?.name;
  return <>{name ?? (currentData || isError ? t("stageId", { id: String(stage) }) : null)}</>;
}

/** An application's status: a grey chip, its dot green once enrolled and rose once withdrawn. */
export function StatusChip({ status }: { status: DealStatus }) {
  const t = useTranslations("applications.statuses");
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-gray-700">
      <span className={cn("size-1.5 rounded-full", OUTCOME_DOT[status])} aria-hidden />
      {t(status)}
    </span>
  );
}

/** A page of applications, a row each (app-12): a click or Enter opens one. */
export function DealsTable({
  deals,
  selected,
  onSelect,
  showSis = false,
}: {
  deals: Deal[];
  /** With `onSelect`, a first column selects rows and the page (sis-17). */
  selected?: ReadonlySet<number>;
  onSelect?: (deals: Deal[], on: boolean) => void;
  /** A SIS column after Status, from each row's own invitation record (sis-25). */
  showSis?: boolean;
}) {
  const t = useTranslations("applications.table");
  const ts = useTranslations("sis");
  const router = useRouter();
  const { href } = useSession();
  const selecting = selected && onSelect ? { selected, onSelect } : null;
  const all = !!selecting && deals.length > 0 && deals.every((d) => selected!.has(d.id));
  const some = !!selecting && deals.some((d) => selected!.has(d.id));

  return (
    <table className="w-full min-w-[72rem] border-separate border-spacing-0 text-sm">
      <thead className="sticky top-0 z-10 bg-white">
        <tr>
          {selecting ? (
            <th scope="col" className={cn(th, pick, first)}>
              <Checkbox
                aria-label={t("selectPage")}
                checked={all}
                indeterminate={some && !all}
                onCheckedChange={(on) => selecting.onSelect(deals, on)}
              />
            </th>
          ) : null}
          {COLUMNS.map((column, i) => (
            <Fragment key={column}>
              <th
                scope="col"
                className={cn(
                  th,
                  column === "tuition" && cn("text-right", last),
                  i === 0 && !selecting && first,
                )}
              >
                {t(`columns.${column}`)}
              </th>
              {column === "status" && showSis ? (
                <th scope="col" className={th}>
                  {ts("column")}
                </th>
              ) : null}
            </Fragment>
          ))}
        </tr>
      </thead>
      <tbody>
        {deals.map((deal) => {
          const open = () => router.push(href(`/applications/${deal.id}`));
          const overdue = isOverdue(deal.expected_close_date, deal.status);
          const program = readMeta(deal.metadata, "program");
          const record = showSis ? readSisRecord(deal.metadata) : null;
          const term = readMeta(deal.metadata, "term");
          return (
            <tr
              key={deal.id}
              tabIndex={0}
              onClick={open}
              onKeyDown={(e) => {
                if (e.key === "Enter") open();
              }}
              className="cursor-pointer transition-colors outline-none hover:bg-gray-50 focus-visible:bg-gray-100"
            >
              {selecting ? (
                <td className={cn(td, pick, first)} {...stay}>
                  <Checkbox
                    aria-label={t("selectRow", { title: deal.title })}
                    checked={selecting.selected.has(deal.id)}
                    onCheckedChange={(on) => selecting.onSelect([deal], on)}
                  />
                </td>
              ) : null}
              <td className={cn(td, "max-w-[16rem]", !selecting && first)}>
                <span className="block truncate font-medium text-gray-900">{deal.title}</span>
              </td>
              <td className={cn(td, "max-w-[12rem] text-gray-700")}>
                <span className="block truncate">{deal.person_name}</span>
              </td>
              <td className={cn(td, "max-w-[12rem] text-gray-700")}>
                {deal.organization_name ? (
                  <span className="block truncate">{deal.organization_name}</span>
                ) : (
                  none
                )}
              </td>
              <td className={cn(td, "max-w-[12rem] text-gray-700")}>
                {program ? <span className="block truncate">{program}</span> : none}
              </td>
              <td className={cn(td, "whitespace-nowrap text-gray-700")}>{term || none}</td>
              <td className={cn(td, "whitespace-nowrap text-gray-700")}>
                <StageName pipeline={deal.pipeline} stage={deal.stage} />
              </td>
              <td className={td}>
                <StatusChip status={deal.status} />
              </td>
              {showSis ? (
                <td className={cn(td, "text-muted-foreground whitespace-nowrap")}>
                  {record?.sent_at
                    ? ts("cell.invited", { date: formatDate(record.sent_at) })
                    : record
                      ? ts("cell.invitedNoDate")
                      : null}
                </td>
              ) : null}
              <td className={cn(td, "whitespace-nowrap text-gray-700")}>
                <OwnerName owner={deal.owner} />
              </td>
              <td
                className={cn(
                  td,
                  "whitespace-nowrap",
                  overdue ? "font-medium text-rose-700" : "text-gray-700",
                )}
              >
                {deal.expected_close_date ? formatDate(deal.expected_close_date) : none}
              </td>
              <td className={cn(td, last, "text-right font-medium text-gray-900 tabular-nums")}>
                {dealValue(deal) > 0 ? formatCurrency(deal.lead_value, deal.currency) : none}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
