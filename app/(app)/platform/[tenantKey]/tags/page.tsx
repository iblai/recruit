"use client";

import { useState } from "react";
import { Plus, Search, Tag as TagIcon, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { EmptyState } from "@/components/crm/empty-state";
import { InlineText } from "@/components/crm/inline-field";
import { LoadError } from "@/components/crm/load-error";
import { PageHeader } from "@/components/crm/page-header";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { TagChip } from "@/components/crm/tag-chip";
import { TagColorPicker, isValidHex, nextTagColor } from "@/components/crm/tags/tag-color-picker";
import { TagDialog } from "@/components/crm/tags/tag-dialog";
import { LoadingScreen } from "@/components/loading-screen";
import { useDebounced } from "@/hooks/use-debounced";
import { useDeleteTagMutation, useListTagsQuery, useUpdateTagMutation } from "@/lib/crm/api";
import { isTaken, toastApiError } from "@/lib/crm/errors";
import { formatDate } from "@/lib/crm/format";
import type { Tag } from "@/lib/crm/types";

const PAGE_SIZE = 100;

/** Tags (US20): one shared list, searched and paged by the platform. */
export default function TagsPage() {
  const t = useTranslations("tags");
  const tn = useTranslations("nav");
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim());
  const [paging, setPaging] = useState({ query: "", page: 1 });
  // A new search starts on its first page.
  const page = paging.query === query ? paging.page : 1;
  const [creating, setCreating] = useState(false);
  const { data, isLoading, error, refetch } = useListTagsQuery({
    page,
    page_size: PAGE_SIZE,
    name: query || undefined,
  });

  const newButton = (
    <Button size="sm" className="ibl-button-primary" onClick={() => setCreating(true)}>
      <Plus data-icon="inline-start" aria-hidden /> {t("new")}
    </Button>
  );

  return (
    <>
      <PageHeader
        icon={<TagIcon />}
        title={tn("tags")}
        count={data?.count ?? null}
        description={t("description")}
        actions={
          <Tooltip>
            <TooltipTrigger render={newButton} />
            <TooltipContent side="bottom">{t("newHint")}</TooltipContent>
          </Tooltip>
        }
        toolbar={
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
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        {isLoading ? (
          <LoadingScreen className="min-h-0 flex-1" />
        ) : error ? (
          <div className="flex flex-1 flex-col p-4 md:p-6">
            <LoadError error={error} onRetry={() => void refetch()} />
          </div>
        ) : !data?.results.length ? (
          <div className="flex flex-1 flex-col p-4 md:p-6">
            <EmptyState
              icon={<TagIcon aria-hidden />}
              title={query ? t("noMatchTitle") : t("emptyTitle")}
              description={query ? t("noMatchDescription") : t("emptyDescription")}
              action={newButton}
            />
          </div>
        ) : (
          <>
            <ul className="grid flex-1 content-start gap-3 p-4 sm:grid-cols-2 md:p-6 lg:grid-cols-3 2xl:grid-cols-4">
              {data.results.map((tag) => (
                <TagCard key={tag.id} tag={tag} />
              ))}
            </ul>
            <PaginationBar
              data={data}
              page={page}
              pageSize={PAGE_SIZE}
              onPageChange={(next) => setPaging({ query, page: next })}
              className="border-t border-gray-100 bg-white px-4 py-2 md:px-6"
            />
          </>
        )}
      </div>

      <TagDialog
        open={creating}
        onOpenChange={setCreating}
        defaultColor={nextTagColor(data?.count ?? 0)}
      />
    </>
  );
}

function TagCard({ tag }: { tag: Tag }) {
  const t = useTranslations("tags");
  const tm = useTranslations("crm");
  const [update] = useUpdateTagMutation();
  const [remove, { isLoading: removing }] = useDeleteTagMutation();
  const [confirming, setConfirming] = useState(false);
  const [taken, setTaken] = useState(false);
  const color = isValidHex(tag.color) ? tag.color : "#888888";

  const rename = async (value: string) => {
    const name = value.trim();
    // An empty name is not saved.
    if (!name || name === tag.name) return;
    try {
      await update({ id: tag.id, body: { name } }).unwrap();
      setTaken(false);
    } catch (err) {
      if (isTaken(err)) setTaken(true);
      else toastApiError(err);
      throw err;
    }
  };

  const recolor = async (next: string) => {
    try {
      await update({ id: tag.id, body: { color: next } }).unwrap();
    } catch (err) {
      toastApiError(err);
    }
  };

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-3.5">
      <div className="flex items-start gap-2.5">
        <TagColorPicker
          color={color}
          onChange={(next) => void recolor(next)}
          label={t("changeColor", { name: tag.name })}
        />
        <div className="min-w-0 flex-1">
          <InlineText
            value={tag.name}
            onSave={rename}
            label={t("nameLabel")}
            placeholder={t("untitled")}
            maxLength={64}
            className="text-sm font-medium text-gray-900"
          />
          {taken ? <p className="text-destructive px-1.5 text-xs">{tm("taken")}</p> : null}
          <p className="text-muted-foreground mt-0.5 px-1.5 text-xs">
            {t("created", { date: formatDate(tag.created_at) })}
          </p>
        </div>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-gray-500 hover:text-gray-900"
                onClick={() => setConfirming(true)}
                aria-label={t("deleteLabel", { name: tag.name })}
              />
            }
          >
            <Trash2 aria-hidden />
          </TooltipTrigger>
          <TooltipContent>{t("deleteHint")}</TooltipContent>
        </Tooltip>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5">
        <TagChip tag={{ name: tag.name, color }} />
        <span className="text-muted-foreground font-mono text-xs uppercase">{color}</span>
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("deleteTitle", { name: tag.name })}
        description={t("deleteDescription")}
        confirmLabel={t("deleteConfirm")}
        destructive
        loading={removing}
        onConfirm={async () => {
          try {
            await remove(tag.id).unwrap();
            setConfirming(false);
            toast.success(t("deleted"));
          } catch (err) {
            toastApiError(err);
          }
        }}
      />
    </li>
  );
}
