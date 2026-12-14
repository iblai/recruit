"use client";

import { useEffect, useRef, useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { SearchSelect, type SearchResults } from "@/components/crm/search-select";
import { SimpleSelect } from "@/components/crm/simple-select";
import { useDebounced } from "@/hooks/use-debounced";
import { changedFrom, useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import {
  errorStatus,
  useCreateWebFormMutation,
  useLazyListWebFormsQuery,
  useListPipelinesQuery,
} from "@/lib/crm/api";
import { openStages } from "@/lib/crm/deals";
import { apiErrorMessage } from "@/lib/crm/errors";
import config from "@/lib/iblai/config";
import { BRIEF_MAX, PROGRAM_MAX, Undrafted, draftPage, freeSlug } from "@/lib/recruit/draft-page";
import { entryTerms } from "@/lib/recruit/fields";
import {
  SLUG_RE,
  defaultZone,
  newLandingPage,
  slugify,
  toWebForm,
} from "@/lib/recruit/landing-pages";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";

/** Says why the platform refused, under `title`; a sample write says nothing, its dialog is open. */
export function toastRefusal(err: unknown, title: string) {
  if (errorStatus(err) !== "SAMPLE") toast.error(title, { description: apiErrorMessage(err) });
}

/** The addresses the platform holds that contain `text`, from its own search, every page of it. */
export function useSlugsLike() {
  const [list] = useLazyListWebFormsQuery();
  return async (text: string) => {
    const slugs = new Set<string>();
    for (let page: number | null = 1; page;) {
      const data = await list({ search: text, page, page_size: 100 }).unwrap();
      for (const form of data.results) slugs.add(form.slug);
      page = data.next_page;
    }
    return slugs;
  };
}

/** A funnel by its code, else the default one, with its stages. */
function useFunnel(code: string, skip = false) {
  const { currentData } = useListPipelinesQuery(
    code ? { code, page_size: 1 } : { is_default: true, page_size: 1 },
    { skip },
  );
  return currentData?.results.find((p) => (code ? p.code === code : p.is_default));
}

/** The platform's funnels whose name or code holds the text, picked by code. */
function useFunnelCodes(query: string, open: boolean): SearchResults {
  const { currentData, isFetching, error } = useListPipelinesQuery(
    { search: query || undefined, page_size: 20 },
    { skip: !open },
  );
  const options = (currentData?.results ?? []).map((p) => ({ value: p.code, label: p.name }));
  return { options, isFetching, error };
}

/** A funnel, searched on the platform and kept by its code; `none` offers the default. */
export function FunnelCodeSelect({
  id,
  value,
  onChange,
  none,
  disabled,
}: {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  none?: string;
  disabled?: boolean;
}) {
  const t = useTranslations("pages.dialog");
  const funnel = useFunnel(value);
  return (
    <SearchSelect
      id={id}
      value={value || null}
      valueLabel={funnel?.name ?? value}
      noneLabel={none}
      searchPlaceholder={t("searchFunnels")}
      useResults={useFunnelCodes}
      params={undefined}
      onChange={(code) => onChange(code ?? "")}
      disabled={disabled}
    />
  );
}

/** One of the funnel's open stages, by code (page-45). */
export function StageCodeSelect({
  id,
  funnel,
  value,
  onChange,
  emptyLabel,
  disabled,
}: {
  id?: string;
  funnel: string;
  value: string;
  onChange: (code: string) => void;
  emptyLabel: string;
  disabled?: boolean;
}) {
  const stages = openStages(useFunnel(funnel)?.stages);
  return (
    <SimpleSelect
      id={id}
      value={value}
      onChange={onChange}
      options={stages.map((s) => ({ value: s.code, label: s.name }))}
      emptyLabel={emptyLabel}
      size="sm"
      disabled={disabled}
    />
  );
}

/**
 * New landing page (page-16 to page-21): the address follows the title until it is typed, and the
 * platform says whether it is free; the page is made a draft with the standard questions and copy.
 * With Recruit set up, it can draft the page or a taster course from a brief (page-60 to page-65).
 */
export function LandingPageDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("pages.dialog");
  const tp = useTranslations("pages");
  const tc = useTranslations("common");
  const router = useRouter();
  const td = useTranslations("draft");
  const { href, tenantKey, username } = useSession();
  const { settings } = useRecruitSettings();
  const recruit = settings.studentAgentId ?? "";
  const titleRef = useRef<HTMLInputElement>(null);
  const [create, { isLoading }] = useCreateWebFormMutation();
  const slugsLike = useSlugsLike();
  const fallback = useFunnel("", !open);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [typed, setTyped] = useState(false);
  const [program, setProgram] = useState("");
  const [term, setTerm] = useState("");
  const [funnel, setFunnel] = useState("");
  const [stage, setStage] = useState("");
  const [checked, setChecked] = useState<{ slug: string; taken: boolean } | null>(null);
  const [terms] = useState(() => entryTerms());
  const [kind, setKind] = useState<"page" | "course">("page");
  const [brief, setBrief] = useState("");
  const [drafting, setDrafting] = useState(false);
  const defaults = useListPipelinesQuery({ is_default: true, page_size: 1 }, { skip: !open });
  const asked = useDebounced(slug);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setSlug("");
    setTyped(false);
    setProgram("");
    setTerm("");
    setFunnel("");
    setStage("");
    setChecked(null);
    setKind("page");
    setBrief("");
  }, [open]);
  // The funnel and its stage are preselected, so the typed fields tell an edit.
  useHoldsEdits(
    open &&
      changedFrom(
        { title: "", slug: "", program: "", term: "", kind: "page", brief: "" },
        { title, slug, program, term, kind, brief },
      ),
  );

  // The default funnel, preselected (page-19).
  useEffect(() => {
    if (open && fallback && !funnel) setFunnel(fallback.code);
  }, [open, fallback, funnel]);

  // Whether the platform holds the address (page-18).
  useEffect(() => {
    if (!open || !SLUG_RE.test(asked)) return;
    let current = true;
    slugsLike(asked)
      .then((slugs) => current && setChecked({ slug: asked, taken: slugs.has(asked) }))
      .catch(() => current && setChecked({ slug: asked, taken: false }));
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, asked]);

  const taken = checked?.slug === slug && checked.taken;
  const valid = !!title.trim() && SLUG_RE.test(slug) && checked?.slug === slug && !taken;

  const submit = async () => {
    if (!valid || isLoading) return;
    const page = newLandingPage({
      title,
      slug,
      program: program.trim(),
      term,
      pipelineCode: funnel,
      stageCode: stage,
    });
    try {
      await create(toWebForm(page)).unwrap();
      toast.success(t("created"));
      onOpenChange(false);
      router.push(href(`/landing-pages/${encodeURIComponent(page.slug)}`));
    } catch (err) {
      toastRefusal(err, t("createFailed"));
    }
  };

  // Recruit writes it from the school's sources; it lands as a draft at a free address (page-61, tst-02).
  const draft = async () => {
    setDrafting(true);
    try {
      const page = await draftPage({
        platform: tenantKey,
        username,
        agentId: recruit,
        kind,
        brief,
        program,
        timeZone: defaultZone(settings.timeZone),
      });
      const slug = await freeSlug(page.slug, slugsLike);
      await create(
        toWebForm({
          ...page,
          slug,
          sourceCode: `landing-${slug}`.slice(0, 64),
          pipelineCode: funnel,
          stageCode: stage,
          program: program.trim() || page.program,
          term: term || page.term,
        }),
      ).unwrap();
      toast.success(t("created"));
      onOpenChange(false);
      router.push(href(`/landing-pages/${encodeURIComponent(slug)}`));
    } catch (err) {
      if (err instanceof Undrafted) toast.error(td("failed", { reason: err.message }));
      else toastRefusal(err, t("createFailed"));
    } finally {
      setDrafting(false);
    }
  };
  const canDraft =
    (kind === "page" ? !!brief.trim() : !!program.trim()) && !drafting && !defaults.isLoading;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-lg" initialFocus={titleRef}>
        <DialogHeader className="p-4 pb-3">
          <DialogTitle>{tp("new")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3.5 px-4 pb-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {recruit && config.agentTurns() ? (
            <fieldset
              aria-labelledby="lp-brief-title"
              className="grid gap-1.5 border-b border-gray-100 pb-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span id="lp-brief-title" className="text-sm font-medium text-gray-900">
                  {td("brief")}
                </span>
                <div className="flex gap-3 text-xs text-gray-700">
                  {(["page", "course"] as const).map((k) => (
                    <label key={k} className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        name="lp-kind"
                        checked={kind === k}
                        onChange={() => setKind(k)}
                      />
                      {td(k === "page" ? "kindPage" : "kindCourse")}
                    </label>
                  ))}
                </div>
              </div>
              <Textarea
                id="lp-brief"
                aria-label={td("brief")}
                rows={3}
                maxLength={BRIEF_MAX}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                placeholder={td(kind === "page" ? "briefPlaceholder" : "courseBriefPlaceholder")}
                aria-describedby="lp-brief-hint"
              />
              <p id="lp-brief-hint" className="text-muted-foreground text-xs">
                {td(
                  kind === "page"
                    ? "briefHint"
                    : program.trim()
                      ? "courseHint"
                      : "courseNeedsProgram",
                )}
              </p>
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!canDraft}
                  onClick={() => void draft()}
                >
                  {drafting ? <Spinner size="sm" className="size-4 text-current" /> : null}
                  {drafting ? td("drafting") : td(kind === "page" ? "draftPage" : "draftCourse")}
                </Button>
              </div>
            </fieldset>
          ) : recruit ? (
            <p className="text-muted-foreground border-b border-gray-100 pb-3 text-xs">
              {td("turnsOff")}
            </p>
          ) : null}
          <div className="grid gap-1.5">
            <Label htmlFor="lp-title">{t("title")}</Label>
            <Input
              id="lp-title"
              ref={titleRef}
              value={title}
              maxLength={255}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!typed) setSlug(slugify(e.target.value));
              }}
              placeholder={t("titlePlaceholder")}
              required
              className="h-8 text-sm"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="lp-slug">{t("slug")}</Label>
            <Input
              id="lp-slug"
              value={slug}
              maxLength={64}
              onChange={(e) => {
                setTyped(true);
                setSlug(slugify(e.target.value, { max: 64, typing: true }));
              }}
              placeholder={t("slugPlaceholder")}
              aria-invalid={taken || undefined}
              aria-describedby="lp-slug-hint"
              className="h-8 font-mono text-sm"
            />
            <p
              id="lp-slug-hint"
              className={taken ? "text-destructive text-xs" : "text-muted-foreground text-xs"}
            >
              {taken ? t("taken") : t("slugHint", { slug: slug || "…" })}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="lp-program">
                {kind === "course" && recruit ? td("program") : t("program")}
              </Label>
              <Input
                id="lp-program"
                value={program}
                maxLength={kind === "course" && recruit ? PROGRAM_MAX : 200}
                onChange={(e) => setProgram(e.target.value)}
                placeholder={t("programPlaceholder")}
                className="h-8 text-sm"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="lp-term">{t("term")}</Label>
              <SimpleSelect
                id="lp-term"
                value={term}
                onChange={setTerm}
                options={terms.map((value) => ({ value, label: value }))}
                emptyLabel={t("anyTerm")}
                size="sm"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="lp-funnel">{t("funnel")}</Label>
              <FunnelCodeSelect
                id="lp-funnel"
                value={funnel}
                onChange={(code) => {
                  setFunnel(code);
                  setStage("");
                }}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="lp-stage">{t("stage")}</Label>
              <StageCodeSelect
                id="lp-stage"
                funnel={funnel}
                value={stage}
                onChange={setStage}
                emptyLabel={t("firstStage")}
              />
            </div>
          </div>
          <DialogFooter className="mt-1">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tc("cancel")}
            </Button>
            <Button type="submit" className="ibl-button-primary" disabled={!valid || isLoading}>
              {isLoading ? <Spinner size="sm" className="size-4 text-current" /> : null}
              {t("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
