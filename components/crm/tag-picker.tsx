"use client";

import { useState } from "react";
import { Check, Plus, Tag as TagIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TagChip } from "@/components/crm/tag-chip";
import { isValidHex, nextTagColor } from "@/components/crm/tags/tag-color-picker";
import { useDebounced } from "@/hooks/use-debounced";
import {
  useAttachDealTagMutation,
  useAttachOrganizationTagMutation,
  useAttachPersonTagMutation,
  useCreateTagMutation,
  useDetachDealTagMutation,
  useDetachOrganizationTagMutation,
  useDetachPersonTagMutation,
  useListTagsQuery,
} from "@/lib/crm/api";
import { apiErrorMessage, toastApiError } from "@/lib/crm/errors";
import { sortTags } from "@/lib/crm/format";
import type { TagChip as TagChipType } from "@/lib/crm/types";

const PICKER_PAGE = 20;

/** The records a tag goes on, by their path on the platform. */
export type TaggedKind = "persons" | "organizations" | "deals";

/** The tag endpoints of one record. */
function useTagging(kind: TaggedKind, id: string | number) {
  const [attachPerson] = useAttachPersonTagMutation();
  const [detachPerson] = useDetachPersonTagMutation();
  const [attachSchool] = useAttachOrganizationTagMutation();
  const [detachSchool] = useDetachOrganizationTagMutation();
  const [attachDeal] = useAttachDealTagMutation();
  const [detachDeal] = useDetachDealTagMutation();
  return {
    attach: (tag_id: number) =>
      (kind === "deals"
        ? attachDeal({ id: Number(id), tag_id })
        : kind === "persons"
          ? attachPerson({ id: String(id), tag_id })
          : attachSchool({ id: String(id), tag_id })
      ).unwrap(),
    detach: (tag_id: number) =>
      (kind === "deals"
        ? detachDeal({ id: Number(id), tag_id })
        : kind === "persons"
          ? detachPerson({ id: String(id), tag_id })
          : detachSchool({ id: String(id), tag_id })
      ).unwrap(),
  };
}

/**
 * A record's tags (FR-080): × detaches one; Add tag searches the platform's tags, picks one to
 * attach or detach, and creates one inline when no tag has that exact name.
 */
export function TagPicker({
  kind,
  id,
  tags,
  disabled,
}: {
  kind: TaggedKind;
  id: string | number;
  tags: TagChipType[];
  /** Chips only: no Add tag and no ×. */
  disabled?: boolean;
}) {
  const t = useTranslations("tags.picker");
  const td = useTranslations("tags.dialog");
  const { attach, detach } = useTagging(kind, id);
  const [createTag, { isLoading: creating }] = useCreateTagMutation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim());
  // With nothing typed this is the list itself; its count is every tag's, for the next color.
  const everyTag = useListTagsQuery({ page_size: PICKER_PAGE }, { skip: !open });
  const found = useListTagsQuery({ name: q || undefined, page_size: PICKER_PAGE }, { skip: !open });
  const exact = useListTagsQuery({ name__iexact: q, page_size: 1 }, { skip: !open || !q });
  const attached = new Set(tags.map((tag) => tag.id));
  const match = exact.currentData?.results[0];
  const results = found.currentData?.results ?? [];
  // The exact name first, wherever the search's page put it.
  const shown = match ? [match, ...results.filter((tag) => tag.id !== match.id)] : results;
  const settled = !!found.currentData && (!q || !!exact.currentData);
  const error = found.error ?? exact.error ?? everyTag.error;

  const toggle = async (tagId: number) => {
    try {
      await (attached.has(tagId) ? detach(tagId) : attach(tagId));
    } catch (err) {
      toastApiError(err);
    }
  };

  const create = async () => {
    if (!q || creating) return;
    try {
      const color = nextTagColor(everyTag.data?.count ?? 0);
      const tag = await createTag({ name: q, color }).unwrap();
      await attach(tag.id);
      setQuery("");
      toast.success(td("created", { name: tag.name }));
    } catch (err) {
      toastApiError(err);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {sortTags(tags).map((tag) => (
        <TagChip
          key={tag.id}
          tag={tag}
          onRemove={disabled ? undefined : () => void toggle(tag.id)}
        />
      ))}
      {disabled ? null : (
        <Popover open={open} onOpenChange={setOpen}>
          <Tooltip>
            <TooltipTrigger
              render={
                <PopoverTrigger
                  render={
                    <Button
                      variant="outline"
                      size="xs"
                      className="text-muted-foreground rounded-full border-dashed"
                    />
                  }
                />
              }
            >
              <TagIcon data-icon="inline-start" aria-hidden /> {t("add")}
            </TooltipTrigger>
            <TooltipContent>{t("hint")}</TooltipContent>
          </Tooltip>
          <PopoverContent className="w-64 p-0" align="start">
            <Command shouldFilter={false}>
              <CommandInput
                autoFocus
                placeholder={t("search")}
                value={query}
                onValueChange={setQuery}
              />
              {/* Outside the list: a listbox holds options only. */}
              {!shown.length && (settled || error) ? (
                <p className="text-muted-foreground px-3 py-4 text-center text-sm">
                  {error ? apiErrorMessage(error) : q ? t("noMatch") : t("none")}
                </p>
              ) : null}
              <CommandList>
                {shown.length ? (
                  <CommandGroup>
                    {shown.map((tag) => (
                      <CommandItem
                        key={tag.id}
                        value={String(tag.id)}
                        onSelect={() => void toggle(tag.id)}
                      >
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: isValidHex(tag.color) ? tag.color : "#888888" }}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                        {attached.has(tag.id) ? <Check className="size-4" aria-hidden /> : null}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ) : null}
                {q && settled && !match ? (
                  <>
                    <CommandSeparator />
                    <CommandGroup>
                      <CommandItem
                        value="__create"
                        disabled={creating}
                        onSelect={() => void create()}
                      >
                        <Plus className="size-4" aria-hidden />
                        {t("create", { name: q })}
                      </CommandItem>
                    </CommandGroup>
                  </>
                ) : null}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
