import { describe, expect, it } from "vitest";
import {
  BOARD_LIMIT,
  NO_FILTERS,
  boardCount,
  boardParams,
  currencies,
  openStages,
  programLine,
  stagePageParams,
  stageTransition,
  tableParams,
} from "@/lib/crm/deals";
import type { DealBoard } from "@/lib/crm/types";

const filters = { search: "  nursing  ", owner: 7, source: 3, tag: 5 };

describe("the board and table queries (FR-051)", () => {
  it("asks for one funnel's board with the platform's filters and search, 50 cards a stage", () => {
    expect(boardParams(2, filters)).toEqual({
      pipeline: 2,
      limit: BOARD_LIMIT,
      search: "nursing",
      owner: 7,
      source: 3,
      tags: "5",
    });
    expect(BOARD_LIMIT).toBe(50);
    // No filter sends nothing for it.
    expect(boardParams(2, NO_FILTERS)).toEqual({
      pipeline: 2,
      limit: 50,
      search: undefined,
      owner: undefined,
      source: undefined,
      tags: undefined,
    });
  });

  it("pages a stage past the board's cards in the board's page size (app-42)", () => {
    expect(stagePageParams(2, 21, filters, 2)).toMatchObject({
      pipeline: 2,
      stage: 21,
      page: 2,
      page_size: BOARD_LIMIT,
      search: "nursing",
      tags: "5",
    });
  });

  it("pages the table 50 at a time, Open by default and every status for “”", () => {
    expect(tableParams(2, "open", NO_FILTERS, 3)).toMatchObject({
      pipeline: 2,
      status: "open",
      page: 3,
      page_size: 50,
    });
    expect(tableParams(undefined, "", filters, 1)).toMatchObject({
      pipeline: undefined,
      status: undefined,
      owner: 7,
      source: 3,
    });
  });

  it("counts a board as the platform does, never by the cards it shows (app-11)", () => {
    const board = {
      stages: [
        { count: 120, deals: [{}, {}] },
        { count: 3, deals: [] },
      ],
    } as unknown as DealBoard;
    expect(boardCount(board)).toBe(123);
  });
});

describe("the move rules (FR-052)", () => {
  const open = { id: 21, is_won: false, is_lost: false };
  const next = { id: 22, is_won: false, is_lost: false };
  const enrolled = { id: 26, is_won: true, is_lost: false };
  const withdrawn = { id: 27, is_won: false, is_lost: true };

  it("moves an open application between open stages at once", () => {
    expect(stageTransition({ stage: 21, status: "open" }, next)).toBe("move");
    expect(stageTransition({ stage: 21, status: "open" }, open)).toBe("none");
  });

  it("asks a reason before Withdrawn and confirms Enrolled, from any status", () => {
    expect(stageTransition({ stage: 21, status: "open" }, withdrawn)).toBe("lost");
    expect(stageTransition({ stage: 21, status: "open" }, enrolled)).toBe("won");
    expect(stageTransition({ stage: 27, status: "lost" }, enrolled)).toBe("won");
    expect(stageTransition({ stage: 26, status: "won" }, withdrawn)).toBe("lost");
  });

  it("confirms a reopen out of a closed stage", () => {
    expect(stageTransition({ stage: 26, status: "won" }, open)).toBe("reopen");
    expect(stageTransition({ stage: 27, status: "lost" }, next)).toBe("reopen");
    expect(stageTransition({ stage: 26, status: "won" }, enrolled)).toBe("none");
  });

  it("starts or reopens an application only in an open stage, in the funnel's order", () => {
    const stages = [
      { id: 27, sort_order: 6, is_lost: true },
      { id: 22, sort_order: 1 },
      { id: 26, sort_order: 5, is_won: true },
      { id: 21, sort_order: 0 },
    ];
    expect(openStages(stages).map((s) => s.id)).toEqual([21, 22]);
    expect(openStages()).toEqual([]);
  });
});

describe("what a card and the record show", () => {
  it("reads “Program · Term” from the application's fields", () => {
    expect(programLine({ program: "B.S. Nursing", term: "Fall 2027" })).toBe(
      "B.S. Nursing · Fall 2027",
    );
    expect(programLine({ term: "Fall 2027" })).toBe("Fall 2027");
    expect(programLine(undefined)).toBe("");
  });

  it("offers the configured currency first, each once, and keeps a record's own", () => {
    const offered = currencies();
    expect(offered[0]).toBe("USD");
    expect(new Set(offered).size).toBe(offered.length);
    expect(offered).toHaveLength(12);
    expect(currencies("NZD").at(-1)).toBe("NZD");
    expect(currencies("EUR")).toHaveLength(12);
  });
});
