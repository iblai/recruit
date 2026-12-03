"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { isValidHex } from "@/components/crm/tags/tag-color-picker";
import type { TagChip as TagChipType } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

/** A tag on a record: its name in the page's own grey, its color in the dot. */
export function TagChip({
  tag,
  onRemove,
  className,
}: {
  tag: Pick<TagChipType, "name" | "color">;
  onRemove?: () => void;
  className?: string;
}) {
  const t = useTranslations("tags.picker");
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--border-color,#e5e7eb)] bg-white px-2 py-0.5 text-xs font-medium whitespace-nowrap text-gray-700",
        className,
      )}
    >
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: isValidHex(tag.color) ? tag.color : "#888888" }}
        aria-hidden
      />
      <span className="truncate">{tag.name}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          className="-mr-1 rounded-full p-0.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
          aria-label={t("remove", { name: tag.name })}
        >
          <X className="size-3" aria-hidden />
        </button>
      ) : null}
    </span>
  );
}
