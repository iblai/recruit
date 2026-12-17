"use client";

import { useEffect } from "react";
import { holdEdits } from "@/lib/iblai/work-in-progress";

/** While `dirty`, a switch made in another tab leaves this tab where it is (research R12). */
export function useHoldsEdits(dirty: boolean) {
  useEffect(() => (dirty ? holdEdits() : undefined), [dirty]);
}

/** Whether a form's values are no longer the ones it opened with. */
export const changedFrom = (opened: unknown, now: unknown) =>
  JSON.stringify(now) !== JSON.stringify(opened);
