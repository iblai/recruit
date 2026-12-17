import { describe, expect, it, vi } from "vitest";
import {
  CHANGE_FUNNELS,
  makeDefault,
  nextSortOrder,
  outcomeBody,
  outcomeOf,
  pickFunnel,
  settingsAccess,
  staleDays,
  stillInUse,
  wholeNumber,
} from "@/lib/crm/pipelines";
import type { Pipeline } from "@/lib/crm/types";

const funnel = (id: number, is_default = false) => ({ id, is_default }) as Pipeline;
type SetDefault = (id: number, on: boolean) => Promise<void>;

describe("who opens Settings (FR-090)", () => {
  const flags = (on: boolean) => ({ "/platforms/acme/": { [CHANGE_FUNNELS]: on } });

  it("lets an admin's Admin mode decide alone, whatever the flags say", () => {
    expect(settingsAccess({}, "acme", { isAdmin: true, adminMode: true })).toBe("all");
    expect(settingsAccess(flags(true), "acme", { isAdmin: true, adminMode: false })).toBe("none");
  });

  it("opens Funnels, Sources and About to a CRM Manager, and nothing to other members", () => {
    expect(settingsAccess(flags(true), "acme", { isAdmin: false, adminMode: false })).toBe(
      "funnels",
    );
    expect(settingsAccess(flags(false), "acme", { isAdmin: false, adminMode: false })).toBe("none");
    expect(
      settingsAccess({ "/platforms/acme/": {} }, "acme", { isAdmin: false, adminMode: false }),
    ).toBe("none");
  });

  it("waits for a member's permissions, and reads only this platform's", () => {
    expect(settingsAccess({}, "acme", { isAdmin: false, adminMode: false })).toBeUndefined();
    expect(settingsAccess(undefined, "acme", { isAdmin: false, adminMode: false })).toBeUndefined();
    expect(
      settingsAccess(flags(true), "other", { isAdmin: false, adminMode: false }),
    ).toBeUndefined();
  });
});

describe("the funnel the editor shows (set-06)", () => {
  const funnels = [funnel(1), funnel(2, true), funnel(3)];

  it("is the one picked while it exists, else the default, else the first", () => {
    expect(pickFunnel(funnels, 3)?.id).toBe(3);
    expect(pickFunnel(funnels, 9)?.id).toBe(2);
    expect(pickFunnel(funnels, null)?.id).toBe(2);
    expect(pickFunnel([funnel(1), funnel(3)], null)?.id).toBe(1);
    expect(pickFunnel([], 1)).toBeUndefined();
  });
});

describe("making a funnel the default (FR-056, set-08)", () => {
  it("unflags the old default before flagging the new one, since the platform keeps one", async () => {
    const setDefault = vi.fn<SetDefault>(async () => {});
    await makeDefault(setDefault, funnel(3), funnel(2, true));
    expect(setDefault.mock.calls).toEqual([
      [2, false],
      [3, true],
    ]);
  });

  it("flags the funnel alone when there is no default, or it is the default already", async () => {
    const setDefault = vi.fn<SetDefault>(async () => {});
    await makeDefault(setDefault, funnel(3));
    await makeDefault(setDefault, funnel(2, true), funnel(2, true));
    expect(setDefault.mock.calls).toEqual([
      [3, true],
      [2, true],
    ]);
  });

  it("puts the old default back when the new one is refused, and says why", async () => {
    const refused = { status: 403, detail: "" };
    const setDefault = vi.fn<SetDefault>(async (id, on) => {
      if (id === 3 && on) throw refused;
    });
    await expect(makeDefault(setDefault, funnel(3), funnel(2, true))).rejects.toBe(refused);
    expect(setDefault.mock.calls).toEqual([
      [2, false],
      [3, true],
      [2, true],
    ]);
  });

  it("stops at once when the old default can't be unflagged", async () => {
    const refused = { status: "SAMPLE", detail: "" };
    const setDefault = vi.fn<SetDefault>(async () => {
      throw refused;
    });
    await expect(makeDefault(setDefault, funnel(3), funnel(2, true))).rejects.toBe(refused);
    expect(setDefault).toHaveBeenCalledTimes(1);
  });
});

describe("a stage's outcome (set-12)", () => {
  it("reads In progress, Enrolled or Withdrawn from the platform's flags", () => {
    expect(outcomeOf({})).toBe("open");
    expect(outcomeOf({ is_won: true })).toBe("won");
    expect(outcomeOf({ is_lost: true })).toBe("lost");
  });

  it("writes both flags, so a stage is never enrolled and withdrawn at once", () => {
    expect(outcomeBody("open")).toEqual({ is_won: false, is_lost: false });
    expect(outcomeBody("won")).toEqual({ is_won: true, is_lost: false });
    expect(outcomeBody("lost")).toEqual({ is_won: false, is_lost: true });
  });
});

describe("the stage order (set-11, set-14)", () => {
  it("appends a new stage after the last one", () => {
    expect(nextSortOrder([])).toBe(0);
    expect(nextSortOrder([{ sort_order: 0 }, { sort_order: 4 }, {}])).toBe(5);
  });
});

describe("the numbers a funnel and a stage take (set-09, set-12)", () => {
  it("takes a whole number in range, and nothing else", () => {
    expect(wholeNumber("0")).toBe(0);
    expect(wholeNumber(" 14 ")).toBe(14);
    expect(wholeNumber("100", 0, 100)).toBe(100);
    for (const bad of ["", " ", "-1", "2.5", "abc", "1e400"]) expect(wholeNumber(bad)).toBeNull();
    expect(wholeNumber("101", 0, 100)).toBeNull();
  });

  it("reads stale days as 0 or more, 0 never stale, and 30 when left empty", () => {
    expect(staleDays("0")).toBe(0);
    expect(staleDays("14")).toBe(14);
    expect(staleDays("  ")).toBe(30);
    expect(staleDays("-3")).toBeNull();
    expect(staleDays("1.5")).toBeNull();
  });
});

describe("a refused delete (set-10, set-13)", () => {
  it("is applications still in the funnel or stage when the platform answers 409", () => {
    expect(stillInUse({ status: 409, detail: "Pipeline still has deals." })).toBe(true);
    expect(stillInUse({ status: 403, detail: "" })).toBe(false);
    expect(stillInUse(undefined)).toBe(false);
  });
});
