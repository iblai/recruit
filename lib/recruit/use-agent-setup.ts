"use client";

/**
 * An agent's setup from a page: the run, its log line by line, and the step that failed. Both the
 * Chief of Staff's card on Home and Settings run it; Recruit's page runs it for Recruit.
 */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSession } from "@/hooks/use-session";
import { apiErrorMessage } from "@/lib/crm/errors";
import { RECRUIT_TOOLS } from "@/lib/mcp/tools";
import { STUDENT_TOOLS } from "@/lib/mcp/student-tools";
import {
  AgentSetupError,
  SetupRefusal,
  endpointAnswers,
  setupChiefOfStaff,
  setupRecruit,
  toolEndpoint,
  type LogLine,
  type SetupResult,
} from "@/lib/recruit/agent-setup";

export function useAgentSetup() {
  const t = useTranslations("agentSetup");
  const { tenantKey, username } = useSession();
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<LogLine[]>([]);
  const [failure, setFailure] = useState("");

  const run = async (
    agent: "chief" | "recruit",
    input: { institutionName?: string; voice?: string },
  ): Promise<SetupResult | null> => {
    setBusy(true);
    setLog([]);
    setFailure("");
    const common = {
      platform: tenantKey,
      username,
      institutionName: input.institutionName,
      log: (line: LogLine) => setLog((lines) => [...lines, line]),
    };
    try {
      return agent === "chief"
        ? await setupChiefOfStaff({ ...common, tools: RECRUIT_TOOLS })
        : await setupRecruit({ ...common, tools: STUDENT_TOOLS, voice: input.voice ?? "" });
    } catch (e) {
      const step = e instanceof AgentSetupError ? e.step : "read";
      const reason = e instanceof AgentSetupError ? e.reason : e;
      setFailure(
        t("failedAt", {
          step: t(`steps.${step}`),
          reason:
            reason instanceof SetupRefusal
              ? t(`refusals.${reason.message}`)
              : apiErrorMessage(reason, t("setupFailed")),
        }),
      );
      return null;
    } finally {
      setBusy(false);
    }
  };

  /** The log's lines in words. */
  const lines = log.map((line) => t(`log.${line.key}`, line.values));
  return { run, busy, lines, failure };
}

export type EndpointCheck = "checking" | "reachable" | "unreachable";

/** Whether recruit's tool endpoint answers at its https address (home-13, home-17, cos-16). */
export function useToolEndpointCheck(platform: string, agent: "chief" | "recruit" = "chief") {
  const [state, setState] = useState<EndpointCheck>("checking");
  useEffect(() => {
    let live = true;
    void endpointAnswers(`${toolEndpoint(platform)}${agent === "recruit" ? "/recruit" : ""}`).then(
      (ok) => {
        if (live) setState(ok ? "reachable" : "unreachable");
      },
    );
    return () => {
      live = false;
    };
  }, [platform, agent]);
  return state;
}
