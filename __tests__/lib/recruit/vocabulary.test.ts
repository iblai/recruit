import { describe, expect, it } from "vitest";
import { LIFECYCLE_LABELS, LIFECYCLE_OPTIONS, lifecycleLabel } from "@/lib/recruit/vocabulary";

describe("a prospect's stage in admissions words", () => {
  it("names each lifecycle stage as recruit says it", () => {
    expect(LIFECYCLE_LABELS).toEqual({
      lead: "Inquiry",
      qualified: "Engaged",
      opportunity: "Applicant",
      customer: "Enrolled",
      churned: "Withdrawn",
    });
  });

  it("offers the stages in the funnel's order", () => {
    expect(LIFECYCLE_OPTIONS.map((o) => o.label)).toEqual([
      "Inquiry",
      "Engaged",
      "Applicant",
      "Enrolled",
      "Withdrawn",
    ]);
    expect(LIFECYCLE_OPTIONS[0]).toEqual({ value: "lead", label: "Inquiry" });
  });

  it("reads no stage as the platform's default, and an unknown one as sent", () => {
    expect(lifecycleLabel("customer")).toBe("Enrolled");
    expect(lifecycleLabel(undefined)).toBe("Inquiry");
    expect(lifecycleLabel("")).toBe("Inquiry");
    expect(lifecycleLabel("alumni")).toBe("alumni");
  });
});
