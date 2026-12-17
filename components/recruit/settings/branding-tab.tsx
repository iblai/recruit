"use client";

import { useState } from "react";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Spinner } from "@iblai/iblai-js/web-containers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/crm/empty-state";
import { BrandBand } from "@/components/landing/landing-page-view";
import { LoadingScreen } from "@/components/loading-screen";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import { isAdsLabel, isGoogleTagId, isMetaPixelId } from "@/lib/recruit/ad-tags";
import {
  DEFAULT_ACCENT,
  brandingProblems,
  isHexColor,
  type BrandingField,
  type RecruitSettings,
} from "@/lib/recruit/org-settings";
import { pageBranding } from "@/lib/recruit/public-page";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";
import type { PublicSettings } from "@/lib/security/policy";

const card = "rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white";
const problem = "text-destructive text-xs";

type Update = ReturnType<typeof useRecruitSettings>["update"];

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** A save that says how it went where the admin pressed; a failure keeps what they typed. */
function useSave(update: Update, saved: string) {
  const t = useTranslations("branding");
  const [busy, setBusy] = useState(false);
  const save = async (patch: Record<string, string>) => {
    setBusy(true);
    try {
      if (await update(patch)) toast.success(saved);
    } catch (err) {
      const reason = apiErrorMessage(err, "");
      toast.error(t("failed"), reason ? { description: reason } : undefined);
    } finally {
      setBusy(false);
    }
  };
  return { busy, save };
}

/** Branding (FR-120, FR-121): how every public page shows the school, and the ad tags it may load. */
export function BrandingTab() {
  const t = useTranslations("branding");
  const tc = useTranslations("common");
  const { settings, publicSettings, isLoading, error, refetch, update } = useRecruitSettings();

  if (isLoading) return <LoadingScreen className="h-96 min-h-0 bg-transparent" />;
  if (error)
    return (
      <EmptyState
        icon={<CircleAlert aria-hidden />}
        title={t("loadFailed")}
        description={apiErrorMessage(error)}
        action={
          <Button variant="outline" onClick={() => void refetch()}>
            {tc("tryAgain")}
          </Button>
        }
      />
    );
  return (
    <>
      <BrandingCard settings={settings} publicSettings={publicSettings} update={update} />
      <AdTagsCard settings={settings} update={update} />
    </>
  );
}

/** Institution name, logo, accent and admissions email, with the band and button as pages show them (brand-01 to brand-03). */
function BrandingCard({
  settings,
  publicSettings,
  update,
}: {
  settings: RecruitSettings;
  publicSettings?: PublicSettings;
  update: Update;
}) {
  const t = useTranslations("branding");
  const tl = useTranslations("landing");
  const { tenantKey } = useSession();
  const [values, setValues] = useState<Record<BrandingField, string>>(() => ({
    institutionName: text(settings.institutionName),
    logoUrl: text(settings.logoUrl),
    accentColor: text(settings.accentColor),
    contactEmail: text(settings.contactEmail),
  }));
  const [tried, setTried] = useState(false);
  const { busy, save } = useSave(update, t("saved"));
  // Compared as a save stores them: trimmed.
  useHoldsEdits(
    (Object.keys(values) as BrandingField[]).some(
      (k) => values[k].trim() !== text(settings[k]).trim(),
    ),
  );
  const bad = new Set(tried ? brandingProblems(values) : []);
  // What a page shows with these values, its fallbacks and readable accent included.
  const brand = (recruit: Partial<Record<BrandingField, string>>) =>
    pageBranding(
      { ...publicSettings, metadata: { ...publicSettings?.metadata, apps: { recruit } } },
      tenantKey,
    );
  const preview = brand(values);
  const fallback = brand({});
  const accent = values.accentColor.trim();

  const input = (field: BrandingField) => ({
    id: `brand-${field}`,
    value: values[field],
    onChange: (e: { target: { value: string } }) =>
      setValues((v) => ({ ...v, [field]: e.target.value })),
    "aria-invalid": bad.has(field),
    "aria-describedby": bad.has(field) ? `brand-${field}-problem` : undefined,
  });
  const note = (field: BrandingField) =>
    bad.has(field) ? (
      <p id={`brand-${field}-problem`} className={problem}>
        {t(`problems.${field}`)}
      </p>
    ) : null;

  const submit = () => {
    setTried(true);
    if (!brandingProblems(values).length) void save(values);
  };

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <section aria-labelledby="branding-title" className={`${card} p-4`}>
        <h2 id="branding-title" className="text-sm font-semibold text-gray-900">
          {t("title")}
        </h2>
        <p className="text-muted-foreground mt-1 text-xs">{t("body")}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="brand-institutionName">{t("name")}</Label>
            <Input
              {...input("institutionName")}
              placeholder={fallback.name}
              className="h-8 text-sm"
            />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="brand-logoUrl">{t("logo")}</Label>
            <Input
              {...input("logoUrl")}
              type="url"
              placeholder={fallback.logoUrl || t("logoPlaceholder")}
              className="h-8 text-sm"
            />
            {note("logoUrl")}
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="brand-accentColor">{t("accent")}</Label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label={t("pickAccent")}
                value={isHexColor(accent) ? accent.toLowerCase() : DEFAULT_ACCENT}
                onChange={(e) => setValues((v) => ({ ...v, accentColor: e.target.value }))}
                className="h-8 w-10 shrink-0 cursor-pointer rounded-md border border-[var(--border-color,#e5e7eb)] bg-white p-0.5"
              />
              <Input
                {...input("accentColor")}
                placeholder={DEFAULT_ACCENT}
                className="h-8 font-mono text-sm"
              />
            </div>
            {note("accentColor")}
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="brand-contactEmail">{t("email")}</Label>
            <Input
              {...input("contactEmail")}
              type="email"
              placeholder={fallback.contactEmail || t("emailPlaceholder")}
              className="h-8 text-sm"
            />
            {note("contactEmail")}
          </div>
        </div>
        <div className="mt-4">
          <Button className="ibl-button-primary" size="sm" disabled={busy} onClick={submit}>
            {busy ? <Spinner size="sm" className="size-4 text-current" /> : null}
            {t("save")}
          </Button>
        </div>
      </section>

      <section aria-label={t("preview")} className={`${card} overflow-hidden`}>
        <BrandBand branding={preview} />
        <div className="p-4">
          <span
            className="flex w-full items-center justify-center rounded-xl px-5 py-3 text-base font-semibold text-white"
            style={{ backgroundColor: preview.accentColor }}
          >
            {tl("submit")}
          </span>
          {isHexColor(accent) && preview.accentColor.toLowerCase() !== accent.toLowerCase() ? (
            <p className="text-muted-foreground mt-3 text-xs">
              {t("darkened", { color: preview.accentColor })}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}

const AD_FIELDS = [
  { key: "googleTagId", valid: isGoogleTagId },
  { key: "googleAdsLabel", valid: isAdsLabel },
  { key: "metaPixelId", valid: isMetaPixelId },
] as const;

type AdField = (typeof AD_FIELDS)[number];

/** The Google tag, the Ads conversion label and the Meta Pixel landing pages may load (brand-04 to brand-07). */
function AdTagsCard({ settings, update }: { settings: RecruitSettings; update: Update }) {
  const t = useTranslations("branding.ads");
  const [values, setValues] = useState<Record<AdField["key"], string>>(() => ({
    googleTagId: text(settings.googleTagId),
    googleAdsLabel: text(settings.googleAdsLabel),
    metaPixelId: text(settings.metaPixelId),
  }));
  const { busy, save } = useSave(update, t("saved"));
  useHoldsEdits(AD_FIELDS.some((f) => values[f.key].trim() !== text(settings[f.key]).trim()));
  const bad = (f: AdField) => values[f.key].trim() !== "" && !f.valid(values[f.key].trim());

  return (
    <section aria-labelledby="ads-title" className={`${card} mt-4 p-4`}>
      <h2 id="ads-title" className="text-sm font-semibold text-gray-900">
        {t("title")}
      </h2>
      <p className="text-muted-foreground mt-1 text-xs">{t("body")}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {AD_FIELDS.map((f) => (
          <div key={f.key} className="grid content-start gap-1.5">
            <Label htmlFor={`ads-${f.key}`}>{t(`${f.key}.label`)}</Label>
            <Input
              id={`ads-${f.key}`}
              value={values[f.key]}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              aria-invalid={bad(f)}
              aria-describedby={`ads-${f.key}-note`}
              className="h-8 font-mono text-sm"
            />
            <p
              id={`ads-${f.key}-note`}
              className={bad(f) ? problem : "text-muted-foreground text-xs"}
            >
              {bad(f) ? t("invalid") : t(`${f.key}.hint`)}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-4">
        <Button
          className="ibl-button-primary"
          size="sm"
          disabled={busy || AD_FIELDS.some(bad)}
          onClick={() => void save(values)}
        >
          {busy ? <Spinner size="sm" className="size-4 text-current" /> : null}
          {t("save")}
        </Button>
      </div>
    </section>
  );
}
