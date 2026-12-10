import type { ActivityListParams } from "@/lib/crm/types";

/** The working records Needs you lists, by their activity marker (data-model.md Activity). */
export const KINDS = ["shortlist", "handoff", "follow_up"] as const;
export type NeedsYouKind = (typeof KINDS)[number];

interface Viewer {
  adminMode: boolean;
  userId: number | null;
}

/**
 * One page of a kind's open items, newest first, the platform's filters doing the work (FR-170):
 * every shortlist; handoffs and drafts everyone's in Admin mode, else the counselor's own until the
 * "no counselor" filter ships (spec Waiting). `null` is a kind not asked.
 */
export function needsYouPage(
  kind: NeedsYouKind,
  { adminMode, userId }: Viewer,
  page = 1,
  page_size = 20,
): ActivityListParams | null {
  const query = {
    is_done: false,
    metadata__has_key: kind,
    ordering: "-created_at",
    page,
    page_size,
  };
  if (kind === "shortlist" || adminMode) return query;
  return userId === null ? null : { ...query, owner: userId };
}

/** One count request per kind, for the sidebar (nav-03); unpublished pages have no filter yet. */
export const needsYouQueries = (viewer: Viewer): (ActivityListParams | null)[] =>
  KINDS.map((kind) => {
    const query = needsYouPage(kind, viewer, 1, 1);
    if (!query) return null;
    const { ordering: _, page: __, ...count } = query;
    return count;
  });

/** The DM's flag behind `Ibl.CRM/Activities/list`; a CRM Inviter lacks it, admins hold every flag. */
export const LIST_ACTIVITIES = "can_view_crm_activities";

/** Whether the count may be asked: an admin, or a member whose RBAC map holds the flag; false until it is in. */
export function canCountNeedsYou(
  permissions: object | undefined,
  tenantKey: string,
  isAdmin: boolean,
): boolean {
  if (isAdmin) return true;
  const flags = (permissions as Record<string, Record<string, unknown> | undefined> | undefined)?.[
    `/platforms/${tenantKey}/`
  ];
  return flags?.[LIST_ACTIVITIES] === true;
}
