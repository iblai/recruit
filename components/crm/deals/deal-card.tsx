"use client";

import type { Ref } from "react";
import { useDraggable, type DraggableSyntheticListeners } from "@dnd-kit/core";
import { CalendarDays, Clock, MoveRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { OwnerName } from "@/components/crm/owner-select";
import { TagChip } from "@/components/crm/tag-chip";
import { useSession } from "@/hooks/use-session";
import { programLine } from "@/lib/crm/deals";
import { dealValue, formatCurrency, formatDate, isOverdue, sortTags } from "@/lib/crm/format";
import { outcomeOf } from "@/lib/crm/pipelines";
import type { Deal, PipelineStage } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

/** A stage's dot: grey in progress, green Enrolled, rose Withdrawn (app-03). */
export const OUTCOME_DOT = {
  open: "bg-gray-400",
  won: "bg-emerald-500",
  lost: "bg-rose-500",
} as const;

const BADGE =
  "inline-flex cursor-default items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium [&_svg]:size-3";

export interface DealCardProps {
  deal: Deal;
  /** The funnel's stale days, which the Stale tip names. */
  rottenDays?: number;
  /** The stages "Move to…" offers. */
  stages?: PipelineStage[];
  onMove?: (stage: PipelineStage) => void;
}

/** An application on the board (app-04): a click or Enter opens it; "Move to…" moves it. */
export function DealCard({
  deal,
  rottenDays = 0,
  stages = [],
  onMove,
  dragging,
  overlay,
  nodeRef,
  handle,
}: DealCardProps & {
  dragging?: boolean;
  /** The copy that follows the pointer while dragging. */
  overlay?: boolean;
  nodeRef?: Ref<HTMLDivElement>;
  handle?: DraggableSyntheticListeners;
}) {
  const t = useTranslations("applications.card");
  const router = useRouter();
  const { href } = useSession();
  const overdue = isOverdue(deal.expected_close_date, deal.status);
  const others = stages.filter((s) => s.id !== deal.stage);
  const menu = others.length > 0 && !!onMove && !overlay;
  const program = programLine(deal.metadata);
  const tuition = dealValue(deal);
  const date = formatDate(deal.expected_close_date);

  return (
    <div
      ref={nodeRef}
      className={cn("relative touch-manipulation", dragging && "opacity-40", overlay && "rotate-2")}
    >
      <button
        type="button"
        onClick={() => router.push(href(`/applications/${deal.id}`))}
        {...handle}
        className={cn(
          "block w-full rounded-lg border border-[var(--border-color,#e5e7eb)] bg-white p-2.5 text-left outline-none hover:border-gray-300 focus-visible:ring-2 focus-visible:ring-gray-400",
          overlay && "cursor-grabbing shadow-lg",
        )}
      >
        <span
          className={cn(
            "line-clamp-2 text-sm leading-snug font-medium text-gray-900",
            menu && "pr-6",
          )}
        >
          {deal.title}
        </span>
        {program ? (
          <span className="text-muted-foreground mt-0.5 block truncate text-[11px]">{program}</span>
        ) : null}
        <span className="mt-2 block truncate text-xs text-gray-700">{deal.person_name}</span>
        {deal.organization_name ? (
          <span className="text-muted-foreground block truncate text-[11px]">
            {deal.organization_name}
          </span>
        ) : null}
        <span className="mt-2 flex items-center justify-between gap-2 text-xs">
          {tuition > 0 ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <span className="cursor-default font-semibold text-gray-900 tabular-nums" />
                }
              >
                {formatCurrency(deal.lead_value, deal.currency)}
              </TooltipTrigger>
              <TooltipContent>{t("tuition")}</TooltipContent>
            </Tooltip>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground min-w-0 truncate">
            <OwnerName owner={deal.owner} />
          </span>
        </span>
        {deal.expected_close_date || deal.is_stale ? (
          <span className="mt-2 flex flex-wrap items-center gap-1.5">
            {deal.expected_close_date ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <span
                      className={cn(
                        BADGE,
                        overdue ? "bg-rose-50 text-rose-700" : "bg-gray-100 text-gray-600",
                      )}
                    />
                  }
                >
                  <CalendarDays aria-hidden />
                  {overdue
                    ? t("overdue", { date: formatDate(deal.expected_close_date, "MMM d") })
                    : formatDate(deal.expected_close_date, "MMM d")}
                </TooltipTrigger>
                <TooltipContent>
                  {overdue ? t("deadlinePassed", { date }) : t("deadline", { date })}
                </TooltipContent>
              </Tooltip>
            ) : null}
            {deal.is_stale ? (
              <Tooltip>
                <TooltipTrigger
                  render={<span className={cn(BADGE, "bg-gray-100 text-gray-600")} />}
                >
                  <Clock aria-hidden /> {t("stale")}
                </TooltipTrigger>
                <TooltipContent>{t("staleHint", { days: rottenDays })}</TooltipContent>
              </Tooltip>
            ) : null}
          </span>
        ) : null}
        {deal.tags?.length ? (
          <span className="mt-2 flex flex-wrap gap-1">
            {sortTags(deal.tags)
              .slice(0, 2)
              .map((tag) => (
                <TagChip key={tag.id} tag={tag} className="text-[11px]" />
              ))}
          </span>
        ) : null}
      </button>

      {menu ? (
        <div className="absolute top-1.5 right-1.5">
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger
                render={
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={t("move", { title: deal.title })}
                        className="text-gray-500"
                      />
                    }
                  />
                }
              >
                <MoveRight aria-hidden />
              </TooltipTrigger>
              <TooltipContent>{t("moveHint")}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{t("moveTo")}</DropdownMenuLabel>
                {others.map((stage) => (
                  <DropdownMenuItem key={stage.id} onClick={() => onMove?.(stage)}>
                    <span
                      className={cn("size-1.5 rounded-full", OUTCOME_DOT[outcomeOf(stage)])}
                      aria-hidden
                    />
                    {stage.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
    </div>
  );
}

/** A card the board's columns can drag; the deal rides along for the drop. */
export function DraggableDealCard(props: DealCardProps) {
  const { listeners, setNodeRef, isDragging } = useDraggable({
    id: `deal-${props.deal.id}`,
    data: { deal: props.deal },
  });
  // The original stays put while the overlay follows the pointer.
  return <DealCard {...props} nodeRef={setNodeRef} dragging={isDragging} handle={listeners} />;
}
