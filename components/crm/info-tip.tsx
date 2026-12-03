"use client";

import type { ReactNode } from "react";
import { CircleHelp } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** A muted question mark beside a label that explains it in one short sentence. */
export function InfoTip({
  children,
  label,
  side = "top",
  className,
}: {
  children: ReactNode;
  /** The trigger's accessible name; the tooltip is its description. */
  label: string;
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        className={cn(
          "text-muted-foreground hover:text-foreground inline-flex shrink-0 cursor-help items-center align-middle transition-colors",
          className,
        )}
      >
        <CircleHelp className="size-3.5" aria-hidden />
      </TooltipTrigger>
      <TooltipContent side={side}>{children}</TooltipContent>
    </Tooltip>
  );
}
