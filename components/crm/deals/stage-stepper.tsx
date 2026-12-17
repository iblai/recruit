"use client";

import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { StatusChip } from "@/components/crm/deals/deals-table";
import { sortStages } from "@/lib/crm/format";
import { outcomeOf } from "@/lib/crm/pipelines";
import type { DealStatus, PipelineStage } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

/**
 * An application's way through its funnel (app-29): earlier stages ticked, the current one
 * filled, Enrolled and Withdrawn tinted, the probability on open stages. A click moves there,
 * asking first as the board does.
 */
export function StageStepper({
  stages,
  current,
  status,
  onSelect,
  disabled,
}: {
  stages: PipelineStage[];
  current: number;
  status: DealStatus;
  onSelect: (stage: PipelineStage) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("applications.stepper");
  const ordered = sortStages(stages);
  const order = ordered.find((s) => s.id === current)?.sort_order ?? -1;

  return (
    <nav aria-label={t("label")} className="flex w-full flex-wrap items-center gap-1">
      {ordered.map((stage) => {
        const isCurrent = stage.id === current;
        const outcome = outcomeOf(stage);
        const passed = !isCurrent && outcome === "open" && (stage.sort_order ?? 0) < order;
        const likely = outcome === "open" && typeof stage.probability === "number";
        const hint = isCurrent
          ? t("current", { stage: stage.name })
          : outcome === "won"
            ? t("enroll")
            : outcome === "lost"
              ? t("withdraw")
              : likely
                ? t("moveLikely", { stage: stage.name, probability: stage.probability ?? 0 })
                : t("move", { stage: stage.name });
        return (
          <Tooltip key={stage.id}>
            <TooltipTrigger
              type="button"
              // The tooltip's own `disabled` would only silence the tip.
              aria-disabled={disabled || undefined}
              onClick={() => {
                if (!disabled) onSelect(stage);
              }}
              aria-current={isCurrent ? "step" : undefined}
              className={cn(
                "inline-flex min-w-0 shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-gray-400 aria-disabled:opacity-60",
                isCurrent &&
                  (outcome === "won"
                    ? "bg-emerald-700 text-white"
                    : outcome === "lost"
                      ? "bg-rose-700 text-white"
                      : "bg-gray-900 text-white"),
                !isCurrent && passed && "bg-gray-100 text-gray-700 hover:bg-gray-200",
                !isCurrent &&
                  !passed &&
                  (outcome === "won"
                    ? "border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50"
                    : outcome === "lost"
                      ? "border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                      : "border border-[var(--border-color,#e5e7eb)] bg-white text-gray-700 hover:bg-gray-50"),
              )}
            >
              {passed ? <Check className="size-3" aria-hidden /> : null}
              {!isCurrent && outcome === "lost" ? <X className="size-3" aria-hidden /> : null}
              <span className="truncate">{stage.name}</span>
              {likely ? (
                <span
                  className={cn(
                    "text-[11px] tabular-nums",
                    isCurrent ? "text-white/80" : "text-gray-600",
                  )}
                >
                  {stage.probability}%
                </span>
              ) : null}
            </TooltipTrigger>
            <TooltipContent side="bottom">{hint}</TooltipContent>
          </Tooltip>
        );
      })}
      {status !== "open" ? (
        <span className="ml-1">
          <StatusChip status={status} />
        </span>
      ) : null}
    </nav>
  );
}
