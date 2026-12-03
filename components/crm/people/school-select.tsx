"use client";

import { useTranslations } from "next-intl";
import { SearchSelect, type SearchResults } from "@/components/crm/search-select";
import { useListOrganizationsQuery } from "@/lib/crm/api";

/** One page of the platform's schools whose name holds the text (FR-002). */
function useSchools(query: string, open: boolean): SearchResults {
  const { currentData, isFetching, error } = useListOrganizationsQuery(
    { name: query || undefined, page_size: 20 },
    { skip: !open },
  );
  const options = (currentData?.results ?? []).map((o) => ({ value: o.id, label: o.name }));
  return { options, isFetching, error };
}

/** A prospect's school, searched on the platform, or No school. */
export function SchoolSelect({
  id,
  value,
  name,
  onChange,
  disabled,
}: {
  id?: string;
  value: string | null;
  /** The picked school's name, as the record names it. */
  name?: string | null;
  onChange: (school: { id: string; name: string } | null) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("prospects.dialog");
  return (
    <SearchSelect
      id={id}
      value={value}
      valueLabel={name ?? undefined}
      noneLabel={t("noSchool")}
      searchPlaceholder={t("searchSchools")}
      useResults={useSchools}
      params={undefined}
      onChange={(next, option) => onChange(next ? { id: next, name: option?.label ?? "" } : null)}
      disabled={disabled}
    />
  );
}
