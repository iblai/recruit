import { describe, expect, it } from "vitest";
import {
  EMAIL_CONSENT,
  coerceMeta,
  emailConsentPatch,
  entryTerms,
  graduationYears,
  metaPatch,
  prospectFields,
  readMeta,
} from "@/lib/recruit/fields";
import messages from "@/messages/en.json";

const at = (iso: string) => new Date(`${iso}T12:00:00`);
const field = (key: string) => prospectFields(at("2026-12-02")).find((f) => f.key === key)!;

describe("the pickers' years and terms", () => {
  it("offers last year to six years ahead", () => {
    expect(graduationYears(at("2026-12-02"))).toEqual([
      "2025",
      "2026",
      "2027",
      "2028",
      "2029",
      "2030",
      "2031",
      "2032",
    ]);
  });

  it("offers the next eight terms: Spring in January, Summer from February to May, Fall from June", () => {
    expect(entryTerms(at("2027-01-15"))).toEqual([
      "Spring 2027",
      "Summer 2027",
      "Fall 2027",
      "Spring 2028",
      "Summer 2028",
      "Fall 2028",
      "Spring 2029",
      "Summer 2029",
    ]);
    expect(entryTerms(at("2027-02-01"))[0]).toBe("Summer 2027");
    expect(entryTerms(at("2027-05-31"))[0]).toBe("Summer 2027");
    expect(entryTerms(at("2027-06-01")).slice(0, 2)).toEqual(["Fall 2027", "Spring 2028"]);
    expect(entryTerms(at("2027-12-31"))[0]).toBe("Fall 2027");
  });
});

describe("a prospect's recruitment fields", () => {
  it("are the data model's, in the record's order, each worded by the catalog", () => {
    const fields = prospectFields(at("2026-12-02"));
    expect(fields.map((f) => f.key)).toEqual([
      "graduation_year",
      "entry_term",
      "entry_type",
      "residency",
      "gpa",
      "city",
      "state",
      "country",
      "parent_name",
      "parent_email",
      "sms_consent",
    ]);
    const words = messages.fields as Record<string, unknown>;
    for (const f of [...fields, EMAIL_CONSENT]) expect(words[f.key]).toBeTruthy();
    const options = messages.fields.options as Record<string, Record<string, string>>;
    for (const f of fields.filter((f) => f.worded))
      for (const value of f.options ?? []) expect(options[f.key][value]).toBeTruthy();
    expect(field("graduation_year").options).toEqual(graduationYears(at("2026-12-02")));
    expect(field("entry_term").options?.[0]).toBe("Fall 2026");
  });

  it("coerce by type: a finite number, a yes or a no, trimmed text; empty clears", () => {
    expect(coerceMeta(field("gpa"), "3.7")).toBe(3.7);
    expect(coerceMeta(field("gpa"), " 4 ")).toBe(4);
    expect(coerceMeta(field("gpa"), 3.9)).toBe(3.9);
    expect(coerceMeta(field("gpa"), "x")).toBeUndefined();
    expect(coerceMeta(field("gpa"), "Infinity")).toBeUndefined();
    for (const yes of [true, "true", "on", "yes", 1])
      expect(coerceMeta(field("sms_consent"), yes)).toBe(true);
    for (const no of [false, "false", "no", 0])
      expect(coerceMeta(field("sms_consent"), no)).toBe(false);
    expect(coerceMeta(field("graduation_year"), " 2027 ")).toBe("2027");
    expect(coerceMeta(field("city"), "   ")).toBeUndefined();
    for (const empty of ["", null, undefined])
      expect(coerceMeta(field("city"), empty)).toBeUndefined();
  });

  it("read back as a form shows them", () => {
    const metadata = { gpa: 3.7, sms_consent: false, city: "Austin", other: null };
    expect(readMeta(metadata, "gpa")).toBe("3.7");
    expect(readMeta(metadata, "sms_consent")).toBe("false");
    expect(readMeta(metadata, "city")).toBe("Austin");
    expect(readMeta(metadata, "other")).toBe("");
    expect(readMeta(metadata, "missing")).toBe("");
    expect(readMeta(null, "gpa")).toBe("");
  });

  it("are saved one at a time as a merge patch, a cleared one as null to remove it", () => {
    expect(metaPatch(field("gpa"), "3.2")).toEqual({ gpa: 3.2 });
    expect(metaPatch(field("sms_consent"), "false")).toEqual({ sms_consent: false });
    expect(metaPatch(field("city"), "")).toEqual({ city: null });
    expect(metaPatch(field("gpa"), "abc")).toEqual({ gpa: null });
  });
});

describe("email consent", () => {
  it("is Yes or No as staff record it, with when and who; clearing it removes all three", () => {
    const now = new Date("2026-12-02T10:00:00Z");
    expect(emailConsentPatch("true", 42, now)).toEqual({
      email_consent: true,
      email_consent_at: "2026-12-02T10:00:00.000Z",
      email_consent_by: 42,
    });
    expect(emailConsentPatch("false", 42, now)).toMatchObject({ email_consent: false });
    expect(emailConsentPatch("", 42, now)).toEqual({
      email_consent: null,
      email_consent_at: null,
      email_consent_by: null,
    });
    expect(emailConsentPatch("true", null).email_consent_by).toBeNull();
  });
});
