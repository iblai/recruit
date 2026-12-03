import { describe, expect, it } from "vitest";
import { platformName } from "@/lib/iblai/platform-name";

const HASH = "2c0da5f7e4b94c1f9a3e6b2d8c7f1a05";

describe("platformName", () => {
  it("is the platform's own name", () => {
    expect(platformName("acme", { key: "acme", platform_name: "Acme Academy" })).toBe(
      "Acme Academy",
    );
  });

  it("reads Platform <key> for a platform with no name", () => {
    expect(platformName(HASH, { key: HASH })).toBe("Platform 2c0da5f7");
  });

  it("reads a readable key as the name when the session has no entry", () => {
    expect(platformName("northfield")).toBe("northfield");
    expect(platformName("northfield", null)).toBe("northfield");
  });

  it("reads Platform <key> for a generated key the session has no entry for", () => {
    expect(platformName(HASH)).toBe("Platform 2c0da5f7");
  });
});
