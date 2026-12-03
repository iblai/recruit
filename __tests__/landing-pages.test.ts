import { describe, expect, it } from "vitest";
import type { PublicWebForm, WebForm, WebFormInput } from "@/lib/crm/types";
import config from "@/lib/iblai/config";
import { entryTerms, graduationYears } from "@/lib/recruit/fields";
import {
  MAPPINGS,
  copySlug,
  defaultFields,
  embedSnippet,
  fieldKey,
  fieldTargets,
  fromPublicWebForm,
  fromWebForm,
  isHttps,
  landingPageUrl,
  newLandingPage,
  newQuestion,
  slugify,
  sourceCode,
  splitList,
  submissionUrl,
  toWebForm,
  validateLandingPage,
  withConsent,
  type FieldMapping,
  type FormField,
  type LandingPage,
} from "@/lib/recruit/landing-pages";
import { CONSENT_KEY, isConsentField } from "@/lib/recruit/sign-up";

const now = new Date("2026-10-15T12:00:00Z");

/** What the platform stores and serves back for a saved page. */
function saved(input: WebFormInput): WebForm {
  return {
    id: 1,
    platform: 1,
    created_at: "2026-10-16T10:00:00Z",
    updated_at: "2026-10-16T11:00:00Z",
    ...(input as Required<WebFormInput>),
  };
}

const messages = (page: LandingPage, publish = false) =>
  validateLandingPage(page, { publish }).map((p) => p.message);

const ask = (fields: FormField[], input: Partial<LandingPage> = {}) =>
  newLandingPage({ title: "x", ...input, fields }, now);

describe("an address (page-17, page-14)", () => {
  it("follows the title: accents dropped, lowercase, dashes, 60 at most", () => {
    expect(slugify("Café & Résumé — Night")).toBe("cafe-resume-night");
    expect(slugify("  --weird--  ")).toBe("weird");
    expect(slugify("a".repeat(59) + " b")).toBe("a".repeat(59));
    expect(slugify("x".repeat(80))).toHaveLength(60);
  });

  it("keeps the dash being typed by hand", () => {
    expect(slugify("Open ", { typing: true })).toBe("open-");
    expect(slugify("Open ")).toBe("open");
  });

  it("duplicates at the first free copy address, within the platform's 64", () => {
    expect(copySlug("open-house", new Set())).toBe("open-house-copy");
    expect(copySlug("open-house", new Set(["open-house-copy", "open-house-copy-2"]))).toBe(
      "open-house-copy-3",
    );
    const long = copySlug(`${"a".repeat(58)}-b`, new Set());
    expect(long).toHaveLength(63);
    expect(long.endsWith("a-copy")).toBe(true);
  });

  it("builds the public link from recruit's one address, and the platform's submit route", () => {
    expect(landingPageUrl("north field", "open-house", "https://recruit.example.edu")).toBe(
      "https://recruit.example.edu/p/north%20field/open-house",
    );
    expect(submissionUrl("acme", "open-house")).toBe(
      `${config.dmUrl()}/api/crm/orgs/acme/web-forms/open-house/submissions/?app=recruit`,
    );
  });

  it("embeds the page full width, 900 pixels tall at least, lazily (page-52)", () => {
    expect(embedSnippet("https://r.example/p/acme/x", 'Fall “Open” & "day"')).toBe(
      '<iframe src="https://r.example/p/acme/x" title="Fall “Open” &amp; &quot;day&quot;" style="width:100%;min-height:900px;border:0" loading="lazy"></iframe>',
    );
  });
});

describe("a new page (FR-103)", () => {
  it("starts with ten questions, the system question last, and the standard copy, a draft", () => {
    const page = newLandingPage({ title: " Fall 2027 Nursing Open House! " }, now);
    expect(page).toMatchObject({
      slug: "fall-2027-nursing-open-house",
      title: "Fall 2027 Nursing Open House!",
      headline: "Fall 2027 Nursing Open House!",
      ctaLabel: "Request information",
      successTitle: "Thanks — we have your request",
      successMessage:
        "A counselor will reach out within two business days. Watch your inbox for next steps.",
      createApplication: true,
      pipelineCode: "",
      stageCode: "",
      sourceCode: "landing-fall-2027-nursing-open-house",
      tags: ["Web inquiry"],
      lifecycleStage: "lead",
      published: false,
    });
    expect(page.highlights).toHaveLength(3);
    expect(page.fields.map((f) => f.key)).toEqual([
      "first_name",
      "last_name",
      "email",
      "phone",
      "school",
      "graduation_year",
      "program",
      "term",
      "message",
      "sms_consent",
      CONSENT_KEY,
    ]);
    expect(page.fields.filter((f) => f.required).map((f) => f.key)).toEqual([
      "first_name",
      "last_name",
      "email",
    ]);
    expect(page.fields.find((f) => f.key === "graduation_year")?.options).toEqual(
      graduationYears(now),
    );
    expect(page.fields.find((f) => f.key === "term")?.options).toEqual(entryTerms(now));
    expect(page.fields.find((f) => f.key === "sms_consent")?.label).toBe(
      "Text me about deadlines and events",
    );
    expect(validateLandingPage(page, { publish: true })).toEqual([]);
  });

  it("takes what the dialog picked, and names an address from nothing", () => {
    const page = newLandingPage(
      { title: "!!", program: "B.S. Nursing", pipelineCode: "admissions", headline: undefined },
      now,
    );
    expect(page).toMatchObject({
      slug: "request-information",
      program: "B.S. Nursing",
      pipelineCode: "admissions",
      headline: "!!",
    });
    // The source code stays within the platform's 64 characters.
    expect(newLandingPage({ title: "x", slug: "a".repeat(60) }).sourceCode).toHaveLength(64);
  });

  it("adds “New question”, keyed question, question_2…, as an extra field (page-41)", () => {
    const first = newQuestion([]);
    expect(first).toEqual({ key: "question", label: "New question", type: "text", mapTo: "none" });
    expect(newQuestion([first, { ...first, key: "question_2" }]).key).toBe("question_3");
  });
});

describe("the system question (research R11)", () => {
  it("is a checkbox kept last, in place of anything under its key", () => {
    const fields = withConsent([
      { key: CONSENT_KEY, label: "Mine", type: "text" },
      { key: "email", label: "Email", type: "email", mapTo: "email" },
    ]);
    expect(fields).toEqual([
      { key: "email", label: "Email", type: "email", mapTo: "email" },
      { key: CONSENT_KEY, label: "Email consent", type: "checkbox", mapTo: "email_consent" },
    ]);
    expect(isConsentField(fields[1])).toBe(true);
    expect(fieldTargets(fields[1])).toEqual(["person.metadata.email_consent"]);
  });

  it("is never one an admin maps a question to", () => {
    expect(MAPPINGS).not.toContain("email_consent");
    expect(MAPPINGS).toHaveLength(19);
  });
});

describe("where answers land (page-38)", () => {
  const targets = (mapTo: FieldMapping, key: string = mapTo) =>
    fieldTargets({ key, mapTo }).join(" ");

  it("writes each mapping where the platform files it", () => {
    expect(targets("email")).toBe("person.primary_email");
    expect(targets("school")).toBe("organization.name");
    expect(targets("program")).toBe("person.job_title deal.metadata.program");
    expect(targets("term")).toBe("person.metadata.entry_term deal.metadata.term");
    expect(targets("entry_type")).toBe("person.metadata.entry_type deal.metadata.entry_type");
    expect(targets("message")).toBe("deal.description");
    expect(targets("sms_consent")).toBe("person.metadata.sms_consent");
    expect(targets("none", "how_heard")).toBe("person.metadata.how_heard");
    expect(fieldTargets({ key: "how_heard" })).toEqual(["person.metadata.how_heard"]);
  });

  it("round-trips every mapping, the copy and the routing through a save", () => {
    const fields: FormField[] = MAPPINGS.filter((m) => m !== "none").map((mapTo) => ({
      key: mapTo,
      label: mapTo,
      type: mapTo === "email" || mapTo === "parent_email" ? "email" : "text",
      mapTo,
    }));
    fields.push({ key: "how_heard", label: "How did you hear?", type: "text", mapTo: "none" });
    const page = ask(fields, {
      title: "Open House",
      headline: "Come see us",
      body: ["One", "Two"],
      highlights: ["A tour"],
      heroImageUrl: " https://example.edu/a.jpg ",
      program: "Nursing",
      term: "Fall 2027",
      tags: ["Web inquiry"],
      ownerId: 5,
      lifecycleStage: "qualified",
      pipelineCode: "admissions",
      stageCode: "inquiry",
    });
    const back = fromWebForm(saved(toWebForm(page)));
    expect(back.fields.map((f) => f.mapTo)).toEqual([
      ...MAPPINGS.filter((m) => m !== "none"),
      "none",
      "email_consent",
    ]);
    expect(back).toMatchObject({
      slug: "open-house",
      title: "Open House",
      headline: "Come see us",
      body: ["One", "Two"],
      highlights: ["A tour"],
      heroImageUrl: "https://example.edu/a.jpg",
      program: "Nursing",
      term: "Fall 2027",
      tags: ["Web inquiry"],
      ownerId: 5,
      lifecycleStage: "qualified",
      pipelineCode: "admissions",
      stageCode: "inquiry",
      createApplication: true,
      published: false,
      updatedAt: "2026-10-16T11:00:00Z",
      extra: {},
      dealExtra: {},
    });
    expect(back.texts).toBeUndefined();
  });

  it("keeps the copy and application defaults it doesn't edit", () => {
    const form = saved(toWebForm(ask(defaultFields(now))));
    form.metadata = { ...form.metadata, banner: { text: "Apply by May 1" } };
    form.routing = { ...form.routing, deal_metadata: { campus: "North", program: "Nursing" } };
    const page = fromWebForm(form);
    expect(page.extra).toEqual({ banner: { text: "Apply by May 1" } });
    expect(page.dealExtra).toEqual({ campus: "North" });
    expect(page.program).toBe("Nursing");
    const again = toWebForm(page);
    expect(again.metadata).toMatchObject({ banner: { text: "Apply by May 1" } });
    expect(again.routing?.deal_metadata).toEqual({ campus: "North", program: "Nursing" });
  });

  it("gives a page saved without the system question one, and reads odd questions as extra fields", () => {
    const form = saved(toWebForm(ask(defaultFields(now))));
    form.fields = [
      { ...form.fields[2] },
      {
        key: "nickname",
        label: "Nickname",
        type: "text",
        required: false,
        placeholder: "",
        help: "",
        options: [],
        maps_to: ["person.metadata.alias"],
      },
    ];
    form.metadata = { headline: 7 };
    form.routing = { ...form.routing, deal_metadata: undefined as never };
    const page = fromWebForm(form);
    expect(page.fields.map((f) => [f.key, f.mapTo])).toEqual([
      ["email", "email"],
      ["nickname", "none"],
      [CONSENT_KEY, "email_consent"],
    ]);
    expect(page.headline).toBe(form.name);
    expect(page.program).toBe("");
  });

  it("sends options only for dropdowns, every question's fields, trimmed", () => {
    const form = toWebForm(
      ask([{ key: "q", label: " Q ", type: "text", options: ["left over"], mapTo: "none" }]),
    );
    expect(form.fields?.[0]).toEqual({
      key: "q",
      label: "Q",
      type: "text",
      required: false,
      placeholder: "",
      help: "",
      options: [],
      maps_to: ["person.metadata.q"],
    });
  });

  it("titles applications from what the page knows", () => {
    const title = (input: Partial<LandingPage>, fields = defaultFields(now)) =>
      toWebForm(ask(fields, input)).routing?.deal_title;
    const plain: FormField[] = [
      { key: "name", label: "Name", type: "text", mapTo: "name" },
      { key: "email", label: "Email", type: "email", mapTo: "email" },
    ];
    expect(title({})).toBe("{name} — {program} · {term}");
    expect(title({}, plain)).toBe("{name} — Application");
    expect(title({ term: "Fall 2027" }, plain)).toBe("{name} — {term}");
    expect(toWebForm(ask(plain, { program: " Nursing " })).routing?.deal_metadata).toEqual({
      program: "Nursing",
    });
  });

  it("marks in the copy whether the form asks for a phone or SMS consent (pub-18)", () => {
    const meta = (fields: FormField[]) => toWebForm(ask(fields)).metadata?.texts;
    expect(meta(defaultFields(now))).toBe(true);
    expect(meta([{ key: "email", label: "Email", type: "email", mapTo: "email" }])).toBe(false);
    expect(meta([{ key: "text_me", label: "Texts", type: "checkbox", mapTo: "sms_consent" }])).toBe(
      true,
    );
  });
});

describe("the problems (page-42 to page-48)", () => {
  it("lets a standard page publish", () => {
    expect(messages(ask(defaultFields(now)), true)).toEqual([]);
  });

  it("needs a headline, a question, an Email and a Name or First name to publish (page-43)", () => {
    const page = ask([], { headline: " " });
    page.fields = withConsent([]);
    expect(messages(page)).toEqual([]);
    expect(messages(page, true)).toEqual([
      "Write a headline.",
      "Add at least one question.",
      "Map one question to Email so prospects can be reached.",
      "Map a question to Name or First name.",
    ]);
    const named = ask([
      { key: "name", label: "Name", type: "text", mapTo: "name" },
      { key: "email", label: "Email", type: "email", mapTo: "email" },
    ]);
    expect(messages(named, true)).toEqual([]);
  });

  it("names each question the platform would refuse", () => {
    const page = ask([
      { key: "email", label: "Email", type: "email", mapTo: "email" },
      { key: "first", label: "First", type: "text", mapTo: "first_name" },
      { key: "email", label: "Dup", type: "select", options: [] },
      { key: "2nd", label: "Second", type: "text" },
      { key: "", label: "", type: "text" },
      { key: "pick", label: "Pick", type: "select", options: ["A", "A"] },
      { key: "entry_term", label: "Start", type: "text", mapTo: "none" },
      { key: "term", label: "Term", type: "text", mapTo: "term" },
      { key: "work", label: "Work email", type: "text", mapTo: "email" },
      { key: "visits", label: "Visits", type: "number", mapTo: "school" },
    ]);
    expect(messages(page)).toEqual([
      "Field key “email” is used twice.",
      "“Dup” needs between 1 and 100 options.",
      "“Second” needs a key: a lowercase letter, then letters, digits or _.",
      "Every question needs a label.",
      "“A question” needs a key: a lowercase letter, then letters, digits or _.",
      "“Pick” lists an option twice.",
      "“Start” and “Term” save to the same place.",
      "“Work email” maps to Email, so it must be an Email question.",
      "“Email” and “Work email” save to the same place.",
      "“Visits” must be a text, email, phone, dropdown or paragraph question.",
    ]);
  });

  it("allows 50 questions, and 1 to 100 options each", () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i): FormField => ({
        key: `q${i}`,
        label: `Q${i}`,
        type: "text",
      }));
    expect(messages(ask(many(49)))).toEqual([]);
    expect(messages(ask(many(50)))).toEqual(["Use at most 50 questions."]);
    const options = Array.from({ length: 101 }, (_, i) => String(i));
    expect(messages(ask([{ key: "p", label: "P", type: "select", options }]))).toEqual([
      "“P” needs between 1 and 100 options.",
    ]);
  });

  it("checks the title, the tags, the source code and the hero image", () => {
    const tags = Array.from({ length: 21 }, (_, i) => `Tag ${i}`);
    expect(messages(ask(defaultFields(now), { title: " ", tags }))).toEqual([
      "Give the page a title.",
      "Use at most 20 tags.",
    ]);
    expect(
      messages(ask(defaultFields(now), { tags: ["Fall", "fall", "x".repeat(65), " "] })),
    ).toEqual(["Tag names are 1 to 64 characters.", "Each tag can be listed once."]);
    expect(messages(ask(defaultFields(now), { sourceCode: "a".repeat(65) }))).toEqual([
      "Source codes use letters, numbers, - and _ (at most 64).",
    ]);
    expect(messages(ask(defaultFields(now), { heroImageUrl: "http://example.edu/a.jpg" }))).toEqual(
      ["The hero image needs an https address."],
    );
    expect(isHttps("not a url")).toBe(false);
  });

  it("types a source code the platform takes (page-47) and splits typed lists", () => {
    expect(sourceCode("Fall Fair 2027!")).toBe("fall-fair-2027-");
    expect(sourceCode("open_house-1")).toBe("open_house-1");
    expect(splitList(" Web inquiry, ,Nursing ", ",")).toEqual(["Web inquiry", "Nursing"]);
    expect(splitList("One\n\n Two \n", "\n")).toEqual(["One", "Two"]);
  });

  it("keys questions the way the platform requires (page-39)", () => {
    expect(fieldKey("2027 Grad year?")).toBe("grad_year");
    expect(fieldKey("¿Qué?")).toBe("que");
    expect(fieldKey("123")).toBe("question");
    expect(fieldKey("x".repeat(80))).toHaveLength(64);
  });
});

describe("the public side's page (pub-05, pub-18)", () => {
  const form: PublicWebForm = {
    app: "recruit",
    slug: "open-house",
    name: "Open House",
    metadata: {
      headline: "Come see us",
      highlights: ["A", 3],
      ctaLabel: "Count me in",
      texts: false,
      event: { startsAt: "2026-11-07T15:00:00Z" },
    },
    fields: [
      {
        key: "email",
        label: "Email",
        type: "email",
        required: true,
        placeholder: "",
        help: "",
        options: [],
      },
      {
        key: "year",
        label: "Year",
        type: "select",
        required: false,
        placeholder: "",
        help: "",
        options: ["2027"],
      },
    ],
    success_title: "Thanks",
    success_message: "See you soon",
  };

  it("reads the copy and the questions, with no mapping and no routing", () => {
    const page = fromPublicWebForm(form);
    expect(page).toMatchObject({
      slug: "open-house",
      title: "Open House",
      headline: "Come see us",
      highlights: ["A"],
      ctaLabel: "Count me in",
      successTitle: "Thanks",
      successMessage: "See you soon",
      published: true,
      texts: false,
      // An event without its zone is read as it is (US18).
      event: { startsAt: "2026-11-07T15:00:00Z", timeZone: "" },
      extra: {},
      fields: [
        { key: "email", type: "email", required: true },
        { key: "year", options: ["2027"] },
      ],
    });
    expect(page.fields[0].mapTo).toBeUndefined();
    expect(page.fields[0].options).toBeUndefined();
  });
});
