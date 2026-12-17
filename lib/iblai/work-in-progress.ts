/**
 * What this tab holds that a switch made in another tab must not take away (spec 002, research
 * R12): forms with unsaved changes and requests under way. In memory, per tab.
 */

let edits = 0;
let running = 0;
const listeners = new Set<() => void>();

/** Counts one holder until the returned release, which ends it once however often it is called. */
function hold(change: (by: number) => void): () => void {
  change(1);
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    change(-1);
    if (!isBusy()) for (const listener of listeners) listener();
  };
}

/** A form holds unsaved changes until the returned release. */
export const holdEdits = () => hold((by) => (edits += by));

/** A request is under way until the returned end. */
export const startRequest = () => hold((by) => (running += by));

/** `work` counted as a running request until it settles, failed or not. */
export async function whileRunning<T>(work: () => Promise<T>): Promise<T> {
  const end = startRequest();
  try {
    return await work();
  } finally {
    end();
  }
}

/** Whether the tab holds unsaved changes or a running request. */
export const isBusy = () => edits > 0 || running > 0;

/** Calls `listener` each time the tab stops holding anything; returns the unsubscribe. */
export function onIdle(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
