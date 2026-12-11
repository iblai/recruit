"use client";

import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { useDispatch } from "react-redux";
import { useRouter, useSearchParams } from "next/navigation";
import { ClipboardList, Kanban, Plus, Search, Table2, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { ThunkDispatch, UnknownAction } from "@reduxjs/toolkit";
import { setOpenPricingModal } from "@iblai/iblai-js/web-utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAdminMode } from "@/components/crm/admin-mode";
import { EmptyState } from "@/components/crm/empty-state";
import { LoadError } from "@/components/crm/load-error";
import { OwnerSelect } from "@/components/crm/owner-select";
import { PageHeader } from "@/components/crm/page-header";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { SimpleSelect } from "@/components/crm/simple-select";
import { DealBoard } from "@/components/crm/deals/deal-board";
import { DealDialog } from "@/components/crm/deals/deal-dialog";
import { DealsTable } from "@/components/crm/deals/deals-table";
import { FunnelSelect, SourceSelect, TagSelect, type Picked } from "@/components/crm/deals/pickers";
import { SetUpAdmissions, type SetupState } from "@/components/recruit/setup-admissions";
import { SisBulkDialog } from "@/components/recruit/sis/sis-bulk-dialog";
import { LoadingScreen } from "@/components/loading-screen";
import { useDebounced } from "@/hooks/use-debounced";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import { useDealBoardQuery, useListDealsQuery, useListPipelinesQuery } from "@/lib/crm/api";
import {
  TABLE_PAGE,
  boardCount,
  boardParams,
  tableParams,
  type ApplicationFilters,
} from "@/lib/crm/deals";
import { apiErrorMessage } from "@/lib/crm/errors";
import type { Deal, DealStatus } from "@/lib/crm/types";
import type { BulkRow } from "@/lib/recruit/sis";
import { everyDeal, useBulkSisInvite } from "@/lib/recruit/use-sis";

type View = "board" | "table";
/** Board or Table, as last picked in this browser (data-model.md "On the device"). */
const VIEW_KEY = "recruit.applications.view";
const STATUSES = ["open", "won", "lost"] as const;
const NONE: ReadonlyMap<number, BulkRow> = new Map();
const rowOf = ({ id, person, person_name, status }: Deal): BulkRow => ({
  id,
  person,
  person_name,
  status,
});

export default function ApplicationsPage() {
  return (
    <Suspense fallback={<LoadingScreen className="min-h-0 flex-1" />}>
      <Applications />
    </Suspense>
  );
}

/** Applications (US4): the platform's board and table of a funnel, searched and filtered by it. */
function Applications() {
  const t = useTranslations("applications");
  const ta = useTranslations("admissions");
  const tc = useTranslations("common");
  const tn = useTranslations("nav");
  const ts = useTranslations("sis");
  const router = useRouter();
  const dispatch = useDispatch<ThunkDispatch<unknown, unknown, UnknownAction>>();
  const sample = useSampleMode();
  const bulk = useBulkSisInvite();
  const [bulkOpen, setBulkOpen] = useState(false);
  const searchParams = useSearchParams();
  const { href } = useSession();
  const { adminMode } = useAdminMode();
  const [view, setView] = useState<View>(() =>
    localStorage.getItem(VIEW_KEY) === "table" ? "table" : "board",
  );
  const [picked, setPicked] = useState<Picked | null>(null);
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const [owner, setOwner] = useState<number | null>(null);
  const [source, setSource] = useState<Picked | null>(null);
  const [tag, setTag] = useState<Picked | null>(null);
  const [status, setStatus] = useState<DealStatus | "">("open");
  // "done" until a setup runs; a failed one stays on screen for a second press.
  const [setup, setSetup] = useState<SetupState>("done");
  const [creating, setCreating] = useState<{ person?: string; organization?: string } | null>(null);

  // `?new=1`, with a prospect's or a school's id, opens New application prefilled (app-27), once.
  useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    setCreating({
      person: searchParams.get("person") ?? undefined,
      organization: searchParams.get("organization") ?? undefined,
    });
    router.replace(href("/applications"));
  }, [searchParams, router, href]);

  // The default funnel, else whether recruit has a funnel at all (app-02, app-44).
  const defaults = useListPipelinesQuery({ is_default: true, page_size: 1 });
  const preset = defaults.data?.results[0];
  const anyFunnel = useListPipelinesQuery({ page_size: 1 }, { skip: !defaults.data || !!preset });
  const funnel = picked ?? (preset ? { id: preset.id, name: preset.name } : null);
  const funnelsError = defaults.error ?? anyFunnel.error;
  const funnelsLoading = !defaults.data || (!preset && !anyFunnel.data);
  const noFunnel = !preset && anyFunnel.data?.count === 0;

  const filters: ApplicationFilters = {
    search: q,
    owner,
    source: source?.id ?? null,
    tag: tag?.id ?? null,
  };
  const filtered = !!(
    search.trim() ||
    owner !== null ||
    source ||
    tag ||
    (view === "table" && status !== "open")
  );
  const clear = () => {
    setSearch("");
    setOwner(null);
    setSource(null);
    setTag(null);
    setStatus("open");
  };

  // A new query starts on its first page.
  const key = JSON.stringify([funnel?.id, status, filters]);
  const [paging, setPaging] = useState({ key, page: 1 });
  const page = paging.key === key ? paging.page : 1;

  // The applications selected for the SIS, kept across pages and cleared by a new query (sis-17).
  const selecting = view === "table" && (status === "won" || status === "");
  const [selection, setSelection] = useState({ key, rows: NONE });
  if (selection.key !== key) setSelection({ key, rows: NONE });
  const chosen = selecting && selection.key === key ? selection.rows : NONE;
  const chosenIds = useMemo(() => new Set(chosen.keys()), [chosen]);
  const students = new Set([...chosen.values()].map((r) => r.person)).size;
  const [selectingAll, setSelectingAll] = useState(false);
  const select = (deals: Deal[], on: boolean) =>
    setSelection((was) => {
      const rows = new Map(was.key === key ? was.rows : NONE);
      for (const deal of deals) {
        if (on) rows.set(deal.id, rowOf(deal));
        else rows.delete(deal.id);
      }
      return { key, rows };
    });
  const selectAll = async () => {
    const at = key;
    setSelectingAll(true);
    try {
      // The table's own query, every page (R10).
      const deals = await everyDeal(dispatch, tableParams(funnel?.id, status, filters, 1));
      setSelection({ key: at, rows: new Map(deals.map((d) => [d.id, rowOf(d)])) });
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSelectingAll(false);
    }
  };
  const inviteSelected = () => {
    // The sample sends nothing: the press opens the upgrade (sis-24).
    if (sample) return void dispatch(setOpenPricingModal(true));
    setBulkOpen(true);
    void bulk.read([...chosen.values()]);
  };

  const ready = !funnelsError && !funnelsLoading && !noFunnel && setup === "done";
  const board = useDealBoardQuery(boardParams(funnel?.id ?? 0, filters), {
    skip: !ready || view !== "board" || !funnel,
  });
  const table = useListDealsQuery(tableParams(funnel?.id, status, filters, page), {
    skip: !ready || view !== "table",
  });
  // Another funnel's board never stands in for this one's.
  const shown = board.data?.pipeline.id === funnel?.id ? board.data : undefined;
  const count = view === "board" ? (shown ? boardCount(shown) : null) : (table.data?.count ?? null);

  const newButton = (size: "sm" | "default") => (
    <Button size={size} className="ibl-button-primary" onClick={() => setCreating({})}>
      <Plus data-icon="inline-start" aria-hidden /> {t("new")}
    </Button>
  );
  const loading = <LoadingScreen label={t("loading")} className="min-h-0 flex-1" />;
  const empty = (
    <EmptyState
      icon={<ClipboardList aria-hidden />}
      title={t("emptyTitle")}
      description={t("emptyDescription")}
      action={newButton("default")}
    />
  );
  const padded = (node: ReactNode) => (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4 md:p-6">{node}</div>
  );

  let content: ReactNode;
  if (funnelsError)
    content = padded(
      <EmptyState
        icon={<ClipboardList aria-hidden />}
        title={t("unavailableTitle")}
        description={apiErrorMessage(funnelsError, t("unavailable"))}
        action={
          <Button
            variant="outline"
            onClick={() => void (defaults.error ? defaults.refetch() : anyFunnel.refetch())}
          >
            {tc("tryAgain")}
          </Button>
        }
      />,
    );
  else if (funnelsLoading) content = loading;
  else if (noFunnel || setup !== "done")
    content = padded(
      <EmptyState
        icon={<ClipboardList aria-hidden />}
        title={ta("noFunnelTitle")}
        description={adminMode ? ta("noFunnelAdmin") : ta("noFunnelMember")}
        action={adminMode ? <SetUpAdmissions onState={setSetup} /> : undefined}
      />,
    );
  else if (view === "board")
    content = !funnel ? (
      padded(
        <EmptyState
          icon={<ClipboardList aria-hidden />}
          title={t("noDefaultTitle")}
          description={t("noDefault")}
        />,
      )
    ) : board.error ? (
      padded(<LoadError error={board.error} onRetry={() => void board.refetch()} />)
    ) : !shown ? (
      loading
    ) : !boardCount(shown) && !filtered && shown.stages.length ? (
      padded(empty)
    ) : (
      <DealBoard key={key} board={shown} filters={filters} />
    );
  else
    content = table.error ? (
      padded(<LoadError error={table.error} onRetry={() => void table.refetch()} />)
    ) : !table.data ? (
      loading
    ) : !table.data.count && !filtered ? (
      padded(empty)
    ) : table.data.results.length ? (
      <>
        {selecting &&
        table.data.count > chosen.size &&
        table.data.results.every((d) => chosen.has(d.id)) ? (
          <div className="border-b border-gray-100 bg-white px-4 py-1 md:px-6">
            <Button
              variant="ghost"
              size="xs"
              className="text-muted-foreground -ml-2"
              disabled={selectingAll}
              onClick={() => void selectAll()}
            >
              {ts("bulk.selectAll", { count: table.data.count })}
            </Button>
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-auto bg-white">
          <DealsTable
            deals={table.data.results}
            {...(selecting ? { selected: chosenIds, onSelect: select, showSis: true } : {})}
          />
        </div>
        <PaginationBar
          data={table.data}
          page={page}
          pageSize={TABLE_PAGE}
          onPageChange={(next) => setPaging({ key, page: next })}
          range={(from, to, total) => t("pageRange", { from, to, count: total })}
          className="border-t border-gray-100 bg-white px-4 py-2 md:px-6"
        />
      </>
    ) : (
      <p className="text-muted-foreground py-10 text-center text-sm">{t("noMatches")}</p>
    );

  return (
    <>
      <PageHeader
        icon={<ClipboardList />}
        title={tn("applications")}
        count={count}
        description={t("description")}
        actions={
          <>
            <ToggleGroup
              value={[view]}
              onValueChange={(value) => {
                const next = value[0];
                if (next !== "board" && next !== "table") return;
                localStorage.setItem(VIEW_KEY, next);
                setView(next);
              }}
              spacing={0}
              aria-label={t("views.label")}
              className="rounded-lg border border-[var(--border-color,#e5e7eb)] bg-white p-0.5"
            >
              <Tooltip>
                <TooltipTrigger
                  render={<ToggleGroupItem value="board" size="sm" aria-label={t("views.board")} />}
                >
                  <Kanban aria-hidden />
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("views.boardHint")}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={<ToggleGroupItem value="table" size="sm" aria-label={t("views.table")} />}
                >
                  <Table2 aria-hidden />
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("views.tableHint")}</TooltipContent>
              </Tooltip>
            </ToggleGroup>
            <Tooltip>
              <TooltipTrigger render={newButton("sm")} />
              <TooltipContent side="bottom">{t("newHint")}</TooltipContent>
            </Tooltip>
          </>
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
              <label htmlFor="applications-funnel" className="sr-only">
                {t("funnel")}
              </label>
              <FunnelSelect
                id="applications-funnel"
                value={funnel}
                onChange={setPicked}
                none={funnel ? undefined : t("pickFunnel")}
              />
            </div>
            {view === "table" ? (
              <SimpleSelect
                value={status}
                onChange={(next) => setStatus(next as DealStatus | "")}
                options={[
                  ...STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
                  { value: "", label: t("allStatuses") },
                ]}
                size="sm"
                className="w-36"
                aria-label={t("status")}
              />
            ) : null}
            <div className="w-44">
              <label htmlFor="applications-counselor" className="sr-only">
                {t("counselor")}
              </label>
              <OwnerSelect
                id="applications-counselor"
                value={owner}
                noneLabel={t("anyCounselor")}
                onChange={setOwner}
              />
            </div>
            <div className="w-40">
              <label htmlFor="applications-source" className="sr-only">
                {t("source")}
              </label>
              <SourceSelect
                id="applications-source"
                value={source}
                onChange={setSource}
                none={t("anySource")}
              />
            </div>
            <div className="w-36">
              <label htmlFor="applications-tag" className="sr-only">
                {t("tag")}
              </label>
              <TagSelect id="applications-tag" value={tag} onChange={setTag} />
            </div>
            {filtered ? (
              <Button variant="ghost" size="sm" onClick={clear}>
                {t("clear")}
              </Button>
            ) : null}
            {chosen.size ? (
              <Button variant="outline" size="sm" className="ml-auto" onClick={inviteSelected}>
                <UserPlus data-icon="inline-start" aria-hidden />{" "}
                {ts("bulk.button", { count: students })}
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {content}
        {(board.isFetching || table.isFetching) && (shown || table.data) ? (
          <output className="sr-only">{t("loading")}</output>
        ) : null}
      </div>

      <DealDialog
        open={!!creating}
        onOpenChange={(open) => {
          if (!open) setCreating(null);
        }}
        person={creating?.person}
        organization={creating?.organization}
        funnel={funnel}
      />
      <SisBulkDialog open={bulkOpen} onOpenChange={setBulkOpen} bulk={bulk} />
    </>
  );
}
