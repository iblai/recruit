"use client";

import { useEffect, useId, useState } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { cn } from "@/lib/utils";

/** The twelve colors a tag can take beside a hex of its own. */
export const TAG_PALETTE = [
  "#0058cc",
  "#00b0ef",
  "#0891b2",
  "#059669",
  "#65a30d",
  "#f59e0b",
  "#ea580c",
  "#dc2626",
  "#db2777",
  "#7c3aed",
  "#4f46e5",
  "#64748b",
];

/** A six-digit hex, as the platform stores a tag's color. */
export const isValidHex = (value?: string | null): value is string =>
  /^#[0-9a-f]{6}$/i.test(value ?? "");

/** The palette color the `index`-th tag gets. */
export const nextTagColor = (index: number) => TAG_PALETTE[index % TAG_PALETTE.length];

/** The palette's swatches and a field for any six-digit hex. */
export function TagColorSwatches({
  color,
  onChange,
}: {
  color: string;
  onChange: (color: string) => void;
}) {
  const t = useTranslations("tags.colors");
  const id = useId();
  const [hex, setHex] = useState(color);
  useEffect(() => setHex(color), [color]);
  const valid = isValidHex(hex);
  // A valid hex goes to onChange as it is typed: only a partial one is a draft here.
  useHoldsEdits(!valid);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-6 gap-1.5">
        {TAG_PALETTE.map((c) => {
          const picked = c.toLowerCase() === color.toLowerCase();
          return (
            <button
              key={c}
              type="button"
              onClick={() => {
                // The field follows a swatch even when the color doesn't change.
                setHex(c);
                onChange(c);
              }}
              aria-label={t("use", { color: c })}
              aria-pressed={picked}
              className={cn(
                "flex size-7 items-center justify-center rounded-lg ring-1 ring-black/10",
                picked && "ring-2 ring-gray-900 ring-offset-1",
              )}
              style={{ backgroundColor: c }}
            >
              {picked ? <Check className="size-3.5 text-white" strokeWidth={2.5} /> : null}
            </button>
          );
        })}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-hex`}>{t("customHex")}</Label>
        <Input
          id={`${id}-hex`}
          value={hex}
          onChange={(e) => {
            setHex(e.target.value);
            if (isValidHex(e.target.value)) onChange(e.target.value);
          }}
          placeholder={TAG_PALETTE[0]}
          spellCheck={false}
          maxLength={7}
          aria-invalid={!valid}
          aria-describedby={valid ? undefined : `${id}-hint`}
          className="h-8 font-mono text-sm"
        />
        {valid ? null : (
          <p id={`${id}-hint`} className="text-destructive text-xs">
            {t("invalidHex")}
          </p>
        )}
      </div>
    </div>
  );
}

/** A tag's color: its swatch opens the palette. */
export function TagColorPicker({
  color,
  onChange,
  label,
}: {
  color: string;
  onChange: (color: string) => void;
  /** The swatch's accessible name. */
  label: string;
}) {
  const t = useTranslations("tags.colors");
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              aria-label={label}
              className="size-7 shrink-0 rounded-lg ring-1 ring-black/10 focus-visible:ring-2 focus-visible:ring-gray-900"
              style={{ backgroundColor: isValidHex(color) ? color : "#888888" }}
            />
          }
        />
        <TooltipContent>{t("change")}</TooltipContent>
      </Tooltip>
      <PopoverContent className="w-60" align="start">
        <TagColorSwatches color={color} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}
