import { describe, expect, it } from "vitest";
import {
  batchPlan,
  closedShortlist,
  tally,
  uniqueIdTaken,
} from "@/components/recruit/needs-you/review";
import type { Activity, Person } from "@/lib/crm/types";
import type { Shortlist } from "@/lib/recruit/found";

const draft = (id: number, follow_up: Record<string, unknown>, extra: Partial<Activity> = {}) =>
  ({
    id,
    title: `Subject ${id}`,
    comment: `Body ${id}`,
    metadata: { follow_up },
    ...extra,
  }) as Activity;
const person = (name: string, extra: Partial<Person> = {}) =>
  ({
    id: name,
    name,
    primary_email: `${name.toLowerCase()}@x.edu`,
    metadata: { email_consent: true },
    ...extra,
  }) as Person;

describe("what Approve and send all sends (out-31)", () => {
  it("sends the emails a person may get, and says why each other one stays", () => {
    const plan = batchPlan(
      [
        { activity: draft(1, { channel: "email" }), person: person("Ada") },
        { activity: draft(2, { channel: "text" }), person: person("Ben") },
        { activity: draft(3, { channel: "email", approved: { at: "x" } }), person: person("Cy") },
        { activity: draft(4, { channel: "email", unknown: { at: "x" } }), person: person("Di") },
        {
          activity: draft(5, { channel: "email" }),
          person: person("Ed", { metadata: { opted_out: true, email_consent: true } }),
        },
        { activity: draft(6, { channel: "email" }), person: person("Fay", { primary_email: "" }) },
        { activity: draft(7, { channel: "email" }), person: person("Gus", { metadata: {} }) },
      ],
      "Northfield",
    );
    expect(plan.go).toEqual([
      { id: 1, name: "Ada", to: "ada@x.edu", subject: "Subject 1", body: "Body 1" },
    ]);
    expect(plan.left.map((l) => [l.name, l.reason])).toEqual([
      ["Ben", "notEmail"],
      ["Cy", "approved"],
      ["Di", "approved"],
      ["Ed", "opted_out"],
      ["Fay", "no_email"],
      ["Gus", "no_email_consent"],
    ]);
  });

  it("signs an email to a contact found at a published address, who needs no consent", () => {
    const found = person("Hal", {
      metadata: { found: { source: "the fair list", basis: "asked", at: "x" } },
    });
    const { go, left } = batchPlan(
      [{ activity: draft(8, { channel: "email" }, { comment: undefined }), person: found }],
      "Northfield",
      "1 Main St",
    );
    expect(left).toEqual([]);
    expect(go[0].body).toMatch(/the fair list/);
    expect(go[0].body).toMatch(/1 Main St/);
  });
});

describe("a batch's outcome (out-32)", () => {
  it("counts sent, not sent and not known", () => {
    const counts = tally([
      { id: 1, name: "a", sent: true, detail: "" },
      { id: 2, name: "b", sent: false, detail: "No mail tool." },
      { id: 3, name: "c", sent: null, detail: "" },
      { id: 4, name: "d", sent: true, detail: "" },
    ]);
    expect(counts).toEqual({
      sent: 2,
      failed: [{ id: 2, name: "b", sent: false, detail: "No mail tool." }],
      unknown: 1,
    });
  });
});

describe("a reviewed shortlist", () => {
  const list = {
    criteria: "Nursing in Queens",
    source: "r/nursing",
    basis: "They asked",
    at: "2027-03-01T00:00:00.000Z",
    proposed: 3,
    people: [{ handle: "ada" }],
  } as unknown as Shortlist;

  it("keeps the request and the counts, nobody's details", () => {
    const now = new Date("2027-03-02T00:00:00Z");
    expect(closedShortlist(list, 1, "me", now)).toEqual({
      shortlist: {
        criteria: "Nursing in Queens",
        source: "r/nursing",
        basis: "They asked",
        at: "2027-03-01T00:00:00.000Z",
        proposed: 3,
        people: [],
        kept: 1,
        reviewed: { at: now.toISOString(), by: "me" },
      },
    });
    expect(closedShortlist(list, 0, "me", now, ["reddit:ada"]).passed).toEqual(["reddit:ada"]);
  });

  it("knows the platform's refusal of a second person with the same id", () => {
    expect(uniqueIdTaken({ status: 400, data: { unique_id: ["taken"] } })).toBe(true);
    expect(uniqueIdTaken({ status: 400, data: { name: ["x"] } })).toBe(false);
    expect(uniqueIdTaken(null)).toBe(false);
  });
});
