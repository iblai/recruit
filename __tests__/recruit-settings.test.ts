import { describe, expect, it } from "vitest";
import {
  brandingProblems,
  cleanOrigins,
  readRecruitSettings,
  readableAccent,
  recruitWrite,
  whiteTextContrast,
} from "@/lib/recruit/org-settings";

describe("org settings namespace", () => {
  it("reads apps.recruit and leaves out the keys that were unset", () => {
    const metadata = {
      help_center_url: "https://h",
      apps: { other: { x: 1 }, recruit: { agentId: "a", metaPixelId: null } },
    };
    expect(readRecruitSettings(metadata)).toEqual({ agentId: "a" });
  });

  it("is empty without the namespace", () => {
    for (const metadata of [
      null,
      undefined,
      "x",
      {},
      { apps: null },
      { apps: "x" },
      { apps: { recruit: "x" } },
      { apps: { recruit: null } },
    ]) {
      expect(readRecruitSettings(metadata)).toEqual({});
    }
  });
});

describe("who may frame the chat", () => {
  it("keeps real origins and nothing that could ride into a header", () => {
    expect(
      cleanOrigins([
        "https://www.northfield.edu",
        "https://www.northfield.edu",
        "http://localhost:4000",
        "http://127.0.0.1:4000",
        "http://insecure.example",
        "https://a.example/path",
        "https://a.example/",
        "https://a.example; script-src *",
        "*",
        7,
      ]),
    ).toEqual(["https://www.northfield.edu", "http://localhost:4000", "http://127.0.0.1:4000"]);
    expect(cleanOrigins("https://www.northfield.edu")).toEqual([]);
  });

  it("keeps 20 at most", () => {
    const sites = Array.from({ length: 25 }, (_, i) => `https://s${i}.northfield.edu`);
    expect(cleanOrigins(sites)).toEqual(sites.slice(0, 20));
  });
});

describe("Branding as typed (brand-02, brand-03)", () => {
  const typed = (values: Partial<Record<string, string>> = {}) => ({
    institutionName: "",
    logoUrl: "",
    accentColor: "",
    contactEmail: "",
    ...values,
  });

  it("takes empty fields, which fall back to the platform's", () => {
    expect(brandingProblems(typed())).toEqual([]);
    expect(brandingProblems(typed({ logoUrl: "  ", accentColor: " ", contactEmail: " " }))).toEqual(
      [],
    );
  });

  it("takes a six-digit hex accent, an https logo and an email address", () => {
    expect(
      brandingProblems(
        typed({
          institutionName: "Northfield University",
          logoUrl: " https://www.northfield.edu/logo.svg ",
          accentColor: "#7C3AED",
          contactEmail: "admissions@northfield.edu",
        }),
      ),
    ).toEqual([]);
  });

  it("names each field that can't be saved", () => {
    for (const accentColor of ["blue", "#12345", "#1234567", "0058cc", "#00g8cc"])
      expect(brandingProblems(typed({ accentColor }))).toEqual(["accentColor"]);
    for (const logoUrl of [
      "http://x.edu/logo.png",
      "/logo.png",
      "data:image/svg+xml,<svg/>",
      "logo",
    ])
      expect(brandingProblems(typed({ logoUrl }))).toEqual(["logoUrl"]);
    for (const contactEmail of ["nope", "a@b", "a @b.edu", "@b.edu"])
      expect(brandingProblems(typed({ contactEmail }))).toEqual(["contactEmail"]);
    expect(
      brandingProblems(typed({ logoUrl: "x", accentColor: "x", contactEmail: "x" })),
    ).toHaveLength(3);
  });
});

describe("a write to recruit's settings", () => {
  it("goes under apps.recruit alone, trimmed, an emptied value as null to unset it", () => {
    expect(
      recruitWrite({ institutionName: " Northfield ", logoUrl: "", metaPixelId: "  " }),
    ).toEqual({
      metadata: {
        apps: { recruit: { institutionName: "Northfield", logoUrl: null, metaPixelId: null } },
      },
    });
  });
});

describe("the accent pages paint", () => {
  it("measures white text on a colour as WCAG 2.1 does", () => {
    expect(whiteTextContrast("#ffffff")).toBeCloseTo(1);
    expect(whiteTextContrast("#000000")).toBeCloseTo(21);
    expect(whiteTextContrast("#0058cc")).toBeCloseTo(6.43, 1);
  });

  it("keeps an accent white text reads on at 4.5:1 as it is", () => {
    for (const hex of ["#0058cc", "#7C3AED", "#a51c30", "#000000"])
      expect(readableAccent(hex)).toBe(hex);
  });

  it("darkens a lighter accent, keeping its hue, until white text reads on it at 4.5:1", () => {
    for (const hex of ["#ffd100", "#ffffff", "#00b0ef", "#7cb342"]) {
      const out = readableAccent(hex);
      expect(out).toMatch(/^#[0-9a-f]{6}$/);
      expect(whiteTextContrast(out)).toBeGreaterThanOrEqual(4.5);
      // No darker than it needs to be.
      expect(whiteTextContrast(out)).toBeLessThan(4.8);
      const channels = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const before = channels(hex);
      const after = channels(out);
      // One factor on every channel: the hue stays.
      const f = Math.max(...after) / Math.max(...before);
      for (const [i, c] of before.entries())
        expect(Math.abs(after[i] - c * f)).toBeLessThanOrEqual(1);
    }
  });
});
