import { describe, expect, it } from "vitest";
import { BUDGET, budget } from "@/lib/mcp/budget";

describe("a call's budget", () => {
  it("is 300 platform requests unless told otherwise", () => {
    const b = budget();
    b.spend(BUDGET);
    expect(b.used).toBe(300);
    expect(() => b.spend()).toThrow(/limit of 300 platform requests/);
  });

  it("stops at its limit with a message the agent can read, and stays stopped", () => {
    const b = budget(3);
    b.spend();
    b.spend(2);
    expect(() => b.spend()).toThrow(
      "Stopped at this call's limit of 3 platform requests: what it did before that stands, and nothing after it ran. Ask for less at a time, or call again.",
    );
    expect(() => b.spend(13)).toThrow(/limit of 3/);
    expect(b.used).toBe(3);
  });
});
