import { describe, expect, it } from "vitest";
import { canCountNeedsYou, needsYouPage, needsYouQueries } from "@/lib/recruit/needs-you-query";

const open = (kind: string) => ({ is_done: false, metadata__has_key: kind, page_size: 1 });

describe("needsYouQueries", () => {
  it("counts everyone's shortlists, handoffs and drafts for an admin in Admin mode", () => {
    expect(needsYouQueries({ adminMode: true, userId: 7 })).toEqual([
      open("shortlist"),
      open("handoff"),
      open("follow_up"),
    ]);
  });

  it("counts every shortlist and a counselor's own handoffs and drafts", () => {
    expect(needsYouQueries({ adminMode: false, userId: 7 })).toEqual([
      open("shortlist"),
      { ...open("handoff"), owner: 7 },
      { ...open("follow_up"), owner: 7 },
    ]);
  });

  it("asks nothing it cannot narrow to the counselor", () => {
    expect(needsYouQueries({ adminMode: false, userId: null })).toEqual([
      open("shortlist"),
      null,
      null,
    ]);
  });
});

describe("needsYouPage (FR-170, need-08)", () => {
  it("asks one page of a kind, newest first, the platform paging it", () => {
    expect(needsYouPage("handoff", { adminMode: true, userId: 7 }, 3)).toEqual({
      is_done: false,
      metadata__has_key: "handoff",
      ordering: "-created_at",
      page: 3,
      page_size: 20,
    });
    expect(needsYouPage("follow_up", { adminMode: false, userId: 7 })).toMatchObject({
      owner: 7,
      page: 1,
    });
    expect(needsYouPage("shortlist", { adminMode: false, userId: null })).not.toHaveProperty(
      "owner",
    );
    expect(needsYouPage("handoff", { adminMode: false, userId: null })).toBeNull();
  });
});

describe("canCountNeedsYou", () => {
  const map = (flags: Record<string, unknown>) => ({ "/platforms/acme/": flags });

  it("lets an admin count, whatever the map holds", () => {
    expect(canCountNeedsYou(undefined, "acme", true)).toBe(true);
  });

  it("lets a member count only with the activities list flag", () => {
    expect(canCountNeedsYou(map({ can_view_crm_activities: true }), "acme", false)).toBe(true);
    expect(canCountNeedsYou(map({ can_crm_invite: true }), "acme", false)).toBe(false);
    expect(canCountNeedsYou(map({ can_view_crm_activities: true }), "other", false)).toBe(false);
  });

  it("waits for the map", () => {
    expect(canCountNeedsYou(undefined, "acme", false)).toBe(false);
  });
});
