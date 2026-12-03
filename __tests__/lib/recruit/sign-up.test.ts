import { describe, expect, it } from "vitest";
import { defaultFields, fromPublicWebForm } from "@/lib/recruit/landing-pages";
import {
  CONSENT_KEY,
  asksForTexts,
  isConsentField,
  pickUtm,
  submissionOutcome,
} from "@/lib/recruit/sign-up";
import messages from "@/messages/en.json";

describe("what a sign-up sends", () => {
  it("knows the system question by its key (research R11)", () => {
    expect(CONSENT_KEY).toBe("email_consent");
    expect(isConsentField({ key: "email_consent" })).toBe(true);
    expect(isConsentField({ key: "email" })).toBe(false);
  });

  it("shows the texts line where the form asks for a phone or SMS consent, and on pages saved before the flag (pub-18)", () => {
    const form = {
      app: "recruit",
      slug: "x",
      name: "X",
      metadata: { texts: false },
      fields: [],
      success_title: "",
      success_message: "",
    };
    expect(asksForTexts(fromPublicWebForm(form))).toBe(false);
    expect(asksForTexts(fromPublicWebForm({ ...form, metadata: {} }))).toBe(true);
    expect(asksForTexts({ fields: defaultFields() })).toBe(true);
    expect(asksForTexts({ fields: [{ key: "a", label: "A", type: "text" }] })).toBe(false);
    expect(
      asksForTexts({ fields: [{ key: "t", label: "T", type: "checkbox", mapTo: "sms_consent" }] }),
    ).toBe(true);
  });

  it("keeps the click ids first, then the utm tags, eight in all (pub-17)", () => {
    const params = new URLSearchParams(
      `gclid=g1&fbclid=${"f".repeat(201)}&utm_source=ig&utm_campaign=fall_2027&ref=evil&UTM_Medium=social&utm_gclid=late&utm_bad-key=x&utm_empty=&utm_term=${"t".repeat(250)}`,
    );
    expect(pickUtm(params)).toEqual({
      utm_gclid: "g1",
      utm_source: "ig",
      utm_campaign: "fall_2027",
      utm_medium: "social",
      utm_term: "t".repeat(200),
    });
    const many = new URLSearchParams(
      ["wbraid=w", ...Array.from({ length: 12 }, (_, i) => `utm_k${i}=v`)].join("&"),
    );
    expect(Object.keys(pickUtm(many))).toEqual([
      "utm_wbraid",
      ...Array.from({ length: 7 }, (_, i) => `utm_k${i}`),
    ]);
  });
});

describe("the platform's answer to a sign-up (pub-08 to pub-14)", () => {
  it("files it, new or a replay", () => {
    expect(submissionOutcome(201, { created: true })).toEqual({ ok: true, created: true });
    expect(submissionOutcome(201, { created: false })).toEqual({ ok: true, created: false });
    expect(submissionOutcome(200, null)).toEqual({ ok: true, created: true });
  });

  it("puts each refusal under its question, and the platform's own words above the button", () => {
    expect(
      submissionOutcome(400, {
        issues: {
          email: ["Enter a valid email address."],
          year: "Not a choice.",
          non_field_errors: ["A name or an email address is required."],
        },
      }),
    ).toEqual({
      ok: false,
      error: "fix",
      detail: "A name or an email address is required.",
      issues: [
        { key: "email", message: "Enter a valid email address." },
        { key: "year", message: "Not a choice." },
      ],
    });
    expect(submissionOutcome(400, { issues: { email: [] } })).toEqual({
      ok: false,
      error: "fix",
      detail: "",
      issues: [{ key: "email", message: "" }],
    });
    expect(submissionOutcome(400, null)).toMatchObject({ error: "fix", issues: [] });
  });

  it("says why it was not filed, in words the form holds", () => {
    const said = (status: number) => {
      const outcome = submissionOutcome(status, "boom");
      return outcome.ok ? "" : messages.landing[outcome.error];
    };
    expect(said(400)).toBe("Please fix the highlighted fields.");
    expect(said(404)).toBe("This page is no longer accepting requests.");
    expect(said(429)).toBe("Too many requests from your network. Please try again in a minute.");
    expect(said(500)).toBe(
      "We could not send your request right now. Please try again in a few minutes.",
    );
    expect(said(413)).toBe(said(500));
  });
});
