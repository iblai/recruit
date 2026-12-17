"use client";

/**
 * Approve and send from the browser (FR-176): `sendApproved` over recruit's CRM client, its relay
 * one turn with the sending agent, as the signed-in admin.
 */
import { useDispatch } from "react-redux";
import { useTranslations } from "next-intl";
import type { ThunkDispatch, UnknownAction } from "@reduxjs/toolkit";
import { useSession } from "@/hooks/use-session";
import { crmApi, useMarkActivityDoneMutation, useUpdateActivityMutation } from "@/lib/crm/api";
import { agentTurn } from "@/lib/recruit/agent-turn";
import { relayOutcome, relayRequest, sendApproved, type OutboxCrm } from "@/lib/recruit/outbox";
import { opensAt, type SendCheck } from "@/lib/recruit/quiet-hours";
import { useRecruitSettings } from "@/lib/recruit/use-recruit-settings";

export function useOutbox() {
  const t = useTranslations("outbox");
  const dispatch = useDispatch<ThunkDispatch<unknown, unknown, UnknownAction>>();
  const { tenantKey, username } = useSession();
  const { settings, branding } = useRecruitSettings();
  const [update] = useUpdateActivityMutation();
  const [markDone] = useMarkActivityDoneMutation();

  // A fresh read, then the subscription goes.
  const read = async <T>(request: { unwrap: () => Promise<T>; unsubscribe: () => void }) => {
    try {
      return await request.unwrap();
    } finally {
      request.unsubscribe();
    }
  };
  const crm: OutboxCrm = {
    getActivity: (id) =>
      read(dispatch(crmApi.endpoints.getActivity.initiate(id, { forceRefetch: true }))),
    getPerson: (id) =>
      read(dispatch(crmApi.endpoints.getPerson.initiate(id, { forceRefetch: true }))),
    updateActivity: (id, body) => update({ id, body }).unwrap(),
    markActivityDone: (id) => markDone(id).unwrap(),
  };

  /** Quiet hours' words: when sending opens, or the zone to set first (out-39, sched-13). */
  const quiet = (check: Exclude<SendCheck, { ok: true }>) =>
    check.reason === "noZone" ? t("noZone") : t("quiet", { when: opensAt(check) });

  const send = (id: number, edit: { subject?: string; body?: string; to?: string }) =>
    sendApproved({
      crm,
      settings,
      institution: branding.name,
      id,
      ...edit,
      approvedBy: username,
      quiet,
      relay: async (email) =>
        relayOutcome(
          await agentTurn({
            platform: tenantKey,
            username,
            agentId: settings.outboxAgentId ?? "",
            prompt: relayRequest(email),
          }),
        ),
    });

  return { send, quiet };
}
