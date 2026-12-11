"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import { formatDate } from "@/lib/crm/format";
import config from "@/lib/iblai/config";
import { sisStudentsUrl, type SisStatus } from "@/lib/recruit/sis";
import type { SisStatusRead } from "@/lib/recruit/use-sis";

/** A status's words: Invited with its date and sender, the address of an earlier invitation, or the plain status. */
export function useSisStatusText() {
  const t = useTranslations("sis.status");
  return (status: SisStatus) => {
    if (status.kind === "in-sis") return t("inSis");
    if (status.kind === "not-invited")
      return status.stale ? t("invitedAs", { email: status.stale.email }) : t("notInvited");
    const { sent_at: at, sent_by_name: name } = status.record;
    if (!at) return t("invitedNoDate");
    return name
      ? t("invitedBy", { date: formatDate(at), name })
      : t("invited", { date: formatDate(at) });
  };
}

/**
 * The student's SIS status as one item of a record's muted line (spec 003, sis-35): its words, and
 * Open in the SIS for an admin, whom alone the SIS lets open its Students page; a failed read says
 * so in its place; nothing while there is no status.
 */
export function SisStatusItem({ status, error }: { status?: SisStatus; error?: unknown }) {
  const t = useTranslations("sis");
  const text = useSisStatusText();
  const { tenantKey, isAdmin } = useSession();
  if (error)
    return (
      <span className="text-rose-700">{t("statusFailed", { reason: apiErrorMessage(error) })}</span>
    );
  if (!status) return null;
  const students =
    status.kind === "in-sis" && isAdmin ? sisStudentsUrl(config.sisUrl(), tenantKey) : undefined;
  return (
    <>
      <span>{text(status)}</span>
      {students ? (
        <a
          href={students}
          target="_blank"
          rel="noopener noreferrer"
          className="text-gray-900 underline-offset-4 hover:underline"
        >
          {t("open")}
        </a>
      ) : null}
    </>
  );
}

const CHIP =
  "inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700";

/**
 * The student's SIS status on their prospect's header, where Inactive sits (sis-27, sis-37): Not
 * invited links the enrolled application to invite from; nothing without one or without a status.
 */
export function SisStatusChip({ read }: { read: SisStatusRead }) {
  const t = useTranslations("sis");
  const text = useSisStatusText();
  const { href, tenantKey, isAdmin } = useSession();
  const { status, enrolled, error } = read;
  if (error)
    return (
      <span className="text-xs text-rose-700">
        {t("statusFailed", { reason: apiErrorMessage(error) })}
      </span>
    );
  if (!status) return null;
  if (status.kind === "not-invited") {
    if (!enrolled) return status.stale ? <span className={CHIP}>{text(status)}</span> : null;
    return (
      <span className={CHIP}>
        {t.rich("prospectNotInvited", {
          application: enrolled.title,
          a: (chunks) => (
            <Link
              href={href(`/applications/${enrolled.id}`)}
              className="text-gray-900 underline-offset-2 hover:underline"
            >
              {chunks}
            </Link>
          ),
        })}
      </span>
    );
  }
  const students =
    status.kind === "in-sis" && isAdmin ? sisStudentsUrl(config.sisUrl(), tenantKey) : undefined;
  return (
    <>
      <span className={CHIP}>{text(status)}</span>
      {students ? (
        <a
          href={students}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-gray-900 underline-offset-4 hover:underline"
        >
          {t("open")}
        </a>
      ) : null}
    </>
  );
}
