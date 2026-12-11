"use client";

/**
 * A student's SIS status and the invitation that admits them (spec 003, contract
 * sis-invitation.md). The reads go through the CRM api's cache, so the record, its dialogs and the
 * prospect page share them; nothing here toasts, the caller says the outcome where the user acted.
 */
import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useTranslations } from "next-intl";
import { skipToken } from "@reduxjs/toolkit/query";
import type { ThunkDispatch, UnknownAction } from "@reduxjs/toolkit";
import { selectRbacPermissions } from "@iblai/iblai-js/web-utils";
import { useSampleMode } from "@/hooks/use-sample-mode";
import { useSession } from "@/hooks/use-session";
import {
  crmApi,
  useGetPersonQuery,
  useInvitePersonMutation,
  useListDealsQuery,
  usePatchMetadataMutation,
} from "@/lib/crm/api";
import { apiErrorMessage } from "@/lib/crm/errors";
import type { Deal, DealListParams, Person } from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import {
  canListApplications,
  inviteOutcome,
  planBulk,
  readSisRecord,
  SIS_KEY,
  sisRecordPatch,
  sisRedirect,
  sisStatus,
  type BulkPlan,
  type BulkRow,
  type BulkStudent,
  type InviteOutcome,
  type SisBlock,
  type SisRecord,
  type SisStatus,
} from "@/lib/recruit/sis";
import { usePermissionsLoaded } from "@/providers/iblai-providers";
import type { IblaiRootState } from "@/store/iblai-store";

type Dispatch = ThunkDispatch<unknown, unknown, UnknownAction>;

const RECORDS_PAGE = 50;

/** The RBAC map's read failed, so whether the records may be read is unknown. */
const PERMISSIONS_UNREAD = { status: "PERMISSIONS", detail: "" };

/** Every page of a deal list from `from` on, each read fresh; a page that fails throws its error. */
export async function everyDeal(
  dispatch: Dispatch,
  params: DealListParams,
  from: number | null = 1,
): Promise<Deal[]> {
  const deals: Deal[] = [];
  for (let page = from; page;) {
    const request = dispatch(
      crmApi.endpoints.listDeals.initiate({ ...params, page }, { forceRefetch: true }),
    );
    try {
      const data = await request.unwrap();
      deals.push(...data.results);
      page = data.next_page;
    } finally {
      request.unsubscribe();
    }
  }
  return deals;
}

/** A student's records: the first page through the cache, so a record written reads it again; then the rest. */
function useRecords(personId: string | undefined): { records?: SisRecord[]; error?: unknown } {
  const dispatch = useDispatch<Dispatch>();
  const params = personId
    ? { person: personId, metadata__has_key: SIS_KEY, page_size: RECORDS_PAGE }
    : skipToken;
  const first = useListDealsQuery(params);
  const next = first.currentData?.next_page ?? null;
  const at = first.fulfilledTimeStamp;
  const [rest, setRest] = useState<{ at?: number; deals?: Deal[]; error?: unknown }>({});

  useEffect(() => {
    if (!personId || !next) return;
    let live = true;
    everyDeal(
      dispatch,
      { person: personId, metadata__has_key: SIS_KEY, page_size: RECORDS_PAGE },
      next,
    ).then(
      (deals) => live && setRest({ at, deals }),
      (error: unknown) => live && setRest({ at, error }),
    );
    return () => {
      live = false;
    };
  }, [dispatch, personId, next, at]);

  if (first.error) return { error: first.error };
  if (!first.currentData) return {};
  const deals = [...first.currentData.results];
  if (next) {
    // The rest read after an earlier answer of the first page is stale.
    if (rest.at !== at) return {};
    if (rest.error) return { error: rest.error };
    deals.push(...(rest.deals ?? []));
  }
  return { records: deals.flatMap((d) => readSisRecord(d.metadata) ?? []) };
}

export interface SisStatusRead {
  /** None while loading, after a failed read, or where an unlinked prospect's records may not be read. */
  status?: SisStatus;
  person?: Person;
  /** With `enrolled`, the student's enrolled application, the one to invite from. */
  enrolled?: Deal;
  isLoading: boolean;
  error?: unknown;
}

/** The SIS status of `personId`'s student; every read skipped while it is undefined (sis-35, sis-37). */
export function useSisStatus(
  personId?: string,
  { enrolled: withEnrolled = false }: { enrolled?: boolean } = {},
): SisStatusRead {
  const { tenantKey, isAdmin } = useSession();
  const sample = useSampleMode();
  const permissionsLoaded = usePermissionsLoaded();
  const permissions = useSelector((s: IblaiRootState) => selectRbacPermissions(s));
  // The sample answers in the browser, for everyone (sis-30).
  const listable = sample || canListApplications(permissions, tenantKey, isAdmin);
  const readable = personId && listable ? personId : undefined;

  const personRead = useGetPersonQuery(personId ?? skipToken);
  const { records, error: recordsError } = useRecords(readable);
  const enrolledRead = useListDealsQuery(
    readable && withEnrolled ? { person: readable, status: "won", page_size: 1 } : skipToken,
  );

  const person = personRead.currentData;
  const enrolled = enrolledRead.currentData?.results[0];
  const read = { person, enrolled, isLoading: false };
  if (!personId) return read;
  if (personRead.error) return { ...read, error: personRead.error };
  if (!person) return { ...read, isLoading: true };
  if (person.platform_user != null) return { ...read, status: sisStatus(person, []) };
  if (listable === undefined)
    return permissionsLoaded
      ? { ...read, error: PERMISSIONS_UNREAD }
      : { ...read, isLoading: true };
  if (!listable) return read;
  const error = recordsError ?? (withEnrolled ? enrolledRead.error : undefined);
  if (error) return { ...read, error };
  if (!records || (withEnrolled && !enrolledRead.currentData)) return { ...read, isLoading: true };
  return { ...read, status: sisStatus(person, records) };
}

export interface InviteResult {
  outcome: InviteOutcome;
  /** The address invited: the platform's for a sent invitation, else the prospect's primary email. */
  email: string;
  /** The platform's reason, for a refusal. */
  message?: string;
  /** Why a sent or waiting invitation went unrecorded on an application (sis-34). */
  unrecorded?: string;
}

/** One invitation into the SIS, then its record on each of `deals`, in order (FR-A02, FR-A05). */
export function useInviteToSis() {
  const t = useTranslations("sis");
  const { tenantKey, userId, displayName } = useSession();
  const sample = useSampleMode();
  const [send] = useInvitePersonMutation();
  const [patch] = usePatchMetadataMutation();

  const invite = async ({
    person,
    deals,
  }: {
    person: Pick<Person, "id" | "primary_email">;
    deals: number[];
  }): Promise<InviteResult> => {
    // The callers open the upgrade instead (sis-14).
    if (sample) throw new Error("The sample sends no invitation");
    const redirect = sisRedirect(config.sisUrl(), tenantKey);
    let email = person.primary_email?.trim() ?? "";
    let outcome: InviteOutcome = "sent";
    let sent: { at: string; by: number | null; byName: string | null } | undefined;
    try {
      // Never `is_admin`, `is_staff` or `enrollment_config`: a student joins as a student.
      const answer = await send({
        id: person.id,
        body: redirect ? { redirect_to: redirect } : {},
      }).unwrap();
      email = answer.invitation_email || email;
      sent = {
        at: answer.created ?? new Date().toISOString(),
        by: userId,
        byName: displayName || null,
      };
    } catch (err) {
      outcome = inviteOutcome(err);
      if (outcome !== "waiting")
        return { outcome, email, message: apiErrorMessage(err, t("failed")) };
    }
    let unrecorded: string | undefined;
    for (const id of deals) {
      try {
        await patch({ kind: "deals", id, patch: sisRecordPatch(email, sent) }).unwrap();
      } catch (err) {
        unrecorded ??= apiErrorMessage(err);
      }
    }
    return unrecorded ? { outcome, email, unrecorded } : { outcome, email };
  };

  return { invite };
}

/** Why a student of a bulk run wasn't invited, for its summary. */
export type BulkMiss =
  | { kind: "skipped"; reason: SisBlock }
  | { kind: "waiting" }
  | { kind: "in-sis" }
  | { kind: "refused"; message: string }
  | { kind: "unrecorded"; message: string }
  | { kind: "not-sent" };

export type BulkState =
  | { phase: "idle" }
  | { phase: "reading" }
  | { phase: "failed"; message: string }
  | { phase: "confirming"; plan: BulkPlan }
  | { phase: "sending"; plan: BulkPlan; done: number }
  | {
      phase: "finished" | "stopped";
      plan: BulkPlan;
      /** Sent, recorded or not (SC-004). */
      invited: number;
      missed: { person: string; name: string; miss: BulkMiss }[];
      /** The refusal that stopped the run; none when Stop did. */
      stoppedBy?: string;
    };

/** Students read at once (R10). */
const READ_AT_ONCE = 4;

/**
 * The bulk invitation (sis-17 to sis-24, sis-36): read the selected students four at a time, plan,
 * then send one student at a time, each record written before the next. A 403 stops the run; Stop
 * and leaving the page take effect after the student being sent.
 */
export function useBulkSisInvite() {
  const dispatch = useDispatch<Dispatch>();
  const { invite } = useInviteToSis();
  const [state, setState] = useState<BulkState>({ phase: "idle" });
  const [stopAsked, setStopAsked] = useState(false);
  const stopping = useRef(false);
  const sending = useRef(false);
  const run = useRef(0);

  useEffect(
    () => () => {
      stopping.current = true;
    },
    [],
  );

  const readStudent = async (id: string): Promise<BulkStudent> => {
    const request = dispatch(crmApi.endpoints.getPerson.initiate(id, { forceRefetch: true }));
    try {
      const person = await request.unwrap();
      // A linked student is in the SIS whatever the records say.
      const deals =
        person.platform_user != null
          ? []
          : await everyDeal(dispatch, {
              person: id,
              metadata__has_key: SIS_KEY,
              page_size: RECORDS_PAGE,
            });
      return { person, records: deals.flatMap((d) => readSisRecord(d.metadata) ?? []) };
    } finally {
      request.unsubscribe();
    }
  };

  const read = async (rows: BulkRow[]) => {
    const mine = ++run.current;
    stopping.current = false;
    setStopAsked(false);
    setState({ phase: "reading" });
    const ids = [...new Set(rows.filter((r) => r.status === "won").map((r) => r.person))];
    const students = new Map<string, BulkStudent>();
    try {
      for (let i = 0; i < ids.length; i += READ_AT_ONCE) {
        const batch = ids.slice(i, i + READ_AT_ONCE);
        const read = await Promise.all(batch.map(readStudent));
        batch.forEach((id, k) => students.set(id, read[k]));
      }
    } catch (err) {
      if (mine === run.current) setState({ phase: "failed", message: apiErrorMessage(err) });
      return;
    }
    if (mine === run.current) setState({ phase: "confirming", plan: planBulk(rows, students) });
  };

  const send = async () => {
    // One run at a time, whatever a second press finds.
    if (state.phase !== "confirming" || sending.current) return;
    sending.current = true;
    try {
      await sendPlan(state.plan);
    } finally {
      sending.current = false;
    }
  };

  const sendPlan = async (plan: BulkPlan) => {
    const mine = ++run.current;
    const missed: { person: string; name: string; miss: BulkMiss }[] = plan.skipped.map((s) => ({
      person: s.person,
      name: s.name,
      miss: { kind: "skipped", reason: s.reason },
    }));
    let invited = 0;
    let stoppedBy: string | undefined;
    let done = 0;
    for (const student of plan.invite) {
      if (stopping.current || stoppedBy !== undefined) break;
      if (mine === run.current) setState({ phase: "sending", plan, done });
      const result = await invite({
        person: { id: student.person, primary_email: student.email },
        deals: student.deals,
      });
      done++;
      const { outcome, message, unrecorded } = result;
      const miss = (m: BulkMiss) =>
        missed.push({ person: student.person, name: student.name, miss: m });
      if (outcome === "sent") invited++;
      if (unrecorded) miss({ kind: "unrecorded", message: unrecorded });
      else if (outcome === "waiting") miss({ kind: "waiting" });
      else if (outcome === "in-sis") miss({ kind: "in-sis" });
      else if (outcome !== "sent") miss({ kind: "refused", message: message ?? "" });
      if (outcome === "forbidden") stoppedBy = message ?? "";
    }
    for (const student of plan.invite.slice(done))
      missed.push({ person: student.person, name: student.name, miss: { kind: "not-sent" } });
    const stopped = stoppedBy !== undefined || done < plan.invite.length;
    if (mine === run.current)
      setState({ phase: stopped ? "stopped" : "finished", plan, invited, missed, stoppedBy });
  };

  return {
    state,
    /** Stop was pressed and the student being sent hasn't finished. */
    stopAsked,
    read,
    send,
    /** Takes effect after the student being sent. */
    stop: () => {
      stopping.current = true;
      setStopAsked(true);
    },
  };
}
