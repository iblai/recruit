import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Constitution II and FR-006: the server holds the policy, the two tool endpoints and the public side.
const ROOT = join(__dirname, "..");
const SOURCE_DIRS = ["app", "components", "lib", "hooks", "providers", "store"];
const ROUTE_HANDLERS = [
  "app/api/mcp/[tenantKey]/route.ts",
  "app/api/mcp/[tenantKey]/recruit/route.ts",
];
const PUBLIC_PAGES = [
  "app/(public)/p/[tenantKey]/[slug]/page.tsx",
  "app/(embed)/chat/[tenantKey]/page.tsx",
];
const SIGNED_IN = "app/(app)/";

const CODE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const METADATA_ROUTE =
  /(^|\/)(manifest|robots|sitemap|icon|apple-icon|opengraph-image|twitter-image)\.(ts|tsx|js|jsx)$/;

const isClientModule = (source: string) =>
  /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*["']use client["']/.test(source);
const hasServerAction = (source: string) => /^\s*["']use server["']/m.test(source);
const importsServerOnly = (source: string) =>
  /(?:from\s+|import\s*\(?\s*|require\(\s*)["'](?:next\/headers|next\/server|next\/cache|server-only)["']/.test(
    source,
  );
const fetches = (source: string) => /(?<![.\w])fetch\s*\(/.test(source);

function files(dir: string): string[] {
  if (!existsSync(join(ROOT, dir))) return [];
  return readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .map((f) =>
      relative(ROOT, join(ROOT, dir, f))
        .split(sep)
        .join("/"),
    )
    .filter((f) => CODE.test(f) && !f.includes("node_modules"));
}

const sources = SOURCE_DIRS.flatMap(files).map((file) => ({
  file,
  source: readFileSync(join(ROOT, file), "utf8"),
}));

describe("the server's shape", () => {
  it("has no route handler beyond the two tool endpoints", () => {
    const handlers = sources
      .map((s) => s.file)
      .filter((f) => f.startsWith("app/") && (/\/route\.\w+$/.test(f) || METADATA_ROUTE.test(f)));
    expect(handlers.filter((f) => !ROUTE_HANDLERS.includes(f))).toEqual([]);
  });

  it("has no server action", () => {
    expect(sources.filter((s) => hasServerAction(s.source)).map((s) => s.file)).toEqual([]);
  });

  it("has one proxy, proxy.ts, and no middleware", () => {
    expect(["middleware.ts", "middleware.js"].filter((f) => existsSync(join(ROOT, f)))).toEqual([]);
    expect(existsSync(join(ROOT, "proxy.ts"))).toBe(true);
  });

  it("keeps pages to the signed-in app and the public side's two", () => {
    const pages = sources
      .map((s) => s.file)
      .filter((f) => /(^|\/)page\.\w+$/.test(f) && !f.startsWith(SIGNED_IN));
    expect(pages.filter((f) => !PUBLIC_PAGES.includes(f))).toEqual([]);
  });

  it("renders every signed-in page in the browser", () => {
    const serverPages = sources.filter(
      (s) =>
        s.file.startsWith(SIGNED_IN) && /\/page\.\w+$/.test(s.file) && !isClientModule(s.source),
    );
    expect(serverPages.map((s) => s.file)).toEqual([]);
  });

  it("reads no request and fetches nothing on the server for a signed-in page", () => {
    const offenders = sources.filter(
      (s) =>
        s.file.startsWith(SIGNED_IN) &&
        (importsServerOnly(s.source) || (!isClientModule(s.source) && fetches(s.source))),
    );
    expect(offenders.map((s) => s.file)).toEqual([]);
  });
});

describe("the guard's detectors", () => {
  it("finds a client directive only at the top", () => {
    expect(isClientModule('"use client";\nexport {}')).toBe(true);
    expect(isClientModule("// note\n/* more */\n'use client'\n")).toBe(true);
    expect(isClientModule('import x from "y";\n"use client";')).toBe(false);
  });

  it("finds a server action, file-wide or inline", () => {
    expect(hasServerAction('"use server";\nexport async function a() {}')).toBe(true);
    expect(hasServerAction('async function a() {\n  "use server";\n}')).toBe(true);
    expect(hasServerAction('const s = "use server is a phrase";')).toBe(false);
  });

  it("finds server-only imports", () => {
    expect(importsServerOnly('import { cookies } from "next/headers";')).toBe(true);
    expect(importsServerOnly('import "server-only";')).toBe(true);
    expect(importsServerOnly('const h = await import("next/headers");')).toBe(true);
    expect(importsServerOnly('import { useRouter } from "next/navigation";')).toBe(false);
  });

  it("finds a fetch but not a method named fetch", () => {
    expect(fetches("const r = await fetch(url);")).toBe(true);
    expect(fetches("api.fetch(url); refetch();")).toBe(false);
  });
});
