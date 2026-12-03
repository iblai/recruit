import { initials } from "@/lib/crm/format";
import { cn } from "@/lib/utils";

/** A prospect's initials in the page's own grey. */
export function PersonAvatar({ name, className }: { name?: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-600",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
