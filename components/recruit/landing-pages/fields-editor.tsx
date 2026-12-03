"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, Lock, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SimpleSelect } from "@/components/crm/simple-select";
import {
  FIELD_TYPES,
  MAPPINGS,
  fieldKey,
  newQuestion,
  splitList,
  withConsent,
  type FieldMapping,
  type FormField,
} from "@/lib/recruit/landing-pages";
import { isConsentField } from "@/lib/recruit/sign-up";

const ROW = "grid gap-2 rounded-lg border border-[var(--border-color,#e5e7eb)] bg-white p-2.5";

/** A key the label still writes: its own, or the one a new question was given (page-39). */
const follows = (f: FormField) => f.key === fieldKey(f.label) || /^question(_\d+)?$/.test(f.key);

/**
 * The form's questions in order (page-37 to page-41), each saying where its answer lands; the
 * system question is a locked row. `version` remounts the typed lists after a save.
 */
export function FieldsEditor({
  fields,
  onChange,
  version,
  disabled = false,
}: {
  fields: FormField[];
  onChange: (next: FormField[]) => void;
  version: string;
  disabled?: boolean;
}) {
  const t = useTranslations("pages.form");
  const td = useTranslations("pages.defaults");
  const asked = fields.filter((f) => !isConsentField(f));
  const save = (next: FormField[]) => onChange(withConsent(next));
  const set = (i: number, patch: Partial<FormField>) =>
    save(asked.map((f, at) => (at === i ? { ...f, ...patch } : f)));
  const move = (i: number, to: number) => {
    const next = [...asked];
    [next[i], next[to]] = [next[to], next[i]];
    save(next);
  };
  const icon = (label: string, onClick: () => void, off: boolean, child: ReactNode) => (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClick}
            disabled={disabled || off}
            aria-label={label}
          />
        }
      >
        {child}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );

  return (
    <div className="grid gap-2">
      {asked.map((f, i) => {
        const n = i + 1;
        return (
          <div key={`${f.key}-${i}`} className={ROW}>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
              <Input
                value={f.label}
                maxLength={200}
                disabled={disabled}
                onChange={(e) => {
                  const label = e.target.value;
                  set(i, follows(f) ? { label, key: fieldKey(label) } : { label });
                }}
                placeholder={t("labelPlaceholder")}
                aria-label={t("label", { n })}
                className="h-8 text-sm"
              />
              <SimpleSelect
                value={f.type}
                onChange={(type) =>
                  set(i, {
                    type: type as FormField["type"],
                    ...(type === "select" && !f.options?.length
                      ? { options: [td("option1"), td("option2")] }
                      : {}),
                  })
                }
                options={FIELD_TYPES.map((type) => ({ value: type, label: t(`types.${type}`) }))}
                size="sm"
                disabled={disabled}
                aria-label={t("type", { n })}
              />
              <div className="flex items-center gap-0.5">
                {icon(t("moveUp"), () => move(i, i - 1), i === 0, <ArrowUp aria-hidden />)}
                {icon(
                  t("moveDown"),
                  () => move(i, i + 1),
                  i === asked.length - 1,
                  <ArrowDown aria-hidden />,
                )}
                {icon(
                  t("remove"),
                  () => save(asked.filter((_, at) => at !== i)),
                  false,
                  <Trash2 aria-hidden />,
                )}
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
              <SimpleSelect
                value={f.mapTo ?? "none"}
                onChange={(mapTo) => set(i, { mapTo: mapTo as FieldMapping })}
                options={MAPPINGS.map((m) => ({ value: m, label: t(`mappings.${m}`) }))}
                size="sm"
                disabled={disabled}
                aria-label={t("mapping", { n })}
              />
              <Input
                value={f.placeholder ?? ""}
                maxLength={200}
                disabled={disabled}
                onChange={(e) => set(i, { placeholder: e.target.value })}
                placeholder={t("placeholderPlaceholder")}
                aria-label={t("placeholder", { n })}
                className="h-8 text-sm"
              />
              <div className="flex h-8 items-center gap-2 text-xs text-gray-700">
                <Switch
                  checked={!!f.required}
                  disabled={disabled}
                  onCheckedChange={(on: boolean) => set(i, { required: on })}
                  aria-label={t("requiredLabel", { n })}
                />
                <span aria-hidden>{t("required")}</span>
              </div>
            </div>
            {f.type === "select" ? (
              // Uncontrolled, so a typed comma survives until the list is parsed (page-40).
              <Input
                key={`${version}-${i}-${f.type}`}
                defaultValue={(f.options ?? []).join(", ")}
                disabled={disabled}
                onChange={(e) => set(i, { options: splitList(e.target.value, ",") })}
                placeholder={t("optionsPlaceholder")}
                aria-label={t("options", { n })}
                className="h-8 text-sm"
              />
            ) : null}
            <p className="text-muted-foreground font-mono text-xs">{t("key", { key: f.key })}</p>
          </div>
        );
      })}
      <div className={`${ROW} bg-gray-50`}>
        <p className="flex items-center gap-2 text-sm font-medium text-gray-900">
          <Lock className="size-3.5 text-gray-500" aria-hidden />
          {t("mappings.email_consent")}
        </p>
        <p className="text-muted-foreground text-xs">{t("consent")}</p>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="justify-start border-dashed"
        disabled={disabled}
        onClick={() => save([...asked, newQuestion(asked)])}
      >
        <Plus data-icon="inline-start" aria-hidden /> {t("add")}
      </Button>
    </div>
  );
}
