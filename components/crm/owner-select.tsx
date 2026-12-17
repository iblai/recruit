"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SearchSelect, type SearchOption } from "@/components/crm/search-select";
import { useMembers, type Me } from "@/hooks/use-members";
import { useSession } from "@/hooks/use-session";

/** "<name> (me)" for the signed-in counselor. */
function useMe(): Me {
  const t = useTranslations("counselor");
  const { userId, displayName, username } = useSession();
  return { id: userId, label: t("me", { name: displayName || username }) };
}

/** A record's counselor, picked from the platform's members by search, or Unassigned. */
export function OwnerSelect({
  id,
  value,
  onChange,
  noneLabel,
  disabled,
}: {
  id?: string;
  value: number | null;
  onChange: (owner: number | null) => void;
  /** The empty choice: "Unassigned" unless a filter or a picker names it otherwise. */
  noneLabel?: string;
  disabled?: boolean;
}) {
  const t = useTranslations("counselor");
  const me = useMe();
  const [picked, setPicked] = useState<SearchOption>();
  const label =
    value === null
      ? undefined
      : value === me.id
        ? me.label
        : picked?.value === String(value)
          ? picked.label
          : t("user", { id: String(value) });
  return (
    <SearchSelect
      id={id}
      value={value === null ? null : String(value)}
      valueLabel={label}
      noneLabel={noneLabel ?? t("unassigned")}
      searchPlaceholder={t("search")}
      useResults={useMembers}
      params={me}
      onChange={(next, option) => {
        setPicked(option);
        onChange(next === null ? null : Number(next));
      }}
      disabled={disabled}
    />
  );
}

/** A row's counselor: the platform names none on rows yet, so others read "User #N" (spec, Waiting). */
export function OwnerName({ owner }: { owner?: number | null }) {
  const t = useTranslations("counselor");
  const me = useMe();
  if (owner == null) return <>{t("unassigned")}</>;
  return <>{owner === me.id ? me.label : t("user", { id: String(owner) })}</>;
}
