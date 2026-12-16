"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { OwnerName } from "@/components/crm/owner-select";
import { TagChip } from "@/components/crm/tag-chip";
import { PersonAvatar } from "@/components/crm/people/person-avatar";
import { useSession } from "@/hooks/use-session";
import { formatDate, sortTags } from "@/lib/crm/format";
import type { Person } from "@/lib/crm/types";
import { readMeta } from "@/lib/recruit/fields";
import { lifecycleLabel } from "@/lib/recruit/vocabulary";
import { cn } from "@/lib/utils";

/** The columns after Name and Stage; a school's Prospects tab shows fewer. */
export type PersonColumn = "school" | "program" | "gradYear" | "counselor" | "tags" | "created";

const ALL_COLUMNS: PersonColumn[] = [
  "school",
  "program",
  "gradYear",
  "counselor",
  "tags",
  "created",
];

const th =
  "text-muted-foreground h-9 border-b border-[var(--border-color,#e5e7eb)] px-4 text-left text-xs font-medium whitespace-nowrap";
const td = "border-b border-gray-100 px-4 py-2 align-middle";
const none = <span className="text-muted-foreground">—</span>;

/** A prospect's stage: a grey chip, its dot green once they enrolled. */
function StageChip({ stage }: { stage?: string | null }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-gray-700">
      <span
        className={cn(
          "size-1.5 rounded-full",
          stage === "customer" ? "bg-emerald-500" : "bg-gray-400",
        )}
        aria-hidden
      />
      {lifecycleLabel(stage)}
    </span>
  );
}

/** Prospects, a row each (pro-02, pro-03): a click or Enter opens one; its school link opens the school. */
export function PeopleTable({
  persons,
  columns = ALL_COLUMNS,
}: {
  persons: Person[];
  columns?: PersonColumn[];
}) {
  const t = useTranslations("prospects");
  const router = useRouter();
  const { href } = useSession();
  const shown = ALL_COLUMNS.filter((c) => columns.includes(c));

  const cell = (p: Person, column: PersonColumn) => {
    switch (column) {
      case "school":
        return p.organization ? (
          <Link
            href={href(`/schools/${p.organization}`)}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            className="text-gray-900 underline-offset-4 hover:underline"
          >
            {p.organization_name}
          </Link>
        ) : (
          none
        );
      case "program":
        return p.job_title || none;
      case "gradYear":
        return readMeta(p.metadata, "graduation_year") || none;
      case "counselor":
        return <OwnerName owner={p.owner} />;
      case "tags":
        return p.tags?.length ? (
          <div className="flex items-center gap-1">
            {sortTags(p.tags)
              .slice(0, 2)
              .map((tag) => (
                <TagChip key={tag.id} tag={tag} />
              ))}
            {p.tags.length > 2 ? (
              <span className="text-muted-foreground text-xs">
                {t("moreTags", { count: p.tags.length - 2 })}
              </span>
            ) : null}
          </div>
        ) : (
          none
        );
      case "created":
        return <span className="text-muted-foreground">{formatDate(p.created_at)}</span>;
    }
  };

  return (
    <table className="w-full min-w-[60rem] border-separate border-spacing-0 text-sm">
      <thead className="sticky top-0 z-10 bg-white">
        <tr>
          {(["name", "stage", ...shown] as const).map((column) => (
            <th key={column} scope="col" className={th}>
              {t(`columns.${column}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {persons.map((p) => {
          const open = () => router.push(href(`/prospects/${p.id}`));
          return (
            <tr
              key={p.id}
              tabIndex={0}
              onClick={open}
              onKeyDown={(e) => {
                if (e.key === "Enter") open();
              }}
              className="cursor-pointer transition-colors outline-none hover:bg-gray-50 focus-visible:bg-gray-100"
            >
              <td className={td}>
                <div className="flex items-center gap-2.5">
                  <PersonAvatar name={p.name} />
                  <div className="min-w-0">
                    <div className="truncate font-medium text-gray-900">{p.name}</div>
                    {p.primary_email ? (
                      <div className="text-muted-foreground truncate text-xs">
                        {p.primary_email}
                      </div>
                    ) : null}
                  </div>
                </div>
              </td>
              <td className={td}>
                <StageChip stage={p.lifecycle_stage} />
              </td>
              {shown.map((column) => (
                <td key={column} className={cn(td, "text-gray-700")}>
                  {cell(p, column)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
