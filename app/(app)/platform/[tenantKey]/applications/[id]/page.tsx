"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CircleAlert,
  CircleX,
  ClipboardList,
  GraduationCap,
  MoreHorizontal,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ActivityTimeline } from "@/components/crm/activity-timeline";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { EmptyState } from "@/components/crm/empty-state";
import { FieldRow, InlineSelect, InlineText } from "@/components/crm/inline-field";
import { OwnerSelect } from "@/components/crm/owner-select";
import { TagPicker } from "@/components/crm/tag-picker";
import { StageName, StatusChip } from "@/components/crm/deals/deals-table";
import { SourceSelect } from "@/components/crm/deals/pickers";
import { useStageMoves, type RunMove } from "@/components/crm/deals/stage-moves";
import { StageStepper } from "@/components/crm/deals/stage-stepper";
import { SchoolSelect } from "@/components/crm/people/school-select";
import { LoadingScreen } from "@/components/loading-screen";
import { SisInviteButton } from "@/components/recruit/sis/sis-invite-button";
import { SisStatusItem } from "@/components/recruit/sis/sis-status";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import {
  errorStatus,
  useDeleteDealMutation,
  useGetDealQuery,
  useGetLeadSourceQuery,
  useGetPipelineQuery,
  usePatchMetadataMutation,
  useUpdateDealMutation,
} from "@/lib/crm/api";
import { currencies, openStages, programLine } from "@/lib/crm/deals";
import { apiErrorMessage, toastApiError } from "@/lib/crm/errors";
import {
  dealValue,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatRelative,
  isOverdue,
} from "@/lib/crm/format";
import type { Deal, DealInput } from "@/lib/crm/types";
import { applicationFields } from "@/lib/recruit/admissions";
import { metaPatch, readMeta, type MetaField } from "@/lib/recruit/fields";
import { sisBlock } from "@/lib/recruit/sis";
import { useSisStatus } from "@/lib/recruit/use-sis";
import { cn } from "@/lib/utils";

const CARD = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white";
const QUIET = "h-8 border-transparent bg-transparent text-sm shadow-none hover:bg-gray-50";

/** A write whose refusal the caller already showed. */
const quietly = (save: Promise<unknown>) => void save.catch(() => {});

/** An application's record (app-28 to app-39): what the platform holds, edited in place. */
export default function ApplicationPage() {
  const t = useTranslations("applications.record");
  const tn = useTranslations("nav");
  const tc = useTranslations("common");
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);
  const known = Number.isInteger(id) && id > 0;
  const { href } = useSession();
  const { data: deal, error, refetch } = useGetDealQuery(id, { skip: !known });

  useBreadcrumbs([
    { label: tn("applications"), href: href("/applications") },
    ...(deal ? [{ label: deal.title }] : []),
  ]);

  const gone = !known || errorStatus(error) === 404;
  if (gone || (error && !deal))
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4 md:p-6">
        <EmptyState
          level={1}
          icon={gone ? <ClipboardList aria-hidden /> : <CircleAlert aria-hidden />}
          title={gone ? t("notFoundTitle") : t("failedTitle")}
          description={gone ? t("notFound") : apiErrorMessage(error)}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {gone ? null : (
                <Button variant="outline" onClick={() => void refetch()}>
                  {tc("tryAgain")}
                </Button>
              )}
              <Button variant="outline" render={<Link href={href("/applications")} />}>
                <ArrowLeft data-icon="inline-start" aria-hidden /> {t("back")}
              </Button>
            </div>
          }
        />
      </div>
    );
  if (!deal) return <LoadingScreen label={t("loading")} className="min-h-0 flex-1" />;
  return <Record deal={deal} />;
}

/** The student's SIS status on the record: on an enrolled application, and on the others once Invited or In the SIS (FR-A06). */
function useRecordSis(deal: Deal) {
  const { status, person, isLoading, error } = useSisStatus(deal.person);
  const shown = deal.status === "won" || (!!status && status.kind !== "not-invited");
  const block = person && status ? sisBlock(deal, person, status) : null;
  return {
    isLoading,
    item: error || shown ? <SisStatusItem status={status} error={error} /> : null,
    // Never while it loads or after a failed read (sis-35).
    invite:
      person && status && (block === null || block === "no-email" || block === "do-not-contact") ? (
        <SisInviteButton deal={deal} person={person} block={block} />
      ) : null,
  };
}

function Record({ deal }: { deal: Deal }) {
  const t = useTranslations("applications.record");
  const ta = useTranslations("applications");
  const tc = useTranslations("common");
  const router = useRouter();
  const { href } = useSession();
  const [update] = useUpdateDealMutation();
  const [patchMetadata] = usePatchMetadataMutation();
  const [remove, { isLoading: removing }] = useDeleteDealMutation();
  const funnel = useGetPipelineQuery(deal.pipeline);
  const source = useGetLeadSourceQuery(deal.source ?? 0, { skip: !deal.source });
  const [deleting, setDeleting] = useState(false);
  const [now] = useState(() => new Date());

  const run: RunMove = async (_deal, _stage, request, done) => {
    try {
      await request();
      toast.success(done);
      return true;
    } catch (err) {
      toastApiError(err, ta("moves.moveFailed"));
      return false;
    }
  };
  const moves = useStageMoves(run);
  const sis = useRecordSis(deal);

  /** Saves a change; a refusal says why and rejects, so an edited field stays open. */
  const save = async (body: DealInput) => {
    try {
      await update({ id: deal.id, body }).unwrap();
    } catch (err) {
      toastApiError(err, t("saveFailed"));
      throw err;
    }
  };
  const saveMeta = async (patch: Record<string, unknown>) => {
    try {
      await patchMetadata({ kind: "deals", id: deal.id, patch }).unwrap();
    } catch (err) {
      toastApiError(err, t("saveFailed"));
      throw err;
    }
  };

  const stages = funnel.currentData?.stages ?? [];
  const reopenIn = openStages(stages)[0];
  const closed = deal.status !== "open";
  const overdue = isOverdue(deal.expected_close_date, deal.status);
  const program = programLine(deal.metadata);
  const tuition = dealValue(deal);
  const date = formatDate(deal.expected_close_date);

  // The page waits for the status as it waits for the record.
  if (sis.isLoading) return <LoadingScreen label={t("loading")} className="min-h-0 flex-1" />;
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4 md:p-6">
      <div className="mx-auto flex w-full max-w-[96rem] flex-col gap-4">
        <header className={cn(CARD, "p-4 md:p-5")}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            {/* 16rem before the actions wrap under it: a phone's title isn't squeezed to a letter a line. */}
            <div className="min-w-0 flex-1 basis-64">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="min-w-0 text-lg font-semibold text-gray-900">
                  <InlineText
                    value={deal.title}
                    label={t("titleLabel")}
                    placeholder={t("untitled")}
                    maxLength={255}
                    // An empty title keeps the old one.
                    onSave={(v) => (v.trim() ? save({ title: v.trim() }) : undefined)}
                  />
                </h1>
                <StatusChip status={deal.status} />
              </div>
              {program ? <p className="mt-0.5 text-sm text-gray-700">{program}</p> : null}
              {tuition > 0 ? (
                <p className="mt-0.5 text-sm text-gray-700">
                  {t("tuitionLine", { amount: formatCurrency(deal.lead_value, deal.currency) })}
                </p>
              ) : null}
              <div className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <Link
                  href={href(`/prospects/${deal.person}`)}
                  className="text-gray-900 underline-offset-4 hover:underline"
                >
                  {deal.person_name}
                </Link>
                {deal.organization ? (
                  <Link
                    href={href(`/schools/${deal.organization}`)}
                    className="text-gray-900 underline-offset-4 hover:underline"
                  >
                    {deal.organization_name}
                  </Link>
                ) : null}
                {funnel.currentData ? <span>{funnel.currentData.name}</span> : null}
                {deal.expected_close_date ? (
                  <span className={cn(overdue && "font-medium text-rose-700")}>
                    {overdue ? t("deadlinePassed", { date }) : t("decideBy", { date })}
                  </span>
                ) : null}
                {sis.item}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {sis.invite}
              {closed ? (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!reopenIn || moves.busy}
                        focusableWhenDisabled
                        onClick={() => reopenIn && moves.move(deal, reopenIn)}
                      />
                    }
                  >
                    <RotateCcw data-icon="inline-start" aria-hidden /> {t("reopen")}
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    {reopenIn ? t("reopenHint", { stage: reopenIn.name }) : t("reopenNone")}
                  </TooltipContent>
                </Tooltip>
              ) : (
                <>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={moves.busy}
                          onClick={() => moves.enroll(deal)}
                        />
                      }
                    >
                      <GraduationCap data-icon="inline-start" aria-hidden /> {t("enroll")}
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{t("enrollHint")}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={moves.busy}
                          onClick={() => moves.withdraw(deal)}
                        />
                      }
                    >
                      <CircleX data-icon="inline-start" aria-hidden /> {t("withdraw")}
                    </TooltipTrigger>
                    <TooltipContent side="bottom">{t("withdrawHint")}</TooltipContent>
                  </Tooltip>
                </>
              )}
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <DropdownMenuTrigger
                        render={
                          <Button variant="outline" size="icon-sm" aria-label={tc("moreActions")} />
                        }
                      />
                    }
                  >
                    <MoreHorizontal aria-hidden />
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t("moreHint")}</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
                    <Trash2 aria-hidden /> {t("delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          {stages.length ? (
            <div className="mt-4 border-t border-gray-100 pt-3">
              <StageStepper
                stages={stages}
                current={deal.stage}
                status={deal.status}
                onSelect={(stage) => moves.move(deal, stage)}
                disabled={moves.busy}
              />
            </div>
          ) : null}
        </header>

        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start">
          <section className={cn(CARD, "p-4")} aria-labelledby="application-details">
            <h2
              id="application-details"
              className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase"
            >
              {t("details")}
            </h2>
            <dl className="divide-y divide-gray-100">
              <FieldRow label={t("prospect")}>
                <Link
                  href={href(`/prospects/${deal.person}`)}
                  className="inline-block py-1 text-gray-900 underline-offset-4 hover:underline"
                >
                  {deal.person_name}
                </Link>
              </FieldRow>
              <FieldRow label={t("school")} hint={t("schoolHint")}>
                <SchoolSelect
                  value={deal.organization ?? null}
                  name={deal.organization_name}
                  onChange={(school) => quietly(save({ organization: school?.id ?? null }))}
                />
                {deal.organization ? (
                  <Link
                    href={href(`/schools/${deal.organization}`)}
                    className="mt-1 inline-block text-xs text-gray-700 underline underline-offset-4 hover:text-gray-900"
                  >
                    {t("openSchool")}
                  </Link>
                ) : null}
              </FieldRow>
              <FieldRow label={t("funnel")}>
                <span className="inline-block py-1 text-gray-700">
                  {funnel.currentData?.name ?? "—"}
                </span>
              </FieldRow>
              <FieldRow label={t("stage")} hint={t("stageHint")}>
                <span className="inline-block py-1 text-gray-700">
                  <StageName pipeline={deal.pipeline} stage={deal.stage} />
                </span>
              </FieldRow>
              <FieldRow label={t("counselor")} hint={t("counselorHint")}>
                <OwnerSelect
                  value={deal.owner ?? null}
                  onChange={(owner) => quietly(save({ owner }))}
                />
              </FieldRow>
              <FieldRow label={t("source")} hint={t("sourceHint")}>
                <SourceSelect
                  value={
                    deal.source ? { id: deal.source, name: source.currentData?.name ?? "" } : null
                  }
                  onChange={(picked) => quietly(save({ source: picked?.id ?? null }))}
                  none={ta("dialog.noSource")}
                />
              </FieldRow>
              <FieldRow label={t("deadline")} hint={t("deadlineHint")}>
                <DateField
                  value={deal.expected_close_date ?? ""}
                  label={t("deadline")}
                  className={cn(overdue && "font-medium text-rose-700")}
                  onSave={(v) => save({ expected_close_date: v || null })}
                />
              </FieldRow>
              <FieldRow label={t("tuition")} hint={t("tuitionHint")}>
                <InlineText
                  value={tuition > 0 ? deal.lead_value : ""}
                  type="number"
                  label={t("tuition")}
                  placeholder={t("notEstimated")}
                  // The platform keeps no empty amount: cleared, it holds 0, which reads as none.
                  onSave={(v) => save({ lead_value: v.trim() ? String(Number(v)) : "0" })}
                  link={(v) => (
                    <span className="tabular-nums">{formatCurrency(v, deal.currency)}</span>
                  )}
                />
              </FieldRow>
              <FieldRow label={t("currency")}>
                <InlineSelect
                  value={deal.currency ?? ""}
                  options={currencies(deal.currency).map((c) => ({ value: c, label: c }))}
                  label={t("currency")}
                  onSave={(currency) => save({ currency })}
                />
              </FieldRow>
              {closed ? (
                <FieldRow label={deal.status === "won" ? t("enrolledOn") : t("withdrawnOn")}>
                  <span className="inline-block py-1 text-gray-700">
                    {formatDateTime(deal.closed_at)}
                  </span>
                </FieldRow>
              ) : null}
              {deal.status === "lost" ? (
                <FieldRow label={t("why")}>
                  <span className="inline-block py-1 text-gray-700">{deal.lost_reason || "—"}</span>
                </FieldRow>
              ) : null}
              <FieldRow label={t("tags")} hint={t("tagsHint")}>
                <TagPicker kind="deals" id={deal.id} tags={deal.tags ?? []} />
              </FieldRow>
              <FieldRow label={t("notes")}>
                <NotesField
                  value={deal.description ?? ""}
                  label={t("notes")}
                  placeholder={t("addNotes")}
                  onSave={(description) => save({ description })}
                />
              </FieldRow>
              <FieldRow label={t("created")}>
                <span className="text-muted-foreground" title={formatDateTime(deal.created_at)}>
                  {formatRelative(deal.created_at)}
                </span>
              </FieldRow>
              <FieldRow label={t("updated")}>
                <span className="text-muted-foreground" title={formatDateTime(deal.updated_at)}>
                  {formatRelative(deal.updated_at)}
                </span>
              </FieldRow>
            </dl>

            <h2 className="text-muted-foreground mt-5 mb-2 text-xs font-semibold tracking-wide uppercase">
              {t("application")}
            </h2>
            <dl className="divide-y divide-gray-100">
              {applicationFields(now).map((field) => (
                <FieldRow
                  key={field.key}
                  label={ta(`fields.${field.key}.label`)}
                  hint={ta(`fields.${field.key}.hint`)}
                >
                  <ApplicationField
                    field={field}
                    value={readMeta(deal.metadata, field.key)}
                    onSave={(v) => saveMeta(metaPatch(field, v))}
                  />
                </FieldRow>
              ))}
            </dl>
          </section>

          <section className="min-w-0" aria-labelledby="application-timeline">
            <h2
              id="application-timeline"
              className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase"
            >
              {t("timeline")}
            </h2>
            <ActivityTimeline deal={deal.id} person={deal.person} />
          </section>
        </div>
      </div>

      {moves.dialogs}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("deleteTitle")}
        description={t("deleteDescription", { title: deal.title })}
        confirmLabel={tc("delete")}
        destructive
        loading={removing}
        onConfirm={async () => {
          try {
            await remove(deal.id).unwrap();
            setDeleting(false);
            toast.success(t("deleted"));
            router.push(href("/applications"));
          } catch (err) {
            toastApiError(err, t("deleteFailed"));
          }
        }}
      />
    </div>
  );
}

/** One of an application's fields (app-37): a choice, or text with an example. */
function ApplicationField({
  field,
  value,
  onSave,
}: {
  field: MetaField;
  value: string;
  onSave: (value: string) => Promise<unknown>;
}) {
  const ta = useTranslations("applications.fields");
  const tf = useTranslations("fields");
  const label = ta(`${field.key}.label`);
  if (field.type === "boolean")
    return (
      <InlineSelect
        value={value}
        options={[
          { value: "true", label: tf("yes") },
          { value: "false", label: tf("no") },
        ]}
        emptyLabel={tf("notSet")}
        label={label}
        onSave={onSave}
      />
    );
  if (field.type === "select") {
    const values = field.options ?? [];
    // A value from before the picker's range still shows as stored.
    const shown = !value || values.includes(value) ? values : [...values, value];
    return (
      <InlineSelect
        value={value}
        options={shown.map((v) => ({
          value: v,
          label: field.worded && values.includes(v) ? tf(`options.${field.key}.${v}`) : v,
        }))}
        emptyLabel={tf("notSet")}
        label={label}
        onSave={onSave}
      />
    );
  }
  return (
    <InlineText
      value={value}
      label={label}
      placeholder={tf("example", { value: ta(`${field.key}.example`) })}
      onSave={onSave}
    />
  );
}

/** A date saved on leaving the field or on Enter; Escape puts it back. */
function DateField({
  value,
  label,
  className,
  onSave,
}: {
  value: string;
  label: string;
  className?: string;
  onSave: (value: string) => Promise<unknown>;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  useHoldsEdits(draft !== value);
  const commit = () => {
    if (draft !== value) void onSave(draft).catch(() => setDraft(value));
  };
  return (
    <Input
      type="date"
      value={draft}
      aria-label={label}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setDraft(value);
      }}
      className={cn(QUIET, className)}
    />
  );
}

/** Notes edited in place: leaving the box or ⌘/Ctrl+Enter saves, Escape cancels. */
function NotesField({
  value,
  label,
  placeholder,
  onSave,
}: {
  value: string;
  label: string;
  placeholder: string;
  onSave: (value: string) => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  useHoldsEdits(editing && draft !== value);
  const commit = async () => {
    if (draft !== value) {
      try {
        await onSave(draft);
      } catch {
        return;
      }
    }
    setEditing(false);
  };
  if (!editing)
    return (
      <button
        type="button"
        onClick={() => {
          setDraft(value);
          setEditing(true);
        }}
        className="-mx-1.5 w-[calc(100%+0.75rem)] rounded-md px-1.5 py-1 text-left whitespace-pre-wrap hover:bg-gray-50"
      >
        {value || <span className="text-muted-foreground italic">{placeholder}</span>}
      </button>
    );
  return (
    <Textarea
      autoFocus
      rows={4}
      value={draft}
      aria-label={label}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === "Escape") setEditing(false);
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void commit();
      }}
      className="text-sm"
    />
  );
}
