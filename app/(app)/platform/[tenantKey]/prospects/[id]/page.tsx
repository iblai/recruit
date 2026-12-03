"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CircleAlert,
  Link2,
  Merge,
  MoreHorizontal,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ActivityTimeline } from "@/components/crm/activity-timeline";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { EmptyState } from "@/components/crm/empty-state";
import { FieldRow, InlineSelect, InlineText } from "@/components/crm/inline-field";
import { OwnerSelect } from "@/components/crm/owner-select";
import { TagPicker } from "@/components/crm/tag-picker";
import { DealsMiniTable } from "@/components/crm/people/deals-mini-table";
import { PersonAvatar } from "@/components/crm/people/person-avatar";
import { PersonDeleteDialog } from "@/components/crm/people/person-delete-dialog";
import { PersonInviteDialog } from "@/components/crm/people/person-invite-dialog";
import { PersonLinkUserDialog } from "@/components/crm/people/person-link-user-dialog";
import { PersonMergeDialog } from "@/components/crm/people/person-merge-dialog";
import { SchoolSelect } from "@/components/crm/people/school-select";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import {
  errorStatus,
  useGetPersonQuery,
  usePatchMetadataMutation,
  useUpdatePersonMutation,
} from "@/lib/crm/api";
import { apiErrorMessage, isTaken, toastApiError } from "@/lib/crm/errors";
import { formatDateTime, formatRelative } from "@/lib/crm/format";
import type { LifecycleStage, Person, PersonInput } from "@/lib/crm/types";
import { LOCAL_STORAGE_KEYS } from "@/lib/iblai/auth-utils";
import { FoundCard } from "@/components/recruit/found-card";
import { copyIdOf, syncCrmCopy } from "@/lib/recruit/crm-app";
import {
  EMAIL_CONSENT,
  emailConsentPatch,
  metaPatch,
  prospectFields,
  readMeta,
  type MetaField,
} from "@/lib/recruit/fields";
import { LIFECYCLE_OPTIONS } from "@/lib/recruit/vocabulary";

const CARD = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white";

/** A comma-separated field as the API's list. */
const toList = (value: string) =>
  value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

/** A write whose refusal the caller already showed. */
const quietly = (save: Promise<unknown>) => void save.catch(() => {});

/** A prospect's record (pro-21 to pro-46): what the platform holds, edited in place. */
export default function ProspectPage() {
  const t = useTranslations("prospects.record");
  const tn = useTranslations("nav");
  const tc = useTranslations("common");
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params?.id ?? "");
  const { href } = useSession();
  const { data: person, error, refetch } = useGetPersonQuery(id, { skip: !id });

  useBreadcrumbs([
    { label: tn("prospects"), href: href("/prospects") },
    ...(person ? [{ label: person.name }] : []),
  ]);

  if (error && !person) {
    const gone = errorStatus(error) === 404;
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4 md:p-6">
        <EmptyState
          level={1}
          icon={gone ? <Users aria-hidden /> : <CircleAlert aria-hidden />}
          title={gone ? t("notFoundTitle") : t("failedTitle")}
          description={gone ? t("notFoundDescription") : apiErrorMessage(error)}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {gone ? null : (
                <Button variant="outline" onClick={() => void refetch()}>
                  {tc("tryAgain")}
                </Button>
              )}
              <Button variant="outline" render={<Link href={href("/prospects")} />}>
                <ArrowLeft data-icon="inline-start" aria-hidden /> {t("back")}
              </Button>
            </div>
          }
        />
      </div>
    );
  }
  if (!person) return <LoadingScreen label={t("loading")} className="min-h-0 flex-1" />;
  return <Record person={person} />;
}

/** A quiet chip whose tip says what it means. */
function Chip({ hint, children }: { hint: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger className="inline-flex cursor-default items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700 [&_svg]:size-3">
        {children}
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}

function Record({ person }: { person: Person }) {
  const t = useTranslations("prospects.record");
  const tp = useTranslations("prospects");
  const tf = useTranslations("fields");
  const tc = useTranslations("common");
  const tm = useTranslations("crm");
  const { href, userId } = useSession();
  const [update] = useUpdatePersonMutation();
  const [patchMetadata] = usePatchMetadataMutation();
  const [dialog, setDialog] = useState<"invite" | "link" | "merge" | "delete" | null>(null);
  const [taken, setTaken] = useState(false);
  const [now] = useState(() => new Date());
  const toggle = (name: NonNullable<typeof dialog>) => (open: boolean) =>
    setDialog(open ? name : null);

  /** Saves a change; a refusal says why, and an editor stays open with what was typed. */
  const save = async (body: PersonInput) => {
    try {
      await update({ id: person.id, body }).unwrap();
    } catch (err) {
      if (body.unique_id !== undefined && isTaken(err, "unique_id")) setTaken(true);
      else toastApiError(err, t("saveFailed"));
      throw err;
    }
    if (body.unique_id !== undefined) setTaken(false);
  };
  const saveMeta = async (patch: Record<string, unknown>) => {
    try {
      await patchMetadata({ kind: "persons", id: person.id, patch }).unwrap();
    } catch (err) {
      toastApiError(err, t("saveFailed"));
      throw err;
    }
  };

  const optedOut = person.metadata?.opted_out === true;
  const setOptedOut = async (on: boolean) => {
    const patch = on
      ? { opted_out: true, opted_out_at: new Date().toISOString() }
      : { opted_out: null, opted_out_at: null };
    try {
      await saveMeta(patch);
    } catch {
      return;
    }
    // A found student's copy in the CRM app is marked too, and never unmarked (FR-036).
    if (!on || !copyIdOf(person)) return;
    try {
      const token = localStorage.getItem(LOCAL_STORAGE_KEYS.DM_TOKEN) ?? "";
      await syncCrmCopy(`Token ${token}`, {
        ...person,
        metadata: { ...person.metadata, ...patch },
      });
    } catch (err) {
      toast.error(tp("copy.notUpdated", { detail: apiErrorMessage(err) }));
    }
  };

  const inviteBlocked = person.platform_user
    ? t("alreadyLinked")
    : person.primary_email
      ? null
      : t("needsEmail");
  const conversations = (
    Array.isArray(person.metadata?.conversations) ? person.metadata.conversations : []
  ).filter((c): c is string => typeof c === "string");
  const optedOutAt = readMeta(person.metadata, "opted_out_at");

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4 md:p-6">
      <div className="mx-auto flex w-full max-w-[96rem] flex-col gap-4">
        <header className={`${CARD} flex flex-wrap items-start justify-between gap-4 p-4 md:p-5`}>
          <div className="flex min-w-0 items-center gap-4">
            <PersonAvatar name={person.name} className="size-12 text-base" />
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-gray-900">
                <InlineText
                  value={person.name}
                  label={t("name")}
                  placeholder={t("unnamed")}
                  maxLength={255}
                  // An empty name is not saved.
                  onSave={(v) => (v.trim() ? save({ name: v.trim() }) : undefined)}
                />
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <div className="w-36">
                  <InlineSelect
                    value={person.lifecycle_stage ?? "lead"}
                    options={LIFECYCLE_OPTIONS}
                    label={t("stage")}
                    onSave={(v) => save({ lifecycle_stage: v as LifecycleStage })}
                  />
                </div>
                {person.platform_user ? (
                  <Chip hint={t("linkedHint")}>
                    <Link2 aria-hidden /> {t("linked", { id: String(person.platform_user) })}
                  </Chip>
                ) : null}
                {person.active ? null : <Chip hint={t("inactiveHint")}>{t("inactive")}</Chip>}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!!inviteBlocked}
                    focusableWhenDisabled
                    onClick={() => setDialog("invite")}
                    aria-label={
                      inviteBlocked ? t("inviteBlocked", { reason: inviteBlocked }) : undefined
                    }
                    className="aria-disabled:opacity-50"
                  />
                }
              >
                <UserPlus data-icon="inline-start" aria-hidden /> {t("invite")}
              </TooltipTrigger>
              <TooltipContent side="bottom">{inviteBlocked ?? t("inviteHint")}</TooltipContent>
            </Tooltip>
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
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => setDialog("link")}>
                  <Link2 aria-hidden /> {t("linkUser")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDialog("merge")}>
                  <Merge aria-hidden /> {t("merge")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setDialog("delete")}>
                  <Trash2 aria-hidden /> {t("delete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start">
          <section className={`${CARD} p-4`} aria-labelledby="prospect-details">
            <h2
              id="prospect-details"
              className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase"
            >
              {t("details")}
            </h2>
            <dl className="divide-y divide-gray-100">
              <FieldRow label={t("email")}>
                <InlineText
                  value={person.primary_email}
                  type="email"
                  label={t("email")}
                  placeholder={t("addEmail")}
                  onSave={(v) => save({ primary_email: v.trim() })}
                  link={(v) => (
                    <a
                      href={`mailto:${v}`}
                      className="text-gray-900 underline underline-offset-4 hover:text-gray-700"
                    >
                      {v}
                    </a>
                  )}
                />
              </FieldRow>
              <FieldRow label={t("otherEmails")} hint={t("commaSeparated")}>
                <InlineText
                  value={(person.emails ?? []).join(", ")}
                  label={t("otherEmails")}
                  placeholder={t("addEmails")}
                  onSave={(v) => save({ emails: toList(v) })}
                />
              </FieldRow>
              <FieldRow label={t("phones")} hint={t("commaSeparated")}>
                <InlineText
                  value={(person.contact_numbers ?? []).join(", ")}
                  label={t("phones")}
                  placeholder={t("addPhones")}
                  onSave={(v) => save({ contact_numbers: toList(v) })}
                />
              </FieldRow>
              <FieldRow label={t("program")} hint={tp("dialog.programHint")}>
                <InlineText
                  value={person.job_title}
                  label={t("program")}
                  placeholder={t("addProgram")}
                  onSave={(v) => save({ job_title: v.trim() })}
                />
              </FieldRow>
              <FieldRow label={t("school")} hint={tp("dialog.schoolHint")}>
                <SchoolSelect
                  value={person.organization ?? null}
                  name={person.organization_name}
                  onChange={(school) => quietly(save({ organization: school?.id ?? null }))}
                />
                {person.organization ? (
                  <Link
                    href={href(`/schools/${person.organization}`)}
                    className="mt-1 inline-block text-xs text-gray-700 underline underline-offset-4 hover:text-gray-900"
                  >
                    {t("openSchool", { name: person.organization_name ?? "" })}
                  </Link>
                ) : null}
              </FieldRow>
              <FieldRow label={t("counselor")} hint={tp("dialog.counselorHint")}>
                <OwnerSelect
                  value={person.owner ?? null}
                  onChange={(owner) => quietly(save({ owner }))}
                />
              </FieldRow>
              <FieldRow label={t("stage")} hint={tp("stageTip")}>
                <InlineSelect
                  value={person.lifecycle_stage ?? "lead"}
                  options={LIFECYCLE_OPTIONS}
                  label={t("stage")}
                  onSave={(v) => save({ lifecycle_stage: v as LifecycleStage })}
                />
              </FieldRow>
              <FieldRow label={t("externalId")} hint={t("externalIdHint")}>
                <InlineText
                  value={person.unique_id}
                  label={t("externalId")}
                  placeholder={t("addExternalId")}
                  maxLength={128}
                  onSave={(v) => save({ unique_id: v.trim() })}
                />
                {taken ? <p className="text-destructive px-1.5 text-xs">{tm("taken")}</p> : null}
              </FieldRow>
              <FieldRow label={t("doNotContact")} hint={t("doNotContactHint")}>
                <div className="flex items-center gap-2 py-1">
                  <Switch
                    checked={optedOut}
                    onCheckedChange={(on) => void setOptedOut(on)}
                    aria-label={t("doNotContact")}
                  />
                  {optedOut && optedOutAt ? (
                    <span className="text-muted-foreground text-xs">
                      {formatDateTime(optedOutAt)}
                    </span>
                  ) : null}
                </div>
              </FieldRow>
              <FieldRow label={t("tags")} hint={t("tagsHint")}>
                <TagPicker kind="persons" id={person.id} tags={person.tags ?? []} />
              </FieldRow>
              <FieldRow label={t("created")}>
                <span className="text-muted-foreground" title={formatDateTime(person.created_at)}>
                  {formatRelative(person.created_at)}
                </span>
              </FieldRow>
              <FieldRow label={t("updated")}>
                <span className="text-muted-foreground" title={formatDateTime(person.updated_at)}>
                  {formatRelative(person.updated_at)}
                </span>
              </FieldRow>
            </dl>

            <FoundCard person={person} />

            <h2 className="text-muted-foreground mt-5 mb-2 text-xs font-semibold tracking-wide uppercase">
              {t("recruitment")}
            </h2>
            <dl className="divide-y divide-gray-100">
              {[...prospectFields(now), EMAIL_CONSENT].map((field) => (
                <FieldRow
                  key={field.key}
                  label={tf(`${field.key}.label`)}
                  hint={tf.has(`${field.key}.hint`) ? tf(`${field.key}.hint`) : undefined}
                >
                  <RecruitmentField
                    field={field}
                    value={readMeta(person.metadata, field.key)}
                    onSave={(v) =>
                      saveMeta(
                        field === EMAIL_CONSENT
                          ? emailConsentPatch(v, userId)
                          : metaPatch(field, v),
                      )
                    }
                  />
                </FieldRow>
              ))}
            </dl>
          </section>

          <section className="min-w-0">
            <Tabs defaultValue="timeline">
              <TabsList variant="line">
                <TabsTrigger value="timeline">{t("timeline")}</TabsTrigger>
                <TabsTrigger value="applications">{t("applications")}</TabsTrigger>
                {conversations.length ? (
                  <TabsTrigger value="conversations">{t("conversations")}</TabsTrigger>
                ) : null}
              </TabsList>
              <TabsContent value="timeline" className="pt-4">
                <ActivityTimeline person={person.id} />
              </TabsContent>
              <TabsContent value="applications" className="pt-4">
                <DealsMiniTable
                  person={person.id}
                  emptyDescription={tp("applications.emptyDescription", { name: person.name })}
                />
              </TabsContent>
              {conversations.length ? (
                <TabsContent value="conversations" className="pt-4">
                  <ul className="grid gap-1 text-sm">
                    {conversations.map((conversation, i) => (
                      <li key={conversation}>
                        <Link
                          href={href(`/conversations/${conversation}`)}
                          className="text-gray-900 underline-offset-4 hover:underline"
                        >
                          {t("conversation", { n: i + 1 })}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </TabsContent>
              ) : null}
            </Tabs>
          </section>
        </div>
      </div>

      <PersonInviteDialog
        open={dialog === "invite"}
        onOpenChange={toggle("invite")}
        person={person}
      />
      <PersonLinkUserDialog
        open={dialog === "link"}
        onOpenChange={toggle("link")}
        person={person}
      />
      <PersonMergeDialog open={dialog === "merge"} onOpenChange={toggle("merge")} person={person} />
      <PersonDeleteDialog
        open={dialog === "delete"}
        onOpenChange={toggle("delete")}
        person={person}
      />
    </div>
  );
}

/** One recruitment field edited in place: a choice, or text with an example. */
function RecruitmentField({
  field,
  value,
  onSave,
}: {
  field: MetaField;
  value: string;
  onSave: (value: string) => Promise<unknown>;
}) {
  const tf = useTranslations("fields");
  const label = tf(`${field.key}.label`);
  if (field.type === "boolean")
    return (
      <InlineSelect
        value={value}
        options={[
          { value: "true", label: tf("yes") },
          { value: "false", label: tf("no") },
        ]}
        emptyLabel={tf("notRecorded")}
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
      type={field.type === "number" || field.type === "email" ? field.type : "text"}
      label={label}
      placeholder={tf("example", { value: tf(`${field.key}.example`) })}
      onSave={onSave}
    />
  );
}
