"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import { InfoTip } from "@/components/crm/info-tip";
import { OwnerSelect } from "@/components/crm/owner-select";
import { SearchSelect, type SearchResults } from "@/components/crm/search-select";
import { SimpleSelect } from "@/components/crm/simple-select";
import { changedFrom, useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import { fromLocalInput, toLocalInput } from "@/lib/crm/activities";
import {
  useCreateActivityMutation,
  useGetDealQuery,
  useGetPersonQuery,
  useListDealsQuery,
  useListPersonsQuery,
  useUpdateActivityMutation,
} from "@/lib/crm/api";
import { toastApiError } from "@/lib/crm/errors";
import { ACTIVITY_TYPES, type Activity, type ActivityType, type Deal } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

const PICKER_PAGE = 20;

/** Active prospects matching the text: a merged duplicate is never offered. */
function useProspects(query: string, open: boolean): SearchResults {
  const { currentData, isFetching, error } = useListPersonsQuery(
    { search: query || undefined, active: true, page_size: PICKER_PAGE },
    { skip: !open },
  );
  const options = (currentData?.results ?? []).map((p) => ({
    value: p.id,
    label: p.name,
    hint: p.primary_email,
  }));
  return { options, isFetching, error };
}

/** Applications matching the text; once a prospect is picked, only theirs. */
function useApplications(query: string, open: boolean, person: string): SearchResults {
  const { currentData, isFetching, error } = useListDealsQuery(
    { search: query || undefined, person: person || undefined, page_size: PICKER_PAGE },
    { skip: !open },
  );
  const options = (currentData?.results ?? []).map((d) => ({
    value: String(d.id),
    label: d.title,
    hint: d.person_name,
    record: d,
  }));
  return { options, isFetching, error };
}

interface Draft {
  type: ActivityType;
  owner: number | null;
  title: string;
  person: string;
  personName?: string;
  deal: string;
  dealName?: string;
  from: string;
  to: string;
  location: string;
  comment: string;
  reminder: boolean;
  done: boolean;
}

function draftOf(activity: Activity | undefined, userId: number | null): Draft {
  return {
    type: activity?.type ?? "task",
    owner: activity ? (activity.owner ?? null) : userId,
    title: activity?.title ?? "",
    person: activity?.person ?? "",
    deal: activity?.deal ? String(activity.deal) : "",
    from: toLocalInput(activity?.schedule_from),
    to: toLocalInput(activity?.schedule_to),
    location: activity?.location ?? "",
    comment: activity?.comment ?? "",
    reminder: !!activity?.reminder_at,
    done: !!activity?.is_done,
  };
}

/**
 * New activity and Edit activity (FR-070). An activity hangs off a prospect, an application or
 * both, and an application is always its prospect's: picking one names its prospect, and
 * another prospect lets the application go.
 */
export function ActivityDialog({
  open,
  onOpenChange,
  activity,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The activity to edit; none to create one. */
  activity?: Activity;
}) {
  const t = useTranslations("activities");
  const tt = useTranslations("activities.types");
  const tc = useTranslations("common");
  const { userId } = useSession();
  const [create, { isLoading: creating }] = useCreateActivityMutation();
  const [update, { isLoading: updating }] = useUpdateActivityMutation();
  const saving = creating || updating;
  const [draft, setDraft] = useState(() => draftOf(activity, userId));
  const [touched, setTouched] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(draftOf(activity, userId));
    setTouched(false);
  }, [open, activity, userId]);
  useHoldsEdits(open && changedFrom(draftOf(activity, userId), draft));

  // An edited activity's records, read for their names.
  const person = useGetPersonQuery(draft.person, {
    skip: !open || !draft.person || !!draft.personName,
  });
  const deal = useGetDealQuery(Number(draft.deal), {
    skip: !open || !draft.deal || !!draft.dealName,
  });

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const titleMissing = !draft.title.trim();
  const linkMissing = !draft.person && !draft.deal && !activity?.organization;
  const endsEarly = !!draft.from && !!draft.to && draft.to < draft.from;

  const submit = async () => {
    setTouched(true);
    if (titleMissing || linkMissing || endsEarly) return;
    const from = fromLocalInput(draft.from);
    const body = {
      type: draft.type,
      title: draft.title.trim(),
      // What is logged on an application names its prospect too (FR-072).
      person: draft.person || deal.currentData?.person || null,
      deal: draft.deal ? Number(draft.deal) : null,
      schedule_from: from,
      schedule_to: fromLocalInput(draft.to),
      location: draft.location.trim(),
      comment: draft.comment.trim(),
      reminder_at: draft.reminder && from ? from : null,
      owner: draft.owner,
      is_done: draft.done,
    };
    try {
      if (activity) await update({ id: activity.id, body }).unwrap();
      else await create(body).unwrap();
      toast.success(activity ? t("toasts.updated") : t("toasts.created"));
      onOpenChange(false);
    } catch (err) {
      toastApiError(err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-xl"
        initialFocus={titleRef}
      >
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{activity ? t("dialog.editTitle") : t("new")}</DialogTitle>
          <DialogDescription>{t("dialog.description")}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3.5 px-4 pb-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <div className="flex items-center gap-1">
              <Label htmlFor="activity-type" className="text-muted-foreground text-xs">
                {t("dialog.type")}
              </Label>
              <InfoTip label={t("dialog.typeAbout")}>{t("composer.typeHint")}</InfoTip>
            </div>
            <SimpleSelect
              id="activity-type"
              value={draft.type}
              onChange={(v) => set("type", v as ActivityType)}
              options={ACTIVITY_TYPES.map((value) => ({ value, label: tt(value) }))}
              size="sm"
            />
          </div>

          <div className="grid gap-1.5">
            <div className="flex items-center gap-1">
              <Label htmlFor="activity-owner" className="text-muted-foreground text-xs">
                {t("dialog.counselor")}
              </Label>
              <InfoTip label={t("dialog.counselorAbout")}>{t("dialog.counselorHint")}</InfoTip>
            </div>
            <OwnerSelect
              id="activity-owner"
              value={draft.owner}
              onChange={(owner) => set("owner", owner)}
            />
          </div>

          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="activity-title">{t("dialog.title")}</Label>
            <Input
              id="activity-title"
              ref={titleRef}
              maxLength={255}
              value={draft.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder={t("dialog.titlePlaceholder")}
              className="h-8 text-sm"
              aria-invalid={touched && titleMissing}
            />
            {touched && titleMissing ? (
              <p className="text-destructive text-xs">{t("dialog.titleRequired")}</p>
            ) : null}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="activity-person">{t("dialog.prospect")}</Label>
            <SearchSelect
              id="activity-person"
              value={draft.person || null}
              valueLabel={draft.personName ?? person.currentData?.name}
              noneLabel={t("dialog.noProspect")}
              searchPlaceholder={t("dialog.searchProspects")}
              useResults={useProspects}
              params={undefined}
              invalid={touched && linkMissing}
              onChange={(value, option) =>
                setDraft((d) =>
                  value === (d.person || null)
                    ? d
                    : {
                        ...d,
                        person: value ?? "",
                        personName: option?.label,
                        deal: "",
                        dealName: undefined,
                      },
                )
              }
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="activity-deal">{t("dialog.application")}</Label>
            <SearchSelect
              id="activity-deal"
              value={draft.deal || null}
              valueLabel={draft.dealName ?? deal.currentData?.title}
              noneLabel={t("dialog.noApplication")}
              searchPlaceholder={t("dialog.searchApplications")}
              useResults={useApplications}
              params={draft.person}
              invalid={touched && linkMissing}
              onChange={(value, option) => {
                const picked = option?.record as Deal | undefined;
                setDraft((d) => ({
                  ...d,
                  deal: value ?? "",
                  dealName: option?.label,
                  ...(picked ? { person: picked.person, personName: picked.person_name } : {}),
                }));
              }}
            />
          </div>

          <p
            className={cn(
              "-mt-1 text-xs sm:col-span-2",
              touched && linkMissing ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {touched && linkMissing ? t("dialog.linkRequired") : t("dialog.linkHint")}
          </p>

          <div className="grid gap-1.5">
            <div className="flex items-center gap-1">
              <Label htmlFor="activity-from" className="text-muted-foreground text-xs">
                {t("dialog.starts")}
              </Label>
              <InfoTip label={t("dialog.startsAbout")}>{t("dialog.startsHint")}</InfoTip>
            </div>
            <Input
              id="activity-from"
              type="datetime-local"
              value={draft.from}
              onChange={(e) => set("from", e.target.value)}
              className="h-8 text-sm"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="activity-to" className="text-muted-foreground text-xs">
              {t("dialog.ends")}
            </Label>
            <Input
              id="activity-to"
              type="datetime-local"
              value={draft.to}
              min={draft.from || undefined}
              onChange={(e) => set("to", e.target.value)}
              className="h-8 text-sm"
              aria-invalid={touched && endsEarly}
            />
            {touched && endsEarly ? (
              <p className="text-destructive text-xs">{t("dialog.endsEarly")}</p>
            ) : null}
          </div>

          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="activity-location">{t("location")}</Label>
            <Input
              id="activity-location"
              maxLength={255}
              value={draft.location}
              onChange={(e) => set("location", e.target.value)}
              placeholder={t("locationPlaceholder")}
              className="h-8 text-sm"
            />
          </div>

          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="activity-comment">{t("details")}</Label>
            <Textarea
              id="activity-comment"
              value={draft.comment}
              onChange={(e) => set("comment", e.target.value)}
              rows={3}
              placeholder={t("dialog.detailsPlaceholder")}
              className="text-sm"
            />
          </div>

          {/* Never faded: the hint says why the switch is off. */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-color,#e5e7eb)] px-3 py-2 sm:col-span-2">
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900">{t("dialog.remind")}</p>
              <p className="text-muted-foreground text-xs">
                {draft.from ? t("dialog.remindOn") : t("dialog.remindOff")}
              </p>
            </div>
            <Switch
              checked={draft.reminder && !!draft.from}
              disabled={!draft.from}
              onCheckedChange={(checked) => set("reminder", checked)}
              aria-label={t("dialog.remind")}
            />
          </div>

          <div className="flex items-center gap-2 sm:col-span-2">
            <Checkbox
              id="activity-done"
              checked={draft.done}
              onCheckedChange={(checked) => set("done", checked === true)}
            />
            <Label htmlFor="activity-done">{t("dialog.alreadyDone")}</Label>
          </div>
        </div>

        <DialogFooter className="mx-0 mb-0 rounded-b-xl">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {tc("cancel")}
          </Button>
          <Button className="ibl-button-primary" onClick={() => void submit()} disabled={saving}>
            {saving ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {activity ? tc("saveChanges") : t("dialog.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
