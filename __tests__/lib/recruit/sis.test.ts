import { describe, expect, it } from "vitest";
import {
  canInvite,
  canListApplications,
  inviteOutcome,
  planBulk,
  readSisRecord,
  SIS_KEY,
  sisBlock,
  sisRecordPatch,
  sisRedirect,
  sisStatus,
  sisStudentsUrl,
  type BulkRow,
  type BulkStudent,
  type SisRecord,
} from "@/lib/recruit/sis";

const record = (email: string, sent_at: string | null = null): SisRecord => ({
  email,
  sent_at,
  sent_by: sent_at ? 7 : null,
  sent_by_name: sent_at ? "Ana Ruiz" : null,
});

describe("readSisRecord (data-model, Invitation record)", () => {
  it("reads a record whose email is a non-empty string", () => {
    const sis = {
      email: " ana@example.com ",
      sent_at: "2026-12-10T10:00:00Z",
      sent_by: 7,
      sent_by_name: "Ana Ruiz",
    };
    expect(readSisRecord({ [SIS_KEY]: sis, other: 1 })).toEqual({
      email: "ana@example.com",
      sent_at: "2026-12-10T10:00:00Z",
      sent_by: 7,
      sent_by_name: "Ana Ruiz",
    });
  });

  it("reads the email alone when the rest is missing or of the wrong type", () => {
    expect(
      readSisRecord({ [SIS_KEY]: { email: "a@example.com", sent_by: "7", sent_by_name: 3 } }),
    ).toEqual({ email: "a@example.com", sent_at: null, sent_by: null, sent_by_name: null });
  });

  it("drops a date that doesn't parse, so it shows without one", () => {
    expect(readSisRecord({ [SIS_KEY]: { email: "a@example.com", sent_at: "soon" } })?.sent_at).toBe(
      null,
    );
  });

  it("reads anything else as no record", () => {
    for (const metadata of [
      undefined,
      {},
      { [SIS_KEY]: null },
      { [SIS_KEY]: "a@example.com" },
      { [SIS_KEY]: ["a@example.com"] },
      { [SIS_KEY]: { email: "  " } },
      { [SIS_KEY]: { email: 4 } },
    ])
      expect(readSisRecord(metadata as Record<string, unknown> | undefined)).toBeNull();
  });
});

describe("sisRecordPatch", () => {
  it("writes all four fields, the unknown ones null, so a merge keeps no stale field", () => {
    expect(sisRecordPatch("a@example.com")).toEqual({
      [SIS_KEY]: { email: "a@example.com", sent_at: null, sent_by: null, sent_by_name: null },
    });
    expect(
      sisRecordPatch("a@example.com", { at: "2026-12-10T10:00:00Z", by: 7, byName: "Ana Ruiz" }),
    ).toEqual({
      [SIS_KEY]: {
        email: "a@example.com",
        sent_at: "2026-12-10T10:00:00Z",
        sent_by: 7,
        sent_by_name: "Ana Ruiz",
      },
    });
  });
});

describe("sisStatus (data-model, SIS status)", () => {
  const person = { platform_user: null, primary_email: "Ana@Example.com " };

  it("is In the SIS once the prospect is linked, whatever the records say", () => {
    expect(sisStatus({ ...person, platform_user: 12 }, [record("ana@example.com")])).toEqual({
      kind: "in-sis",
    });
  });

  it("is Invited by the newest record for the current email, ignoring case and spaces", () => {
    const older = record("ana@example.com", "2026-11-01T10:00:00Z");
    const newer = record(" ANA@example.com", "2026-12-01T10:00:00Z");
    const undated = record("ana@example.com");
    expect(sisStatus(person, [older, undated, newer])).toEqual({ kind: "invited", record: newer });
    expect(sisStatus(person, [undated])).toEqual({ kind: "invited", record: undated });
  });

  it("is Not invited, keeping the newest record for another email as stale", () => {
    const old = record("old@example.com", "2026-11-01T10:00:00Z");
    const older = record("older@example.com");
    expect(sisStatus(person, [older, old])).toEqual({ kind: "not-invited", stale: old });
    expect(sisStatus({ platform_user: null, primary_email: undefined }, [old])).toEqual({
      kind: "not-invited",
      stale: old,
    });
  });

  it("is Not invited with nothing stale when there is no record", () => {
    expect(sisStatus(person, [])).toEqual({ kind: "not-invited" });
  });
});

describe("sisBlock (data-model, Block reason)", () => {
  const won = { status: "won" as const };
  const person = { primary_email: "a@example.com", metadata: {} };
  const notInvited = { kind: "not-invited" as const };

  it("gives the first reason that applies, in order", () => {
    const optedOutNoEmail = { primary_email: " ", metadata: { opted_out: true } };
    expect(sisBlock({ status: "open" }, optedOutNoEmail, { kind: "in-sis" })).toBe("not-enrolled");
    expect(sisBlock({ status: "lost" }, person, notInvited)).toBe("not-enrolled");
    expect(sisBlock(won, optedOutNoEmail, { kind: "in-sis" })).toBe("in-sis");
    expect(
      sisBlock(won, optedOutNoEmail, { kind: "invited", record: record("a@example.com") }),
    ).toBe("invited");
    expect(sisBlock(won, optedOutNoEmail, notInvited)).toBe("no-email");
    expect(sisBlock(won, { primary_email: undefined }, notInvited)).toBe("no-email");
    expect(sisBlock(won, { ...person, metadata: { opted_out: true } }, notInvited)).toBe(
      "do-not-contact",
    );
  });

  it("gives none for an enrolled student who may be invited", () => {
    expect(sisBlock(won, person, notInvited)).toBeNull();
    expect(sisBlock(won, { ...person, metadata: { opted_out: "yes" } }, notInvited)).toBeNull();
    expect(sisBlock(won, { primary_email: "a@example.com" }, notInvited)).toBeNull();
  });
});

describe("canInvite and canListApplications mirror the platform's flags (R6, R12)", () => {
  const map = (flags: Record<string, unknown>) => ({ "/platforms/acme/": flags });

  it("is true for an admin, before the map is in too", () => {
    expect(canInvite(undefined, "acme", true)).toBe(true);
    expect(canListApplications(undefined, "acme", true)).toBe(true);
  });

  it("is undefined until the map holds the platform: the store starts it empty", () => {
    for (const permissions of [undefined, {}, map({ can_crm_invite: true })]) {
      expect(canInvite(permissions, "other", false)).toBeUndefined();
      expect(canListApplications(permissions, "other", false)).toBeUndefined();
    }
  });

  it("reads each one's own flag on the platform", () => {
    const inviter = map({ can_crm_invite: true, can_view_crm_deals: false });
    expect(canInvite(inviter, "acme", false)).toBe(true);
    expect(canListApplications(inviter, "acme", false)).toBe(false);
    const user = map({ can_view_crm_deals: true });
    expect(canInvite(user, "acme", false)).toBe(false);
    expect(canListApplications(user, "acme", false)).toBe(true);
  });

  it("is false for a flag that isn't true", () => {
    expect(canInvite(map({ can_crm_invite: "true" }), "acme", false)).toBe(false);
    expect(canListApplications(map({}), "acme", false)).toBe(false);
  });
});

describe("inviteOutcome (data-model, Invite outcome)", () => {
  it("reads the platform's answer", () => {
    expect(inviteOutcome({ status: 409, data: { invitation_id: 3 } })).toBe("waiting");
    expect(inviteOutcome({ status: 422 })).toBe("in-sis");
    expect(inviteOutcome({ status: 403 })).toBe("forbidden");
  });

  it("is failed for any other refusal, or none at all", () => {
    for (const err of [{ status: 400 }, { status: 500 }, { status: "FETCH_ERROR" }, {}, undefined])
      expect(inviteOutcome(err)).toBe("failed");
  });
});

describe("the SIS's addresses (data-model, SIS address)", () => {
  it("sends the student to the SIS's page for the platform", () => {
    expect(sisRedirect("https://sis.iblai.me", "acme")).toBe("https://sis.iblai.me/platform/acme");
    expect(sisRedirect("https://sis.iblai.me//", "acme")).toBe(
      "https://sis.iblai.me/platform/acme",
    );
  });

  it("sends none without an address, over 255 characters, or with ? & # in it", () => {
    // 24 characters, then the padding, then "/platform/acme"'s 14.
    const sis = (padding: number) => `https://sis.example.com/${"a".repeat(padding)}`;
    expect(sisRedirect("", "acme")).toBeUndefined();
    expect(sisRedirect(sis(217), "acme")).toHaveLength(255);
    expect(sisRedirect(sis(218), "acme")).toBeUndefined();
    for (const url of ["https://sis.example.com/?x", "https://a.example.com/a&b", "https://sis#x"])
      expect(sisRedirect(url, "acme")).toBeUndefined();
  });

  it("opens the SIS's Students page, or nothing without an address", () => {
    expect(sisStudentsUrl("https://sis.iblai.me/", "acme")).toBe(
      "https://sis.iblai.me/platform/acme/students",
    );
    expect(sisStudentsUrl("", "acme")).toBeUndefined();
  });
});

describe("planBulk (data-model, Bulk plan)", () => {
  const row = (id: number, person: string, status: BulkRow["status"] = "won"): BulkRow => ({
    id,
    person,
    person_name: `Row name ${person}`,
    status,
  });
  const student = (
    id: string,
    {
      email = `${id}@example.com`,
      ...rest
    }: Partial<BulkStudent["person"]> & { email?: string | null } = {},
    records: SisRecord[] = [],
  ): [string, BulkStudent] => [
    id,
    {
      person: {
        id,
        name: `Student ${id}`,
        primary_email: email ?? undefined,
        metadata: {},
        platform_user: null,
        ...rest,
      },
      records,
    },
  ];
  const none = { "not-enrolled": 0, "in-sis": 0, invited: 0, "no-email": 0, "do-not-contact": 0 };

  it("plans each student once, on the selected enrolled applications alone (sis-21)", () => {
    const rows = [row(1, "a"), row(2, "a"), row(3, "a", "open"), row(4, "b", "lost"), row(5, "b")];
    const plan = planBulk(
      rows,
      new Map([student("a", { email: " A@example.com " }), student("b")]),
    );
    expect(plan.invite).toEqual([
      { person: "a", name: "Student a", email: "A@example.com", deals: [1, 2] },
      { person: "b", name: "Student b", email: "b@example.com", deals: [5] },
    ]);
    expect(plan.skipped).toEqual([]);
    expect(plan.counts).toEqual({ invite: 2, skipped: none });
  });

  it("skips a student whose selected applications are all open or withdrawn as not enrolled, unread", () => {
    const plan = planBulk([row(1, "a", "open"), row(2, "a", "lost")], new Map());
    expect(plan.skipped).toEqual([{ person: "a", name: "Row name a", reason: "not-enrolled" }]);
    expect(plan.counts).toEqual({ invite: 0, skipped: { ...none, "not-enrolled": 1 } });
  });

  it("skips every other student by the first reason that applies, in the selection's order", () => {
    const invited = { email: "c@example.com", sent_at: null, sent_by: null, sent_by_name: null };
    const plan = planBulk(
      [row(1, "a"), row(2, "b"), row(3, "c"), row(4, "d"), row(5, "e")],
      new Map([
        student("a", { platform_user: 9 }),
        student("b", { email: " ", metadata: { opted_out: true } }),
        student("c", {}, [invited]),
        student("d", { metadata: { opted_out: true } }),
        // A record for an earlier address holds nothing back.
        student("e", {}, [{ ...invited, email: "old@example.com" }]),
      ]),
    );
    expect(plan.skipped.map((s) => [s.person, s.reason])).toEqual([
      ["a", "in-sis"],
      ["b", "no-email"],
      ["c", "invited"],
      ["d", "do-not-contact"],
    ]);
    expect(plan.invite.map((s) => s.person)).toEqual(["e"]);
    expect(plan.counts.skipped).toEqual({
      ...none,
      "in-sis": 1,
      "no-email": 1,
      invited: 1,
      "do-not-contact": 1,
    });
  });

  it("names a student by their read, else by their row, else by their id", () => {
    const [id, read] = student("a", { name: "" });
    expect(planBulk([row(1, "a")], new Map([[id, read]])).invite[0].name).toBe("Row name a");
    const nameless = { ...row(2, "b", "open"), person_name: undefined };
    expect(planBulk([nameless], new Map()).skipped[0].name).toBe("b");
  });

  it("counts the spec's twelve applications as 8 to invite and 3 skipped (US2's Independent Test)", () => {
    const rows = [
      ...Array.from({ length: 7 }, (_, i) => row(i + 1, `s${i}`)),
      row(8, "twice"),
      row(9, "twice"),
      row(10, "no-email"),
      row(11, "dnc"),
      row(12, "invited"),
    ];
    const plan = planBulk(
      rows,
      new Map([
        ...Array.from({ length: 7 }, (_, i) => student(`s${i}`)),
        student("twice"),
        student("no-email", { email: null }),
        student("dnc", { metadata: { opted_out: true } }),
        student("invited", {}, [
          {
            email: "invited@example.com",
            sent_at: "2026-12-01T10:00:00Z",
            sent_by: 7,
            sent_by_name: "Ana",
          },
        ]),
      ]),
    );
    expect(plan.counts).toEqual({
      invite: 8,
      skipped: { ...none, "no-email": 1, "do-not-contact": 1, invited: 1 },
    });
    expect(plan.invite.find((s) => s.person === "twice")?.deals).toEqual([8, 9]);
  });

  it("refuses to plan an enrolled student it was given no read for", () => {
    expect(() => planBulk([row(1, "a")], new Map())).toThrow("student a was not read");
  });
});
