"use client";

import {
  CalendarClock,
  Landmark,
  Mail,
  MessageSquareText,
  Phone,
  SquareCheckBig,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { ActivityType } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

const ICONS: Record<ActivityType, LucideIcon> = {
  call: Phone,
  meeting: Users,
  email: Mail,
  note: MessageSquareText,
  task: SquareCheckBig,
  // The CRM's `lunch` is recruit's visit.
  lunch: Landmark,
  deadline: CalendarClock,
};

/** One grey tile for every type; the icon carries the type. */
const TONE = "bg-gray-100 text-gray-600";

export function ActivityIcon({ type, className }: { type: ActivityType; className?: string }) {
  const Icon = ICONS[type] ?? MessageSquareText;
  return (
    <span
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full [&_svg]:size-4",
        TONE,
        className,
      )}
      aria-hidden
    >
      <Icon strokeWidth={1.75} />
    </span>
  );
}

export function ActivityTypeBadge({ type }: { type: ActivityType }) {
  const t = useTranslations("activities.types");
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium",
        TONE,
      )}
    >
      {t(type)}
    </span>
  );
}
