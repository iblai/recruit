"use client";

import { SearchSelect, type SearchResults } from "@/components/crm/search-select";
import { isTimeZone, zoneOptions } from "@/lib/recruit/landing-pages";

/** The picker's choices: the IANA zones the typed text names. */
const useZones = (query: string, _open: boolean, current: string): SearchResults => ({
  options: zoneOptions(query, current).map((zone) => ({ value: zone, label: zone })),
  isFetching: false,
});

/** An IANA time zone, searched as typed. */
export function ZoneSelect({
  id,
  value,
  onChange,
  searchPlaceholder,
  invalid = !!value && !isTimeZone(value),
  disabled,
}: {
  id: string;
  value: string;
  onChange: (zone: string) => void;
  searchPlaceholder: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  return (
    <SearchSelect
      id={id}
      value={value || null}
      valueLabel={value}
      searchPlaceholder={searchPlaceholder}
      useResults={useZones}
      params={value}
      onChange={(zone) => zone && onChange(zone)}
      invalid={invalid}
      disabled={disabled}
    />
  );
}
