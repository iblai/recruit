"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
import { useSession } from "@/hooks/use-session";
import {
  useAttachPersonTagMutation,
  useCreateActivityMutation,
  useCreatePersonMutation,
  useCreateTagMutation,
  useLazyListPersonsQuery,
  useLazyListTagsQuery,
  usePatchMetadataMutation,
  useUpdateActivityMutation,
} from "@/lib/crm/api";
import { apiErrorMessage } from "@/lib/crm/errors";
import type { Activity, Person } from "@/lib/crm/types";
import { sessionAuthorization } from "@/lib/iblai/platform";
import { syncCrmCopy } from "@/lib/finder/crm-app";
import {
  CHANNELS,
  channelTag,
  foundPerson,
  idOf,
  profileUrl,
  shortlistOf,
} from "@/lib/finder/found";
import { closedShortlist, uniqueIdTaken } from "./review";

/**
 * An agent's shortlist of people found on a channel (find-07 to find-14, find-19 to find-25,
 * web-08, web-09): a person ticks who is kept, and closing the review leaves nothing kept about
 * anyone else but their id.
 */
export function ShortlistDialog({
  activity,
  onClose,
}: {
  activity: Activity | null;
  onClose: () => void;
}) {
  const t = useTranslations("shortlist");
  const { href, username } = useSession();
  const list = useMemo(() => (activity ? shortlistOf(activity) : null), [activity]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [matches, setMatches] = useState<Record<number, Person>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [findPersons] = useLazyListPersonsQuery();
  const [findTags] = useLazyListTagsQuery();
  const [createPerson] = useCreatePersonMutation();
  const [createTag] = useCreateTagMutation();
  const [attachTag] = useAttachPersonTagMutation();
  const [patchMetadata] = usePatchMetadataMutation();
  const [createActivity] = useCreateActivityMutation();
  const [update] = useUpdateActivityMutation();

  // Someone on file with the same name, asked one candidate at a time (find-09).
  useEffect(() => {
    setPicked(new Set());
    setMatches({});
    setProblem("");
    if (!list) return;
    let stopped = false;
    void (async () => {
      for (const [i, c] of list.people.entries()) {
        if (stopped) return;
        if (c.on_file) continue;
        const found = await findPersons({ search: c.name, page_size: 10 })
          .unwrap()
          .catch(() => null);
        const same = found?.results.find(
          (p) => p.name.trim().toLowerCase() === c.name.trim().toLowerCase(),
        );
        if (!stopped && same) setMatches((m) => ({ ...m, [i]: same }));
      }
    })();
    return () => {
      stopped = true;
    };
  }, [list, findPersons]);

  if (!activity || !list) return null;

  const close = async (kept: number, passed: string[]) => {
    try {
      // One write: a list is never left emptied but open.
      await update({
        id: activity.id,
        body: {
          is_done: true,
          metadata: closedShortlist(list, kept, username, new Date(), passed),
        },
      }).unwrap();
      return true;
    } catch (e) {
      setProblem(t("notCleared", { why: apiErrorMessage(e) }));
      return false;
    }
  };

  /** Finder's tag by name, made when missing. */
  const tagNamed = async (name: string) => {
    const { results } = await findTags({ name__iexact: name, page_size: 5 }).unwrap();
    const hit = results.find((tag) => tag.name.toLowerCase() === name.toLowerCase());
    return hit ?? (await createTag({ name, color: "#6b7280" }).unwrap());
  };

  // Their channel tag here, and the CRM app's copy; a retry finds the record and does both again.
  const keep = async (person: Person) => {
    const found = person.metadata?.found as { platform?: keyof typeof CHANNELS } | undefined;
    if (found?.platform) {
      const tag = await tagNamed(channelTag(found.platform));
      if (!person.tags?.some((held) => held.id === tag.id))
        await attachTag({ id: person.id, tag_id: tag.id })
          .unwrap()
          .catch((e: unknown) => {
            if ((e as { status?: unknown }).status !== 409) throw e;
          });
    }
    const copy = await syncCrmCopy(sessionAuthorization(), person, true);
    // Kept again while their copy says Do not contact: this record says so too (find-23).
    if (copy.stopped && person.metadata?.opted_out !== true) {
      await patchMetadata({
        kind: "persons",
        id: person.id,
        patch: { opted_out: true, opted_out_at: new Date().toISOString() },
      }).unwrap();
      await createActivity({
        type: "note",
        title: t("stoppedTitle"),
        comment: t("stoppedNote"),
        person: person.id,
        owner: person.owner ?? null,
        is_done: true,
      }).unwrap();
    }
  };

  const addSelected = async () => {
    setBusy(true);
    setProblem("");
    let added = 0;
    let onFile = 0;
    let kept = 0;
    try {
      for (const i of [...picked].sort((a, b) => a - b)) {
        const c = list.people[i];
        let person: Person | undefined;
        try {
          person = await createPerson(foundPerson(c, list)).unwrap();
          added++;
        } catch (e) {
          if (!uniqueIdTaken(e)) {
            setProblem(t("addStopped", { added, name: c.name, why: apiErrorMessage(e) }));
            return;
          }
          onFile++;
          const uid = idOf(c);
          person = await findPersons({ search: uid, page_size: 100 })
            .unwrap()
            .then((r) => r.results.find((p) => p.unique_id === uid))
            .catch(() => undefined);
        }
        if (!person) continue;
        try {
          await keep(person);
          kept++;
        } catch (e) {
          // The sentence ends `{why}` with its own period.
          const why = apiErrorMessage(e).replace(/\.$/, "");
          setProblem(t("copyStopped", { added, name: c.name, why }));
          return;
        }
      }
      // Everyone else a person saw and didn't keep: their id alone, so new lists leave them out.
      const passed = list.people.filter((c, i) => !picked.has(i) && !c.on_file).map(idOf);
      if (await close(kept, passed)) {
        toast.success(t("added", { added, onFile }));
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const discardAll = async () => {
    setBusy(true);
    setProblem("");
    const passed = list.people.filter((c) => !c.on_file).map(idOf);
    if (await close(0, passed)) {
      toast.success(t("discarded"));
      onClose();
    }
    setBusy(false);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{list.criteria || t("title")}</DialogTitle>
          <DialogDescription>{t("hint")}</DialogDescription>
        </DialogHeader>
        <dl className="grid gap-1 rounded-lg border border-[var(--border-color,#e5e7eb)] px-3 py-2 text-xs text-gray-600">
          <div>
            <dt className="inline font-medium text-gray-700">{t("where")}: </dt>
            <dd className="inline">{list.source}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-gray-700">{t("basis")}: </dt>
            <dd className="inline">{list.basis}</dd>
          </div>
        </dl>
        <ul className="-mx-1 max-h-[55vh] divide-y divide-gray-100 overflow-y-auto px-1">
          {list.people.map((c, i) => {
            const id = `sl-${i}`;
            const match = matches[i];
            const { label, handles } = CHANNELS[c.platform];
            const place = [
              c.program,
              [c.city, c.state].filter(Boolean).join(", "),
              c.graduation_year && t("classOf", { year: c.graduation_year }),
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <li key={idOf(c)} className="flex gap-3 py-3">
                <Checkbox
                  id={id}
                  className="mt-0.5"
                  disabled={!!c.on_file || busy}
                  checked={picked.has(i)}
                  onCheckedChange={(on) =>
                    setPicked((s) => {
                      const next = new Set(s);
                      if (on) next.add(i);
                      else next.delete(i);
                      return next;
                    })
                  }
                />
                <div className="min-w-0 flex-1 text-sm">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <label htmlFor={id} className="font-medium text-gray-900">
                      {c.name}
                    </label>
                    <a
                      href={handles ? profileUrl(c.platform, c.handle!) : c.post_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs break-all text-gray-600 hover:underline"
                    >
                      {handles
                        ? t("handleOn", { handle: c.handle!, channel: label })
                        : t("onWeb", { site: new URL(c.post_url!).hostname })}
                    </a>
                  </div>
                  <p className="mt-1 break-words text-gray-700">“{c.said}”</p>
                  {c.post_url ? (
                    <a
                      href={c.post_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-gray-600 hover:underline"
                    >
                      {t(handles ? "openPost" : "openPage")}
                    </a>
                  ) : null}
                  <p className="mt-1 text-xs text-gray-600">{c.why}</p>
                  {/* Everything that would be kept is shown before it is. */}
                  {c.bio ? <p className="mt-0.5 text-xs text-gray-600">{c.bio}</p> : null}
                  {place ? <p className="mt-0.5 text-xs text-gray-600">{place}</p> : null}
                  {c.on_file ? (
                    <Link
                      href={href(`/prospects/${c.on_file}`)}
                      className="mt-1 inline-block text-xs text-gray-700 underline-offset-4 hover:underline"
                    >
                      {t("onFile")}
                    </Link>
                  ) : match ? (
                    <Link
                      href={href(`/prospects/${match.id}`)}
                      className="mt-1 inline-block text-xs text-gray-700 underline-offset-4 hover:underline"
                    >
                      {t("possibleMatch", { name: match.name })}
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        {problem ? (
          <p role="alert" className="text-destructive text-sm">
            {problem}
          </p>
        ) : null}
        <DialogFooter className="flex-wrap">
          <Button variant="outline" onClick={() => void discardAll()} disabled={busy}>
            {t("discardAll")}
          </Button>
          <Button
            className="ibl-button-primary"
            onClick={() => void addSelected()}
            disabled={busy || picked.size === 0}
          >
            {t("addSelected", { count: picked.size })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
