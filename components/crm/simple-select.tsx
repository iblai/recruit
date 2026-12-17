"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

/** One of a few fixed choices; `""` is the empty one, offered as `emptyLabel`. */
export function SimpleSelect({
  value,
  onChange,
  options,
  placeholder,
  className,
  size = "default",
  disabled,
  emptyLabel,
  id,
  "aria-label": ariaLabel,
}: {
  value: string | null | undefined;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  className?: string;
  size?: "sm" | "default";
  disabled?: boolean;
  /** Offers the empty choice under this name. */
  emptyLabel?: string;
  id?: string;
  "aria-label"?: string;
}) {
  const items = [...(emptyLabel ? [{ value: "", label: emptyLabel }] : []), ...options];
  return (
    <Select
      value={value ?? ""}
      onValueChange={(v) => onChange((v as string) ?? "")}
      items={items}
      disabled={disabled}
    >
      <SelectTrigger id={id} size={size} className={cn("w-full", className)} aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {items.map((o) => (
          <SelectItem key={o.value || "__empty"} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
