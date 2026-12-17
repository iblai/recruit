import { describe, expect, it } from "vitest";
import { CRM_APP, SCOPE_MISSING, isOwnRecords, withApp } from "@/lib/crm/app";
import messages from "@/messages/en.json";

const own = { id: 1, app: CRM_APP };
const theirs = { id: 2, app: "" };
const page = (...results: object[]) => ({ count: results.length, results });

describe("withApp", () => {
  it("names recruit's scope on any address", () => {
    expect(withApp("/dm/api/crm/pipelines/")).toBe("/dm/api/crm/pipelines/?app=recruit");
    expect(withApp("/dm/api/crm/pipelines/?page_size=1")).toBe(
      "/dm/api/crm/pipelines/?page_size=1&app=recruit",
    );
  });
});

describe("isOwnRecords", () => {
  it("takes a list, a record or a search only when every row is recruit's", () => {
    expect(isOwnRecords("/persons/", page(own, own))).toBe(true);
    expect(isOwnRecords("/persons/?search=ada", page(own, theirs))).toBe(false);
    expect(isOwnRecords("/persons/", page())).toBe(true);
    expect(isOwnRecords("/deals/7/", own)).toBe(true);
    expect(isOwnRecords("/deals/7/", theirs)).toBe(false);
    expect(isOwnRecords("/search/", { persons: [own], deals: [own] })).toBe(true);
    expect(isOwnRecords("/search/", { persons: [own], organizations: [theirs] })).toBe(false);
  });

  it("asks the overview to echo the scope, since its totals have no rows", () => {
    expect(isOwnRecords("/overview/", { app: CRM_APP, persons: { count: 3 } })).toBe(true);
    expect(isOwnRecords("/overview/", { persons: { count: 3 } })).toBe(false);
  });

  it("leaves what carries no app to the record it hangs off", () => {
    for (const path of [
      "/pipelines/2/stages/",
      "/persons/p1/metadata/",
      "/web-forms/open-house/submissions/",
      "/members/",
    ])
      expect(isOwnRecords(path, page(theirs))).toBe(true);
    expect(isOwnRecords("/persons/merge/", { primary_id: "p1" })).toBe(true);
    expect(isOwnRecords("/persons/p1/", null)).toBe(true);
  });

  it("says why from the catalog", () => {
    expect(SCOPE_MISSING).toBe(messages.crm.scopeMissing);
  });
});
