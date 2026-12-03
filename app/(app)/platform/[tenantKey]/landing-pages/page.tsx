"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CircleAlert,
  Copy,
  CopyPlus,
  ExternalLink,
  Globe,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAdminMode } from "@/components/crm/admin-mode";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { EmptyState } from "@/components/crm/empty-state";
import { PageHeader } from "@/components/crm/page-header";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { LoadingScreen } from "@/components/loading-screen";
import {
  LandingPageDialog,
  useSlugsLike,
} from "@/components/recruit/landing-pages/landing-page-dialog";
import { useSession } from "@/hooks/use-session";
import {
  useCreateWebFormMutation,
  useDeleteWebFormMutation,
  useListWebFormSubmissionsQuery,
  useListWebFormsQuery,
  useUpdateWebFormMutation,
} from "@/lib/crm/api";
import { apiErrorMessage, toastApiError } from "@/lib/crm/errors";
import { formatNumber, formatRelative } from "@/lib/crm/format";
import type { WebForm } from "@/lib/crm/types";
import {
  copySlug,
  fromWebForm,
  landingPageUrl,
  toWebForm,
  validateLandingPage,
} from "@/lib/recruit/landing-pages";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;
const COLUMNS = ["page", "funnel", "submissions", "updated", "published", "actions"] as const;
const th =
  "text-muted-foreground h-9 border-b border-[var(--border-color,#e5e7eb)] px-4 text-left text-xs font-medium whitespace-nowrap";
const td = "border-b border-gray-100 px-4 py-2 align-middle";

// A click on a row opens the page, but not one on its link, switch or menu (page-08).
const onControl = (target: EventTarget) =>
  target instanceof Element &&
  !!target.closest("a, button, input, [role=switch], [role=menu], [role=menuitem]");

export default function LandingPagesPage() {
  return (
    <Suspense fallback={<LoadingScreen className="min-h-0 flex-1" />}>
      <LandingPages />
    </Suspense>
  );
}

/** Landing pages (FR-100): the platform's pages in recruit's scope, newest change first, paged. */
function LandingPages() {
  const t = useTranslations("pages");
  const tc = useTranslations("common");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { href } = useSession();
  const { adminMode } = useAdminMode();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<WebForm | null>(null);
  const [remove, { isLoading: removing }] = useDeleteWebFormMutation();
  const { data, isLoading, error, refetch } = useListWebFormsQuery({
    page,
    page_size: PAGE_SIZE,
    ordering: "-updated_at",
  });

  // `?new=1` (⌘K, a link) opens New landing page once, for an admin in Admin mode (page-16).
  useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    if (adminMode) setCreating(true);
    router.replace(href("/landing-pages"));
  }, [searchParams, router, href, adminMode]);

  const newButton = (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>
        <Button
          size="sm"
          className="ibl-button-primary"
          disabled={!adminMode}
          onClick={() => setCreating(true)}
        >
          <Plus data-icon="inline-start" aria-hidden /> {t("new")}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{adminMode ? t("newHint") : t("adminsOnly")}</TooltipContent>
    </Tooltip>
  );

  return (
    <>
      <PageHeader
        icon={<Globe />}
        title={t("title")}
        count={data?.count ?? null}
        description={t("description")}
        actions={newButton}
      />

      <div className="flex min-h-0 flex-1 flex-col p-4 md:p-6">
        {isLoading ? (
          <LoadingScreen className="min-h-0 flex-1" />
        ) : error ? (
          <EmptyState
            icon={<CircleAlert aria-hidden />}
            title={t("unavailableTitle")}
            description={apiErrorMessage(error, t("unavailableBody"))}
            action={
              <Button variant="outline" onClick={() => void refetch()}>
                {tc("tryAgain")}
              </Button>
            }
          />
        ) : !data?.results.length ? (
          <EmptyState
            icon={<Globe aria-hidden />}
            title={t("emptyTitle")}
            description={t("emptyDescription")}
            action={
              adminMode ? (
                <Button className="ibl-button-primary" onClick={() => setCreating(true)}>
                  <Plus data-icon="inline-start" aria-hidden /> {t("createFirst")}
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full min-w-[56rem] border-separate border-spacing-0 text-sm">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr>
                    {COLUMNS.map((column) => (
                      <th
                        key={column}
                        scope="col"
                        className={cn(th, column === "submissions" && "text-right")}
                      >
                        {column === "actions" ? (
                          <span className="sr-only">{t("columns.actions")}</span>
                        ) : (
                          t(`columns.${column}`)
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((form) => (
                    <PageRow key={form.slug} form={form} onDelete={setDeleting} />
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              data={data}
              page={page}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
              className="border-t border-gray-100 px-4 py-2"
            />
          </div>
        )}
      </div>

      <LandingPageDialog open={creating} onOpenChange={setCreating} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("deleteTitle", { title: deleting?.name ?? "" })}
        description={t("deleteDescription")}
        confirmLabel={t("deleteConfirm")}
        destructive
        loading={removing}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await remove(deleting.slug).unwrap();
            setDeleting(null);
            toast.success(t("deleted"));
          } catch (err) {
            toastApiError(err);
          }
        }}
      />
    </>
  );
}

/** A page's count of sign-ups, its own read: "—" while loading, and a failure says so (page-07). */
function SubmissionCount({ slug }: { slug: string }) {
  const t = useTranslations("pages");
  const { data, error } = useListWebFormSubmissionsQuery({ slug, page_size: 1 });
  if (error)
    return (
      <span className="text-destructive text-xs">
        {t("countFailed", { reason: apiErrorMessage(error) })}
      </span>
    );
  return <>{data ? formatNumber(data.count) : "—"}</>;
}

/** One page: the row opens the editor; its switch and menu act in place (page-06 to page-15). */
function PageRow({ form, onDelete }: { form: WebForm; onDelete: (form: WebForm) => void }) {
  const t = useTranslations("pages");
  const router = useRouter();
  const { tenantKey, href } = useSession();
  const editor = href(`/landing-pages/${encodeURIComponent(form.slug)}`);
  const { routing } = form;
  return (
    <tr
      onClick={(e) => !onControl(e.target) && router.push(editor)}
      className="cursor-pointer transition-colors hover:bg-gray-50"
    >
      <td className={cn(td, "max-w-[24rem]")}>
        <Link
          href={editor}
          className="focus-visible:ring-ring/50 block truncate rounded-sm font-medium text-gray-900 outline-none focus-visible:ring-[3px]"
        >
          {form.name}
        </Link>
        <span className="text-muted-foreground block truncate font-mono text-xs">
          {`/p/${tenantKey}/${form.slug}`}
        </span>
      </td>
      <td className={cn(td, "text-xs text-gray-700")}>
        {routing.create_deal
          ? `${routing.pipeline_code || t("defaultFunnel")} · ${routing.stage_code || t("firstStage")}`
          : t("prospectOnly")}
      </td>
      <td className={cn(td, "text-right tabular-nums")}>
        <SubmissionCount slug={form.slug} />
      </td>
      <td className={cn(td, "text-muted-foreground whitespace-nowrap")}>
        {formatRelative(form.updated_at)}
      </td>
      <td className={td}>
        <PublishSwitch form={form} />
      </td>
      <td className={td}>
        <PageMenu form={form} editor={editor} onDelete={onDelete} />
      </td>
    </tr>
  );
}

/** Published: what publishing needs is checked first, and nothing is saved without it (page-09 to page-11). */
function PublishSwitch({ form }: { form: WebForm }) {
  const t = useTranslations("pages");
  const { adminMode } = useAdminMode();
  const [update, { isLoading }] = useUpdateWebFormMutation();

  const publish = async (on: boolean) => {
    const problems = on ? validateLandingPage(fromWebForm(form), { publish: true }) : [];
    if (problems.length) {
      toast.error(t("fixBeforePublishing", { problem: problems[0].message }));
      return;
    }
    try {
      await update({ slug: form.slug, body: { is_published: on } }).unwrap();
      toast.success(t(on ? "isLive" : "unpublished", { title: form.name }));
    } catch (err) {
      toastApiError(err, t("saveFailed"));
    }
  };

  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>
        <Switch
          checked={form.is_published}
          disabled={!adminMode || isLoading}
          onCheckedChange={(on: boolean) => void publish(on)}
          aria-label={t("publishLabel", { title: form.name })}
        />
      </TooltipTrigger>
      <TooltipContent>{form.is_published ? t("liveTip") : t("draftTip")}</TooltipContent>
    </Tooltip>
  );
}

/** Edit, Copy link, Open public page, Duplicate and Delete (page-12 to page-15). */
function PageMenu({
  form,
  editor,
  onDelete,
}: {
  form: WebForm;
  editor: string;
  onDelete: (form: WebForm) => void;
}) {
  const t = useTranslations("pages");
  const { tenantKey } = useSession();
  const { adminMode } = useAdminMode();
  const [create] = useCreateWebFormMutation();
  const slugsLike = useSlugsLike();
  const url = landingPageUrl(tenantKey, form.slug);

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    toast.success(t("linkCopied"));
  };

  // At the first copy address the platform holds no page at; the search covers a cut address too.
  const duplicate = async () => {
    try {
      const slug = copySlug(form.slug, await slugsLike(form.slug.slice(0, 50)));
      const title = t("copyTitle", { title: form.name });
      await create(toWebForm({ ...fromWebForm(form), slug, title, published: false })).unwrap();
      toast.success(t("duplicated"));
    } catch (err) {
      toastApiError(err, t("saveFailed"));
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("actionsFor", { title: form.name })}
          />
        }
      >
        <MoreHorizontal aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem render={<Link href={editor} />}>
          <Pencil aria-hidden /> {t("edit")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void copy()}>
          <Copy aria-hidden /> {t("copyLink")}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!form.is_published}
          render={
            <a href={url} target="_blank" rel="noreferrer noopener" aria-label={t("openPublic")} />
          }
        >
          <ExternalLink aria-hidden /> {t("openPublic")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!adminMode} onClick={() => void duplicate()}>
          <CopyPlus aria-hidden /> {t("duplicate")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={!adminMode}
          onClick={() => onDelete(form)}
        >
          <Trash2 aria-hidden /> {t("delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
