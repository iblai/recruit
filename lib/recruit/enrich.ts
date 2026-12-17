/**
 * Enrich from <channel> (FR-193, enr-02 to enr-10): one Chief of Staff turn, as the signed-in
 * person, that reads only the profile on the channel a kept student was found on and saves it
 * with the agent's own tool. Whether it saved is read back from the record, not taken from the reply.
 */
import type { Person } from "@/lib/crm/types";
import { NotStarted, TurnLost, agentTurn, type TurnInput } from "@/lib/recruit/agent-turn";
import { enrichPrompt, enrichRefusal, foundOf } from "@/lib/recruit/found";
import messages from "@/messages/en.json";

const said = messages.found;

/** Nothing was saved; the message says why, for "Not enriched: <why>". */
export class NotEnriched extends Error {}

/** The read ran past a minute: it may still save (enr-09). */
export class StillReading extends Error {}

export async function enrich(input: {
  platform: string;
  username: string;
  /** The Chief of Staff; none set up is a refusal (enr-08). */
  chiefId: string;
  basis: unknown;
  person: Person;
  /** The record read again after the turn. */
  reread: () => Promise<Person>;
  turn?: (input: TurnInput) => Promise<string>;
}): Promise<void> {
  if (!input.chiefId) throw new NotEnriched(said.noChief);
  // Refused here before a turn spends anything; the tool refuses the same again (enr-05, enr-06).
  const refusal = enrichRefusal(input.person, input.basis);
  if (refusal) throw new NotEnriched(refusal);
  const before = foundOf(input.person)?.profile?.at ?? "";
  let reply: string;
  try {
    reply = await (input.turn ?? agentTurn)({
      platform: input.platform,
      username: input.username,
      agentId: input.chiefId,
      prompt: enrichPrompt(input.person),
      metadata: { purpose: "enrich" },
      timeoutMs: 60_000,
    });
  } catch (e) {
    if (e instanceof TurnLost && e.message === "timeout") throw new StillReading();
    // The platform's own refusal, as it worded it (enr-10).
    if (e instanceof NotStarted) throw new NotEnriched(e.message || said.refused);
    throw new NotEnriched(said.broke);
  }
  const after = foundOf(await input.reread())?.profile?.at ?? "";
  if (after && after !== before) return;
  // Nothing saved: the agent says why in a sentence, a private profile or a failed read (enr-07).
  throw new NotEnriched(reply.trim().slice(0, 300) || said.notRead);
}
