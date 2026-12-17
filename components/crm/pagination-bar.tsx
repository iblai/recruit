"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { Paginated } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

/** The platform's pages of a list (`count`, `next_page`, `previous_page`), one at a time. */
export function PaginationBar({
  data,
  page,
  pageSize,
  onPageChange,
  range,
  className,
}: {
  data?: Paginated<unknown>;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  /** The range in the list's own words, e.g. "1–50 of 120 prospects". */
  range?: (from: number, to: number, count: number) => string;
  className?: string;
}) {
  const t = useTranslations("common");
  if (!data) return null;
  const from = data.count ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(page * pageSize, data.count);
  return (
    <div
      className={cn(
        "text-muted-foreground flex items-center justify-between gap-3 text-xs",
        className,
      )}
    >
      <span>
        {range ? range(from, to, data.count) : t("pageRange", { from, to, count: data.count })}
      </span>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          disabled={!data.previous_page}
          onClick={() => data.previous_page && onPageChange(data.previous_page)}
          aria-label={t("previousPage")}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <span className="px-1 tabular-nums">
          {t("pageOf", { page, total: Math.max(1, Math.ceil(data.count / pageSize)) })}
        </span>
        <Button
          variant="outline"
          size="icon-sm"
          disabled={!data.next_page}
          onClick={() => data.next_page && onPageChange(data.next_page)}
          aria-label={t("nextPage")}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
    </div>
  );
}
