"use client";

import { useTranslations } from "next-intl";
import type { SearchResults } from "@/components/crm/search-select";
import { useListMembersQuery } from "@/lib/crm/api";

/** The members a picker shows: the platform's first page for the text typed, never a walk (FR-002). */
export const MEMBER_PAGE = 20;

/** The signed-in counselor, offered as "<name> (me)". */
export interface Me {
  id: number | null;
  label: string;
}

/**
 * One page of the platform's members matching `query`, asked only while the picker is open; with
 * nothing typed the signed-in counselor comes first. A member the platform names neither by name
 * nor by username reads "User #N".
 */
export function useMembers(query: string, open: boolean, me: Me): SearchResults {
  const t = useTranslations("counselor");
  const { currentData, isFetching, error } = useListMembersQuery(
    { query: query || undefined, page_size: MEMBER_PAGE },
    { skip: !open },
  );
  const options = (currentData?.results ?? [])
    .filter((m) => query || m.id !== me.id)
    .map((m) => ({
      value: String(m.id),
      label: m.id === me.id ? me.label : m.name || m.username || t("user", { id: String(m.id) }),
    }));
  if (!query && me.id !== null) options.unshift({ value: String(me.id), label: me.label });
  return { options, isFetching, error };
}
