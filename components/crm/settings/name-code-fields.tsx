"use client";

import type { KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { slugify } from "@/components/crm/settings/utils";

/** A new funnel's, stage's or source's name and code; `typed` once the code is typed by hand. */
export interface NameCode {
  name: string;
  code: string;
  typed: boolean;
}

export const NO_NAME: NameCode = { name: "", code: "", typed: false };

/** Name and Code, both required; the code is written from the name until it is typed. */
export function NameCodeFields({
  id,
  value,
  onChange,
  touched,
  taken,
  nameMax,
  placeholders,
  onSubmit,
}: {
  id: string;
  value: NameCode;
  onChange: (value: NameCode) => void;
  /** Submitted once: what is missing says so. */
  touched: boolean;
  /** The platform refused the code: another record holds it. */
  taken: boolean;
  nameMax: number;
  placeholders: { name: string; code: string };
  onSubmit: () => void;
}) {
  const t = useTranslations("settings");
  const tm = useTranslations("crm");
  const nameProblem = touched && !value.name.trim() ? t("nameRequired") : null;
  const codeProblem =
    touched && !slugify(value.code) ? t("codeRequired") : taken ? tm("taken") : null;
  const enter = (e: KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    onSubmit();
  };

  return (
    <>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-name`}>{t("name")}</Label>
        <Input
          id={`${id}-name`}
          value={value.name}
          maxLength={nameMax}
          onChange={(e) =>
            onChange({
              ...value,
              name: e.target.value,
              code: value.typed ? value.code : slugify(e.target.value),
            })
          }
          onKeyDown={enter}
          placeholder={placeholders.name}
          className="h-8 text-sm"
          aria-invalid={!!nameProblem}
          aria-describedby={nameProblem ? `${id}-name-problem` : undefined}
        />
        {nameProblem ? (
          <p id={`${id}-name-problem`} className="text-destructive text-xs">
            {nameProblem}
          </p>
        ) : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-code`}>{t("code")}</Label>
        <Input
          id={`${id}-code`}
          value={value.code}
          maxLength={64}
          onChange={(e) => onChange({ ...value, code: slugify(e.target.value, true), typed: true })}
          onKeyDown={enter}
          placeholder={placeholders.code}
          className="h-8 font-mono text-sm"
          aria-invalid={!!codeProblem}
          aria-describedby={`${id}-code-note`}
        />
        <p
          id={`${id}-code-note`}
          className={codeProblem ? "text-destructive text-xs" : "text-muted-foreground text-xs"}
        >
          {codeProblem ?? t("codeHint")}
        </p>
      </div>
    </>
  );
}
