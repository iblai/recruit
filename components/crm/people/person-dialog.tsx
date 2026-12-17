"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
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
import { InfoTip } from "@/components/crm/info-tip";
import { OwnerSelect } from "@/components/crm/owner-select";
import { SimpleSelect } from "@/components/crm/simple-select";
import { SchoolSelect } from "@/components/crm/people/school-select";
import { changedFrom, useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import { useCreatePersonMutation, useGetOrganizationQuery } from "@/lib/crm/api";
import { toastApiError } from "@/lib/crm/errors";
import type { LifecycleStage } from "@/lib/crm/types";
import { entryTerms, graduationYears } from "@/lib/recruit/fields";
import { LIFECYCLE_OPTIONS } from "@/lib/recruit/vocabulary";

interface Draft {
  name: string;
  email: string;
  phone: string;
  school: { id: string; name: string } | null;
  program: string;
  gradYear: string;
  entryTerm: string;
  stage: LifecycleStage;
  owner: number | null;
}

const blank = (owner: number | null): Draft => ({
  name: "",
  email: "",
  phone: "",
  school: null,
  program: "",
  gradYear: "",
  entryTerm: "",
  stage: "lead",
  owner,
});

const asOptions = (values: string[]) => values.map((value) => ({ value, label: value }));

/** A label and its one-sentence tip, over a control. */
function Field({
  id,
  label,
  about,
  hint,
  children,
}: {
  id: string;
  label: string;
  about?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid content-start gap-1.5">
      <div className="flex items-center gap-1">
        <Label htmlFor={id}>{label}</Label>
        {about ? <InfoTip label={about}>{hint}</InfoTip> : null}
      </div>
      {children}
    </div>
  );
}

/**
 * New prospect (pro-16 to pro-20): a name and what is known so far; the rest is filled in on the
 * record. A school's page passes its school, and stays where it is when one is added there.
 */
export function PersonDialog({
  open,
  onOpenChange,
  defaultOrganization,
  navigateOnCreate = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The school the prospect comes from, pre-filled. */
  defaultOrganization?: string;
  /** Opens the new prospect; a school's page stays put. */
  navigateOnCreate?: boolean;
}) {
  const t = useTranslations("prospects");
  const td = useTranslations("prospects.dialog");
  const tf = useTranslations("fields");
  const tc = useTranslations("common");
  const router = useRouter();
  const { href, userId } = useSession();
  const [create, { isLoading }] = useCreatePersonMutation();
  const school = useGetOrganizationQuery(defaultOrganization ?? "", {
    skip: !open || !defaultOrganization,
  });
  const nameRef = useRef<HTMLInputElement>(null);
  const [now] = useState(() => new Date());
  const [draft, setDraft] = useState(() => blank(userId));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  // A fresh form each time it opens.
  useEffect(() => {
    if (open) setDraft(blank(userId));
  }, [open, userId]);
  useHoldsEdits(open && changedFrom(blank(userId), draft));

  const schoolId = draft.school?.id ?? defaultOrganization ?? null;
  const schoolName = draft.school?.name ?? school.currentData?.name;

  const submit = async () => {
    const name = draft.name.trim();
    if (!name || isLoading) return;
    try {
      const person = await create({
        name,
        primary_email: draft.email.trim() || undefined,
        contact_numbers: draft.phone.trim() ? [draft.phone.trim()] : undefined,
        job_title: draft.program.trim() || undefined,
        organization: schoolId,
        lifecycle_stage: draft.stage,
        owner: draft.owner,
        metadata: {
          ...(draft.gradYear ? { graduation_year: draft.gradYear } : {}),
          ...(draft.entryTerm ? { entry_term: draft.entryTerm } : {}),
        },
      }).unwrap();
      toast.success(td("added", { name: person.name }));
      onOpenChange(false);
      if (navigateOnCreate) router.push(href(`/prospects/${person.id}`));
    } catch (err) {
      toastApiError(err, td("createFailed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-lg"
        initialFocus={nameRef}
      >
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{t("new")}</DialogTitle>
          <DialogDescription>{td("description")}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <div className="flex items-center gap-1">
                <Label htmlFor="prospect-name">{td("name")}</Label>
                <span className="text-destructive text-sm" aria-hidden>
                  *
                </span>
              </div>
              <Input
                id="prospect-name"
                ref={nameRef}
                required
                maxLength={255}
                value={draft.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder={td("namePlaceholder")}
                className="h-8 text-sm"
              />
            </div>
            <Field id="prospect-email" label={td("email")}>
              <Input
                id="prospect-email"
                type="email"
                value={draft.email}
                onChange={(e) => set("email", e.target.value)}
                placeholder={td("emailPlaceholder")}
                className="h-8 text-sm"
              />
            </Field>
            <Field id="prospect-phone" label={td("phone")}>
              <Input
                id="prospect-phone"
                type="tel"
                value={draft.phone}
                onChange={(e) => set("phone", e.target.value)}
                placeholder={td("phonePlaceholder")}
                className="h-8 text-sm"
              />
            </Field>
            <Field
              id="prospect-school"
              label={td("school")}
              about={td("schoolAbout")}
              hint={td("schoolHint")}
            >
              <SchoolSelect
                id="prospect-school"
                value={schoolId}
                name={schoolName}
                onChange={(picked) => set("school", picked)}
              />
            </Field>
            <Field
              id="prospect-program"
              label={td("program")}
              about={td("programAbout")}
              hint={td("programHint")}
            >
              <Input
                id="prospect-program"
                value={draft.program}
                onChange={(e) => set("program", e.target.value)}
                placeholder={td("programPlaceholder")}
                className="h-8 text-sm"
              />
            </Field>
            <Field
              id="prospect-grad-year"
              label={tf("graduation_year.label")}
              about={tf("about", { label: tf("graduation_year.label") })}
              hint={tf("graduation_year.hint")}
            >
              <SimpleSelect
                id="prospect-grad-year"
                value={draft.gradYear}
                onChange={(v) => set("gradYear", v)}
                options={asOptions(graduationYears(now))}
                emptyLabel={td("unknown")}
                size="sm"
              />
            </Field>
            <Field
              id="prospect-entry-term"
              label={tf("entry_term.label")}
              about={tf("about", { label: tf("entry_term.label") })}
              hint={tf("entry_term.hint")}
            >
              <SimpleSelect
                id="prospect-entry-term"
                value={draft.entryTerm}
                onChange={(v) => set("entryTerm", v)}
                options={asOptions(entryTerms(now))}
                emptyLabel={td("undecided")}
                size="sm"
              />
            </Field>
            <Field
              id="prospect-stage"
              label={t("stage")}
              about={td("stageAbout")}
              hint={td("stageHint")}
            >
              <SimpleSelect
                id="prospect-stage"
                value={draft.stage}
                onChange={(v) => set("stage", v as LifecycleStage)}
                options={LIFECYCLE_OPTIONS}
                size="sm"
              />
            </Field>
            <Field
              id="prospect-owner"
              label={t("counselor")}
              about={td("counselorAbout")}
              hint={td("counselorHint")}
            >
              <OwnerSelect
                id="prospect-owner"
                value={draft.owner}
                onChange={(owner) => set("owner", owner)}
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
            <Button
              type="submit"
              className="ibl-button-primary"
              disabled={!draft.name.trim() || isLoading}
            >
              {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
              {td("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
