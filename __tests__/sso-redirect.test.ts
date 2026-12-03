import { describe, expect, it } from "vitest";

import { parseSsoData, resolveSsoRedirectPath, sessionOnly } from "@/lib/iblai/sso-redirect";

describe("resolveSsoRedirectPath", () => {
  it("opens the path SsoLogin resolved: the saved page, else the return's, else the root", () => {
    expect(resolveSsoRedirectPath("/platform/acme/deals", { tenant: "acme" })).toBe(
      "/platform/acme/deals",
    );
    expect(resolveSsoRedirectPath("/activities?new=1#today", {})).toBe("/activities?new=1#today");
    expect(resolveSsoRedirectPath("/", {})).toBe("/");
  });

  describe("only a plain path on this site", () => {
    it.each([
      ["nothing", ""],
      ["a protocol-relative URL", "//evil.example.com"],
      ["a backslash authority", "/\\evil.example.com"],
      ["an absolute URL", "https://evil.example.com"],
      ["a host after the origin", "@evil.example.com/x"],
      ["a relative path", "evil.example.com"],
      ["a control character", "/\t/evil.example.com"],
      ["an escape that doesn't decode", "/platform/%E0%A4%A/tags"],
    ])("opens the root for %s", (_, path) => {
      expect(resolveSsoRedirectPath(path, { tenant: "acme" })).toBe("/");
    });
  });

  describe("a path naming a platform", () => {
    it("opens the root when it is another than the one signed in to", () => {
      expect(resolveSsoRedirectPath("/platform/other/deals", { tenant: "acme" })).toBe("/");
    });

    it("compares the decoded key", () => {
      expect(resolveSsoRedirectPath("/platform/my%20org/tags", { tenant: "my org" })).toBe(
        "/platform/my%20org/tags",
      );
      expect(resolveSsoRedirectPath("/platform/my%20org/tags", { tenant: "other" })).toBe("/");
    });

    it("keeps the path when the return names no platform", () => {
      expect(resolveSsoRedirectPath("/platform/other/deals", {})).toBe("/platform/other/deals");
    });

    it("leaves other paths alone", () => {
      expect(resolveSsoRedirectPath("/settings", { tenant: "acme" })).toBe("/settings");
    });
  });
});

describe("parseSsoData", () => {
  const session = { axd_token: "a", dm_token: "d", tenant: "acme" };

  it("reads a session out of the return", () => {
    expect(parseSsoData(JSON.stringify(session))).toEqual(session);
  });

  it.each([
    ["missing", null],
    ["empty", ""],
    ["malformed", "x"],
    ["null", "null"],
    ["a list", "[]"],
    ["a string", '"acme"'],
    ["without the tokens", JSON.stringify({ tenant: "acme" })],
    ["with a token that isn't text", JSON.stringify({ axd_token: 1, dm_token: "d" })],
    ["with an empty token", JSON.stringify({ axd_token: "", dm_token: "d" })],
  ])("is null when the payload is %s", (_, raw) => {
    expect(parseSsoData(raw)).toBeNull();
  });
});

describe("sessionOnly", () => {
  it("keeps the session's keys and drops a platform list, a page to open and anything else", () => {
    const session = {
      axd_token: "a",
      axd_token_expires: "t",
      dm_token: "d",
      dm_token_expires: "t",
      edx_jwt_token: "j",
      userData: "{}",
      user_metadata: "{}",
      tenant: "acme",
      current_tenant: '{"key":"acme"}',
    };
    expect(
      sessionOnly({
        ...session,
        tenants: '[{"key":"planted"}]',
        "redirect-to": "/platform/planted",
        visiting_tenant: "{}",
        anything: "else",
      }),
    ).toEqual(session);
  });
});
