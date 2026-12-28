"use client";

import { useCallback } from "react";
import { useLazyGetPeriodicAgentsQuery } from "@iblai/iblai-js/data-layer";
import { useSession } from "@/hooks/use-session";
import { everyPage, type Crontab } from "@/lib/finder/schedule";

export interface Task {
  id: number;
  title: string;
  prompt?: string;
  one_off: boolean;
  task?: { crontab?: Partial<Crontab> | null } | null;
}

// Enabled leaves out what Run now spent; both kinds of search hold these words in their request.
export const SAVED = { enabled: true, search: "saved search" };

/** Reads every page of an agent's tasks the platform's own filters keep. */
export function useSearchTasks(agentId: string) {
  const { tenantKey, username } = useSession();
  const [ask] = useLazyGetPeriodicAgentsQuery();
  return useCallback(
    (filter: Record<string, unknown>) =>
      everyPage<Task>((page) =>
        ask(
          { org: tenantKey, userId: username, mentorId: agentId, page, ...filter } as never,
          false,
        ).unwrap(),
      ),
    [ask, tenantKey, username, agentId],
  );
}
