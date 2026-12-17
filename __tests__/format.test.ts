import { addDays } from "date-fns";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  avatarColor,
  dealValue,
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRelative,
  initials,
  isOverdue,
  scheduleState,
  sortStages,
  sortTags,
  tagStyle,
  toDate,
  truncate,
} from "@/lib/crm/format";

/** Noon today / tomorrow, so the assertions never straddle midnight. */
function atNoon(offsetDays = 0) {
  const d = addDays(new Date(), offsetDays);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
}

afterEach(() => vi.restoreAllMocks());

describe("formatCurrency", () => {
  it("drops the cents on whole amounts", () => {
    expect(formatCurrency("1500.00")).toBe("$1,500");
    expect(formatCurrency(1500)).toBe("$1,500");
  });

  it("keeps two decimals when the amount has cents", () => {
    expect(formatCurrency("1500.50")).toBe("$1,500.50");
    expect(formatCurrency(0.5)).toBe("$0.50");
  });

  it("honors the currency code", () => {
    expect(formatCurrency("1234.56", "EUR")).toBe("€1,234.56");
  });

  it("falls back to USD for an empty currency", () => {
    expect(formatCurrency(10, "")).toBe("$10");
  });

  it("returns an em dash for values that are not numbers", () => {
    expect(formatCurrency("not-a-number")).toBe("—");
    expect(formatCurrency(Number.NaN)).toBe("—");
    expect(formatCurrency(Number.POSITIVE_INFINITY)).toBe("—");
  });

  it("treats null and undefined as zero", () => {
    expect(formatCurrency(null)).toBe("$0");
    expect(formatCurrency(undefined)).toBe("$0");
  });

  it("shows the raw code for an invalid currency code", () => {
    expect(formatCurrency(12, "NOT_A_CODE")).toBe("NOT_A_CODE 12.00");
  });
});

describe("formatCompactCurrency", () => {
  it("compacts large amounts", () => {
    expect(formatCompactCurrency(1_500_000)).toBe("$1.5M");
    expect(formatCompactCurrency(12_000)).toBe("$12K");
  });

  it("leaves small amounts readable", () => {
    expect(formatCompactCurrency(950)).toBe("$950");
  });

  it("shows the raw code for an invalid currency code", () => {
    expect(formatCompactCurrency(1200, "NOT_A_CODE")).toBe("NOT_A_CODE 1200");
  });
});

describe("English, whatever the browser's language (FR-242)", () => {
  it("tells Intl to format amounts and counts in English", () => {
    const numberFormat = vi.spyOn(Intl, "NumberFormat");
    formatCurrency(1500, "EUR");
    formatCompactCurrency(1500);
    formatNumber(1500);
    expect(numberFormat.mock.calls.map(([locale]) => locale)).toEqual(["en", "en", "en"]);
  });

  it("groups counts by thousands with commas", () => {
    expect(formatNumber(3702)).toBe("3,702");
    expect(formatNumber(1_234_567)).toBe("1,234,567");
    expect(formatNumber(7)).toBe("7");
  });

  it("writes dates with English month names", () => {
    expect(formatDate("2026-03-02")).toBe("Mar 2, 2026");
    expect(formatDate("2026-03-02", "EEEE")).toBe("Monday");
    expect(formatDateTime("2026-03-02T15:30:00")).toBe("Mar 2, 2026 · 3:30 PM");
    expect(formatRelative(atNoon(-3))).toMatch(/^\d+ days ago$/);
    expect(formatRelative(atNoon(3))).toMatch(/^in \d+ days$/);
  });
});

describe("dates", () => {
  it("reads ISO strings and refuses anything else", () => {
    expect(toDate("2026-03-02T15:30:00Z")?.toISOString()).toBe("2026-03-02T15:30:00.000Z");
    expect(toDate("not a date")).toBeNull();
    expect(toDate("")).toBeNull();
    expect(toDate(null)).toBeNull();
  });

  it("shows an em dash for a missing date", () => {
    expect(formatDate(undefined)).toBe("—");
    expect(formatDateTime("garbage")).toBe("—");
    expect(formatRelative(null)).toBe("—");
  });

  it("calls an open application overdue past its decision deadline, never a closed one", () => {
    const now = new Date("2026-03-10T00:00:00Z");
    expect(isOverdue("2026-03-01", "open", now)).toBe(true);
    expect(isOverdue("2026-03-01", undefined, now)).toBe(true);
    expect(isOverdue("2026-03-20", "open", now)).toBe(false);
    // The deadline day itself is not overdue, whatever the hour.
    const lateOnTheDay = new Date(2026, 2, 1, 23, 59);
    expect(isOverdue("2026-03-01", "open", lateOnTheDay)).toBe(false);
    expect(isOverdue("2026-02-28", "open", lateOnTheDay)).toBe(true);
    expect(isOverdue("2026-03-01", "won", now)).toBe(false);
    expect(isOverdue(null, "open", now)).toBe(false);
  });
});

describe("scheduleState", () => {
  it("is unscheduled with no date", () => {
    expect(scheduleState(undefined)).toBe("unscheduled");
    expect(scheduleState(null)).toBe("unscheduled");
    expect(scheduleState("")).toBe("unscheduled");
  });

  it("knows today and tomorrow", () => {
    expect(scheduleState(atNoon(0))).toBe("today");
    expect(scheduleState(atNoon(1))).toBe("tomorrow");
  });

  it("calls a past, open item overdue, and a done one only dated", () => {
    expect(scheduleState("2020-01-02T12:00:00.000Z")).toBe("overdue");
    expect(scheduleState("2020-01-02T12:00:00.000Z", true)).toBe("date");
  });

  it("dates a later item", () => {
    expect(scheduleState(atNoon(30))).toBe("date");
  });
});

describe("initials", () => {
  it("uses the first and last name", () => {
    expect(initials("Ada Lovelace")).toBe("AL");
    expect(initials("  Ada   Byron   King  ")).toBe("AK");
  });

  it("uses the first two letters of a single name", () => {
    expect(initials("Ada")).toBe("AD");
    expect(initials("x")).toBe("X");
  });

  it("falls back to a question mark", () => {
    expect(initials("")).toBe("?");
    expect(initials(null)).toBe("?");
    expect(initials(undefined)).toBe("?");
    expect(initials("   ")).toBe("?");
  });
});

describe("avatarColor", () => {
  it("is stable for the same seed", () => {
    expect(avatarColor("acme-inc")).toBe(avatarColor("acme-inc"));
    expect(avatarColor(42)).toBe(avatarColor(42));
  });

  it("always returns a palette hex", () => {
    const seeds: Array<string | number | null | undefined> = [
      "a",
      "bb",
      "ccc",
      1,
      2,
      3,
      null,
      undefined,
    ];
    for (const seed of seeds) {
      expect(avatarColor(seed)).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("spreads different seeds across the palette", () => {
    const seen = new Set(
      ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta"].map((s) =>
        avatarColor(s),
      ),
    );
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe("tagStyle", () => {
  it("tints the background and keeps the color", () => {
    expect(tagStyle({ color: "#0058cc" })).toEqual({
      backgroundColor: "#0058cc1f",
      color: "#0058cc",
      borderColor: "#0058cc55",
    });
  });

  it("falls back to grey for a bad hex", () => {
    expect(tagStyle({ color: "blue" })).toEqual({
      backgroundColor: "#8888881f",
      color: "#888888",
      borderColor: "#88888855",
    });
    expect(tagStyle({ color: "" }).color).toBe("#888888");
    expect(tagStyle({ color: "#12345" }).color).toBe("#888888");
  });
});

describe("dealValue", () => {
  it("parses the decimal string", () => {
    expect(dealValue({ lead_value: "1500.50" })).toBe(1500.5);
  });

  it("treats a missing or unparseable value as zero", () => {
    expect(dealValue({})).toBe(0);
    expect(dealValue({ lead_value: undefined })).toBe(0);
    expect(dealValue({ lead_value: "abc" })).toBe(0);
  });
});

describe("sortTags", () => {
  it("orders by name whatever the case, then by id", () => {
    const tags = [
      { id: 7, name: "transfer" },
      { id: 3, name: "Athlete" },
      { id: 9, name: "First-gen" },
      { id: 2, name: "athlete" },
    ];
    expect(sortTags(tags).map((t) => t.id)).toEqual([2, 3, 9, 7]);
  });

  it("does not mutate the input", () => {
    const tags = [
      { id: 1, name: "b" },
      { id: 2, name: "a" },
    ];
    const sorted = sortTags(tags);
    expect(tags.map((t) => t.id)).toEqual([1, 2]);
    expect(sorted).not.toBe(tags);
  });
});

describe("sortStages", () => {
  it("orders by sort_order then id", () => {
    const stages = [
      { id: 3, sort_order: 2 },
      { id: 1, sort_order: 0 },
      { id: 2, sort_order: 2 },
    ];
    expect(sortStages(stages).map((s) => s.id)).toEqual([1, 2, 3]);
  });

  it("treats a missing sort_order as 0", () => {
    const stages = [{ id: 9, sort_order: 1 }, { id: 4 }];
    expect(sortStages(stages).map((s) => s.id)).toEqual([4, 9]);
  });

  it("does not mutate the input", () => {
    const stages = [
      { id: 2, sort_order: 1 },
      { id: 1, sort_order: 0 },
    ];
    const sorted = sortStages(stages);
    expect(stages.map((s) => s.id)).toEqual([2, 1]);
    expect(sorted).not.toBe(stages);
  });
});

describe("truncate", () => {
  it("leaves short strings alone", () => {
    expect(truncate("short")).toBe("short");
    expect(truncate("exactly-ten", 11)).toBe("exactly-ten");
  });

  it("ellipsizes longer strings to the max length", () => {
    const long = "a".repeat(70);
    const out = truncate(long);
    expect(out).toHaveLength(60);
    expect(out.endsWith("…")).toBe(true);
  });

  it("respects a custom max", () => {
    expect(truncate("abcdefgh", 4)).toBe("abc…");
  });

  it("returns an empty string for nothing", () => {
    expect(truncate(undefined)).toBe("");
    expect(truncate(null)).toBe("");
    expect(truncate("")).toBe("");
  });
});
