import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createPlatformUrl,
  decideEntry,
  firstRunTarget,
  isSampleOrg,
  isTrialUser,
  landingPath,
  loginReturnUrl,
  onboardingFlow,
  ownOrg,
} from "@/lib/iblai/house-journeys";

afterEach(() => {
  vi.unstubAllEnvs();
});

const main = "main";
const mainOnly = [{ key: "main", is_admin: false }];
const withOwn = [{ key: "main" }, { key: "acme", is_admin: true }];

describe("ownOrg", () => {
  it("keeps a stored platform the user belongs to", () => {
    expect(ownOrg("acme", withOwn, main)).toBe("acme");
  });
  it("skips a stored community platform and a stored stranger", () => {
    expect(ownOrg("main", withOwn, main)).toBe("acme");
    expect(ownOrg("gone", withOwn, main)).toBe("acme");
  });
  it("lands a user with nothing else on the community platform", () => {
    expect(ownOrg("", mainOnly, main)).toBe("main");
  });
  it("moves a checkout's return still on the community platform to the new one", () => {
    expect(ownOrg("main", [{ key: "main" }, { key: "new-school" }], main)).toBe("new-school");
  });
});

describe("landingPath", () => {
  it("opens the user's platform from `/`, keeping the query and hash (FR-012)", () => {
    expect(landingPath("acme", withOwn, "?tab=brief", "#today", main)).toBe(
      "/platform/acme?tab=brief#today",
    );
    expect(landingPath("gone", withOwn, "", "", main)).toBe("/platform/acme");
    expect(landingPath("", mainOnly, "", "", main)).toBe("/platform/main");
    expect(landingPath("my org", [{ key: "my org" }], "", "", main)).toBe("/platform/my%20org");
  });
});

describe("decideEntry", () => {
  it("enters a route platform of theirs", () => {
    expect(decideEntry({ routeOrg: "acme", stored: "", tenants: withOwn, main })).toEqual({
      kind: "enter",
      org: "acme",
    });
  });
  it("previews a route platform they do not belong to, on their own underneath", () => {
    expect(decideEntry({ routeOrg: "other", stored: "acme", tenants: withOwn, main })).toEqual({
      kind: "preview",
      org: "acme",
      preview: "other",
    });
  });
  it("a user whose only platform is the community one previews on it", () => {
    expect(decideEntry({ routeOrg: "other", stored: "", tenants: mainOnly, main })).toEqual({
      kind: "preview",
      org: "main",
      preview: "other",
    });
  });
  it("with no route, their own platform; the community one when it is all they have", () => {
    expect(decideEntry({ routeOrg: "", stored: "main", tenants: withOwn, main })).toEqual({
      kind: "enter",
      org: "acme",
    });
    expect(decideEntry({ routeOrg: "", stored: "", tenants: mainOnly, main })).toEqual({
      kind: "main",
      org: "main",
    });
  });
  it("the community platform by route is `main`, never a preview", () => {
    expect(decideEntry({ routeOrg: "main", stored: "", tenants: withOwn, main })).toEqual({
      kind: "main",
      org: "main",
    });
  });
  it("trusts the route while no platforms are stored", () => {
    expect(decideEntry({ routeOrg: "acme", stored: "", tenants: [], main })).toEqual({
      kind: "enter",
      org: "acme",
    });
  });
  it("a locked build serves its own platform whatever the address names (nat-23, nat-24)", () => {
    const locked = "acme";
    for (const routeOrg of ["", "main", "other"])
      expect(decideEntry({ routeOrg, stored: "main", tenants: withOwn, main, locked })).toEqual({
        kind: "enter",
        org: "acme",
      });
    // A non-member previews it, on their own underneath.
    expect(decideEntry({ routeOrg: "", stored: "", tenants: mainOnly, main, locked })).toEqual({
      kind: "preview",
      org: "main",
      preview: "acme",
    });
    expect(decideEntry({ routeOrg: "other", stored: "", tenants: [], main, locked })).toEqual({
      kind: "enter",
      org: "acme",
    });
  });
});

describe("isTrialUser", () => {
  it("is the OS rule: on the community platform, not its admin, nowhere else", () => {
    expect(isTrialUser("main", mainOnly, main)).toBe(true);
    expect(isTrialUser("main", withOwn, main)).toBe(false);
    expect(isTrialUser("acme", withOwn, main)).toBe(false);
    expect(isTrialUser("main", [{ key: "main", is_admin: true }], main)).toBe(false);
  });
});

describe("the checkout links", () => {
  it("nest this app inside the login page", () => {
    const url = new URL(loginReturnUrl("http://localhost:3000", "crm"));
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("app")).toBe("crm");
    expect(url.searchParams.get("redirect-to")).toBe("http://localhost:3000");
  });
  it("send a new platform's admin through the $0 checkout and back", () => {
    const url = new URL(createPlatformUrl("http://localhost:3000", "someone@example.com"));
    expect(url.pathname.endsWith("/api/service/stripe/checkout/redirect/credits-free-plan/")).toBe(
      true,
    );
    const back = url.searchParams.get("redirect_url") ?? "";
    expect(
      back.startsWith(`${new URL(loginReturnUrl("x")).origin}/login?app=mentor&redirect-to=`),
    ).toBe(true);
    expect(new URL(back).searchParams.get("redirect-to")).toBe("http://localhost:3000");
    expect(url.searchParams.get("cancel_url")).toBe(back);
    expect(url.searchParams.get("email")).toBe("someone@example.com");
  });
  it("is the direct join URL for the hosted recruit, byte for byte", () => {
    expect(createPlatformUrl("https://recruit.iblai.me")).toBe(
      "https://api.iblai.app/dm/api/service/stripe/checkout/redirect/credits-free-plan/?redirect_url=https%3A%2F%2Flogin.iblai.app%2Flogin%3Fapp%3Dmentor%26redirect-to%3Dhttps%253A%252F%252Frecruit.iblai.me&cancel_url=https%3A%2F%2Flogin.iblai.app%2Flogin%3Fapp%3Dmentor%26redirect-to%3Dhttps%253A%252F%252Frecruit.iblai.me",
    );
  });
});

describe("onboardingFlow", () => {
  it("members always get the member flow", () => {
    expect(onboardingFlow({ isAdmin: false, flowParam: "admin", formReady: false })).toBe("user");
  });
  it("admins get the member flow when one is configured, the setup flow otherwise, `?flow=` winning", () => {
    expect(onboardingFlow({ isAdmin: true, formReady: true })).toBe("user");
    expect(onboardingFlow({ isAdmin: true, formReady: false })).toBe("admin");
    expect(onboardingFlow({ isAdmin: true, formReady: true, flowParam: "admin" })).toBe("admin");
    expect(onboardingFlow({ isAdmin: true, formReady: false, agentId: "abc" })).toBe("user");
  });
});

describe("firstRunTarget", () => {
  it("sends an admin until the setup flow is completed", () => {
    expect(
      firstRunTarget({ isAdmin: true, completed: false, formReady: false, submitted: false }),
    ).toBe("admin");
    expect(
      firstRunTarget({ isAdmin: true, completed: true, formReady: true, submitted: false }),
    ).toBeNull();
  });
  it("sends a member while the platform's form waits for their answers", () => {
    expect(
      firstRunTarget({ isAdmin: false, completed: false, formReady: true, submitted: false }),
    ).toBe("user");
    expect(
      firstRunTarget({ isAdmin: false, completed: false, formReady: true, submitted: true }),
    ).toBeNull();
    expect(
      firstRunTarget({ isAdmin: false, completed: false, formReady: false, submitted: false }),
    ).toBeNull();
  });
});

describe("isSampleOrg", () => {
  it("is the community platform and nothing else", () => {
    expect(isSampleOrg("main", main)).toBe(true);
    expect(isSampleOrg("acme", main)).toBe(false);
    expect(isSampleOrg("", main)).toBe(false);
    expect(isSampleOrg(null, main)).toBe(false);
  });
});
