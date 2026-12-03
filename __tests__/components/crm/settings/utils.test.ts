import { describe, expect, it } from "vitest";
import { slugify } from "@/components/crm/settings/utils";

describe("the slug rule (FR-056, set-14, set-15, set-20)", () => {
  it("writes a code from a name: lowercase letters, digits, dashes and underscores", () => {
    expect(slugify("Fall 2027 Undergraduate")).toBe("fall-2027-undergraduate");
    expect(slugify("  Común — Año 2  ")).toBe("comun-ano-2");
    expect(slugify("College_Fair")).toBe("college_fair");
    expect(slugify("¿Qué?")).toBe("que");
    expect(slugify("!!!")).toBe("");
  });

  it("keeps to the platform's 64 characters, never ending on a dash", () => {
    const long = slugify("word ".repeat(30));
    expect(long.length).toBeLessThanOrEqual(64);
    expect(long.endsWith("-")).toBe(false);
  });

  it("keeps the dash being typed, so a typed code can hold one", () => {
    expect(slugify("fall-", true)).toBe("fall-");
    expect(slugify("Fall 2027 ", true)).toBe("fall-2027-");
    expect(slugify("-fall", true)).toBe("fall");
    expect(slugify("fall-")).toBe("fall");
  });
});
