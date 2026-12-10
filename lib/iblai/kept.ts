/**
 * The public side's platform reads, kept a minute (constitution II, 3.1.0): the platform throttles
 * signed-out reads per address, and every visitor of a deployment reads through its server's.
 */

/** How long an answer is kept, from when it was asked for. */
export const KEPT_MS = 60_000;
/** Answers kept at most; the oldest go first. */
const MOST = 500;

const kept = new Map<string, { at: number; answer: Promise<unknown> }>();

/**
 * `read()`'s answer for `key`, shared for a minute from when it was asked for, a read under way
 * included; a read that fails is kept by no one.
 */
export function keptRead<T>(key: string, read: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const held = kept.get(key);
  if (held && now - held.at < KEPT_MS) return held.answer as Promise<T>;
  const answer = read();
  // Set anew, so the map runs oldest first.
  kept.delete(key);
  kept.set(key, { at: now, answer });
  answer.catch(() => {
    if (kept.get(key)?.answer === answer) kept.delete(key);
  });
  for (const oldest of kept.keys()) {
    if (kept.size <= MOST) break;
    kept.delete(oldest);
  }
  return answer;
}
