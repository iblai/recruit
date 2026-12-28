"use client";

import { useState } from "react";
import { useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import type { ThunkDispatch, UnknownAction } from "@reduxjs/toolkit";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldRow } from "@/components/crm/inline-field";
import { useSession } from "@/hooks/use-session";
import { crmApi } from "@/lib/crm/api";
import { formatDateTime, formatRelative } from "@/lib/crm/format";
import type { Person } from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import { NotEnriched, StillReading, enrich } from "@/lib/finder/enrich";
import { CHANNELS, foundOf } from "@/lib/finder/found";
import { useFinderSettings } from "@/lib/finder/use-finder-settings";

const LINK = "break-all text-gray-900 underline underline-offset-4";

/** Where a found prospect came from, what their public profile showed, and Enrich (enr-01 to enr-11, web-10). */
export function FoundCard({ person }: { person: Person }) {
  const t = useTranslations("found");
  const { tenantKey, username } = useSession();
  const { settings, agentId } = useFinderSettings();
  const dispatch = useDispatch<ThunkDispatch<unknown, unknown, UnknownAction>>();
  const [reading, setReading] = useState(false);
  const found = foundOf(person);
  if (!found) return null;
  const at = found.platform ? CHANNELS[found.platform] : null;
  const channel = at?.label ?? "";
  const profile = found.profile;
  const optedOut = person.metadata?.opted_out === true;

  const reread = async () => {
    const request = dispatch(
      crmApi.endpoints.getPerson.initiate(person.id, { forceRefetch: true }),
    );
    try {
      return await request.unwrap();
    } finally {
      request.unsubscribe();
    }
  };

  const run = async () => {
    setReading(true);
    try {
      await enrich({
        platform: tenantKey,
        username,
        chiefId: agentId,
        basis: settings.foundBasis,
        person,
        reread,
      });
      toast.success(t("saved"));
    } catch (e) {
      toast.error(
        e instanceof StillReading
          ? t("stillReading")
          : t("notEnriched", { why: e instanceof NotEnriched ? e.message : t("broke") }),
      );
    } finally {
      dispatch(crmApi.util.invalidateTags(["Person", "Activity"]));
      setReading(false);
    }
  };

  return (
    <>
      <h2 className="text-muted-foreground mt-5 mb-2 text-xs font-semibold tracking-wide uppercase">
        {t("title")}
      </h2>
      <dl className="divide-y divide-gray-100">
        {found.profile_url ? (
          <FieldRow label={channel}>
            <a href={found.profile_url} target="_blank" rel="noopener noreferrer" className={LINK}>
              {at?.handles
                ? `@${found.handle}`
                : t("site", { site: new URL(found.profile_url).hostname })}
            </a>
          </FieldRow>
        ) : null}
        {found.said ? (
          <FieldRow label={t("said")}>
            <span className="text-gray-700">“{found.said}”</span>
            {found.post_url ? (
              <a
                href={found.post_url}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-1.5 text-xs text-gray-600 underline"
              >
                {t(at?.handles ? "openPost" : "openPage")}
              </a>
            ) : null}
          </FieldRow>
        ) : null}
        {found.criteria ? <FieldRow label={t("criteria")}>{found.criteria}</FieldRow> : null}
        <FieldRow label={t("source")}>{found.source}</FieldRow>
        <FieldRow label={t("basis")}>{found.basis}</FieldRow>
        <FieldRow label={t("when")}>
          <span className="text-muted-foreground" title={formatDateTime(found.at)}>
            {formatRelative(found.at)}
          </span>
        </FieldRow>
        {profile?.bio || found.bio ? (
          <FieldRow label={t("bio")}>
            <span className="break-words text-gray-700">{profile?.bio || found.bio}</span>
          </FieldRow>
        ) : null}
        {profile?.website ? (
          <FieldRow label={t("website")}>
            {/* Their own link: no referrer and no ranking. */}
            <a
              href={profile.website}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={LINK}
            >
              {new URL(profile.website).hostname}
            </a>
          </FieldRow>
        ) : null}
        {profile?.school ? <FieldRow label={t("school")}>{profile.school}</FieldRow> : null}
        {profile?.interests?.length ? (
          <FieldRow label={t("interests")}>{profile.interests.join(", ")}</FieldRow>
        ) : null}
        {profile?.posts?.length ? (
          <FieldRow label={t("posts")}>
            <ul className="grid gap-1.5">
              {profile.posts.map((p, i) => (
                <li key={i} className="break-words text-gray-700">
                  “{p.said}”
                  {p.post_url ? (
                    <a
                      href={p.post_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-1.5 text-xs text-gray-600 underline"
                    >
                      {t("openPost")}
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </FieldRow>
        ) : null}
        {profile?.at ? (
          <FieldRow label={t("profileRead")}>
            <span className="text-muted-foreground" title={formatDateTime(profile.at)}>
              {formatRelative(profile.at)}
            </span>
          </FieldRow>
        ) : null}
      </dl>
      {/* A contact found at a published address has nothing to read (enr-11), nor a person found on the Web (web-10). */}
      {at?.enrich && config.agentTurns() ? (
        <div className="mt-2 grid gap-1">
          <div>
            <Button
              variant="outline"
              size="sm"
              disabled={reading || optedOut}
              aria-describedby={optedOut ? "found-opted-out" : undefined}
              onClick={() => void run()}
            >
              {reading ? t("reading", { channel }) : t("enrich", { channel })}
            </Button>
          </div>
          {optedOut ? (
            <p id="found-opted-out" className="text-muted-foreground text-xs">
              {t("optedOut")}
            </p>
          ) : null}
        </div>
      ) : at?.enrich ? (
        <p className="text-muted-foreground mt-2 text-xs">{t("turnsOff")}</p>
      ) : null}
    </>
  );
}
