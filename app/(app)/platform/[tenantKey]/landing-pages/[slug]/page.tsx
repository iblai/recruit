"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Code2, Copy, ExternalLink, Eye, Globe, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAdminMode } from "@/components/crm/admin-mode";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { EmptyState } from "@/components/crm/empty-state";
import { InfoTip } from "@/components/crm/info-tip";
import { OwnerSelect } from "@/components/crm/owner-select";
import { PageHeader } from "@/components/crm/page-header";
import { ZoneSelect } from "@/components/recruit/zone-select";
import { SimpleSelect } from "@/components/crm/simple-select";
import { LandingPageView } from "@/components/landing/landing-page-view";
import { LoadingScreen } from "@/components/loading-screen";
import { FieldsEditor } from "@/components/recruit/landing-pages/fields-editor";
import {
  FunnelCodeSelect,
  StageCodeSelect,
} from "@/components/recruit/landing-pages/landing-page-dialog";
import { LessonsEditor } from "@/components/recruit/landing-pages/lessons-editor";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import {
  errorStatus,
  useGetWebFormQuery,
  useListWebFormSubmissionsQuery,
  useUpdateWebFormMutation,
} from "@/lib/crm/api";
import { apiErrorMessage, toastApiError } from "@/lib/crm/errors";
import { entryTerms } from "@/lib/recruit/fields";
import {
  PROSPECT_STAGES,
  defaultZone,
  embedSnippet,
  fromWebForm,
  isTimeZone,
  landingPageUrl,
  newEvent,
  sourceCode,
  splitList,
  toWebForm,
  validateLandingPage,
  wallTime,
  withZone,
  zonedInstant,
  type LandingPage,
  type PageEvent,
} from "@/lib/recruit/landing-pages";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";
import { LIFECYCLE_LABELS } from "@/lib/recruit/vocabulary";
import { cn } from "@/lib/utils";

const CARD =
  "grid min-w-0 gap-3 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-4";

/** Asks before leaving with unsaved changes (page-66): the browser for a reload, `ask` for a link. */
// ponytail: the browser's Back inside the app isn't asked; the App Router has no navigation guard.
function useLeaveGuard(dirty: boolean, ask: (to: string) => void) {
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank") return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const to = new URL(link.href);
      if (to.origin !== window.location.origin || to.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      ask(`${to.pathname}${to.search}${to.hash}`);
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, ask]);
}

/** A label, its control and, when it needs one, the tip beside the label. */
function Field({
  id,
  label,
  tip,
  className,
  children,
}: {
  id?: string;
  label: string;
  tip?: [about: string, text: string];
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <div className="flex items-center gap-1">
        <Label htmlFor={id}>{label}</Label>
        {tip ? <InfoTip label={tip[0]}>{tip[1]}</InfoTip> : null}
      </div>
      {children}
    </div>
  );
}

/**
 * A landing page's editor (FR-101, FR-102): Content, Form, Routing and Share, the problems the
 * platform would refuse, and the live preview. Only an admin in Admin mode changes anything.
 */
export default function LandingPageEditor() {
  const t = useTranslations("pages.editor");
  const tp = useTranslations("pages");
  const tn = useTranslations("nav");
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ? decodeURIComponent(params.slug) : "";
  const router = useRouter();
  const { tenantKey, href } = useSession();
  const { adminMode } = useAdminMode();
  const { data: stored, isLoading, error } = useGetWebFormQuery(slug, { skip: !slug });
  const [update, { isLoading: saving }] = useUpdateWebFormMutation();
  const [draft, setDraft] = useState<LandingPage | null>(null);
  const [dirty, setDirty] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);

  // The platform's copy replaces the draft, unless the draft holds unsaved changes.
  useEffect(() => {
    if (stored && !dirty) setDraft(fromWebForm(stored));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored]);

  useBreadcrumbs([
    { label: tn("pages"), href: href("/landing-pages") },
    { label: draft?.title || stored?.name || t("loading") },
  ]);
  useLeaveGuard(dirty, setLeaving);
  useHoldsEdits(dirty);

  if (isLoading || (stored && !draft)) return <LoadingScreen className="min-h-0 flex-1" />;
  if (!stored || !draft) {
    const gone = errorStatus(error) === 404;
    return (
      <div className="flex min-h-0 flex-1 flex-col p-4 md:p-6">
        <EmptyState
          level={1}
          icon={<Globe aria-hidden />}
          title={gone ? t("goneTitle") : t("failedTitle")}
          description={gone ? t("goneBody") : apiErrorMessage(error)}
          action={
            <Button variant="outline" render={<Link href={href("/landing-pages")} />}>
              <ArrowLeft data-icon="inline-start" aria-hidden /> {t("back")}
            </Button>
          }
        />
      </div>
    );
  }

  const locked = !adminMode || saving;
  const version = stored.updated_at;
  const url = landingPageUrl(tenantKey, slug);
  // Every problem shows; only what the platform would refuse now holds Save (page-25, page-26).
  const problems = validateLandingPage(draft, { publish: true });
  const blocking = validateLandingPage(draft, { publish: draft.published });

  const patch = (next: Partial<LandingPage>) => {
    setDraft((d) => (d ? { ...d, ...next } : d));
    setDirty(true);
  };

  const persist = async (next: LandingPage, message: string) => {
    try {
      await update({ slug, body: toWebForm(next) }).unwrap();
      setDirty(false);
      toast.success(message);
      return true;
    } catch (err) {
      toastApiError(err, tp("saveFailed"));
      return false;
    }
  };

  const togglePublished = async (on: boolean) => {
    const next = { ...draft, published: on };
    const refused = validateLandingPage(next, { publish: on });
    if (refused.length) {
      const problem = refused[0].message;
      toast.error(on ? tp("fixBeforePublishing", { problem }) : tp("fixBeforeSaving", { problem }));
      return;
    }
    setDraft(next);
    if (!(await persist(next, on ? t("isLive") : t("unpublished"))))
      setDraft((d) => (d ? { ...d, published: !on } : d));
  };

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    toast.success(tp("linkCopied"));
  };

  return (
    <>
      <PageHeader
        icon={<Globe />}
        title={draft.title || t("loading")}
        description={<span className="font-mono">{`/p/${tenantKey}/${slug}`}</span>}
        actions={
          <>
            <div className="text-muted-foreground mr-1 flex items-center gap-2 text-xs font-medium">
              <Switch
                checked={draft.published}
                disabled={locked}
                onCheckedChange={(on: boolean) => void togglePublished(on)}
                aria-label={t("published")}
              />
              <span aria-hidden>{draft.published ? t("live") : t("draft")}</span>
            </div>
            <Tooltip>
              <TooltipTrigger
                render={<Button variant="outline" size="sm" onClick={() => void copy()} />}
              >
                <Copy data-icon="inline-start" aria-hidden /> {t("copyLink")}
              </TooltipTrigger>
              <TooltipContent side="bottom">{url}</TooltipContent>
            </Tooltip>
            <Button
              variant="outline"
              size="sm"
              disabled={!draft.published}
              render={
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label={t("openLabel")}
                />
              }
            >
              <ExternalLink data-icon="inline-start" aria-hidden /> {t("open")}
            </Button>
            <Button
              size="sm"
              className="ibl-button-primary"
              onClick={() => void persist(draft, t("saved"))}
              disabled={!dirty || locked || blocking.length > 0}
            >
              {saving ? (
                <Spinner size="sm" className="size-4 text-current" />
              ) : (
                <Save data-icon="inline-start" aria-hidden />
              )}
              {t("save")}
            </Button>
          </>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4 md:p-6 xl:grid xl:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] xl:items-start">
        <div className="min-w-0">
          {problems.length ? (
            <ul
              aria-label={t("problems")}
              className="mb-3 grid gap-0.5 rounded-lg border border-[var(--border-color,#e5e7eb)] bg-white px-3 py-2 text-xs text-gray-700"
            >
              {problems.map((p, i) => (
                <li key={i}>{p.message}</li>
              ))}
            </ul>
          ) : null}
          <Tabs defaultValue="content" className="gap-3">
            <TabsList variant="line" className="h-9 border-b border-gray-200 pb-1">
              <TabsTrigger value="content">{t("tabs.content")}</TabsTrigger>
              <TabsTrigger value="form">
                {t("tabs.form", { count: draft.fields.length })}
              </TabsTrigger>
              <TabsTrigger value="routing">{t("tabs.routing")}</TabsTrigger>
              <TabsTrigger value="share">{t("tabs.share")}</TabsTrigger>
            </TabsList>
            <TabsContent value="content">
              <div className="grid gap-3">
                <ContentTab draft={draft} patch={patch} version={version} locked={locked} />
                <EventCard draft={draft} patch={patch} version={version} locked={locked} />
                <fieldset disabled={locked} className={CARD}>
                  <LessonsEditor
                    course={draft.course}
                    onChange={(course) => patch({ course })}
                    version={version}
                    disabled={locked}
                  />
                </fieldset>
              </div>
            </TabsContent>
            <TabsContent value="form">
              <fieldset disabled={locked} className={CARD}>
                <p className="text-muted-foreground text-xs">{tp("form.intro")}</p>
                <FieldsEditor
                  fields={draft.fields}
                  onChange={(fields) => patch({ fields })}
                  version={version}
                  disabled={locked}
                />
              </fieldset>
            </TabsContent>
            <TabsContent value="routing">
              <RoutingTab draft={draft} patch={patch} version={version} locked={locked} />
            </TabsContent>
            <TabsContent value="share">
              <ShareTab slug={slug} url={url} title={draft.title} onCopy={() => void copy()} />
            </TabsContent>
          </Tabs>
        </div>
        <Preview draft={draft} />
      </div>

      <ConfirmDialog
        open={!!leaving}
        onOpenChange={(open) => !open && setLeaving(null)}
        title={t("leaveTitle")}
        description={t("leaveBody")}
        confirmLabel={t("leave")}
        onConfirm={() => {
          const to = leaving;
          setDirty(false);
          setLeaving(null);
          if (to) router.push(to);
        }}
      />
    </>
  );
}

type TabProps = {
  draft: LandingPage;
  patch: (next: Partial<LandingPage>) => void;
  version: string;
  locked: boolean;
};

/** Title, headline, subheadline, highlights, paragraphs, hero, button and thank-you (page-30 to page-32). */
function ContentTab({ draft, patch, version, locked }: TabProps) {
  const t = useTranslations("pages.content");
  return (
    <fieldset disabled={locked} className={CARD}>
      <Field id="page-title" label={t("title")} tip={[t("titleAbout"), t("titleTip")]}>
        <Input
          id="page-title"
          value={draft.title}
          maxLength={255}
          onChange={(e) => patch({ title: e.target.value })}
          className="h-8 text-sm"
        />
      </Field>
      <Field id="page-headline" label={t("headline")}>
        <Input
          id="page-headline"
          value={draft.headline}
          onChange={(e) => patch({ headline: e.target.value })}
          placeholder={t("headlinePlaceholder")}
          className="h-8 text-sm"
        />
      </Field>
      <Field id="page-subheadline" label={t("subheadline")}>
        <Textarea
          id="page-subheadline"
          rows={2}
          value={draft.subheadline}
          onChange={(e) => patch({ subheadline: e.target.value })}
        />
      </Field>
      {/* Uncontrolled, so a typed line break survives until the lines are parsed (page-31). */}
      <Field
        id="page-highlights"
        label={t("highlights")}
        tip={[t("highlightsAbout"), t("highlightsTip")]}
      >
        <Textarea
          id="page-highlights"
          key={`highlights-${version}`}
          rows={3}
          defaultValue={draft.highlights.join("\n")}
          onChange={(e) => patch({ highlights: splitList(e.target.value, "\n") })}
        />
      </Field>
      <Field id="page-body" label={t("body")} tip={[t("bodyAbout"), t("bodyTip")]}>
        <Textarea
          id="page-body"
          key={`body-${version}`}
          rows={3}
          defaultValue={draft.body.join("\n")}
          onChange={(e) => patch({ body: splitList(e.target.value, "\n") })}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="page-hero" label={t("hero")} tip={[t("heroAbout"), t("heroTip")]}>
          <Input
            id="page-hero"
            type="url"
            value={draft.heroImageUrl}
            onChange={(e) => patch({ heroImageUrl: e.target.value })}
            placeholder={t("heroPlaceholder")}
            className="h-8 text-sm"
          />
        </Field>
        <Field id="page-cta" label={t("cta")}>
          <Input
            id="page-cta"
            value={draft.ctaLabel}
            onChange={(e) => patch({ ctaLabel: e.target.value })}
            className="h-8 text-sm"
          />
        </Field>
        <Field id="page-success-title" label={t("successTitle")}>
          <Input
            id="page-success-title"
            value={draft.successTitle}
            maxLength={255}
            onChange={(e) => patch({ successTitle: e.target.value })}
            className="h-8 text-sm"
          />
        </Field>
        <Field id="page-success" label={t("successMessage")} className="sm:col-span-2">
          <Textarea
            id="page-success"
            rows={2}
            value={draft.successMessage}
            onChange={(e) => patch({ successMessage: e.target.value })}
          />
        </Field>
      </div>
    </fieldset>
  );
}

/** Event: when and where, in the event's own time zone, and when sign-ups close (page-33 to page-36, page-67). */
function EventCard({ draft, patch, locked }: TabProps) {
  const t = useTranslations("events");
  const { settings } = useRecruitSettings();
  const event = draft.event;
  const set = (next: Partial<PageEvent>) => event && patch({ event: { ...event, ...next } });
  return (
    <fieldset disabled={locked} className={CARD}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-gray-900">{t("event")}</p>
          <p className="text-muted-foreground text-xs">{t("hint")}</p>
        </div>
        <Switch
          checked={!!event}
          disabled={locked}
          onCheckedChange={(on: boolean) =>
            patch({ event: on ? newEvent(defaultZone(settings.timeZone)) : undefined })
          }
          aria-label={t("event")}
        />
      </div>
      {event ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {(["startsAt", "endsAt", "signUpBy"] as const).map((key) => (
            <Field key={key} id={`page-event-${key}`} label={t(key)}>
              {/* The wall clock of the event's zone, whatever the editor's own (page-67). */}
              <Input
                id={`page-event-${key}`}
                type="datetime-local"
                value={wallTime(event[key], event.timeZone)}
                onChange={(e) => {
                  const at = zonedInstant(e.target.value, event.timeZone);
                  set(key === "startsAt" ? { startsAt: at } : { [key]: at || undefined });
                }}
                className="h-8 text-sm"
              />
            </Field>
          ))}
          <Field id="page-event-place" label={t("place")}>
            <Input
              id="page-event-place"
              value={event.place ?? ""}
              onChange={(e) => set({ place: e.target.value })}
              className="h-8 text-sm"
            />
          </Field>
          <Field id="page-event-zone" label={t("zone")} className="sm:col-span-2">
            <ZoneSelect
              id="page-event-zone"
              value={event.timeZone}
              searchPlaceholder={t("searchZones")}
              onChange={(zone) => patch({ event: withZone(event, zone) })}
              invalid={!isTimeZone(event.timeZone)}
              disabled={locked}
            />
          </Field>
          {isTimeZone(event.timeZone) ? (
            <p className="text-muted-foreground text-xs sm:col-span-2">
              {t("zoneLine", { zone: event.timeZone })}
            </p>
          ) : null}
        </div>
      ) : null}
    </fieldset>
  );
}

/** Where a submission lands: the application, funnel and stage, defaults, source, tags, stage and counselor (page-44 to page-50). */
function RoutingTab({ draft, patch, version, locked }: TabProps) {
  const t = useTranslations("pages.routing");
  const [terms] = useState(() => entryTerms());
  const routed = draft.createApplication;
  return (
    <fieldset disabled={locked} className={CARD}>
      <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-color,#e5e7eb)] px-3 py-2">
        <div>
          <p className="text-sm font-medium text-gray-900">{t("application")}</p>
          <p className="text-muted-foreground text-xs">{t("applicationHint")}</p>
        </div>
        <Switch
          checked={routed}
          disabled={locked}
          onCheckedChange={(on: boolean) => patch({ createApplication: on })}
          aria-label={t("application")}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="page-funnel" label={t("funnel")}>
          <FunnelCodeSelect
            id="page-funnel"
            value={draft.pipelineCode}
            onChange={(pipelineCode) => patch({ pipelineCode, stageCode: "" })}
            none={t("defaultFunnel")}
            disabled={locked || !routed}
          />
        </Field>
        <Field id="page-stage" label={t("stage")}>
          <StageCodeSelect
            id="page-stage"
            funnel={draft.pipelineCode}
            value={draft.stageCode}
            onChange={(stageCode) => patch({ stageCode })}
            emptyLabel={t("firstStage")}
            disabled={locked || !routed}
          />
        </Field>
        <Field id="page-program" label={t("program")} tip={[t("programAbout"), t("programTip")]}>
          <Input
            id="page-program"
            value={draft.program}
            maxLength={200}
            onChange={(e) => patch({ program: e.target.value })}
            className="h-8 text-sm"
          />
        </Field>
        <Field id="page-term" label={t("term")}>
          <SimpleSelect
            id="page-term"
            value={draft.term}
            onChange={(term) => patch({ term })}
            options={[...new Set([...terms, draft.term].filter(Boolean))].map((value) => ({
              value,
              label: value,
            }))}
            emptyLabel={t("anyTerm")}
            size="sm"
            disabled={locked}
          />
        </Field>
        <Field id="page-source" label={t("source")} tip={[t("sourceAbout"), t("sourceTip")]}>
          <Input
            id="page-source"
            value={draft.sourceCode}
            onChange={(e) => patch({ sourceCode: sourceCode(e.target.value) })}
            className="h-8 font-mono text-sm"
          />
        </Field>
        <Field id="page-tags" label={t("tags")} tip={[t("tagsAbout"), t("tagsTip")]}>
          {/* Uncontrolled, so a typed comma survives until the tags are parsed (page-48). */}
          <Input
            id="page-tags"
            key={`tags-${version}`}
            defaultValue={draft.tags.join(", ")}
            onChange={(e) => patch({ tags: splitList(e.target.value, ",") })}
            className="h-8 text-sm"
          />
        </Field>
        <Field id="page-prospect-stage" label={t("stageOfProspect")}>
          <SimpleSelect
            id="page-prospect-stage"
            value={draft.lifecycleStage}
            onChange={(stage) => patch({ lifecycleStage: stage as LandingPage["lifecycleStage"] })}
            options={PROSPECT_STAGES.map((value) => ({ value, label: LIFECYCLE_LABELS[value] }))}
            size="sm"
            disabled={locked}
          />
        </Field>
        <Field id="page-owner" label={t("counselor")}>
          <OwnerSelect
            id="page-owner"
            value={draft.ownerId}
            onChange={(ownerId) => patch({ ownerId })}
            disabled={locked}
          />
        </Field>
      </div>
    </fieldset>
  );
}

/** The public link, the embed snippet and the count of sign-ups (page-51 to page-53). */
function ShareTab({
  slug,
  url,
  title,
  onCopy,
}: {
  slug: string;
  url: string;
  title: string;
  onCopy: () => void;
}) {
  const t = useTranslations("pages.share");
  const tp = useTranslations("pages");
  const { href } = useSession();
  const { data, error } = useListWebFormSubmissionsQuery({ slug, page_size: 1 });
  return (
    <section className={CARD}>
      <Field id="page-link" label={t("link")}>
        <div className="flex items-center gap-2">
          <Input id="page-link" readOnly value={url} className="h-8 font-mono text-xs" />
          <Button variant="outline" size="sm" onClick={onCopy}>
            <Copy data-icon="inline-start" aria-hidden /> {t("copy")}
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">{t("utm")}</p>
      </Field>
      <div className="grid gap-1.5">
        <Label htmlFor="page-embed" className="flex items-center gap-1">
          <Code2 className="size-3.5" aria-hidden /> {t("embed")}
        </Label>
        <Textarea
          id="page-embed"
          readOnly
          rows={3}
          value={embedSnippet(url, title)}
          className="font-mono text-xs"
        />
      </div>
      <div className="grid gap-1.5">
        <p className="text-sm font-medium">{t("submissions")}</p>
        <p className="text-sm text-gray-900">
          {error ? (
            <span className="text-destructive">
              {tp("countFailed", { reason: apiErrorMessage(error) })}
            </span>
          ) : data ? (
            t("soFar", { count: data.count })
          ) : (
            "—"
          )}
          {" · "}
          <Link href={href("/prospects")} className="text-[#0058cc] underline underline-offset-2">
            {t("seeProspects")}
          </Link>
        </p>
      </div>
    </section>
  );
}

/** The page as visitors see it, branded, scaled down, following each keystroke (page-54 to page-57). */
function Preview({ draft }: { draft: LandingPage }) {
  const t = useTranslations("pages.preview");
  const { tenantKey } = useSession();
  const { settings, branding, error } = useRecruitSettings();
  return (
    <section aria-label={t("title")} className="min-w-0 xl:sticky xl:top-0">
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
          <Eye className="size-3.5" aria-hidden /> {t("title")}
        </span>
        <span className="text-muted-foreground truncate text-xs">
          {error ? t("brandingFailed", { reason: apiErrorMessage(error) }) : t("branding")}
        </span>
      </div>
      <div className="overflow-hidden rounded-xl border border-[var(--border-color,#e5e7eb)]">
        <div style={{ zoom: 0.62 }}>
          <LandingPageView
            page={draft}
            platform={tenantKey}
            branding={branding}
            preview
            chatSrc={settings.studentAgentId ? `/chat/${encodeURIComponent(tenantKey)}` : undefined}
          />
        </div>
      </div>
    </section>
  );
}
