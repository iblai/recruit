import { describe, expect, it, vi } from "vitest";
import type { Pipeline } from "@/lib/crm/types";
import {
  ADMISSIONS_FUNNEL,
  ADMISSIONS_SOURCES,
  ADMISSIONS_STAGES,
  SetupError,
  applicationFields,
  applicationTitle,
  setUpAdmissions,
  type AdmissionsCalls,
} from "@/lib/recruit/admissions";
import { entryTerms } from "@/lib/recruit/fields";

describe("the admissions template (FR-055)", () => {
  it("is the default funnel “Admissions”, stale after 14 days", () => {
    expect(ADMISSIONS_FUNNEL).toEqual({ name: "Admissions", code: "admissions", rotten_days: 14 });
  });

  it("has seven stages in order, with their probabilities and outcomes", () => {
    expect(ADMISSIONS_STAGES.map((s) => [s.name, s.probability])).toEqual([
      ["Inquiry", 10],
      ["Engaged", 25],
      ["Applied", 45],
      ["Admitted", 65],
      ["Deposited", 90],
      ["Enrolled", 100],
      ["Withdrawn", 0],
    ]);
    expect(ADMISSIONS_STAGES.filter((s) => s.is_won).map((s) => s.code)).toEqual(["enrolled"]);
    expect(ADMISSIONS_STAGES.filter((s) => s.is_lost).map((s) => s.code)).toEqual(["withdrawn"]);
  });

  it("has the six sources, by code", () => {
    expect(ADMISSIONS_SOURCES.map((s) => `${s.code} ${s.name}`)).toEqual([
      "college_fair College fair",
      "school_visit School visit",
      "campus_tour Campus tour",
      "common_app Common App",
      "referral Referral",
      "web Website",
    ]);
  });
});

describe("an application's fields and title (FR-050)", () => {
  it("are Program, Entry term, Entry type, Financial aid requested and Scholarship offered", () => {
    const now = new Date("2026-12-02T12:00:00Z");
    const fields = applicationFields(now);
    expect(fields.map((f) => f.key)).toEqual([
      "program",
      "term",
      "entry_type",
      "financial_aid",
      "scholarship",
    ]);
    expect(fields[1].options).toEqual(entryTerms(now));
    expect(fields[2]).toMatchObject({ type: "select", worded: true });
    expect(fields[3].type).toBe("boolean");
    expect(applicationFields().length).toBe(5);
  });

  it("writes “<Prospect> — <Program> · <Term>”, else “<Prospect> — Application” (app-22)", () => {
    expect(applicationTitle("Ada Lovelace", "B.S. Computer Science", "Fall 2027")).toBe(
      "Ada Lovelace — B.S. Computer Science · Fall 2027",
    );
    expect(applicationTitle("Ada Lovelace", "  ", "Fall 2027")).toBe("Ada Lovelace — Fall 2027");
    expect(applicationTitle("Ada Lovelace")).toBe("Ada Lovelace — Application");
  });
});

/** A platform answering the setup's calls; `refuse` names a write it turns down once. */
function platform(made: Partial<Pipeline> | undefined, have: string[] = []) {
  const writes: string[] = [];
  let refuse: string | undefined;
  const write = async (what: string) => {
    if (what === refuse) {
      refuse = undefined;
      throw { status: 400, detail: `E2E: ${what} refused` };
    }
    writes.push(what);
  };
  const calls: AdmissionsCalls = {
    findFunnel: vi.fn<AdmissionsCalls["findFunnel"]>(async () => made as Pipeline | undefined),
    createFunnel: vi.fn<AdmissionsCalls["createFunnel"]>(async (body) => {
      await write(`funnel ${body.code} default=${body.is_default}`);
      made = { id: 9, stages: [], ...body } as Partial<Pipeline>;
      return made as Pipeline;
    }),
    createStage: vi.fn<AdmissionsCalls["createStage"]>(async (funnel, body) => {
      await write(`stage ${body.code} #${body.sort_order} in ${funnel}`);
      made!.stages = [...(made!.stages ?? []), { code: body.code } as Pipeline["stages"][number]];
    }),
    hasSource: vi.fn<AdmissionsCalls["hasSource"]>(async (code) => have.includes(code)),
    createSource: vi.fn<AdmissionsCalls["createSource"]>(async (body) => {
      await write(`source ${body.code}`);
      have.push(body.code!);
    }),
  };
  return { calls, writes, refuseNext: (what: string) => (refuse = what) };
}

describe("setting up admissions", () => {
  it("makes the default funnel, its seven stages in order and the sources the platform lacks", async () => {
    const p = platform(undefined, ["referral"]);
    await setUpAdmissions(p.calls);
    expect(p.writes).toEqual([
      "funnel admissions default=true",
      "stage inquiry #0 in 9",
      "stage engaged #1 in 9",
      "stage applied #2 in 9",
      "stage admitted #3 in 9",
      "stage deposited #4 in 9",
      "stage enrolled #5 in 9",
      "stage withdrawn #6 in 9",
      "source college_fair",
      "source school_visit",
      "source campus_tour",
      "source common_app",
      "source web",
    ]);
    expect(p.calls.createStage).toHaveBeenCalledWith(9, {
      code: "enrolled",
      name: "Enrolled",
      probability: 100,
      is_won: true,
      sort_order: 5,
    });
  });

  it("names the step the platform refused, with its reason, and stops there", async () => {
    const p = platform(undefined);
    p.refuseNext("stage applied #2 in 9");
    const failed = await setUpAdmissions(p.calls).catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(SetupError);
    expect(failed).toMatchObject({
      step: { kind: "stage", name: "Applied" },
      reason: { detail: "E2E: stage applied #2 in 9 refused" },
    });
    expect(p.writes.at(-1)).toBe("stage engaged #1 in 9");
    expect(p.calls.hasSource).not.toHaveBeenCalled();
  });

  it("keeps what a failed press made, and a second press makes only the rest (app-46)", async () => {
    const p = platform(undefined);
    p.refuseNext("source campus_tour");
    await expect(setUpAdmissions(p.calls)).rejects.toMatchObject({
      step: { kind: "source", name: "Campus tour" },
    });
    p.writes.length = 0;
    await setUpAdmissions(p.calls);
    expect(p.writes).toEqual([
      "source campus_tour",
      "source common_app",
      "source referral",
      "source web",
    ]);
    expect(p.calls.createFunnel).toHaveBeenCalledTimes(1);
  });

  it("finishes a funnel an earlier press left short of stages", async () => {
    const p = platform({
      id: 4,
      code: "admissions",
      stages: ["inquiry", "engaged"].map((code) => ({ code })) as Pipeline["stages"],
    });
    await setUpAdmissions(p.calls);
    expect(p.writes.filter((w) => w.startsWith("stage"))).toEqual([
      "stage applied #2 in 4",
      "stage admitted #3 in 4",
      "stage deposited #4 in 4",
      "stage enrolled #5 in 4",
      "stage withdrawn #6 in 4",
    ]);
    expect(p.calls.createFunnel).not.toHaveBeenCalled();
  });

  it("names the funnel when even the lookup fails, and the source when its check does", async () => {
    const p = platform(undefined);
    p.calls.findFunnel = async () => Promise.reject(new Error("down"));
    await expect(setUpAdmissions(p.calls)).rejects.toMatchObject({
      step: { kind: "funnel", name: "Admissions" },
    });
    const q = platform({ id: 4, stages: ADMISSIONS_STAGES as Pipeline["stages"] });
    q.calls.hasSource = async () => Promise.reject(new Error("down"));
    await expect(setUpAdmissions(q.calls)).rejects.toMatchObject({
      step: { kind: "source", name: "College fair" },
      message: "source College fair",
    });
  });
});
