"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { reportSignUp } from "@/components/landing/ad-tags";
import type { FormField, LandingPage } from "@/lib/recruit/landing-pages";
import {
  CONSENT_KEY,
  asksForTexts,
  isConsentField,
  pickUtm,
  submissionOutcome,
  type SubmissionIssue,
} from "@/lib/recruit/sign-up";

type Value = string | boolean;

/**
 * The visitor's form (FR-105): plain inputs posted from the browser to `action`, the platform's
 * public route, with no credential, the honeypot, the utm tags and click ids, and the consent the page's
 * system question records. The editor's `preview` and the community platform's `sample` send
 * nothing.
 */
export function LandingForm({
  page,
  action,
  accent,
  preview = false,
  sample = false,
}: {
  page: LandingPage;
  action: string;
  accent: string;
  preview?: boolean;
  sample?: boolean;
}) {
  const t = useTranslations("landing");
  const [values, setValues] = useState<Record<string, Value>>({});
  const [website, setWebsite] = useState("");
  const [issues, setIssues] = useState<SubmissionIssue[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const questions = page.fields.filter((f) => !isConsentField(f));

  // Typing clears that question's message (pub-09).
  const set = (key: string, value: Value) => {
    setValues((v) => ({ ...v, [key]: value }));
    setIssues((list) => list.filter((i) => i.key !== key));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (preview) {
      setDone(true);
      return;
    }
    if (sample) {
      setError(t("sample"));
      return;
    }
    setBusy(true);
    setError("");
    // Giving an email on the page is consent to email (constitution VII).
    const emailed = questions.some((f) => f.type === "email" && String(values[f.key] ?? "").trim());
    const consent = emailed && page.fields.some(isConsentField) ? { [CONSENT_KEY]: true } : {};
    try {
      const res = await fetch(action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: { ...values, ...consent },
          website,
          utm: pickUtm(new URLSearchParams(window.location.search)),
          page_url: window.location.href,
        }),
      });
      const outcome = submissionOutcome(res.status, await res.json().catch(() => null));
      setIssues(outcome.ok ? [] : outcome.issues);
      if (outcome.ok) {
        setDone(true);
        // One lead, and only for answers the platform filed as new (pub-30).
        reportSignUp(outcome.created);
      } else setError(outcome.detail || t(outcome.error));
    } catch {
      setError(t("offline"));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div
        aria-live="polite"
        className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm"
      >
        <div
          className="mx-auto flex size-12 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: accent }}
          aria-hidden
        >
          <Check className="size-6" strokeWidth={2.2} />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-gray-900">
          {page.successTitle || t("thanks")}
        </h2>
        {page.successMessage ? (
          <p className="mt-2 text-sm leading-6 text-gray-600">{page.successMessage}</p>
        ) : null}
        {preview ? (
          <button
            type="button"
            onClick={() => setDone(false)}
            className="mt-6 text-sm font-medium underline underline-offset-4"
            style={{ color: accent }}
          >
            {t("backToForm")}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      noValidate
      aria-label={page.title}
      className="relative rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {questions.map((f) => (
          <Question
            key={f.key}
            field={f}
            value={values[f.key]}
            error={issues.find((i) => i.key === f.key)?.message}
            accent={accent}
            onChange={(v) => set(f.key, v)}
          />
        ))}
      </div>
      {/* The honeypot: hidden from people, filled by bots (pub-15). */}
      <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden>
        <label>
          {t("website")}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </label>
      </div>
      {error ? (
        <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="mt-6 inline-flex w-full items-center justify-center rounded-xl px-5 py-3 text-base font-semibold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60"
        style={{ backgroundColor: accent }}
      >
        {busy ? t("sending") : page.ctaLabel || t("submit")}
      </button>
      <p className="mt-3 text-center text-xs leading-5 text-gray-600">
        {asksForTexts(page) ? `${t("privacy")} ${t("texts")}` : t("privacy")}
      </p>
    </form>
  );
}

// The public read carries no mapping: the standard questions are known by their keys.
const AUTOFILL: Record<string, string> = {
  first_name: "given-name",
  last_name: "family-name",
  name: "name",
  email: "email",
  phone: "tel",
  city: "address-level2",
  state: "address-level1",
  country: "country-name",
};
const WIDE = new Set(["school", "program"]);
const INPUT_TYPES: Partial<Record<FormField["type"], string>> = {
  email: "email",
  tel: "tel",
  number: "number",
  date: "date",
};

/** One question: its label, a red * when required, its help or its message (pub-05, pub-06). */
function Question({
  field,
  value,
  error,
  accent,
  onChange,
}: {
  field: FormField;
  value: Value | undefined;
  error?: string;
  accent: string;
  onChange: (value: Value) => void;
}) {
  const t = useTranslations("landing");
  const id = `lp-${field.key}`;
  const note = error ? `${id}-error` : field.help ? `${id}-help` : undefined;
  const star = field.required ? (
    <span className="ml-0.5 text-rose-700" aria-hidden>
      *
    </span>
  ) : null;
  const hint = error ? (
    <p id={note} className="mt-1 text-xs text-rose-700">
      {error}
    </p>
  ) : field.help ? (
    <p id={note} className="mt-1 text-xs text-gray-600">
      {field.help}
    </p>
  ) : null;
  const common = {
    id,
    required: field.required,
    "aria-invalid": !!error,
    "aria-describedby": note,
    // A question still being written (the editor's preview) is named all the same.
    ...(!field.label.trim() && { "aria-label": t("untitled") }),
  };

  if (field.type === "checkbox") {
    return (
      <div className="sm:col-span-2">
        <label htmlFor={id} className="flex items-start gap-3">
          <input
            {...common}
            type="checkbox"
            checked={value === true}
            onChange={(e) => onChange(e.target.checked)}
            className="mt-1 size-4 rounded border-gray-300"
            style={{ accentColor: accent }}
          />
          <span className="text-sm leading-6 text-gray-700">
            {field.label}
            {star}
          </span>
        </label>
        {hint}
      </div>
    );
  }

  const text = typeof value === "string" ? value : "";
  const control = {
    ...common,
    value: text,
    className: `mt-1.5 block w-full rounded-lg border bg-white px-3 py-2.5 text-[15px] text-gray-900 placeholder:text-gray-500 focus:ring-2 focus:outline-none ${error ? "border-rose-500" : "border-gray-300"}`,
    style: { "--tw-ring-color": `${accent}55` } as CSSProperties,
  };
  return (
    <div className={field.type === "textarea" || WIDE.has(field.key) ? "sm:col-span-2" : undefined}>
      <label htmlFor={id} className="block text-sm font-medium text-gray-800">
        {field.label}
        {star}
      </label>
      {field.type === "textarea" ? (
        <textarea
          {...control}
          rows={3}
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : field.type === "select" ? (
        <select {...control} onChange={(e) => onChange(e.target.value)}>
          <option value="">{field.placeholder || t("choose")}</option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <input
          {...control}
          type={INPUT_TYPES[field.type] ?? "text"}
          inputMode={field.type === "tel" ? "tel" : field.type === "number" ? "decimal" : undefined}
          autoComplete={
            AUTOFILL[field.key] ??
            (field.type === "email" ? "email" : field.type === "tel" ? "tel" : undefined)
          }
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {hint}
    </div>
  );
}
