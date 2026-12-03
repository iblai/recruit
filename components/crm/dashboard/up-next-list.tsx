"use client";

import { CalendarCheck2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { ActivityRow } from "@/components/crm/activity-timeline";
import type { Activity } from "@/lib/crm/types";

/** The soonest open activities, in the platform's order. */
export function UpNextList({ activities }: { activities: Activity[] }) {
  const t = useTranslations("dashboard.upNext");
  if (!activities.length)
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
        <CalendarCheck2 className="size-5 text-gray-400" aria-hidden />
        <p className="text-muted-foreground text-sm">{t("empty")}</p>
      </div>
    );
  return (
    <ul className="space-y-2">
      {activities.map((activity) => (
        <ActivityRow key={activity.id} activity={activity} />
      ))}
    </ul>
  );
}
