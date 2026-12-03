"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CircleAlert, MoreHorizontal, Plus, School, Trash2, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ActivityTimeline } from "@/components/crm/activity-timeline";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { EmptyState } from "@/components/crm/empty-state";
import { FieldRow, InlineSelect, InlineText } from "@/components/crm/inline-field";
import { LoadError } from "@/components/crm/load-error";
import { OwnerSelect } from "@/components/crm/owner-select";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { TagPicker } from "@/components/crm/tag-picker";
import { DealsMiniTable } from "@/components/crm/people/deals-mini-table";
import { PeopleTable } from "@/components/crm/people/people-table";
import { PersonDialog } from "@/components/crm/people/person-dialog";
import {
  ADDRESS_KEYS,
  SCHOOL_TYPES,
  locationLabel,
  schoolTypeLabel,
  withAddressLine,
} from "@/components/crm/organizations/school-type";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/hooks/use-session";
import {
  errorStatus,
  useDeleteOrganizationMutation,
  useGetOrganizationQuery,
  useListPersonsQuery,
  usePatchMetadataMutation,
  useUpdateOrganizationMutation,
} from "@/lib/crm/api";
import { apiErrorMessage, isTaken, toastApiError } from "@/lib/crm/errors";
import { formatDateTime, formatRelative } from "@/lib/crm/format";
import type { Organization, OrganizationInput, Paginated, Person } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;
const CARD = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white";

/** A school's record (US8): its header, Details, and its prospects, applications and timeline. */
export default function SchoolPage() {
  const t = useTranslations("schools");
  const tr = useTranslations("schools.record");
  const tc = useTranslations("common");
  const tm = useTranslations("crm");
  const tn = useTranslations("nav");
  const params = useParams<{ id: string }>();
  const id = params?.id ? decodeURIComponent(params.id) : "";
  const router = useRouter();
  const { href } = useSession();
  const { data: school, error, refetch } = useGetOrganizationQuery(id, { skip: !id });
  const [prospectPage, setProspectPage] = useState(1);
  const prospects = useListPersonsQuery(
    { organization: id, active: true, page: prospectPage, page_size: PAGE_SIZE },
    { skip: !id },
  );
  const [update] = useUpdateOrganizationMutation();
  const [patchMetadata] = usePatchMetadataMutation();
  const [remove, { isLoading: removing }] = useDeleteOrganizationMutation();
  const [adding, setAdding] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [taken, setTaken] = useState(false);

  useBreadcrumbs([
    { label: tn("schools"), href: href("/schools") },
    { label: school?.name ?? tr("school") },
  ]);

  const back = (
    <Button variant="outline" onClick={() => router.push(href("/schools"))}>
      <ArrowLeft data-icon="inline-start" aria-hidden /> {tr("back")}
    </Button>
  );

  if (errorStatus(error) === 404) {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-4 md:p-6">
        <EmptyState
          level={1}
          icon={<School aria-hidden />}
          title={tr("notFoundTitle")}
          description={tr("notFound")}
          action={back}
        />
      </div>
    );
  }

  // A failed refetch keeps the record on screen; a first read that fails says why.
  if (error && !school) {
    return (
      <div className="flex min-h-0 flex-1 flex-col p-4 md:p-6">
        <EmptyState
          level={1}
          icon={<CircleAlert aria-hidden />}
          title={tr("loadFailed")}
          description={apiErrorMessage(error)}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={() => void refetch()}>
                {tc("tryAgain")}
              </Button>
              {back}
            </div>
          }
        />
      </div>
    );
  }

  if (!school) return <LoadingScreen className="min-h-0 flex-1" />;

  /** Saves a change; a refusal says why and rejects, so an edited field stays open. */
  const save = async (body: OrganizationInput) => {
    try {
      await update({ id, body }).unwrap();
    } catch (err) {
      toastApiError(err, tr("saveFailed"));
      throw err;
    }
  };

  const rename = async (value: string) => {
    const name = value.trim();
    // An empty name is not saved.
    if (!name || name === school.name) return;
    try {
      await update({ id, body: { name } }).unwrap();
      setTaken(false);
    } catch (err) {
      if (isTaken(err)) setTaken(true);
      else toastApiError(err, tr("saveFailed"));
      throw err;
    }
  };

  const setType = (value: string) =>
    patchMetadata({ kind: "organizations", id, patch: { school_type: value || null } })
      .unwrap()
      .catch((err: unknown) => toastApiError(err, tr("saveFailed")));

  const type = schoolTypeLabel(school.metadata, (key) => t(`types.${key}`));
  const summary = [
    type,
    locationLabel(school.address),
    prospects.data ? tr("prospectCount", { count: prospects.data.count }) : "",
  ].filter(Boolean);
  const storedType = school.metadata?.school_type;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4 md:p-6">
      <div className="mx-auto flex w-full max-w-[96rem] flex-col gap-4">
        <div className={cn(CARD, "flex flex-wrap items-start justify-between gap-4 p-4 md:p-5")}>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-semibold text-gray-900">
              <InlineText
                value={school.name}
                onSave={rename}
                label={tr("nameLabel")}
                placeholder={tr("unnamed")}
                maxLength={255}
              />
            </h1>
            {taken ? <p className="text-destructive text-xs">{tm("taken")}</p> : null}
            <p className="text-muted-foreground mt-1 text-xs">{summary.join(" · ")}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Tooltip>
              <TooltipTrigger
                render={<Button className="ibl-button-primary" onClick={() => setAdding(true)} />}
              >
                <Plus data-icon="inline-start" aria-hidden /> {tr("addProspect")}
              </TooltipTrigger>
              <TooltipContent side="bottom">{tr("addProspectHint")}</TooltipContent>
            </Tooltip>
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <DropdownMenuTrigger
                      render={
                        <Button variant="outline" size="icon" aria-label={tc("moreActions")} />
                      }
                    />
                  }
                >
                  <MoreHorizontal aria-hidden />
                </TooltipTrigger>
                <TooltipContent side="bottom">{tr("moreHint")}</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end">
                <DropdownMenuItem variant="destructive" onClick={() => setConfirming(true)}>
                  <Trash2 aria-hidden /> {tr("delete")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
          <section className={cn(CARD, "p-4")} aria-labelledby="school-details">
            <h2
              id="school-details"
              className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase"
            >
              {tr("details")}
            </h2>
            <dl className="divide-y divide-gray-100">
              <FieldRow label={t("type")} hint={t("typeHint")}>
                <InlineSelect
                  value={typeof storedType === "string" ? storedType : ""}
                  options={SCHOOL_TYPES.map((value) => ({ value, label: t(`types.${value}`) }))}
                  onSave={setType}
                  label={t("type")}
                  emptyLabel={t("notSet")}
                />
              </FieldRow>
              {ADDRESS_KEYS.map((key) => (
                <FieldRow key={key} label={t(`address.${key}`)}>
                  <InlineText
                    value={school.address?.[key] ?? ""}
                    onSave={(value) =>
                      save({ address: withAddressLine(school.address, key, value) })
                    }
                    label={t(`address.${key}`)}
                    placeholder={t(`addAddress.${key}`)}
                  />
                </FieldRow>
              ))}
              <FieldRow label={t("counselor")} hint={t("counselorHint")}>
                <OwnerSelect
                  value={school.owner ?? null}
                  onChange={(owner) => void save({ owner }).catch(() => {})}
                />
              </FieldRow>
              <FieldRow label={tr("tags")} hint={tr("tagsHint")}>
                <TagPicker kind="organizations" id={school.id} tags={school.tags ?? []} />
              </FieldRow>
              <FieldRow label={tr("created")}>
                <span className="text-muted-foreground" title={formatDateTime(school.created_at)}>
                  {formatRelative(school.created_at)}
                </span>
              </FieldRow>
              <FieldRow label={tr("updated")}>
                <span className="text-muted-foreground" title={formatDateTime(school.updated_at)}>
                  {formatRelative(school.updated_at)}
                </span>
              </FieldRow>
            </dl>
          </section>

          <section className="min-w-0">
            <Tabs defaultValue="prospects">
              <TabsList variant="line">
                <TabsTrigger value="prospects">{tr("tabs.prospects")}</TabsTrigger>
                <TabsTrigger value="applications">{tr("tabs.applications")}</TabsTrigger>
                <TabsTrigger value="timeline">{tr("tabs.timeline")}</TabsTrigger>
              </TabsList>
              <TabsContent value="prospects" className="pt-4">
                <ProspectsTab
                  school={school}
                  query={prospects}
                  page={prospectPage}
                  onPage={setProspectPage}
                  onAdd={() => setAdding(true)}
                />
              </TabsContent>
              <TabsContent value="applications" className="pt-4">
                <DealsMiniTable
                  organization={school.id}
                  emptyDescription={tr("noApplications", { name: school.name })}
                />
              </TabsContent>
              <TabsContent value="timeline" className="pt-4">
                <ActivityTimeline organization={school.id} />
              </TabsContent>
            </Tabs>
          </section>
        </div>
      </div>

      <PersonDialog
        open={adding}
        onOpenChange={setAdding}
        defaultOrganization={school.id}
        navigateOnCreate={false}
      />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={tr("deleteTitle", { name: school.name })}
        description={tr("deleteDescription")}
        confirmLabel={tr("delete")}
        destructive
        loading={removing}
        onConfirm={async () => {
          try {
            await remove(school.id).unwrap();
            setConfirming(false);
            toast.success(tr("deleted", { name: school.name }));
            router.push(href("/schools"));
          } catch (err) {
            toastApiError(err, tr("deleteFailed"));
          }
        }}
      />
    </div>
  );
}

/** The school's active prospects, paged by the platform (sch-12, sch-13). */
function ProspectsTab({
  school,
  query,
  page,
  onPage,
  onAdd,
}: {
  school: Organization;
  query: {
    data?: Paginated<Person>;
    error?: unknown;
    isLoading: boolean;
    refetch: () => unknown;
  };
  page: number;
  onPage: (page: number) => void;
  onAdd: () => void;
}) {
  const tr = useTranslations("schools.record");
  const { data, error, isLoading, refetch } = query;

  if (isLoading) return <LoadingScreen className="h-40 min-h-0 bg-transparent" />;
  if (error) return <LoadError error={error} onRetry={() => void refetch()} />;
  if (!data?.results.length) {
    return (
      <EmptyState
        icon={<Users aria-hidden />}
        title={tr("noProspectsTitle")}
        description={tr("noProspects", { name: school.name })}
        action={
          <Button className="ibl-button-primary" onClick={onAdd}>
            <Plus data-icon="inline-start" aria-hidden /> {tr("addProspect")}
          </Button>
        }
      />
    );
  }
  return (
    <div className={cn(CARD, "overflow-hidden")}>
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-2">
        <span className="text-muted-foreground text-xs font-medium">
          {tr("prospectCount", { count: data.count })}
        </span>
        <Button variant="outline" size="sm" onClick={onAdd}>
          <Plus data-icon="inline-start" aria-hidden /> {tr("addProspect")}
        </Button>
      </div>
      <div className="overflow-x-auto">
        <PeopleTable persons={data.results} columns={["program", "gradYear", "counselor"]} />
      </div>
      {data.count > PAGE_SIZE ? (
        <PaginationBar
          data={data}
          page={page}
          pageSize={PAGE_SIZE}
          onPageChange={onPage}
          className="border-t border-gray-100 px-4 py-2"
        />
      ) : null}
    </div>
  );
}
