"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Inbox } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAdminMode } from "@/components/crm/admin-mode";
import { useBreadcrumbs } from "@/components/crm/breadcrumbs";
import { EmptyState } from "@/components/crm/empty-state";
import { OwnerName } from "@/components/crm/owner-select";
import { PageHeader } from "@/components/crm/page-header";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { LoadingScreen } from "@/components/loading-screen";
import { ApproveAllDialog } from "@/components/recruit/needs-you/approve-all-dialog";
import { FollowUpDialog } from "@/components/recruit/needs-you/follow-up-dialog";
import { ShortlistDialog } from "@/components/recruit/needs-you/shortlist-dialog";
import { useSession } from "@/hooks/use-session";
import { useMarkActivityDoneMutation } from "@/lib/crm/api";
import { apiErrorMessage } from "@/lib/crm/errors";
import { formatNumber, formatRelative } from "@/lib/crm/format";
import type { Activity, Paginated } from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import { followUpOf, handoffOf } from "@/lib/recruit/follow-ups";
import { shortlistOf } from "@/lib/recruit/found";
import type { NeedsYouKind } from "@/lib/recruit/needs-you-query";
import { useNeedsYou } from "@/lib/recruit/use-needs-you";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";

const ROW = "flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3";

/** Needs you (FR-170, need-01 to need-16): everything an agent prepared, waiting for a person. */
export default function NeedsYouPage() {
  const t = useTranslations("needsYou");
  const tn = useTranslations("nav");
  const { href } = useSession();
  const { adminMode } = useAdminMode();
  const { settings } = useRecruitSettings();
  const { shortlists, handoffs, followUps, pages, page, turnPage, isLoading } = useNeedsYou();
  const [markDone] = useMarkActivityDoneMutation();
  const [reviewing, setReviewing] = useState<Activity | null>(null);
  const [shortlist, setShortlist] = useState<Activity | null>(null);
  const [approvingAll, setApprovingAll] = useState(false);
  useBreadcrumbs([{ label: tn("needsYou"), href: href("/needs-you") }]);

  const done = (id: number) =>
    markDone(id)
      .unwrap()
      .catch(() => toast.error(t("didntSave")));

  const emails = (followUps.data?.results ?? []).filter((a) => followUpOf(a)?.channel === "email");
  const counts = [shortlists, handoffs, followUps].map((q) => q.data?.count ?? 0);
  const nothing =
    !isLoading &&
    [shortlists, handoffs, followUps].every((q) => !q.error) &&
    !pages.error &&
    counts.every((c) => c === 0) &&
    !pages.pages?.length;

  return (
    <>
      <PageHeader icon={<Inbox />} title={tn("needsYou")} description={t("description")} />
      <div className="flex-1 overflow-auto p-4 md:p-6">
        {isLoading ? (
          <LoadingScreen className="min-h-48 bg-transparent" />
        ) : nothing ? (
          <EmptyState
            icon={<Inbox aria-hidden />}
            title={t("empty")}
            description={t("emptyBody")}
          />
        ) : (
          <div className="grid gap-6">
            <Group
              kind="shortlist"
              title={t("studentsFound")}
              query={shortlists}
              page={page.shortlist}
              onPage={turnPage}
            >
              {(a) => {
                const list = shortlistOf(a);
                return (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-gray-900">
                        {list?.criteria || a.title}
                      </p>
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        {t("shortlistLine", {
                          source: list?.source ?? "",
                          count: list?.people.length ?? 0,
                          when: formatRelative(list?.at || a.created_at),
                        })}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setShortlist(a)}>
                      {t("review")}
                    </Button>
                  </>
                );
              }}
            </Group>
            <Group
              kind="handoff"
              title={t("handoffs")}
              query={handoffs}
              page={page.handoff}
              onPage={turnPage}
            >
              {(a) => {
                const conversation = handoffOf(a)?.conversation;
                return (
                  <>
                    <Subject activity={a} href={href} />
                    {conversation ? (
                      <Button
                        variant="outline"
                        size="sm"
                        render={
                          <Link href={href(`/conversations/${encodeURIComponent(conversation)}`)} />
                        }
                      >
                        {t("openConversation")}
                      </Button>
                    ) : null}
                    <Button variant="outline" size="sm" onClick={() => void done(a.id)}>
                      {t("done")}
                    </Button>
                  </>
                );
              }}
            </Group>
            <Group
              kind="follow_up"
              title={t("followUps")}
              query={followUps}
              page={page.follow_up}
              onPage={turnPage}
              action={
                adminMode && settings.mailConnector && emails.length && config.agentTurns() ? (
                  <Button variant="outline" size="sm" onClick={() => setApprovingAll(true)}>
                    {t("approveAll")}
                  </Button>
                ) : null
              }
            >
              {(a) => (
                <>
                  <Subject activity={a} href={href} />
                  <Button variant="outline" size="sm" onClick={() => setReviewing(a)}>
                    {t("review")}
                  </Button>
                </>
              )}
            </Group>
            {adminMode ? (
              <section aria-labelledby="needs-pages">
                <h2 id="needs-pages" className="mb-2 text-xs font-medium text-gray-500">
                  {t("pages")} · {formatNumber(pages.pages?.length ?? 0)}
                </h2>
                {pages.error ? (
                  <p role="alert" className="text-destructive text-sm">
                    {apiErrorMessage(pages.error)}
                  </p>
                ) : pages.pages?.length ? (
                  <ul className="divide-y divide-gray-100 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
                    {pages.pages.map((form) => (
                      <li key={form.slug} className={ROW}>
                        <p className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">
                          {form.name}
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          render={
                            <Link href={href(`/landing-pages/${encodeURIComponent(form.slug)}`)} />
                          }
                        >
                          {t("review")}
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ) : null}
          </div>
        )}
      </div>
      <FollowUpDialog activity={reviewing} onClose={() => setReviewing(null)} />
      <ShortlistDialog activity={shortlist} onClose={() => setShortlist(null)} />
      {/* Every draft, so one that isn't an email shows why it won't go (out-31). */}
      <ApproveAllDialog
        drafts={followUps.data?.results ?? []}
        open={approvingAll}
        onClose={() => setApprovingAll(false)}
      />
    </>
  );
}

/** One kind's list: its count from the platform, its own error, and its pages (need-03, need-08). */
function Group({
  kind,
  title,
  query,
  page,
  onPage,
  action,
  children,
}: {
  kind: NeedsYouKind;
  title: string;
  query: { data?: Paginated<Activity>; error?: unknown };
  page: number;
  onPage: (kind: NeedsYouKind, page: number) => void;
  action?: ReactNode;
  children: (row: Activity) => ReactNode;
}) {
  const heading = `needs-${kind}`;
  return (
    <section aria-labelledby={heading}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id={heading} className="text-xs font-medium text-gray-500">
          {title} · {formatNumber(query.data?.count ?? 0)}
        </h2>
        {action}
      </div>
      {query.error ? (
        <p role="alert" className="text-destructive text-sm">
          {apiErrorMessage(query.error)}
        </p>
      ) : query.data?.results.length ? (
        <>
          <ul className="divide-y divide-gray-100 rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white">
            {query.data.results.map((row) => (
              <li key={row.id} className={ROW}>
                {children(row)}
              </li>
            ))}
          </ul>
          {query.data.count > 20 ? (
            <PaginationBar
              data={query.data}
              page={page}
              pageSize={20}
              onPageChange={(to) => onPage(kind, to)}
              className="mt-2"
            />
          ) : null}
        </>
      ) : null}
    </section>
  );
}

/** Who it is about (linked to the prospect), what it says, and whose it is (need-09, need-13). */
function Subject({ activity, href }: { activity: Activity; href: (path?: string) => string }) {
  const t = useTranslations("needsYou");
  return (
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-medium text-gray-900">
        {activity.person ? (
          <Link href={href(`/prospects/${activity.person}`)} className="hover:underline">
            {activity.title}
          </Link>
        ) : (
          activity.title
        )}
      </p>
      <p className="line-clamp-2 text-xs whitespace-pre-line text-gray-600">
        {activity.comment?.replace(/\n{2,}/g, "\n")}
      </p>
      <p className="text-muted-foreground mt-0.5 text-[11px]">
        {activity.owner == null ? t("noCounselor") : <OwnerName owner={activity.owner} />}
      </p>
    </div>
  );
}
