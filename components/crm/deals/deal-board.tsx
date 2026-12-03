"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { InfoTip } from "@/components/crm/info-tip";
import { DealCard, DraggableDealCard, OUTCOME_DOT } from "@/components/crm/deals/deal-card";
import { useStageMoves, type RunMove } from "@/components/crm/deals/stage-moves";
import { LoadingScreen } from "@/components/loading-screen";
import { useListDealsQuery } from "@/lib/crm/api";
import { stagePageParams, type ApplicationFilters } from "@/lib/crm/deals";
import { apiErrorMessage, toastApiError } from "@/lib/crm/errors";
import { formatCompactCurrency } from "@/lib/crm/format";
import { outcomeOf } from "@/lib/crm/pipelines";
import type { Deal, DealBoard as Board, DealBoardStage, PipelineStage } from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import { cn } from "@/lib/utils";

/** A card shown in another stage while the platform takes the move. */
type Pending = Record<number, { deal: Deal; stage: number }>;

/**
 * A funnel's board from the platform's `/deals/board/` (FR-051): a column per stage with the
 * platform's count and totals, its newest cards, and Show more for the rest. A drag or "Move to…"
 * shows the move at once and takes it back, saying why, when the platform refuses it; Withdrawn,
 * Enrolled and a reopen ask first (FR-052).
 */
export function DealBoard({ board, filters }: { board: Board; filters: ApplicationFilters }) {
  const t = useTranslations("applications");
  const stages = useMemo(() => board.stages.map((s) => s.stage), [board]);
  const [pending, setPending] = useState<Pending>({});
  const [active, setActive] = useState<Deal | null>(null);

  // A move the platform took is shown by its board from then on.
  useEffect(() => {
    setPending((prev) => {
      const ids = Object.keys(prev).map(Number);
      if (!ids.length) return prev;
      const next = { ...prev };
      for (const id of ids) {
        const shown = board.stages.flatMap((s) => s.deals).find((d) => d.id === id);
        if (!shown || shown.stage === prev[id].stage) delete next[id];
      }
      return next;
    });
  }, [board]);

  const run: RunMove = async (deal, stage, request) => {
    if (stage) setPending((p) => ({ ...p, [deal.id]: { deal, stage: stage.id } }));
    try {
      await request();
      return true;
    } catch (err) {
      setPending((p) => {
        const next = { ...p };
        delete next[deal.id];
        return next;
      });
      toastApiError(err, t("moves.moveFailed"));
      return false;
    }
  };
  const moves = useStageMoves(run);

  // A swipe on a card scrolls; a held finger drags.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );
  const silent = () => undefined;
  const accessibility = {
    screenReaderInstructions: { draggable: t("board.dragInstructions") },
    announcements: {
      onDragStart: silent,
      onDragOver: silent,
      onDragEnd: silent,
      onDragCancel: silent,
    },
  };

  const dealOf = (e: DragStartEvent | DragEndEvent) =>
    (e.active.data.current as { deal?: Deal } | undefined)?.deal;
  const onDragEnd = (e: DragEndEvent) => {
    setActive(null);
    const deal = dealOf(e);
    const stage = stages.find((s) => s.id === e.over?.data.current?.stageId);
    if (deal && stage) moves.move(deal, stage);
  };

  if (!stages.length)
    return (
      <p className="text-muted-foreground flex flex-1 items-center justify-center p-6 text-sm">
        {t("board.noStages")}
      </p>
    );

  const inStage = (stage: number) => (d: Deal) => (pending[d.id]?.stage ?? stage) === stage;
  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        accessibility={accessibility}
        onDragStart={(e) => setActive(dealOf(e) ?? null)}
        onDragCancel={() => setActive(null)}
        onDragEnd={onDragEnd}
      >
        <div className="flex min-h-0 flex-1 items-stretch gap-3 overflow-x-auto overflow-y-hidden p-4 md:p-6">
          {board.stages.map((column) => {
            const own = column.deals.filter(inStage(column.stage.id));
            const movedIn = Object.values(pending)
              .filter((p) => p.stage === column.stage.id && !own.some((d) => d.id === p.deal.id))
              .map((p) => p.deal);
            return (
              <Column
                key={column.stage.id}
                column={column}
                cards={[...movedIn, ...own]}
                stages={stages}
                rottenDays={board.pipeline.rotten_days}
                pipeline={board.pipeline.id}
                filters={filters}
                // A card a later page holds shows once, and not while it moves elsewhere.
                hidden={(d) =>
                  column.deals.some((c) => c.id === d.id) || !inStage(column.stage.id)(d)
                }
                onMove={moves.move}
              />
            );
          })}
        </div>
        <DragOverlay dropAnimation={null}>
          {active ? (
            <DealCard deal={active} rottenDays={board.pipeline.rotten_days} overlay />
          ) : null}
        </DragOverlay>
      </DndContext>
      {moves.dialogs}
    </>
  );
}

function Column({
  column,
  cards,
  stages,
  rottenDays,
  pipeline,
  filters,
  hidden,
  onMove,
}: {
  column: DealBoardStage;
  cards: Deal[];
  stages: PipelineStage[];
  rottenDays?: number;
  pipeline: number;
  filters: ApplicationFilters;
  hidden: (deal: Deal) => boolean;
  onMove: (deal: Deal, stage: PipelineStage) => void;
}) {
  const t = useTranslations("applications.board");
  const { stage } = column;
  const outcome = outcomeOf(stage);
  const { setNodeRef, isOver } = useDroppable({
    id: `stage-${stage.id}`,
    data: { stageId: stage.id },
  });
  // Pages past the board's own, loaded by Show more (app-42).
  const [pages, setPages] = useState(0);
  const currency = column.deals[0]?.currency || config.defaultCurrency();
  const card = (deal: Deal) => {
    // A card moves from the stage it is shown in, the platform's answer or not.
    const shown = deal.stage === stage.id ? deal : { ...deal, stage: stage.id };
    return (
      <DraggableDealCard
        key={deal.id}
        deal={shown}
        rottenDays={rottenDays}
        stages={stages}
        onMove={(to) => onMove(shown, to)}
      />
    );
  };
  const more = (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setPages((n) => n + 1)}
      aria-label={t("showMoreLabel", { stage: stage.name })}
      className="text-muted-foreground"
    >
      {t("showMore")}
    </Button>
  );

  return (
    <section
      ref={setNodeRef}
      aria-label={t("stageLabel", { stage: stage.name })}
      data-outcome={outcome}
      className={cn(
        "flex h-full w-72 shrink-0 flex-col overflow-hidden rounded-xl border bg-white/60 transition-colors",
        outcome === "won" && "border-emerald-200",
        outcome === "lost" && "border-rose-200",
        outcome === "open" && "border-[var(--border-color,#e5e7eb)]",
        isOver && "border-gray-400 bg-gray-50",
      )}
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-gray-100 px-3 py-2">
        <span className={cn("size-2 shrink-0 rounded-full", OUTCOME_DOT[outcome])} aria-hidden />
        <h2 className="min-w-0 flex-1 truncate text-xs font-semibold tracking-wide text-gray-700 uppercase">
          {stage.name}
        </h2>
        {outcome === "open" && typeof stage.probability === "number" ? (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-gray-100 px-1.5 py-px text-[11px] font-medium text-gray-600">
            {stage.probability}%
            <InfoTip label={t("probabilityLabel", { probability: stage.probability })}>
              {t("probabilityHint")}
            </InfoTip>
          </span>
        ) : null}
        <Tooltip>
          <TooltipTrigger className="shrink-0 cursor-default rounded-full bg-gray-100 px-1.5 py-px text-[11px] font-medium text-gray-600 tabular-nums">
            {column.count}
          </TooltipTrigger>
          <TooltipContent>{t("count", { count: column.count })}</TooltipContent>
        </Tooltip>
      </header>
      <Tooltip>
        <TooltipTrigger
          render={
            <p
              className={cn(
                "shrink-0 cursor-default px-3 py-1.5 text-left text-[11px] font-medium tabular-nums",
                outcome === "won"
                  ? "text-emerald-700"
                  : outcome === "lost"
                    ? "text-rose-700"
                    : "text-gray-600",
              )}
            />
          }
        >
          {formatCompactCurrency(Number(column.total_value), currency)}
        </TooltipTrigger>
        <TooltipContent side="bottom">{t("totalHint")}</TooltipContent>
      </Tooltip>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-3">
        {cards.map(card)}
        {!cards.length && !pages ? (
          <p className="text-muted-foreground rounded-lg border border-dashed border-gray-200 px-3 py-6 text-center text-[11px]">
            {t("dropHint", { stage: stage.name })}
          </p>
        ) : null}
        {Array.from({ length: pages }, (_, i) => (
          <MoreCards
            key={i}
            params={stagePageParams(pipeline, stage.id, filters, i + 2)}
            hidden={hidden}
            card={card}
            more={i === pages - 1 ? more : null}
          />
        ))}
        {!pages && column.has_more ? more : null}
      </div>
    </section>
  );
}

/** One more page of a stage's cards; the last page offers Show more while the platform has more. */
function MoreCards({
  params,
  hidden,
  card,
  more,
}: {
  params: ReturnType<typeof stagePageParams>;
  hidden: (deal: Deal) => boolean;
  card: (deal: Deal) => ReactNode;
  more: ReactNode;
}) {
  const t = useTranslations("applications.board");
  const tc = useTranslations("common");
  const { data, error, isLoading, refetch } = useListDealsQuery(params);
  if (isLoading)
    return <LoadingScreen label={t("loadingMore")} className="h-16 min-h-0 bg-transparent" />;
  if (error && !data)
    return (
      <div className="text-muted-foreground grid gap-1 px-1 text-center text-[11px]">
        <p>{apiErrorMessage(error)}</p>
        <Button variant="ghost" size="sm" onClick={() => void refetch()}>
          {tc("tryAgain")}
        </Button>
      </div>
    );
  return (
    <>
      {data?.results.filter((d) => !hidden(d)).map(card)}
      {data?.next_page ? more : null}
    </>
  );
}
