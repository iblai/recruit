"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Search, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState } from "@/components/crm/empty-state";
import { InfoTip } from "@/components/crm/info-tip";
import { LoadError } from "@/components/crm/load-error";
import { OwnerSelect } from "@/components/crm/owner-select";
import { PageHeader } from "@/components/crm/page-header";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { SearchSelect, type SearchResults } from "@/components/crm/search-select";
import { SimpleSelect } from "@/components/crm/simple-select";
import { PeopleTable } from "@/components/crm/people/people-table";
import { PersonDialog } from "@/components/crm/people/person-dialog";
import { LoadingScreen } from "@/components/loading-screen";
import { useDebounced } from "@/hooks/use-debounced";
import { useSession } from "@/hooks/use-session";
import { useListPersonsQuery, useListTagsQuery } from "@/lib/crm/api";
import type { LifecycleStage } from "@/lib/crm/types";
import { LIFECYCLE_OPTIONS } from "@/lib/recruit/vocabulary";

const PAGE_SIZE = 50;

interface Filters {
  stage: string;
  owner: number | null;
  tag: { id: string; name: string } | null;
  origin: string;
}

const NO_FILTERS: Filters = { stage: "", owner: null, tag: null, origin: "" };

/** One page of the platform's tags whose name holds the text: the filter is never cut at a first page. */
function useTags(query: string, open: boolean): SearchResults {
  const { currentData, isFetching, error } = useListTagsQuery(
    { name: query || undefined, page_size: 20 },
    { skip: !open },
  );
  const options = (currentData?.results ?? []).map((tag) => ({
    value: String(tag.id),
    label: tag.name,
  }));
  return { options, isFetching, error };
}

export default function ProspectsPage() {
  return (
    <Suspense fallback={<LoadingScreen className="min-h-0 flex-1" />}>
      <Prospects />
    </Suspense>
  );
}

/** Prospects (US3): the platform's active prospects, searched, filtered and paged by it (FR-030). */
function Prospects() {
  const t = useTranslations("prospects");
  const tn = useTranslations("nav");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { href } = useSession();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const [filters, setFilters] = useState(NO_FILTERS);
  const [creating, setCreating] = useState(false);

  // `?new=1` (⌘K, a link) opens New prospect once.
  useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    setCreating(true);
    router.replace(href("/prospects"));
  }, [searchParams, router, href]);

  // A new search or filter starts on its first page.
  const key = JSON.stringify([q, filters.stage, filters.owner, filters.tag?.id, filters.origin]);
  const [paging, setPaging] = useState({ key, page: 1 });
  const page = paging.key === key ? paging.page : 1;

  const { data, isLoading, isFetching, error, refetch } = useListPersonsQuery({
    page,
    page_size: PAGE_SIZE,
    active: true,
    search: q || undefined,
    lifecycle_stage: (filters.stage || undefined) as LifecycleStage | undefined,
    owner: filters.owner ?? undefined,
    tags: filters.tag?.id,
    metadata__has_key: filters.origin || undefined,
  });

  const filtered = !!(
    search.trim() ||
    filters.stage ||
    filters.owner !== null ||
    filters.tag ||
    filters.origin
  );
  const set = (next: Partial<Filters>) => setFilters((f) => ({ ...f, ...next }));
  const clear = () => {
    setSearch("");
    setFilters(NO_FILTERS);
  };
  const newProspect = () => setCreating(true);

  return (
    <>
      <PageHeader
        icon={<Users />}
        title={tn("prospects")}
        count={data?.count ?? null}
        description={t("description")}
        actions={
          <Tooltip>
            <TooltipTrigger
              render={<Button size="sm" className="ibl-button-primary" onClick={newProspect} />}
            >
              <Plus data-icon="inline-start" aria-hidden /> {t("new")}
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("newHint")}</TooltipContent>
          </Tooltip>
        }
        toolbar={
          <>
            <div className="relative w-full max-w-xs">
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
                aria-hidden
              />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("search")}
                aria-label={t("searchLabel")}
                className="h-8 pl-8 text-sm"
              />
            </div>
            <div className="flex items-center gap-1">
              <SimpleSelect
                value={filters.stage}
                onChange={(stage) => set({ stage })}
                options={LIFECYCLE_OPTIONS}
                emptyLabel={t("allStages")}
                size="sm"
                className="w-36"
                aria-label={t("stage")}
              />
              <InfoTip label={t("stagesAbout")}>{t("stageTip")}</InfoTip>
            </div>
            <div className="w-44">
              <label htmlFor="prospects-counselor" className="sr-only">
                {t("counselor")}
              </label>
              <OwnerSelect
                id="prospects-counselor"
                value={filters.owner}
                noneLabel={t("anyCounselor")}
                onChange={(owner) => set({ owner })}
              />
            </div>
            <div className="w-40">
              <label htmlFor="prospects-tag" className="sr-only">
                {t("tag")}
              </label>
              <SearchSelect
                id="prospects-tag"
                value={filters.tag?.id ?? null}
                valueLabel={filters.tag?.name}
                noneLabel={t("allTags")}
                searchPlaceholder={t("searchTags")}
                useResults={useTags}
                params={undefined}
                onChange={(id, option) =>
                  set({ tag: id ? { id, name: option?.label ?? "" } : null })
                }
              />
            </div>
            <SimpleSelect
              value={filters.origin}
              onChange={(origin) => set({ origin })}
              options={[{ value: "found", label: t("foundByAgent") }]}
              emptyLabel={t("anyOrigin")}
              size="sm"
              className="w-44"
              aria-label={t("origin")}
            />
            {filtered ? (
              <Button variant="ghost" size="sm" onClick={clear}>
                {t("clear")}
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {isLoading ? (
          <LoadingScreen label={t("loading")} className="min-h-0 flex-1" />
        ) : error ? (
          <div className="flex flex-1 flex-col overflow-auto p-4 md:p-6">
            <LoadError error={error} onRetry={() => void refetch()} />
          </div>
        ) : !data?.results.length ? (
          <div className="flex flex-1 flex-col overflow-auto p-4 md:p-6">
            {filtered ? (
              <EmptyState
                icon={<Users aria-hidden />}
                title={t("noMatchTitle")}
                description={t("noMatchDescription")}
                action={
                  <Button variant="outline" onClick={clear}>
                    {t("clearFilters")}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<Users aria-hidden />}
                title={t("emptyTitle")}
                description={t("emptyDescription")}
                action={
                  <Button className="ibl-button-primary" onClick={newProspect}>
                    <Plus data-icon="inline-start" aria-hidden /> {t("addFirst")}
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-auto bg-white">
              <PeopleTable persons={data.results} />
            </div>
            <PaginationBar
              data={data}
              page={page}
              pageSize={PAGE_SIZE}
              onPageChange={(next) => setPaging({ key, page: next })}
              range={(from, to, count) => t("pageRange", { from, to, count })}
              className="border-t border-gray-100 bg-white px-4 py-2 md:px-6"
            />
          </>
        )}
        {isFetching && !isLoading ? <output className="sr-only">{t("loading")}</output> : null}
      </div>

      <PersonDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
