"use client";

import { useEffect, useState } from "react";
import { Plus, Radio, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { EmptyState } from "@/components/crm/empty-state";
import { InfoTip } from "@/components/crm/info-tip";
import { InlineText } from "@/components/crm/inline-field";
import { LoadError } from "@/components/crm/load-error";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { NO_NAME, NameCodeFields, type NameCode } from "@/components/crm/settings/name-code-fields";
import { slugify } from "@/components/crm/settings/utils";
import { LoadingScreen } from "@/components/loading-screen";
import {
  useCreateLeadSourceMutation,
  useDeleteLeadSourceMutation,
  useListLeadSourcesQuery,
  useUpdateLeadSourceMutation,
} from "@/lib/crm/api";
import { isTaken, toastApiError } from "@/lib/crm/errors";
import { formatDate } from "@/lib/crm/format";
import type { LeadSource } from "@/lib/crm/types";
import { changedFrom, useHoldsEdits } from "@/hooks/use-holds-edits";

// The page size `listLeadSources` asks for.
const PAGE_SIZE = 100;
const th =
  "text-muted-foreground h-9 border-b border-gray-100 px-4 text-left text-xs font-medium whitespace-nowrap";
const td = "border-b border-gray-100 px-4 py-1.5 align-middle";

/** Sources (FR-057): the platform's sources, paged by it; each renamed in place or deleted. */
export function LeadSourcesTab() {
  const t = useTranslations("settings.sources");
  const tc = useTranslations("common");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, isLoading, error, refetch } = useListLeadSourcesQuery({ page });

  const newButton = (
    <Button size="sm" className="ibl-button-primary" onClick={() => setCreating(true)}>
      <Plus data-icon="inline-start" aria-hidden /> {t("new")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground flex items-center gap-1 text-sm">
          {t("description")}
          <InfoTip label={t("tipLabel")}>{t("tip")}</InfoTip>
        </p>
        <Tooltip>
          <TooltipTrigger render={newButton} />
          <TooltipContent side="bottom">{t("newHint")}</TooltipContent>
        </Tooltip>
      </div>

      {isLoading ? (
        <LoadingScreen className="h-64 min-h-0 bg-transparent" />
      ) : error ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : !data?.count ? (
        <EmptyState
          icon={<Radio aria-hidden />}
          title={t("emptyTitle")}
          description={t("emptyDescription")}
          action={newButton}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th scope="col" className={th}>
                    {t("columns.name")}
                  </th>
                  <th scope="col" className={th}>
                    {t("columns.code")}
                  </th>
                  <th scope="col" className={th}>
                    {t("columns.created")}
                  </th>
                  <th scope="col" className={`${th} w-12`}>
                    <span className="sr-only">{tc("delete")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((source) => (
                  <SourceRow key={source.id} source={source} />
                ))}
              </tbody>
            </table>
          </div>
          {data.count > PAGE_SIZE ? (
            <PaginationBar
              data={data}
              page={page}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
              range={(from, to, count) => t("range", { from, to, count })}
              className="border-t border-gray-100 px-4 py-2"
            />
          ) : null}
        </div>
      )}

      <SourceDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function SourceRow({ source }: { source: LeadSource }) {
  const t = useTranslations("settings.sources");
  const tc = useTranslations("common");
  const [update] = useUpdateLeadSourceMutation();
  const [remove, { isLoading: removing }] = useDeleteLeadSourceMutation();
  const [confirming, setConfirming] = useState(false);

  const rename = async (value: string) => {
    // An empty name is not saved.
    if (!value.trim()) return;
    try {
      await update({ id: source.id, body: { name: value.trim() } }).unwrap();
    } catch (err) {
      toastApiError(err);
      throw err;
    }
  };

  return (
    <tr>
      <td className={`${td} min-w-48`}>
        <InlineText
          value={source.name}
          label={t("nameLabel")}
          placeholder={t("nameLabel")}
          maxLength={128}
          onSave={rename}
          className="text-sm font-medium text-gray-900"
        />
      </td>
      <td className={td}>
        <code className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-600">
          {source.code}
        </code>
      </td>
      <td className={`${td} text-muted-foreground text-xs whitespace-nowrap`}>
        {formatDate(source.created_at)}
      </td>
      <td className={`${td} text-right`}>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-gray-600 hover:text-gray-900"
                onClick={() => setConfirming(true)}
                aria-label={t("deleteLabel", { name: source.name })}
              />
            }
          >
            <Trash2 aria-hidden />
          </TooltipTrigger>
          <TooltipContent side="left">{t("deleteHint")}</TooltipContent>
        </Tooltip>
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={t("deleteTitle", { name: source.name })}
          description={t("deleteDescription")}
          confirmLabel={tc("delete")}
          destructive
          loading={removing}
          onConfirm={async () => {
            try {
              await remove(source.id).unwrap();
              setConfirming(false);
              toast.success(t("deleted"));
            } catch (err) {
              toastApiError(err);
            }
          }}
        />
      </td>
    </tr>
  );
}

/** New source (set-20): a name and its code, written from the name until typed. */
function SourceDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("settings.sources");
  const tc = useTranslations("common");
  const [create, { isLoading }] = useCreateLeadSourceMutation();
  const [fields, setFields] = useState<NameCode>(NO_NAME);
  const [touched, setTouched] = useState(false);
  const [taken, setTaken] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFields(NO_NAME);
    setTouched(false);
    setTaken(false);
  }, [open]);
  useHoldsEdits(open && changedFrom(NO_NAME, fields));

  const submit = async () => {
    setTouched(true);
    const name = fields.name.trim();
    const code = slugify(fields.code);
    if (!name || !code || isLoading) return;
    try {
      const source = await create({ name, code }).unwrap();
      toast.success(t("created", { name: source.name }));
      onOpenChange(false);
    } catch (err) {
      if (isTaken(err, "code")) setTaken(true);
      else toastApiError(err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{t("new")}</DialogTitle>
          <DialogDescription>{t("dialogDescription")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3.5 px-4 pb-4">
          <NameCodeFields
            id="source"
            value={fields}
            onChange={(next) => {
              setFields(next);
              setTaken(false);
            }}
            touched={touched}
            taken={taken}
            nameMax={128}
            placeholders={{ name: t("namePlaceholder"), code: t("codePlaceholder") }}
            onSubmit={() => void submit()}
          />
        </div>
        <DialogFooter className="mx-0 mb-0 rounded-b-xl">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            {tc("cancel")}
          </Button>
          <Button className="ibl-button-primary" onClick={() => void submit()} disabled={isLoading}>
            {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {t("create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
