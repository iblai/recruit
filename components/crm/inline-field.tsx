"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Pencil, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InfoTip } from "@/components/crm/info-tip";
import { SimpleSelect, type SelectOption } from "@/components/crm/simple-select";
import { cn } from "@/lib/utils";
import { useHoldsEdits } from "@/hooks/use-holds-edits";

/** A labelled row of a record's fields: the label, its one-sentence tip, and the value. */
export function FieldRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("fields");
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-2 py-1.5">
      <dt className="text-muted-foreground flex items-center gap-1 pt-1 text-xs font-medium">
        <span className="min-w-0 truncate">{label}</span>
        {hint ? <InfoTip label={t("about", { label })}>{hint}</InfoTip> : null}
      </dt>
      <dd className="min-w-0 text-sm text-gray-900">{children}</dd>
    </div>
  );
}

/**
 * Text edited in place: Enter or leaving the field saves, Escape cancels. A save that rejects
 * keeps the field open with what was typed; `onSave` shows why.
 */
export function InlineText({
  value,
  onSave,
  label,
  placeholder,
  type = "text",
  link,
  maxLength,
  disabled,
  className,
}: {
  value?: string | null;
  onSave: (value: string) => Promise<unknown> | void;
  /** The field's accessible name while it is edited. */
  label: string;
  placeholder: string;
  type?: "text" | "email" | "number";
  /** The value as a link (a mail link), beside its own edit button. */
  link?: (value: string) => ReactNode;
  maxLength?: number;
  disabled?: boolean;
  className?: string;
}) {
  const t = useTranslations("common");
  const tf = useTranslations("fields");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const readRef = useRef<HTMLButtonElement>(null);
  // One save at a time: the blur after Enter must not send it again.
  const busy = useRef(false);
  // Back to the field after Enter or Escape, not after leaving it for elsewhere.
  const refocus = useRef(false);

  useEffect(() => {
    if (!editing) setDraft(value ?? "");
  }, [value, editing]);
  useHoldsEdits(editing && draft !== (value ?? ""));
  useEffect(() => {
    if (editing) ref.current?.focus();
    else if (refocus.current) {
      refocus.current = false;
      readRef.current?.focus();
    }
  }, [editing]);

  const close = (back: boolean) => {
    refocus.current = back;
    setEditing(false);
  };

  const commit = async (back: boolean) => {
    if (busy.current) return;
    if (draft === (value ?? "")) return close(back);
    busy.current = true;
    setSaving(true);
    try {
      await onSave(draft);
      close(back);
    } catch {
      // The field stays open with the draft; `onSave` said why.
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const row =
    "group/field -mx-1.5 flex w-[calc(100%+0.75rem)] min-w-0 items-start justify-between gap-2 rounded-md px-1.5 py-1";
  const pencil =
    "mt-0.5 size-3 shrink-0 text-gray-400 opacity-0 transition-opacity group-hover/field:opacity-100 group-focus-visible/field:opacity-100";

  if (!editing && value && link) {
    // A link must not sit inside the edit button.
    return (
      <div className={cn(row, className)}>
        <span className="min-w-0 break-words">{link(value)}</span>
        {disabled ? null : (
          <button
            ref={readRef}
            type="button"
            onClick={() => setEditing(true)}
            aria-label={tf("edit", { field: label })}
            title={t("clickToEdit")}
            className="focus-visible:ring-ring/50 -my-1 inline-grid size-6 shrink-0 place-items-center rounded-sm outline-none focus-visible:ring-[3px]"
          >
            <Pencil
              className={cn(pencil, "mt-0 group-focus-within/field:opacity-100")}
              aria-hidden
            />
          </button>
        )}
      </div>
    );
  }

  if (!editing) {
    return (
      <button
        ref={readRef}
        type="button"
        disabled={disabled}
        onClick={() => setEditing(true)}
        title={disabled ? undefined : t("clickToEdit")}
        className={cn(row, "text-left hover:bg-gray-50 disabled:hover:bg-transparent", className)}
      >
        <span className={cn("min-w-0 break-words", !value && "text-muted-foreground italic")}>
          {value || placeholder}
        </span>
        {disabled ? null : <Pencil className={pencil} aria-hidden />}
      </button>
    );
  }

  return (
    <div className="flex items-start gap-1">
      <Input
        ref={ref}
        type={type}
        value={draft}
        // Read-only, not disabled: a disabled input drops the focus mid-save.
        readOnly={saving}
        maxLength={maxLength}
        aria-label={label}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") close(true);
          if (e.key === "Enter") {
            e.preventDefault();
            void commit(true);
          }
        }}
        onBlur={() => void commit(false)}
        className="h-8 text-sm"
      />
      <Button
        variant="ghost"
        size="icon-xs"
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void commit(true)}
        aria-label={t("save")}
      >
        <Check aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => close(true)}
        aria-label={t("cancel")}
      >
        <X aria-hidden />
      </Button>
    </div>
  );
}

/** A choice saved as soon as it is picked; `""` is the empty one, offered as `emptyLabel`. */
export function InlineSelect({
  value,
  options,
  onSave,
  label,
  emptyLabel,
  disabled,
}: {
  value?: string | null;
  options: readonly SelectOption[];
  onSave: (value: string) => Promise<unknown> | void;
  label: string;
  emptyLabel?: string;
  disabled?: boolean;
}) {
  // Never disabled while saving: the trigger would drop the focus the pick returned to it.
  return (
    <SimpleSelect
      value={value ?? ""}
      // `onSave` says why a pick was refused; the record's value shows again.
      onChange={(next) => void Promise.resolve(onSave(next)).catch(() => {})}
      options={options}
      emptyLabel={emptyLabel}
      size="sm"
      disabled={disabled}
      aria-label={label}
      className="h-8 border-transparent bg-transparent shadow-none hover:bg-gray-50"
    />
  );
}
