"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { LoadError } from "@/components/crm/load-error";
import { PersonAvatar } from "@/components/crm/people/person-avatar";
import { LoadingScreen } from "@/components/loading-screen";
import { useDebounced } from "@/hooks/use-debounced";
import { useListPersonsQuery, useMergePersonsMutation } from "@/lib/crm/api";
import { toastApiError } from "@/lib/crm/errors";
import type { Person } from "@/lib/crm/types";

const PAGE_SIZE = 20;

/**
 * Merge duplicates (pro-38 to pro-40): active prospects searched on the platform; the ones ticked
 * hand their applications, activities and tags to this prospect and stay as inactive records.
 */
export function PersonMergeDialog({
  open,
  onOpenChange,
  person,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Person;
}) {
  const t = useTranslations("prospects.merge");
  const tc = useTranslations("common");
  const [merge, { isLoading: merging }] = useMergePersonsMutation();
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim());
  const { data, error, isLoading, refetch } = useListPersonsQuery(
    { active: true, search: q || undefined, page_size: PAGE_SIZE },
    { skip: !open },
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelected([]);
    setConfirming(false);
  }, [open]);

  // The prospect itself is never its own duplicate.
  const candidates = (data?.results ?? []).filter((p) => p.id !== person.id);
  const toggle = (id: string) =>
    setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const run = async () => {
    try {
      await merge({ primary_id: person.id, duplicate_ids: selected }).unwrap();
      setConfirming(false);
      onOpenChange(false);
      toast.success(t("merged", { count: selected.length, name: person.name }));
    } catch (err) {
      setConfirming(false);
      toastApiError(err, t("failed"));
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("title", { name: person.name })}</DialogTitle>
            <DialogDescription>{t("description", { name: person.name })}</DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
              aria-hidden
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("search")}
              aria-label={t("searchLabel")}
              className="h-8 pl-8 text-sm"
            />
          </div>
          <div className="max-h-72 min-h-40 overflow-auto rounded-lg border border-[var(--border-color,#e5e7eb)]">
            {isLoading ? (
              <LoadingScreen className="h-40 min-h-0" />
            ) : error ? (
              <LoadError error={error} onRetry={() => void refetch()} className="border-0" />
            ) : candidates.length === 0 ? (
              <p className="text-muted-foreground p-6 text-center text-sm">
                {q ? t("noMatch") : t("noOne")}
              </p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {candidates.map((p) => (
                  <li key={p.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-gray-50">
                      <Checkbox
                        checked={selected.includes(p.id)}
                        onCheckedChange={() => toggle(p.id)}
                        aria-label={t("select", { name: p.name })}
                      />
                      <PersonAvatar name={p.name} className="size-6 text-[10px]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-900">
                          {p.name}
                        </span>
                        {p.primary_email ? (
                          <span className="text-muted-foreground block truncate text-xs">
                            {p.primary_email}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {tc("cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={!selected.length || merging}
              onClick={() => setConfirming(true)}
            >
              {t("submit", { count: selected.length })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("confirmTitle")}
        description={t("confirmBody", { count: selected.length, name: person.name })}
        confirmLabel={t("confirm")}
        destructive
        loading={merging}
        onConfirm={run}
      />
    </>
  );
}
