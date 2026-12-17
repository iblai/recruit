"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PersonAvatar } from "@/components/crm/people/person-avatar";
import { useSession } from "@/hooks/use-session";
import { dealValue, formatCurrency, formatRelative } from "@/lib/crm/format";
import type { Deal, Person } from "@/lib/crm/types";
import { readMeta } from "@/lib/recruit/fields";
import { lifecycleLabel } from "@/lib/recruit/vocabulary";
import { cn } from "@/lib/utils";

const row = "-mx-2 flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-gray-50";

/** A grey chip, its dot green once enrolled, as on the lists. */
function Chip({ enrolled, children }: { enrolled: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-gray-700">
      <span
        className={cn("size-1.5 rounded-full", enrolled ? "bg-emerald-500" : "bg-gray-400")}
        aria-hidden
      />
      {children}
    </span>
  );
}

/** The five newest prospects: stage, then program · entry term, else email. */
export function RecentProspects({ people }: { people: Person[] }) {
  const t = useTranslations("dashboard.prospects");
  const { href } = useSession();
  if (!people.length)
    return <p className="text-muted-foreground py-6 text-center text-sm">{t("empty")}</p>;
  return (
    <ul className="divide-y divide-gray-100">
      {people.map((p) => (
        <li key={p.id}>
          <Link href={href(`/prospects/${p.id}`)} className={row}>
            <PersonAvatar name={p.name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-gray-900">{p.name}</span>
              <span className="text-muted-foreground block truncate text-xs">
                {[p.job_title, readMeta(p.metadata, "entry_term")].filter(Boolean).join(" · ") ||
                  p.primary_email ||
                  "—"}
              </span>
            </span>
            <Chip enrolled={p.lifecycle_stage === "customer"}>
              {lifecycleLabel(p.lifecycle_stage)}
            </Chip>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The five newest applications: their prospect and age, est. net tuition and status. */
export function RecentApplications({ deals }: { deals: Deal[] }) {
  const t = useTranslations("dashboard.applications");
  const ts = useTranslations("prospects.applications.status");
  const { href } = useSession();
  if (!deals.length)
    return <p className="text-muted-foreground py-6 text-center text-sm">{t("empty")}</p>;
  return (
    <ul className="divide-y divide-gray-100">
      {deals.map((d) => (
        <li key={d.id}>
          <Link href={href(`/applications/${d.id}`)} className={row}>
            <PersonAvatar name={d.person_name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-gray-900">{d.title}</span>
              <span className="text-muted-foreground block truncate text-xs">
                {t("added", { name: d.person_name ?? "", when: formatRelative(d.created_at) })}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-0.5">
              {dealValue(d) > 0 ? (
                <span className="text-sm font-medium text-gray-900 tabular-nums">
                  {formatCurrency(d.lead_value, d.currency)}
                </span>
              ) : null}
              <Chip enrolled={d.status === "won"}>{ts(d.status)}</Chip>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
