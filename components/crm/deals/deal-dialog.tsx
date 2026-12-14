"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { InfoTip } from "@/components/crm/info-tip";
import { OwnerSelect } from "@/components/crm/owner-select";
import { SimpleSelect } from "@/components/crm/simple-select";
import {
  FunnelSelect,
  ProspectSelect,
  SourceSelect,
  type Picked,
} from "@/components/crm/deals/pickers";
import { SchoolSelect } from "@/components/crm/people/school-select";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import {
  useCreateDealMutation,
  useGetOrganizationQuery,
  useGetPersonQuery,
  useGetPipelineQuery,
} from "@/lib/crm/api";
import { currencies, openStages } from "@/lib/crm/deals";
import { toastApiError } from "@/lib/crm/errors";
import type { Person } from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import { applicationTitle } from "@/lib/recruit/admissions";
import { ENTRY_TYPES, entryTerms } from "@/lib/recruit/fields";
import { cn } from "@/lib/utils";

interface Draft {
  person: Picked<string> | null;
  school: Picked<string> | null;
  program: string;
  term: string;
  entryType: string;
  /** What was typed; "" lets the title write itself. */
  title: string;
  funnel: Picked | null;
  stage: string;
  source: Picked | null;
  deadline: string;
  owner: number | null;
  tuition: boolean;
  value: string;
  currency: string;
  notes: string;
}

const blank = (owner: number | null, funnel: Picked | null): Draft => ({
  person: null,
  school: null,
  program: "",
  term: "",
  entryType: "",
  title: "",
  funnel,
  stage: "",
  source: null,
  deadline: "",
  owner,
  tuition: false,
  value: "",
  currency: config.defaultCurrency(),
  notes: "",
});

/** What a prospect brings: their school, entry term and entry type (app-20). */
function fromProspect(p: Person): Partial<Draft> {
  const meta = p.metadata ?? {};
  const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  return {
    person: { id: p.id, name: p.name },
    ...(p.organization ? { school: { id: p.organization, name: p.organization_name ?? "" } } : {}),
    ...(text(meta.entry_term) ? { term: text(meta.entry_term) } : {}),
    ...(text(meta.entry_type) ? { entryType: text(meta.entry_type) } : {}),
  };
}

/** A label and its one-sentence tip, over a control. */
function Field({
  id,
  label,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  const tf = useTranslations("fields");
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <div className="flex items-center gap-1">
        <Label htmlFor={id}>{label}</Label>
        {hint ? <InfoTip label={tf("about", { label })}>{hint}</InfoTip> : null}
      </div>
      {children}
    </div>
  );
}

/**
 * New application (app-18 to app-27; FR-050): one prospect applying to one program for one term,
 * in the funnel's first open stage. A prospect's or a school's tab passes it in.
 */
export function DealDialog({
  open,
  onOpenChange,
  person,
  organization,
  funnel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The prospect to apply for, by id. */
  person?: string;
  /** The school, by id. */
  organization?: string;
  /** The funnel the page shows. */
  funnel: Picked | null;
}) {
  const t = useTranslations("applications.dialog");
  const ta = useTranslations("applications");
  const tf = useTranslations("fields");
  const tc = useTranslations("common");
  const router = useRouter();
  const { href, userId } = useSession();
  const [create, { isLoading }] = useCreateDealMutation();
  const [draft, setDraft] = useState(() => blank(userId, funnel));
  const [touched, setTouched] = useState(false);
  const [now] = useState(() => new Date());
  // What the user changed, apart from what the dialog fills in itself.
  const [edited, setEdited] = useState(false);
  useHoldsEdits(open && edited);
  const set = (next: Partial<Draft>) => {
    setEdited(true);
    setDraft((d) => ({ ...d, ...next }));
  };

  // A fresh form each time it opens.
  useEffect(() => {
    if (!open) return;
    setDraft(blank(userId, funnel));
    setTouched(false);
    setEdited(false);
    // The page's funnel only fills an empty one, below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId]);
  useEffect(() => {
    if (open && funnel) setDraft((d) => (d.funnel ? d : { ...d, funnel }));
  }, [open, funnel]);

  // A prospect's or a school's tab names its record (app-27).
  const prospect = useGetPersonQuery(person ?? "", { skip: !open || !person });
  useEffect(() => {
    const found = prospect.currentData;
    if (open && found) setDraft((d) => ({ ...d, ...fromProspect(found) }));
  }, [open, prospect.currentData]);
  const school = useGetOrganizationQuery(organization ?? "", { skip: !open || !organization });
  useEffect(() => {
    const found = school.currentData;
    if (open && found) setDraft((d) => (d.school ? d : { ...d, school: found }));
  }, [open, school.currentData]);

  // The funnel's open stages, the first preselected (app-23).
  const pipeline = useGetPipelineQuery(draft.funnel?.id ?? 0, { skip: !open || !draft.funnel });
  const stages = openStages(pipeline.currentData?.stages);
  useEffect(() => {
    const read = openStages(pipeline.currentData?.stages);
    if (!pipeline.currentData) return;
    setDraft((d) =>
      read.some((s) => String(s.id) === d.stage)
        ? d
        : { ...d, stage: read[0] ? String(read[0].id) : "" },
    );
  }, [pipeline.currentData]);

  const auto = draft.person ? applicationTitle(draft.person.name, draft.program, draft.term) : "";
  const title = draft.title || auto;
  const value = draft.value.trim();
  const valueOk = !value || Number(value) >= 0;
  const valid = !!title.trim() && !!draft.person && !!draft.funnel && !!draft.stage && valueOk;
  const terms = entryTerms(now);

  const submit = async () => {
    setTouched(true);
    if (!valid || isLoading || !draft.person || !draft.funnel) return;
    const metadata = Object.fromEntries(
      Object.entries({
        program: draft.program.trim(),
        term: draft.term,
        entry_type: draft.entryType,
      }).filter(([, v]) => v),
    );
    try {
      const deal = await create({
        title: title.trim(),
        person: draft.person.id,
        organization: draft.school?.id ?? null,
        pipeline: draft.funnel.id,
        stage: Number(draft.stage),
        source: draft.source?.id ?? null,
        expected_close_date: draft.deadline || null,
        owner: draft.owner,
        ...(value ? { lead_value: String(Number(value)) } : {}),
        currency: draft.currency,
        description: draft.notes.trim(),
        metadata,
      }).unwrap();
      toast.success(t("opened", { title: deal.title }));
      onOpenChange(false);
      router.push(href(`/applications/${deal.id}`));
    } catch (err) {
      toastApiError(err, t("createFailed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-xl">
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{ta("new")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
            <Field
              id="deal-person"
              label={t("prospect")}
              hint={t("prospectHint")}
              className="sm:col-span-2"
            >
              <ProspectSelect
                id="deal-person"
                value={draft.person}
                invalid={touched && !draft.person}
                onChange={(id, option) => {
                  const picked = option?.record as Person | undefined;
                  setEdited(true);
                  setDraft((d) => ({
                    ...d,
                    person: null,
                    ...(id && picked ? fromProspect(picked) : {}),
                  }));
                }}
              />
            </Field>
            <Field
              id="deal-school"
              label={t("school")}
              hint={t("schoolHint")}
              className="sm:col-span-2"
            >
              <SchoolSelect
                id="deal-school"
                value={draft.school?.id ?? null}
                name={draft.school?.name}
                onChange={(picked) => set({ school: picked })}
              />
            </Field>
            <Field
              id="deal-program"
              label={t("program")}
              hint={t("programHint")}
              className="sm:col-span-2"
            >
              <Input
                id="deal-program"
                value={draft.program}
                onChange={(e) => set({ program: e.target.value })}
                placeholder={t("programPlaceholder")}
                className="h-8 text-sm"
              />
            </Field>
            <Field id="deal-term" label={t("term")} hint={t("termHint")}>
              <SimpleSelect
                id="deal-term"
                value={draft.term}
                onChange={(term) => set({ term })}
                options={(draft.term && !terms.includes(draft.term)
                  ? [...terms, draft.term]
                  : terms
                ).map((v) => ({ value: v, label: v }))}
                emptyLabel={t("noTerm")}
                size="sm"
              />
            </Field>
            <Field id="deal-entry-type" label={t("entryType")} hint={t("entryTypeHint")}>
              <SimpleSelect
                id="deal-entry-type"
                value={draft.entryType}
                onChange={(entryType) => set({ entryType })}
                options={ENTRY_TYPES.map((v) => ({
                  value: v,
                  label: tf(`options.entry_type.${v}`),
                }))}
                emptyLabel={tf("notSet")}
                size="sm"
              />
            </Field>
            <Field
              id="deal-title"
              label={t("title")}
              hint={t("titleHint")}
              className="sm:col-span-2"
            >
              <Input
                id="deal-title"
                maxLength={255}
                value={title}
                // Clearing it hands the title back to the prospect, program and term.
                onChange={(e) => set({ title: e.target.value })}
                placeholder={t("titlePlaceholder")}
                aria-invalid={(touched && !title.trim()) || undefined}
                className="h-8 text-sm"
              />
            </Field>
            <Field id="deal-funnel" label={t("funnel")} hint={t("funnelHint")}>
              <FunnelSelect
                id="deal-funnel"
                value={draft.funnel}
                onChange={(picked) =>
                  set(
                    picked?.id === draft.funnel?.id
                      ? { funnel: picked }
                      : { funnel: picked, stage: "" },
                  )
                }
                none={draft.funnel ? undefined : ta("pickFunnel")}
              />
            </Field>
            <Field id="deal-stage" label={t("stage")} hint={t("stageHint")}>
              <SimpleSelect
                id="deal-stage"
                value={draft.stage}
                onChange={(stage) => set({ stage })}
                options={stages.map((s) => ({ value: String(s.id), label: s.name }))}
                size="sm"
              />
            </Field>
            <Field id="deal-source" label={t("source")} hint={t("sourceHint")}>
              <SourceSelect
                id="deal-source"
                value={draft.source}
                onChange={(source) => set({ source })}
                none={t("noSource")}
              />
            </Field>
            <Field id="deal-deadline" label={t("deadline")} hint={t("deadlineHint")}>
              <Input
                id="deal-deadline"
                type="date"
                value={draft.deadline}
                onChange={(e) => set({ deadline: e.target.value })}
                className="h-8 text-sm"
              />
            </Field>
            <Field
              id="deal-owner"
              label={t("counselor")}
              hint={t("counselorHint")}
              className="sm:col-span-2"
            >
              <OwnerSelect
                id="deal-owner"
                value={draft.owner}
                onChange={(owner) => set({ owner })}
              />
            </Field>
            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={() => set({ tuition: !draft.tuition })}
                aria-expanded={draft.tuition}
                className="text-muted-foreground flex items-center gap-1 text-xs font-medium hover:text-gray-900"
              >
                {draft.tuition ? (
                  <ChevronDown className="size-3.5" aria-hidden />
                ) : (
                  <ChevronRight className="size-3.5" aria-hidden />
                )}
                {t("tuitionToggle")}
              </button>
              {draft.tuition ? (
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <Field id="deal-value" label={t("tuition")} hint={t("tuitionHint")}>
                    <Input
                      id="deal-value"
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      value={draft.value}
                      onChange={(e) => set({ value: e.target.value })}
                      aria-invalid={!valueOk || undefined}
                      className="h-8 text-sm"
                    />
                  </Field>
                  <Field id="deal-currency" label={t("currency")} hint={t("currencyHint")}>
                    <SimpleSelect
                      id="deal-currency"
                      value={draft.currency}
                      onChange={(currency) => set({ currency })}
                      options={currencies().map((c) => ({ value: c, label: c }))}
                      size="sm"
                    />
                  </Field>
                </div>
              ) : null}
            </div>
            <Field id="deal-notes" label={t("notes")} className="sm:col-span-2">
              <Textarea
                id="deal-notes"
                rows={3}
                value={draft.notes}
                onChange={(e) => set({ notes: e.target.value })}
                placeholder={t("notesPlaceholder")}
                className="text-sm"
              />
            </Field>
          </div>
          <DialogFooter className="mx-0 mb-0 rounded-b-xl">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              {tc("cancel")}
            </Button>
            {/* Disabled until it holds what it needs, yet a try still marks what is missing. */}
            <Button
              type="submit"
              className="ibl-button-primary aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              aria-disabled={!valid || isLoading || undefined}
            >
              {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
              {t("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
