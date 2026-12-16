"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { OwnerName } from "@/components/crm/owner-select";
import { TagChip } from "@/components/crm/tag-chip";
import { locationLabel, schoolTypeLabel } from "@/components/crm/organizations/school-type";
import { useSession } from "@/hooks/use-session";
import { formatDate, sortTags } from "@/lib/crm/format";
import type { Organization } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

const COLUMNS = ["name", "type", "location", "counselor", "tags", "created"] as const;

const th =
  "text-muted-foreground h-9 border-b border-[var(--border-color,#e5e7eb)] px-4 text-left text-xs font-medium whitespace-nowrap";
const td = "border-b border-gray-100 px-4 py-2 align-middle";

/** Schools & partners, a row a school (sch-02): the row opens it, and its name is the link. */
export function OrganizationsTable({ schools }: { schools: Organization[] }) {
  const t = useTranslations("schools");
  const router = useRouter();
  const { href } = useSession();

  return (
    <table className="w-full min-w-[52rem] border-separate border-spacing-0 text-sm">
      <thead className="sticky top-0 z-10 bg-white">
        <tr>
          {COLUMNS.map((column) => (
            <th key={column} scope="col" className={th}>
              {t(`columns.${column}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {schools.map((school) => {
          const type = schoolTypeLabel(school.metadata, (key) => t(`types.${key}`));
          const location = locationLabel(school.address);
          const record = href(`/schools/${school.id}`);
          return (
            <tr
              key={school.id}
              onClick={() => router.push(record)}
              className="cursor-pointer transition-colors hover:bg-gray-50"
            >
              <td className={td}>
                <Link
                  href={record}
                  onClick={(e) => e.stopPropagation()}
                  className="focus-visible:ring-ring/50 rounded-sm font-medium text-gray-900 outline-none focus-visible:ring-[3px]"
                >
                  {school.name}
                </Link>
              </td>
              <td className={cn(td, type ? "text-gray-700" : "text-muted-foreground")}>
                {type || "—"}
              </td>
              <td className={cn(td, location ? "text-gray-700" : "text-muted-foreground")}>
                {location || "—"}
              </td>
              <td className={cn(td, "text-gray-700")}>
                <OwnerName owner={school.owner} />
              </td>
              <td className={td}>
                {school.tags?.length ? (
                  <div className="flex flex-wrap gap-1">
                    {sortTags(school.tags).map((tag) => (
                      <TagChip key={tag.id} tag={tag} />
                    ))}
                  </div>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
              <td className={cn(td, "text-muted-foreground whitespace-nowrap")}>
                {formatDate(school.created_at)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
