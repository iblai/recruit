/**
 * A tool call's budget of platform requests (research R5): the endpoint stops a call that would
 * make more, with a message the agent can read. Each request gets a fresh one; nothing is kept.
 */

/** Platform requests one tool call may make. */
export const BUDGET = 300;

export interface Budget {
  /** Counts `n` more requests; past the limit, throws the message the agent reads. */
  spend(n?: number): void;
  readonly used: number;
}

export function budget(limit = BUDGET): Budget {
  let used = 0;
  return {
    spend(n = 1) {
      if (used + n > limit)
        throw new Error(
          `Stopped at this call's limit of ${limit} platform requests: what it did before that stands, and nothing after it ran. Ask for less at a time, or call again.`,
        );
      used += n;
    },
    get used() {
      return used;
    },
  };
}
