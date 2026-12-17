import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { check, readSpec } from "@/e2e/scripts/check-journey-coverage.mjs";

const FIRST = "specs/001-bootstrap-recruit/spec.md";
const SECOND = "specs/002-second/spec.md";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** A spec whose scenarios cite `ids`, with a route inventory when `routes` is given. */
function spec(ids: string[], routes?: string[]) {
  const scenarios = ids.map((id, i) => `${i + 1}. **Given** a case, **Then** it holds. _(${id})_`);
  const inventory = routes
    ? ["", "### Route inventory", "", "| Route | Page |", "| --- | --- |"].concat(
        routes.map((r) => `| \`${r}\` | a page |`),
      )
    : [];
  return ["## User Scenarios", "", ...scenarios, ...inventory, ""].join("\n");
}

/** A registry and its journey files: one journey per prefix, one test per id. */
function journeys(byPrefix: Record<string, string[]>) {
  const files: Record<string, string> = {};
  const registry: Record<string, unknown> = {};
  for (const [prefix, ids] of Object.entries(byPrefix)) {
    const file = `e2e/journeys/${prefix}.journey.spec.ts`;
    files[file] = ids.map((id) => `test("${id}: it holds", async () => {});`).join("\n");
    registry[prefix] = {
      file,
      routes: ["/"],
      checkpoints: Object.fromEntries(ids.map((id) => [id, "it holds"])),
    };
  }
  files["e2e/coverage.json"] = JSON.stringify({ version: 2, journeys: registry });
  return files;
}

/** A checkout in a temporary folder, holding `files`. */
function tree(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "journey-coverage-"));
  roots.push(root);
  const all = { "app/page.tsx": "export default function Page() {\n  return null;\n}\n", ...files };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

describe("readSpec", () => {
  it("reads each scenario's tag, a changed one included, and the route inventory", () => {
    const text = [
      "1. **Given** a case, **Then** it holds. _(one-01)_",
      "2. **When** it changes, **Then** it still holds. _(one-02, changed)_",
      "3. **Given** no tag, **Then** it is named.",
      "",
      "### Route inventory",
      "",
      "| Route | Page |",
      "| --- | --- |",
      "| `/platform/[tenantKey]/prospects`, `…/prospects/[id]` | Prospects |",
    ].join("\n");
    expect(readSpec(text)).toEqual({
      ids: ["one-01", "one-02"],
      untagged: [3],
      routes: ["/platform/[tenantKey]/prospects", "/platform/[tenantKey]/prospects/[id]"],
    });
  });
});

describe("the registry check reads every spec (FR-X02)", () => {
  it("passes when each spec's registered ids head their tests", () => {
    const root = tree({
      [FIRST]: spec(["one-01", "one-02"], ["/"]),
      [SECOND]: spec(["two-01"]),
      ...journeys({ one: ["one-01", "one-02"], two: ["two-01"] }),
    });
    const r = check(root);
    expect(r.errors).toEqual([]);
    expect(r.specs).toEqual([
      { file: FIRST, checkpoints: 2, registered: 2 },
      { file: SECOND, checkpoints: 1, registered: 1 },
    ]);
    expect(r.specCheckpoints).toBe(3);
  });

  it("names both specs when they cite one id", () => {
    const root = tree({
      [FIRST]: spec(["one-01"], ["/"]),
      [SECOND]: spec(["one-01"]),
      ...journeys({ one: ["one-01"] }),
    });
    expect(check(root).errors).toEqual([`one-01 is a checkpoint of ${FIRST} and ${SECOND}`]);
  });

  it("names the spec of an untagged scenario, and of an id cited twice", () => {
    const root = tree({
      [FIRST]: spec(["one-01"], ["/"]),
      [SECOND]: `${spec(["two-01", "two-01"])}3. **Given** no tag, **Then** it is named.\n`,
      ...journeys({ one: ["one-01"], two: ["two-01"] }),
    });
    expect(check(root).errors).toEqual([
      `${SECOND}:5: the scenario cites no checkpoint id`,
      `${SECOND} cites two-01 twice`,
    ]);
  });

  it("fails a registered id no spec cites", () => {
    const root = tree({
      [FIRST]: spec(["one-01"], ["/"]),
      ...journeys({ one: ["one-01", "one-02"] }),
    });
    expect(check(root).errors).toEqual(["journey one: one-02 is not a checkpoint of any spec"]);
  });

  it("fails loudly on a spec with no scenarios, or a first spec with no route inventory", () => {
    const blank = tree({
      [FIRST]: spec(["one-01"], ["/"]),
      [SECOND]: "## User Scenarios\n\nNothing yet.\n",
      ...journeys({ one: ["one-01"] }),
    });
    expect(() => check(blank)).toThrow(`${SECOND}: no scenarios found`);
    const noRoutes = tree({ [FIRST]: spec(["one-01"]), ...journeys({ one: ["one-01"] }) });
    expect(() => check(noRoutes)).toThrow(`${FIRST}: no checkpoint ids or no route inventory`);
  });
});

describe("--complete holds each feature started, and names one not started", () => {
  it("passes with a spec none of whose ids is registered, and reports it", () => {
    const root = tree({
      [FIRST]: spec(["one-01"], ["/"]),
      [SECOND]: spec(["two-01", "two-02"]),
      ...journeys({ one: ["one-01"] }),
    });
    const r = check(root, { complete: true });
    expect(r.errors).toEqual([]);
    expect(r.specs[1]).toEqual({ file: SECOND, checkpoints: 2, registered: 0 });
  });

  it("fails a spec registered in part, naming each id left and its spec", () => {
    const root = tree({
      [FIRST]: spec(["one-01"], ["/"]),
      [SECOND]: spec(["two-01", "two-02", "two-03"]),
      ...journeys({ one: ["one-01"], two: ["two-01"] }),
    });
    expect(check(root).errors).toEqual([]);
    expect(check(root, { complete: true }).errors).toEqual([
      `two-02 is not registered (${SECOND})`,
      `two-03 is not registered (${SECOND})`,
    ]);
  });
});
