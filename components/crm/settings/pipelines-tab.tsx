"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GitBranch, GripVertical, Plus, Star, Trash2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { EmptyState } from "@/components/crm/empty-state";
import { InfoTip } from "@/components/crm/info-tip";
import { InlineSelect, InlineText } from "@/components/crm/inline-field";
import { LoadError } from "@/components/crm/load-error";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { SimpleSelect } from "@/components/crm/simple-select";
import { NO_NAME, NameCodeFields, type NameCode } from "@/components/crm/settings/name-code-fields";
import { slugify } from "@/components/crm/settings/utils";
import { LoadingScreen } from "@/components/loading-screen";
import {
  useCreatePipelineMutation,
  useCreateStageMutation,
  useDeletePipelineMutation,
  useDeleteStageMutation,
  useListPipelinesQuery,
  useReorderStagesMutation,
  useUpdatePipelineMutation,
  useUpdateStageMutation,
} from "@/lib/crm/api";
import { isTaken, toastApiError } from "@/lib/crm/errors";
import { formatNumber, sortStages } from "@/lib/crm/format";
import {
  OUTCOMES,
  makeDefault,
  nextSortOrder,
  outcomeBody,
  outcomeOf,
  pickFunnel,
  staleDays,
  stillInUse,
  wholeNumber,
  type Outcome,
} from "@/lib/crm/pipelines";
import type { Pipeline, PipelineInput, PipelineStage, PipelineStageInput } from "@/lib/crm/types";
import { cn } from "@/lib/utils";
import { changedFrom, useHoldsEdits } from "@/hooks/use-holds-edits";

const PAGE_SIZE = 100;
const card = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white";
const code = "rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-600";

/** The one-default rule over the platform's PATCH. */
function useSetDefault() {
  const [update] = useUpdatePipelineMutation();
  return (id: number, on: boolean) => update({ id, body: { is_default: on } }).unwrap();
}

/** Funnels (FR-056): the platform's funnels, a page at a time, and the one picked in its editor. */
export function PipelinesTab() {
  const t = useTranslations("settings.funnels");
  const ts = useTranslations("settings.tabs");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const { data, isLoading, error, refetch } = useListPipelinesQuery({ page, page_size: PAGE_SIZE });
  const funnels = data?.results ?? [];
  const selected = pickFunnel(funnels, picked);
  const currentDefault = funnels.find((f) => f.is_default);

  if (isLoading) return <LoadingScreen className="h-96 min-h-0 bg-transparent" />;
  if (error) return <LoadError error={error} onRetry={() => void refetch()} />;

  const newFunnel = (
    <FunnelDialog
      open={creating}
      onOpenChange={setCreating}
      onCreated={setPicked}
      currentDefault={currentDefault}
    />
  );

  if (!data?.count)
    return (
      <>
        <EmptyState
          icon={<GitBranch aria-hidden />}
          title={t("emptyTitle")}
          description={t("emptyDescription")}
          action={
            <Button className="ibl-button-primary" onClick={() => setCreating(true)}>
              <Plus data-icon="inline-start" aria-hidden /> {t("new")}
            </Button>
          }
        />
        {newFunnel}
      </>
    );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div className={cn(card, "flex flex-col gap-2 p-2")}>
        <ul aria-label={ts("pipelines")} className="flex flex-col gap-1">
          {funnels.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => setPicked(f.id)}
                aria-current={f.id === selected?.id ? "true" : undefined}
                className={cn(
                  "flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors",
                  f.id === selected?.id ? "bg-[#eef6fc]" : "hover:bg-gray-50",
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={cn(
                      "truncate text-sm font-medium",
                      f.id === selected?.id ? "text-[#0058cc]" : "text-gray-900",
                    )}
                  >
                    {f.name}
                  </span>
                  {f.is_default ? (
                    <span className="rounded-full bg-gray-100 px-1.5 py-px text-[11px] font-medium text-gray-700">
                      {t("default")}
                    </span>
                  ) : null}
                </span>
                <span
                  className={cn(
                    "flex items-center gap-2 text-xs",
                    // The muted grey is 4.3:1 on the picked row's tint; the sidebar's grey keeps AA.
                    f.id === selected?.id ? "text-[#5f5f61]" : "text-muted-foreground",
                  )}
                >
                  <span className="truncate font-mono">{f.code}</span>
                  <span aria-hidden>·</span>
                  <span className="shrink-0">
                    {t("stageCount", { count: f.stages?.length ?? 0 })}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {data.count > PAGE_SIZE ? (
          <PaginationBar data={data} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
        ) : null}
        <Button
          variant="outline"
          size="sm"
          className="justify-start border-dashed"
          onClick={() => setCreating(true)}
        >
          <Plus data-icon="inline-start" aria-hidden /> {t("new")}
        </Button>
      </div>

      {selected ? (
        <FunnelEditor
          key={selected.id}
          funnel={selected}
          currentDefault={currentDefault}
          onDeleted={() => setPicked(null)}
        />
      ) : null}
      {newFunnel}
    </div>
  );
}

/** A funnel's name, code, default, stale days and stages (set-07 to set-10). */
function FunnelEditor({
  funnel,
  currentDefault,
  onDeleted,
}: {
  funnel: Pipeline;
  currentDefault?: Pipeline;
  onDeleted: () => void;
}) {
  const t = useTranslations("settings.funnels");
  const tc = useTranslations("common");
  const [update] = useUpdatePipelineMutation();
  const setDefault = useSetDefault();
  const [remove, { isLoading: removing }] = useDeletePipelineMutation();
  const [confirming, setConfirming] = useState(false);
  const [defaulting, setDefaulting] = useState(false);

  // A refusal says why and keeps the field open.
  const patch = async (body: PipelineInput) => {
    try {
      await update({ id: funnel.id, body }).unwrap();
    } catch (err) {
      toastApiError(err);
      throw err;
    }
  };

  const toDefault = async () => {
    setDefaulting(true);
    try {
      await makeDefault(setDefault, funnel, currentDefault);
      toast.success(t("madeDefault", { name: funnel.name }));
    } catch (err) {
      toastApiError(err);
    } finally {
      setDefaulting(false);
    }
  };

  return (
    <section aria-label={funnel.name} className="flex min-w-0 flex-col gap-4">
      <div className={cn(card, "p-4")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="max-w-md">
              <InlineText
                value={funnel.name}
                label={t("nameLabel")}
                placeholder={t("nameLabel")}
                maxLength={255}
                // An empty name is not saved.
                onSave={(v) => (v.trim() ? patch({ name: v.trim() }) : undefined)}
                className="text-lg font-semibold text-gray-900"
              />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <code className={code}>{funnel.code}</code>
              {funnel.is_default ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700">
                  <Star className="size-3" aria-hidden /> {t("defaultFunnel")}
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {funnel.is_default ? null : (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={defaulting}
                      onClick={() => void toDefault()}
                    />
                  }
                >
                  {defaulting ? (
                    <Spinner size="sm" className="size-3.5 text-current" />
                  ) : (
                    <Star data-icon="inline-start" aria-hidden />
                  )}
                  {t("makeDefault")}
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("makeDefaultHint")}</TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-gray-600 hover:text-gray-900"
                    onClick={() => setConfirming(true)}
                  />
                }
              >
                <Trash2 data-icon="inline-start" aria-hidden /> {tc("delete")}
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("deleteHint")}</TooltipContent>
            </Tooltip>
          </div>
        </div>

        <dl className="mt-4 grid gap-3 border-t border-gray-100 pt-3 sm:grid-cols-2">
          <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2">
            <dt className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
              {t("staleAfter")}
              <InfoTip label={t("staleAbout")}>{t("staleTip")}</InfoTip>
            </dt>
            <dd className="flex items-center gap-1.5 text-sm text-gray-900">
              <div className="w-20">
                <InlineText
                  value={String(funnel.rotten_days ?? 30)}
                  type="number"
                  label={t("staleLabel")}
                  placeholder="30"
                  onSave={(v) => {
                    const days = staleDays(v);
                    if (days !== null) return patch({ rotten_days: days });
                    toast.error(t("staleInvalid"));
                    throw new RangeError(v);
                  }}
                />
              </div>
              <span className="text-muted-foreground text-xs">{t("staleUnit")}</span>
            </dd>
          </div>
          <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2">
            <dt className="text-muted-foreground text-xs font-medium">{t("stages")}</dt>
            <dd className="text-sm text-gray-900">{formatNumber(funnel.stages?.length ?? 0)}</dd>
          </div>
        </dl>
      </div>

      <StagesEditor funnel={funnel} />

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("deleteTitle", { name: funnel.name })}
        description={t("deleteDescription")}
        confirmLabel={t("deleteConfirm")}
        destructive
        loading={removing}
        onConfirm={async () => {
          try {
            await remove(funnel.id).unwrap();
            setConfirming(false);
            onDeleted();
            toast.success(t("deleted"));
          } catch (err) {
            // Nothing to retry while records sit in it: the toast says what to do first.
            if (stillInUse(err)) {
              setConfirming(false);
              toast.error(t("inUse"));
            } else toastApiError(err);
          }
        }}
      />
    </section>
  );
}

/** The funnel's stages in its order, reordered by mouse or keyboard (set-11 to set-16). */
function StagesEditor({ funnel }: { funnel: Pipeline }) {
  const t = useTranslations("settings.stages");
  const [reorder, { isLoading: reordering }] = useReorderStagesMutation();
  const [adding, setAdding] = useState(false);
  const stages = useMemo(() => sortStages(funnel.stages ?? []), [funnel.stages]);
  // A drag's order, shown until the platform's own arrives; a refusal puts the old one back.
  const [moved, setMoved] = useState<{ from: PipelineStage[]; order: PipelineStage[] } | null>(
    null,
  );
  const order = moved?.from === stages ? moved.order : stages;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id || reordering) return;
    const next = arrayMove(
      order,
      order.findIndex((s) => s.id === active.id),
      order.findIndex((s) => s.id === over.id),
    );
    setMoved({ from: stages, order: next });
    try {
      await reorder({ pipeline: funnel.id, order: next.map((s) => s.id) }).unwrap();
      toast.success(t("orderSaved"));
    } catch (err) {
      setMoved(null);
      toastApiError(err);
    }
  };

  // What a screen reader hears while a stage moves.
  const nameOf = (id: UniqueIdentifier) => order.find((s) => s.id === id)?.name ?? "";
  const place = (id: UniqueIdentifier) => ({
    position: order.findIndex((s) => s.id === id) + 1,
    count: order.length,
  });
  const announcements: Announcements = {
    onDragStart: ({ active }) => t("drag.picked", { name: nameOf(active.id) }),
    onDragOver: ({ active, over }) =>
      over ? t("drag.over", { name: nameOf(active.id), ...place(over.id) }) : undefined,
    onDragEnd: ({ active, over }) =>
      over ? t("drag.dropped", { name: nameOf(active.id), ...place(over.id) }) : undefined,
    onDragCancel: ({ active }) => t("drag.cancelled", { name: nameOf(active.id) }),
  };

  return (
    <div className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="text-sm font-semibold text-gray-900">{t("title")}</h2>
          <span className="text-muted-foreground text-xs">{t("reorderHint")}</span>
          {reordering ? <Spinner size="sm" className="text-muted-foreground size-3.5" /> : null}
        </div>
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
          <Plus data-icon="inline-start" aria-hidden /> {t("add")}
        </Button>
      </div>

      {order.length === 0 ? (
        <p className="text-muted-foreground p-8 text-center text-sm">{t("empty")}</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={(e) => void onDragEnd(e)}
          accessibility={{
            announcements,
            screenReaderInstructions: { draggable: t("drag.instructions") },
          }}
        >
          <SortableContext items={order.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <ul className="divide-y divide-gray-100">
              {order.map((stage) => (
                <StageRow key={stage.id} stage={stage} funnelId={funnel.id} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      <StageDialog
        open={adding}
        onOpenChange={setAdding}
        funnelId={funnel.id}
        sortOrder={nextSortOrder(stages)}
      />
    </div>
  );
}

/** A stage: its handle, name, code, probability with its bar, outcome and Delete (set-12, set-13). */
function StageRow({ stage, funnelId }: { stage: PipelineStage; funnelId: number }) {
  const t = useTranslations("settings.stages");
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stage.id,
  });
  const [update] = useUpdateStageMutation();
  const [remove, { isLoading: removing }] = useDeleteStageMutation();
  const [confirming, setConfirming] = useState(false);
  const probability = Math.max(0, Math.min(100, stage.probability ?? 0));

  // A refusal says why; a field stays open, a select shows the platform's value again.
  const patch = async (body: PipelineStageInput) => {
    try {
      await update({ pipeline: funnelId, id: stage.id, body }).unwrap();
    } catch (err) {
      toastApiError(err);
      throw err;
    }
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 bg-white px-3 py-2.5",
        isDragging && "relative z-10 rounded-lg shadow-[0_6px_16px_rgba(16,24,40,0.12)]",
      )}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              className="shrink-0 cursor-grab touch-none rounded p-1 text-gray-500 hover:text-gray-900 active:cursor-grabbing"
              aria-label={t("reorderLabel", { name: stage.name })}
              {...attributes}
              {...listeners}
            />
          }
        >
          <GripVertical className="size-4" aria-hidden />
        </TooltipTrigger>
        <TooltipContent side="right">{t("dragHint")}</TooltipContent>
      </Tooltip>

      <div className="min-w-40 flex-1">
        <InlineText
          value={stage.name}
          label={t("nameLabel")}
          placeholder={t("nameLabel")}
          maxLength={255}
          onSave={(v) => (v.trim() ? patch({ name: v.trim() }) : undefined)}
          className="text-sm font-medium text-gray-900"
        />
      </div>

      {/* The controls wrap as one group, so every row breaks at the same place. */}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
        <code className={cn(code, "shrink-0")}>{stage.code}</code>
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="w-16">
            <InlineText
              value={String(probability)}
              type="number"
              label={t("probabilityLabel", { name: stage.name })}
              placeholder="0"
              onSave={(v) => {
                const n = wholeNumber(v, 0, 100);
                if (n !== null) return patch({ probability: n });
                toast.error(t("probabilityInvalid"));
                throw new RangeError(v);
              }}
            />
          </div>
          <span className="text-muted-foreground text-xs">%</span>
          <InfoTip label={t("probabilityAbout")}>{t("probabilityTip")}</InfoTip>
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-100" aria-hidden>
            <div className="h-full rounded-full bg-gray-400" style={{ width: `${probability}%` }} />
          </div>
        </div>
        <div className="w-36 shrink-0">
          <InlineSelect
            value={outcomeOf(stage)}
            options={OUTCOMES.map((o) => ({ value: o, label: t(`outcomes.${o}`) }))}
            onSave={(v) => patch(outcomeBody(v as Outcome))}
            label={t("outcomeLabel", { name: stage.name })}
          />
        </div>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="shrink-0 text-gray-600 hover:text-gray-900"
                onClick={() => setConfirming(true)}
                aria-label={t("deleteLabel", { name: stage.name })}
              />
            }
          >
            <Trash2 aria-hidden />
          </TooltipTrigger>
          <TooltipContent side="left">{t("deleteHint")}</TooltipContent>
        </Tooltip>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("deleteTitle", { name: stage.name })}
        description={t("deleteDescription")}
        confirmLabel={t("deleteConfirm")}
        destructive
        loading={removing}
        onConfirm={async () => {
          try {
            await remove({ pipeline: funnelId, id: stage.id }).unwrap();
            setConfirming(false);
            toast.success(t("deleted"));
          } catch (err) {
            // Nothing to retry while records sit in it: the toast says what to do first.
            if (stillInUse(err)) {
              setConfirming(false);
              toast.error(t("inUse"));
            } else toastApiError(err);
          }
        }}
      />
    </li>
  );
}

/** New funnel (set-15): name, code, stale days and whether it becomes the default. */
function FunnelDialog({
  open,
  onOpenChange,
  onCreated,
  currentDefault,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (id: number) => void;
  currentDefault?: Pipeline;
}) {
  const t = useTranslations("settings.funnels");
  const tc = useTranslations("common");
  const [create, { isLoading }] = useCreatePipelineMutation();
  const setDefault = useSetDefault();
  const [fields, setFields] = useState<NameCode>(NO_NAME);
  const [days, setDays] = useState("30");
  const [isDefault, setIsDefault] = useState(false);
  const [touched, setTouched] = useState(false);
  const [taken, setTaken] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFields(NO_NAME);
    setDays("30");
    setIsDefault(false);
    setTouched(false);
    setTaken(false);
  }, [open]);
  useHoldsEdits(
    open &&
      changedFrom({ fields: NO_NAME, days: "30", isDefault: false }, { fields, days, isDefault }),
  );

  const rotten = staleDays(days);

  const submit = async () => {
    setTouched(true);
    const name = fields.name.trim();
    const slug = slugify(fields.code);
    if (!name || !slug || rotten === null || isLoading) return;
    let funnel: Pipeline;
    try {
      // The platform keeps one default: with another in place, this one is swapped in below.
      funnel = await create({
        name,
        code: slug,
        rotten_days: rotten,
        is_default: isDefault && !currentDefault,
      }).unwrap();
    } catch (err) {
      if (isTaken(err, "code")) setTaken(true);
      else toastApiError(err);
      return;
    }
    toast.success(t("created", { name: funnel.name }));
    onCreated(funnel.id);
    onOpenChange(false);
    if (!isDefault || !currentDefault) return;
    try {
      await makeDefault(setDefault, funnel, currentDefault);
    } catch (err) {
      toastApiError(err);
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
            id="funnel"
            value={fields}
            onChange={(next) => {
              setFields(next);
              setTaken(false);
            }}
            touched={touched}
            taken={taken}
            nameMax={255}
            placeholders={{ name: t("namePlaceholder"), code: t("codePlaceholder") }}
            onSubmit={() => void submit()}
          />
          <div className="grid gap-1.5">
            <div className="flex items-center gap-1">
              <Label htmlFor="funnel-stale">{t("staleDays")}</Label>
              <InfoTip label={t("staleAbout")}>{t("staleTip")}</InfoTip>
            </div>
            <Input
              id="funnel-stale"
              type="number"
              min={0}
              step={1}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="h-8 w-28 text-sm"
              aria-invalid={touched && rotten === null}
              aria-describedby={touched && rotten === null ? "funnel-stale-problem" : undefined}
            />
            {touched && rotten === null ? (
              <p id="funnel-stale-problem" className="text-destructive text-xs">
                {t("staleInvalid")}
              </p>
            ) : null}
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-color,#e5e7eb)] px-3 py-2">
            <div>
              <p className="text-sm font-medium text-gray-900">{t("makeItDefault")}</p>
              <p className="text-muted-foreground text-xs">{t("makeItDefaultHint")}</p>
            </div>
            <Switch
              checked={isDefault}
              onCheckedChange={setIsDefault}
              aria-label={t("makeItDefault")}
            />
          </div>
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

/** Add stage (set-14): name, code, probability (50) and outcome, appended to the funnel. */
function StageDialog({
  open,
  onOpenChange,
  funnelId,
  sortOrder,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  funnelId: number;
  sortOrder: number;
}) {
  const t = useTranslations("settings.stages");
  const tc = useTranslations("common");
  const [create, { isLoading }] = useCreateStageMutation();
  const [fields, setFields] = useState<NameCode>(NO_NAME);
  const [chance, setChance] = useState("50");
  const [outcome, setOutcome] = useState<Outcome>("open");
  const [touched, setTouched] = useState(false);
  const [taken, setTaken] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFields(NO_NAME);
    setChance("50");
    setOutcome("open");
    setTouched(false);
    setTaken(false);
  }, [open]);
  useHoldsEdits(
    open &&
      changedFrom({ fields: NO_NAME, chance: "50", outcome: "open" }, { fields, chance, outcome }),
  );

  const probability = wholeNumber(chance, 0, 100);

  const submit = async () => {
    setTouched(true);
    const name = fields.name.trim();
    const slug = slugify(fields.code);
    if (!name || !slug || probability === null || isLoading) return;
    try {
      await create({
        pipeline: funnelId,
        body: { name, code: slug, probability, sort_order: sortOrder, ...outcomeBody(outcome) },
      }).unwrap();
      toast.success(t("added"));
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
          <DialogTitle>{t("add")}</DialogTitle>
          <DialogDescription>{t("dialogDescription")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3.5 px-4 pb-4">
          <NameCodeFields
            id="stage"
            value={fields}
            onChange={(next) => {
              setFields(next);
              setTaken(false);
            }}
            touched={touched}
            taken={taken}
            nameMax={255}
            placeholders={{ name: t("namePlaceholder"), code: t("codePlaceholder") }}
            onSubmit={() => void submit()}
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="grid content-start gap-1.5">
              <Label htmlFor="stage-probability">{t("probability")}</Label>
              <Input
                id="stage-probability"
                type="number"
                min={0}
                max={100}
                step={1}
                value={chance}
                onChange={(e) => setChance(e.target.value)}
                className="h-8 text-sm"
                aria-invalid={touched && probability === null}
                aria-describedby={
                  touched && probability === null ? "stage-probability-problem" : undefined
                }
              />
              {touched && probability === null ? (
                <p id="stage-probability-problem" className="text-destructive text-xs">
                  {t("probabilityInvalid")}
                </p>
              ) : null}
            </div>
            <div className="grid content-start gap-1.5">
              <Label htmlFor="stage-outcome">{t("outcome")}</Label>
              <SimpleSelect
                id="stage-outcome"
                value={outcome}
                onChange={(v) => setOutcome(v as Outcome)}
                options={OUTCOMES.map((o) => ({ value: o, label: t(`outcomes.${o}`) }))}
                size="sm"
              />
            </div>
          </div>
        </div>
        <DialogFooter className="mx-0 mb-0 rounded-b-xl">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            {tc("cancel")}
          </Button>
          <Button className="ibl-button-primary" onClick={() => void submit()} disabled={isLoading}>
            {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {t("add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
