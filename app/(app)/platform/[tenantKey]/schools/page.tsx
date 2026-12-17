"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, School, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState } from "@/components/crm/empty-state";
import { LoadError } from "@/components/crm/load-error";
import { OwnerSelect } from "@/components/crm/owner-select";
import { PageHeader } from "@/components/crm/page-header";
import { PaginationBar } from "@/components/crm/pagination-bar";
import {
  SearchSelect,
  type SearchOption,
  type SearchResults,
} from "@/components/crm/search-select";
import { OrganizationDialog } from "@/components/crm/organizations/organization-dialog";
import { OrganizationsTable } from "@/components/crm/organizations/organizations-table";
import { LoadingScreen } from "@/components/loading-screen";
import { useDebounced } from "@/hooks/use-debounced";
import { useSession } from "@/hooks/use-session";
import { useListOrganizationsQuery, useListTagsQuery } from "@/lib/crm/api";

const PAGE_SIZE = 50;
const PICKER_PAGE = 20;

export default function SchoolsPage() {
  return (
    <Suspense fallback={<LoadingScreen className="min-h-0 flex-1" />}>
      <Schools />
    </Suspense>
  );
}

/** One page of the platform's tags matching the text. */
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

/** Schools & partners (US8): searched, filtered and paged by the platform, 50 a page. */
function Schools() {
  const t = useTranslations("schools");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { href } = useSession();
  const [search, setSearch] = useState("");
  const name = useDebounced(search.trim());
  const [owner, setOwner] = useState<number | null>(null);
  const [tag, setTag] = useState<SearchOption | null>(null);
  const [creating, setCreating] = useState(false);

  // `?new=1` (⌘K, a link) opens New school once.
  useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    setCreating(true);
    router.replace(href("/schools"));
  }, [searchParams, router, href]);

  const filters = {
    name: name || undefined,
    owner: owner ?? undefined,
    tags: tag?.value,
  };
  // A new filter starts on its first page.
  const key = JSON.stringify(filters);
  const [paging, setPaging] = useState({ key, page: 1 });
  const page = paging.key === key ? paging.page : 1;
  const { data, isLoading, error, refetch } = useListOrganizationsQuery({
    ...filters,
    page,
    page_size: PAGE_SIZE,
  });

  const filtered = !!(name || owner !== null || tag);
  const clear = () => {
    setSearch("");
    setOwner(null);
    setTag(null);
  };

  const newButton = (
    <Button size="sm" className="ibl-button-primary" onClick={() => setCreating(true)}>
      <Plus data-icon="inline-start" aria-hidden /> {t("new")}
    </Button>
  );

  return (
    <>
      <PageHeader
        icon={<School />}
        title={t("title")}
        count={data?.count ?? null}
        description={t("description")}
        actions={
          <Tooltip>
            <TooltipTrigger render={newButton} />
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
            <div className="w-44">
              <OwnerSelect value={owner} onChange={setOwner} noneLabel={t("anyCounselor")} />
            </div>
            <div className="w-40">
              <SearchSelect
                value={tag?.value ?? null}
                valueLabel={tag?.label}
                noneLabel={t("anyTag")}
                searchPlaceholder={t("searchTags")}
                useResults={useTags}
                params={undefined}
                onChange={(_, option) => setTag(option ?? null)}
              />
            </div>
            {filtered ? (
              <Button variant="ghost" size="sm" onClick={clear}>
                {t("clear")}
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col p-4 md:p-6">
        {isLoading ? (
          <LoadingScreen className="min-h-0 flex-1" />
        ) : error ? (
          <LoadError error={error} onRetry={() => void refetch()} />
        ) : !data?.results.length ? (
          filtered ? (
            <EmptyState
              icon={<School aria-hidden />}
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
              icon={<School aria-hidden />}
              title={t("emptyTitle")}
              description={t("emptyDescription")}
              action={
                <Button className="ibl-button-primary" onClick={() => setCreating(true)}>
                  <Plus data-icon="inline-start" aria-hidden /> {t("addFirst")}
                </Button>
              }
            />
          )
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
            <div className="min-h-0 flex-1 overflow-auto">
              <OrganizationsTable schools={data.results} />
            </div>
            <PaginationBar
              data={data}
              page={page}
              pageSize={PAGE_SIZE}
              onPageChange={(next) => setPaging({ key, page: next })}
              className="border-t border-gray-100 px-4 py-2"
            />
          </div>
        )}
      </div>

      <OrganizationDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
