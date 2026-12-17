"use client";

import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDebounced } from "@/hooks/use-debounced";
import { apiErrorMessage } from "@/lib/crm/errors";
import { cn } from "@/lib/utils";

export interface SearchOption {
  value: string;
  label: string;
  hint?: string;
  /** The record behind the option, for the caller's `onChange`. */
  record?: unknown;
}

/** One page of the platform's answer for the typed text. */
export interface SearchResults {
  options: SearchOption[];
  isFetching: boolean;
  error?: unknown;
}

/**
 * One record picked through the platform's search (FR-002): `useResults` asks for the typed
 * text while the list is open, so a record past any first page is still found.
 */
export function SearchSelect<P>({
  id,
  value,
  valueLabel,
  noneLabel,
  searchPlaceholder,
  useResults,
  params,
  onChange,
  invalid,
  disabled,
  className,
}: {
  id?: string;
  value: string | null;
  /** The picked record's name, read by the caller. */
  valueLabel?: string;
  /** The empty choice; omit it where a value is required. */
  noneLabel?: string;
  searchPlaceholder: string;
  useResults: (query: string, open: boolean, params: P) => SearchResults;
  /** Passed on to `useResults`, e.g. the prospect whose applications to search. */
  params: P;
  onChange: (value: string | null, option?: SearchOption) => void;
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const t = useTranslations("picker");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim());
  const { options, isFetching, error } = useResults(q, open, params);
  const pick = (next: string | null, option?: SearchOption) => {
    onChange(next, option);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            variant="outline"
            size="sm"
            disabled={disabled}
            aria-invalid={invalid || undefined}
            className={cn("h-8 w-full justify-between font-normal", className)}
          />
        }
      >
        <span
          className={cn("min-w-0 flex-1 truncate text-left", !value && "text-muted-foreground")}
        >
          {value ? (valueLabel ?? t("loading")) : noneLabel}
        </span>
        <ChevronsUpDown className="text-muted-foreground size-3.5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-64 p-0">
        <Command shouldFilter={false}>
          <CommandInput
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={searchPlaceholder}
          />
          <CommandList>
            {noneLabel ? (
              <CommandGroup>
                <CommandItem value="__none" onSelect={() => pick(null)}>
                  <span className="text-muted-foreground flex-1">{noneLabel}</span>
                  {value ? null : <Check className="size-4" aria-hidden />}
                </CommandItem>
              </CommandGroup>
            ) : null}
            {options.length ? (
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={option.value}
                    onSelect={() => pick(option.value, option)}
                  >
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    {option.hint ? (
                      <span className="text-muted-foreground truncate text-xs">{option.hint}</span>
                    ) : null}
                    {option.value === value ? <Check className="size-4" aria-hidden /> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : (
              // Outside CommandEmpty, which cmdk hides while the empty choice is listed.
              <p className="text-muted-foreground px-3 py-4 text-center text-sm">
                {error ? apiErrorMessage(error) : isFetching ? t("searching") : t("noMatches")}
              </p>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
