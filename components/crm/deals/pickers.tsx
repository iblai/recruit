"use client";

import { useTranslations } from "next-intl";
import {
  SearchSelect,
  type SearchOption,
  type SearchResults,
} from "@/components/crm/search-select";
import {
  useListLeadSourcesQuery,
  useListPersonsQuery,
  useListPipelinesQuery,
  useListTagsQuery,
} from "@/lib/crm/api";

const PICKER_PAGE = 20;

/** A record a picker picked: its id and the name to show. */
export interface Picked<T = number> {
  id: T;
  name: string;
}

const asPicked = (option?: SearchOption): Picked | null =>
  option ? { id: Number(option.value), name: option.label } : null;

/** The platform's funnels whose name or code holds the text (FR-002). */
function useFunnels(query: string, open: boolean): SearchResults {
  const { currentData, isFetching, error } = useListPipelinesQuery(
    { search: query || undefined, page_size: PICKER_PAGE },
    { skip: !open },
  );
  const options = (currentData?.results ?? []).map((p) => ({ value: String(p.id), label: p.name }));
  return { options, isFetching, error };
}

function useSources(query: string, open: boolean): SearchResults {
  const { currentData, isFetching, error } = useListLeadSourcesQuery(
    { search: query || undefined, page_size: PICKER_PAGE },
    { skip: !open },
  );
  const options = (currentData?.results ?? []).map((s) => ({ value: String(s.id), label: s.name }));
  return { options, isFetching, error };
}

function useTags(query: string, open: boolean): SearchResults {
  const { currentData, isFetching, error } = useListTagsQuery(
    { name: query || undefined, page_size: PICKER_PAGE },
    { skip: !open },
  );
  const options = (currentData?.results ?? []).map((tag) => ({
    value: String(tag.id),
    label: tag.name,
  }));
  return { options, isFetching, error };
}

/** Active prospects matching the text: a merged duplicate is never offered (app-19). */
function useProspects(query: string, open: boolean): SearchResults {
  const { currentData, isFetching, error } = useListPersonsQuery(
    { search: query || undefined, active: true, page_size: PICKER_PAGE },
    { skip: !open },
  );
  const options = (currentData?.results ?? []).map((p) => ({
    value: p.id,
    label: p.name,
    hint: p.primary_email,
    record: p,
  }));
  return { options, isFetching, error };
}

/** A funnel, searched on the platform; `none` offers the empty choice under that name. */
export function FunnelSelect({
  id,
  value,
  onChange,
  none,
}: {
  id?: string;
  value: Picked | null;
  onChange: (funnel: Picked | null) => void;
  none?: string;
}) {
  const t = useTranslations("applications");
  return (
    <SearchSelect
      id={id}
      value={value ? String(value.id) : null}
      valueLabel={value?.name}
      noneLabel={none}
      searchPlaceholder={t("searchFunnels")}
      useResults={useFunnels}
      params={undefined}
      onChange={(_, option) => onChange(asPicked(option))}
    />
  );
}

/** A source, searched on the platform, or `none`. */
export function SourceSelect({
  id,
  value,
  onChange,
  none,
  disabled,
}: {
  id?: string;
  value: Picked | null;
  onChange: (source: Picked | null) => void;
  none: string;
  disabled?: boolean;
}) {
  const t = useTranslations("applications");
  return (
    <SearchSelect
      id={id}
      value={value ? String(value.id) : null}
      // A name not read yet reads Loading…, never an empty button.
      valueLabel={value?.name || undefined}
      noneLabel={none}
      searchPlaceholder={t("searchSources")}
      useResults={useSources}
      params={undefined}
      onChange={(_, option) => onChange(asPicked(option))}
      disabled={disabled}
    />
  );
}

/** A tag to filter by, searched on the platform, or Any tag. */
export function TagSelect({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: Picked | null;
  onChange: (tag: Picked | null) => void;
}) {
  const t = useTranslations("applications");
  return (
    <SearchSelect
      id={id}
      value={value ? String(value.id) : null}
      valueLabel={value?.name}
      noneLabel={t("anyTag")}
      searchPlaceholder={t("searchTags")}
      useResults={useTags}
      params={undefined}
      onChange={(_, option) => onChange(asPicked(option))}
    />
  );
}

/** An active prospect, searched on the platform; the option's record is the prospect. */
export function ProspectSelect({
  id,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  value: Picked<string> | null;
  onChange: (value: string | null, option?: SearchOption) => void;
  invalid?: boolean;
}) {
  const t = useTranslations("applications.dialog");
  return (
    <SearchSelect
      id={id}
      value={value?.id ?? null}
      valueLabel={value?.name}
      noneLabel={t("noProspect")}
      searchPlaceholder={t("searchProspects")}
      useResults={useProspects}
      params={undefined}
      onChange={onChange}
      invalid={invalid}
    />
  );
}
