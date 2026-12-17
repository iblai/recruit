import { describe, expect, it } from "vitest";
import type { Person } from "@/lib/crm/types";
import { NotStarted, TurnLost, type TurnInput } from "@/lib/recruit/agent-turn";
import { NotEnriched, StillReading, enrich } from "@/lib/recruit/enrich";

const FOUND = { platform: "instagram", handle: "maya.p", source: "#nursing", basis: "b", at: "t" };
const person = (metadata: Record<string, unknown> = {}, extra: Partial<Person> = {}) =>
  ({
    id: "p1",
    name: "Maya",
    metadata: { found: FOUND, ...metadata },
    ...extra,
  }) as unknown as Person;
const read = (at: string) => person({ found: { ...FOUND, profile: { bio: "x", at } } });
const BASIS = "They asked us to share information about nursing.";

const run = (over: Partial<Parameters<typeof enrich>[0]> = {}) =>
  enrich({
    platform: "acme",
    username: "ada",
    chiefId: "chief-1",
    basis: BASIS,
    person: person(),
    reread: async () => read("2027-03-10T12:00:00Z"),
    turn: async () => "Saved.",
    ...over,
  });

describe("Enrich from <channel> (enr-02 to enr-10)", () => {
  it("runs one Chief of Staff turn for that profile, and checks the record saved it", async () => {
    let asked: TurnInput | undefined;
    await run({
      turn: async (input) => {
        asked = input;
        return "Saved.";
      },
    });
    expect(asked).toMatchObject({
      agentId: "chief-1",
      metadata: { purpose: "enrich" },
      timeoutMs: 60_000,
    });
    expect(asked?.prompt).toMatch(/instagram\.com\/maya\.p/);
  });

  it("refuses without the Chief of Staff, a basis, or a social find, before any turn (enr-06, enr-08)", async () => {
    let turns = 0;
    const turn = async () => {
      turns++;
      return "";
    };
    await expect(run({ chiefId: "", turn })).rejects.toEqual(
      new NotEnriched("Set the Chief of Staff up first."),
    );
    await expect(run({ basis: "", turn })).rejects.toBeInstanceOf(NotEnriched);
    await expect(run({ person: person({ opted_out: true }), turn })).rejects.toThrow(
      /asked not to be contacted/,
    );
    await expect(
      run({ person: person({ found: { source: "list", basis: "b", at: "t" } }), turn }),
    ).rejects.toThrow(/Only a student found on a social channel/);
    expect(turns).toBe(0);
  });

  it("passes on the agent's one sentence when nothing was saved (enr-07)", async () => {
    await expect(
      run({ reread: async () => person(), turn: async () => "The profile is private." }),
    ).rejects.toEqual(new NotEnriched("The profile is private."));
    // A read that kept the old profile isn't a new one.
    const old = read("2027-01-01T00:00:00Z");
    await expect(
      run({ person: old, reread: async () => old, turn: async () => "  " }),
    ).rejects.toEqual(new NotEnriched("The profile was not read."));
  });

  it("says a long read may still save, and passes on the platform's refusal (enr-09, enr-10)", async () => {
    const failing = (e: unknown) => run({ turn: () => Promise.reject(e) });
    await expect(failing(new TurnLost("timeout"))).rejects.toBeInstanceOf(StillReading);
    await expect(
      failing(new NotStarted(403, "You do not have permission to chat with this agent.")),
    ).rejects.toEqual(new NotEnriched("You do not have permission to chat with this agent."));
    await expect(failing(new NotStarted(403, ""))).rejects.toEqual(
      new NotEnriched("The platform refused the read."),
    );
    await expect(failing(new TurnLost("closed"))).rejects.toEqual(
      new NotEnriched("The connection broke before it answered."),
    );
  });
});
