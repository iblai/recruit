"use client";

/**
 * What waits for a person (FR-170): shortlists, handoffs and drafts, one page at a time from the
 * platform and asked again every minute, and, for an admin in Admin mode, the unpublished pages.
 */
import { useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { useAdminMode } from "@/components/crm/admin-mode";
import { useSession } from "@/hooks/use-session";
import { useListActivitiesQuery } from "@/lib/crm/api";
import { needsYouPage, type NeedsYouKind } from "@/lib/recruit/needs-you-query";
import { useEveryLandingPage } from "@/lib/recruit/use-landing-pages";

const EVERY_MINUTE = { pollingInterval: 60_000 } as const;

export function useNeedsYou() {
  const { userId } = useSession();
  const { adminMode } = useAdminMode();
  const viewer = { adminMode, userId };
  const [page, setPage] = useState<Record<NeedsYouKind, number>>({
    shortlist: 1,
    handoff: 1,
    follow_up: 1,
  });
  const ask = (kind: NeedsYouKind) => needsYouPage(kind, viewer, page[kind]) ?? skipToken;
  const shortlists = useListActivitiesQuery(ask("shortlist"), EVERY_MINUTE);
  const handoffs = useListActivitiesQuery(ask("handoff"), EVERY_MINUTE);
  const followUps = useListActivitiesQuery(ask("follow_up"), EVERY_MINUTE);
  const forms = useEveryLandingPage({ skip: !adminMode, poll: true });

  return {
    shortlists,
    handoffs,
    followUps,
    pages: { ...forms, pages: forms.pages?.filter((p) => !p.is_published) },
    page,
    turnPage: (kind: NeedsYouKind, to: number) => setPage((p) => ({ ...p, [kind]: to })),
    isLoading: [shortlists, handoffs, followUps].some((q) => q.isLoading) || forms.isLoading,
  };
}
