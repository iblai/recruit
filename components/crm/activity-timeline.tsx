"use client";

import { useId, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  Check,
  Circle,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ActivityIcon, ActivityTypeBadge } from "@/components/crm/activity-icon";
import { ConfirmDialog } from "@/components/crm/confirm-dialog";
import { InfoTip } from "@/components/crm/info-tip";
import { LoadError } from "@/components/crm/load-error";
import { OwnerName } from "@/components/crm/owner-select";
import { PaginationBar } from "@/components/crm/pagination-bar";
import { SimpleSelect } from "@/components/crm/simple-select";
import { LoadingScreen } from "@/components/loading-screen";
import { useHoldsEdits } from "@/hooks/use-holds-edits";
import { useSession } from "@/hooks/use-session";
import {
  ACTIVITY_PAGE_SIZE,
  fromLocalInput,
  isAutoStageNote,
  timelineParams,
} from "@/lib/crm/activities";
import {
  useCreateActivityMutation,
  useDeleteActivityMutation,
  useListActivitiesQuery,
  useMarkActivityDoneMutation,
  useUpdateActivityMutation,
} from "@/lib/crm/api";
import { toastApiError } from "@/lib/crm/errors";
import { formatDate, formatDateTime, formatRelative, scheduleState } from "@/lib/crm/format";
import { ACTIVITY_TYPES, type Activity, type ActivityType, type Paginated } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

/** The record a timeline belongs to: a prospect, an application with its prospect, or a school. */
export interface TimelineHost {
  person?: string;
  deal?: number;
  organization?: string;
}

/**
 * A record's activities (FR-072): the composer, then Open soonest first and History most
 * recently changed first, each its own paged platform query. A prospect's holds its
 * applications' too; give an application its `person`, so what is logged there names both.
 */
export function ActivityTimeline({
  person,
  deal,
  organization,
  className,
}: TimelineHost & { className?: string }) {
  const t = useTranslations("activities.timeline");
  const host = { person, deal, organization };
  const filter = deal ? { deal } : person ? { person } : { organization };
  const skip = !person && !deal && !organization;
  const [openPage, setOpenPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const open = useListActivitiesQuery(
    { ...filter, ...timelineParams("open"), page: openPage, page_size: ACTIVITY_PAGE_SIZE },
    { skip },
  );
  const history = useListActivitiesQuery(
    { ...filter, ...timelineParams("history"), page: historyPage, page_size: ACTIVITY_PAGE_SIZE },
    { skip },
  );
  const failed = open.error ?? history.error;

  return (
    <div className={cn("flex flex-col gap-5", className)}>
      <ActivityComposer host={host} />
      {open.isLoading || history.isLoading ? (
        <LoadingScreen className="h-40 min-h-0 bg-transparent" />
      ) : failed ? (
        <LoadError
          error={failed}
          onRetry={() => {
            if (open.error) void open.refetch();
            if (history.error) void history.refetch();
          }}
        />
      ) : !open.data?.count && !history.data?.count ? (
        <p className="text-muted-foreground rounded-lg border border-dashed border-gray-200 bg-white p-6 text-center text-sm">
          {t("empty")}
        </p>
      ) : (
        <>
          <TimelinePart
            title={t("open", { count: open.data?.count ?? 0 })}
            about={t("openAbout")}
            info={t("openInfo")}
            data={open.data}
            page={openPage}
            onPage={setOpenPage}
            host={host}
          />
          <TimelinePart
            title={t("history", { count: history.data?.count ?? 0 })}
            about={t("historyAbout")}
            info={t("historyInfo")}
            data={history.data}
            page={historyPage}
            onPage={setHistoryPage}
            host={host}
          />
        </>
      )}
    </div>
  );
}

function TimelinePart({
  title,
  about,
  info,
  data,
  page,
  onPage,
  host,
}: {
  title: string;
  about: string;
  info: string;
  data?: Paginated<Activity>;
  page: number;
  onPage: (page: number) => void;
  host: TimelineHost;
}) {
  if (!data?.count) return null;
  return (
    <section>
      <h3 className="text-muted-foreground mb-2 flex items-center gap-1 text-xs font-semibold tracking-wide uppercase">
        {title}
        <InfoTip label={about}>{info}</InfoTip>
      </h3>
      <ul className="space-y-2">
        {data.results.map((activity) => (
          <ActivityRow key={activity.id} activity={activity} host={host} />
        ))}
      </ul>
      {data.count > ACTIVITY_PAGE_SIZE ? (
        <PaginationBar
          data={data}
          page={page}
          pageSize={ACTIVITY_PAGE_SIZE}
          onPageChange={onPage}
          className="mt-2"
        />
      ) : null}
    </section>
  );
}

/** One activity, an `<li>`: when it is, what it says, its records but the host, and its actions. */
export function ActivityRow({
  activity,
  host,
  onEdit,
}: {
  activity: Activity;
  host?: TimelineHost;
  /** Shows Edit (the Activities page). */
  onEdit?: (activity: Activity) => void;
}) {
  const t = useTranslations("activities");
  const tc = useTranslations("common");
  const { href } = useSession();
  const [markDone, { isLoading: marking }] = useMarkActivityDoneMutation();
  const [update, { isLoading: reopening }] = useUpdateActivityMutation();
  const [remove, { isLoading: removing }] = useDeleteActivityMutation();
  const [confirming, setConfirming] = useState(false);
  const done = !!activity.is_done;
  const auto = isAutoStageNote(activity);
  const at = activity.schedule_from;
  const state = scheduleState(at, done);
  const schedule = {
    unscheduled: () => t("schedule.unscheduled"),
    today: () => t("schedule.today", { time: formatDate(at, "h:mm a") }),
    tomorrow: () => t("schedule.tomorrow", { time: formatDate(at, "h:mm a") }),
    overdue: () => t("schedule.overdue", { date: formatDate(at, "MMM d") }),
    date: () => formatDate(at),
  }[state]();
  const links = [
    activity.deal && activity.deal !== host?.deal
      ? {
          href: href(`/applications/${activity.deal}`),
          label: t("links.application", { id: String(activity.deal) }),
        }
      : null,
    activity.person && activity.person !== host?.person
      ? { href: href(`/prospects/${activity.person}`), label: t("links.prospect") }
      : null,
    activity.organization && activity.organization !== host?.organization
      ? { href: href(`/schools/${activity.organization}`), label: t("links.school") }
      : null,
  ].filter((link) => link !== null);

  const toggleDone = async () => {
    try {
      // Only the platform's done action stamps when it was done.
      if (done) await update({ id: activity.id, body: { is_done: false } }).unwrap();
      else await markDone(activity.id).unwrap();
    } catch (err) {
      toastApiError(err);
    }
  };

  return (
    <li
      className={cn(
        "flex gap-3 rounded-lg border border-[var(--border-color,#e5e7eb)] bg-white p-3",
        done && "bg-gray-50",
      )}
    >
      <ActivityIcon type={activity.type} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={cn(
              "text-sm font-medium break-words text-gray-900",
              done && "text-gray-600 line-through decoration-gray-400",
            )}
          >
            {activity.title}
          </span>
          <ActivityTypeBadge type={activity.type} />
          {done ? (
            <span className="text-muted-foreground text-[11px]">
              {t("doneAgo", { when: formatRelative(activity.done_at ?? activity.updated_at) })}
            </span>
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1 text-[11px] font-medium",
                state === "overdue"
                  ? "text-destructive"
                  : state === "today"
                    ? "text-[#0058cc]"
                    : "text-muted-foreground",
              )}
            >
              <CalendarClock className="size-3" aria-hidden /> {schedule}
            </span>
          )}
        </div>
        {activity.comment ? (
          <p className="mt-1 text-sm break-words whitespace-pre-wrap text-gray-600">
            {activity.comment}
          </p>
        ) : null}
        <div className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          {activity.location ? (
            <span className="inline-flex min-w-0 items-center gap-1 break-all">
              <MapPin className="size-3 shrink-0" aria-hidden /> {activity.location}
            </span>
          ) : null}
          <span>
            <OwnerName owner={activity.owner} />
          </span>
          <span title={formatDateTime(activity.created_at)}>
            {t("loggedAgo", { when: formatRelative(activity.created_at) })}
          </span>
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="text-[#0058cc] hover:underline">
              {link.label}
            </Link>
          ))}
        </div>
      </div>
      {/* The platform's stage notes date the stage: they show, and nothing changes them. */}
      {auto ? null : (
        <div className="flex shrink-0 items-start gap-0.5">
          {onEdit ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onEdit(activity)}
                    aria-label={tc("edit")}
                  />
                }
              >
                <Pencil aria-hidden />
              </TooltipTrigger>
              <TooltipContent>{t("editHint")}</TooltipContent>
            </Tooltip>
          ) : null}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void toggleDone()}
                  disabled={marking || reopening}
                  aria-label={done ? t("markNotDone") : t("markDone")}
                  className={done ? "text-emerald-700" : "text-gray-500 hover:text-emerald-700"}
                />
              }
            >
              {done ? <Check aria-hidden /> : <Circle aria-hidden />}
            </TooltipTrigger>
            <TooltipContent>{done ? t("markNotDone") : t("markDone")}</TooltipContent>
          </Tooltip>
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger
                render={
                  <DropdownMenuTrigger
                    render={
                      <Button variant="ghost" size="icon-sm" aria-label={tc("moreActions")} />
                    }
                  />
                }
              >
                <MoreHorizontal aria-hidden />
              </TooltipTrigger>
              <TooltipContent>{t("moreHint")}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end">
              <DropdownMenuItem variant="destructive" onClick={() => setConfirming(true)}>
                <Trash2 aria-hidden /> {tc("delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("deleteTitle")}
        description={t("deleteDescription", { title: activity.title })}
        confirmLabel={tc("delete")}
        destructive
        loading={removing}
        onConfirm={async () => {
          try {
            await remove(activity.id).unwrap();
            setConfirming(false);
            toast.success(t("toasts.deleted"));
          } catch (err) {
            toastApiError(err);
          }
        }}
      />
    </li>
  );
}

/** The timeline's quick log: a Note by default, saved done; one activity per submission. */
export function ActivityComposer({ host }: { host: TimelineHost }) {
  const t = useTranslations("activities");
  const tt = useTranslations("activities.types");
  const id = useId();
  const { userId } = useSession();
  const [create, { isLoading }] = useCreateActivityMutation();
  const [type, setType] = useState<ActivityType>("note");
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [when, setWhen] = useState("");
  const [location, setLocation] = useState("");
  const [reminder, setReminder] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useHoldsEdits(Boolean(title || comment || when || location));

  const submit = async () => {
    if (!title.trim() || isLoading) return;
    const start = fromLocalInput(when);
    try {
      await create({
        ...host,
        type,
        title: title.trim(),
        comment: comment.trim(),
        location: location.trim(),
        owner: userId ?? undefined,
        schedule_from: start,
        reminder_at: reminder && start ? start : null,
        is_done: type === "note",
      }).unwrap();
      setTitle("");
      setComment("");
      setWhen("");
      setLocation("");
      setReminder(false);
      setExpanded(false);
      toast.success(type === "note" ? t("toasts.noteAdded") : t("toasts.logged"));
    } catch (err) {
      toastApiError(err);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border-color,#e5e7eb)] bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex w-32" />}>
            <SimpleSelect
              value={type}
              onChange={(v) => setType(v as ActivityType)}
              options={ACTIVITY_TYPES.map((value) => ({ value, label: tt(value) }))}
              size="sm"
              className="w-32"
              aria-label={t("typeLabel")}
            />
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("composer.typeHint")}</TooltipContent>
        </Tooltip>
        <Input
          value={title}
          maxLength={255}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={() => setExpanded(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={t("composer.placeholder", { type })}
          className="h-8 min-w-40 flex-1 text-sm"
          aria-label={t("composer.titleLabel")}
        />
        <Button
          size="sm"
          className="ibl-button-primary"
          disabled={!title.trim() || isLoading}
          onClick={() => void submit()}
        >
          <Plus data-icon="inline-start" aria-hidden /> {t("composer.add")}
        </Button>
      </div>
      {expanded ? (
        <div className="mt-3 grid gap-3 border-t border-gray-100 pt-3 sm:grid-cols-2">
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t("composer.detailsPlaceholder")}
            rows={2}
            className="text-sm sm:col-span-2"
            aria-label={t("details")}
          />
          <div className="grid gap-1.5">
            <div className="flex items-center gap-1">
              <Label htmlFor={`${id}-when`} className="text-muted-foreground text-xs">
                {t("composer.when")}
              </Label>
              <InfoTip label={t("composer.whenAbout")}>{t("composer.whenHint")}</InfoTip>
            </div>
            <Input
              id={`${id}-when`}
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              className="h-8 text-sm"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-location`} className="text-muted-foreground text-xs">
              {t("location")}
            </Label>
            <Input
              id={`${id}-location`}
              maxLength={255}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t("locationPlaceholder")}
              className="h-8 text-sm"
            />
          </div>
          <div className="flex items-center gap-2 sm:col-span-2">
            <Checkbox
              id={`${id}-remind`}
              checked={reminder && !!when}
              disabled={!when}
              onCheckedChange={(checked) => setReminder(checked === true)}
            />
            <Label htmlFor={`${id}-remind`} className="text-muted-foreground text-xs font-normal">
              {t("composer.remind")}
              {when ? null : <span className="-ml-1">{t("composer.needsTime")}</span>}
            </Label>
          </div>
        </div>
      ) : null}
    </div>
  );
}
