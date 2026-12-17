#!/usr/bin/env node
/**
 * pnpm copy:check — the one English catalog, and no copy outside it (constitution V, FR-241).
 * Ported from the rebuilt CRM's, with recruit's banned words and no baseline: recruit starts clean.
 *
 * Fails on:
 *   - a literal key used with a translator but missing from messages/en.json
 *   - an empty value, "tenant", "organization(s)", an ASCII apostrophe or "..."
 *   - copy hard-coded under app/ and components/: letters in JSX text, in an aria-label, title,
 *     placeholder or alt string, or in a toast(…) message
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const COPY_DIRS = ["app", "components"];
const KEY_DIRS = ["app", "components", "hooks", "providers", "lib", "i18n"];
const COPY_ATTRIBUTES = new Set(["aria-label", "title", "placeholder", "alt"]);
const TRANSLATORS = new Set(["useTranslations", "getTranslations"]);
const LETTER = /\p{L}/u;
// The platform is "platform" (FR-241); the spec's school type "community organization" is the word's one use.
const FORBIDDEN = [/\btenant/i, /(?<!community )\borgani[sz]ations?\b/i];

const walkFiles = (root, dir) =>
  existsSync(join(root, dir))
    ? readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? walkFiles(root, join(dir, e.name))
          : /\.tsx?$/.test(e.name) && !/\.(test|spec)\.|\.d\.ts$/.test(e.name)
            ? [join(dir, e.name).split("\\").join("/")]
            : [],
      )
    : [];

function flatten(obj, prefix = "", out = new Map()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    out.set(key, v);
    if (v && typeof v === "object") flatten(v, key, out);
  }
  return out;
}

/** Next's own SWC parser: the copy is read from the syntax tree, not guessed by pattern. */
async function parser() {
  const { loadBindings, parse } = createRequire(import.meta.url)("next/dist/build/swc/index.js");
  await loadBindings();
  return (file, src) => parse(src, { filename: file, isModule: true });
}

function visit(node, fn) {
  if (Array.isArray(node)) for (const n of node) visit(n, fn);
  else if (node && typeof node === "object") {
    if (node.type) fn(node);
    for (const v of Object.values(node)) if (v && typeof v === "object") visit(v, fn);
  }
}

const literalText = (n) =>
  n?.type === "StringLiteral"
    ? n.value
    : n?.type === "TemplateLiteral"
      ? n.quasis.map((q) => q.cooked ?? q.raw).join("…")
      : n?.type === "JSXExpressionContainer"
        ? literalText(n.expression)
        : undefined;

const calleeName = (c) =>
  c?.type === "Identifier"
    ? { name: c.value }
    : c?.type === "MemberExpression" && c.object.type === "Identifier"
      ? { name: c.object.value, member: c.property.value }
      : undefined;

const tidy = (s) => s.replace(/\s+/g, " ").trim();

/** Copy written into the file: JSX text, the four attributes, and toast messages. */
function hardCoded(ast) {
  const found = new Set();
  visit(ast, (n) => {
    if (n.type === "JSXText" && LETTER.test(n.value)) found.add(tidy(n.value));
    if (n.type === "JSXAttribute" && COPY_ATTRIBUTES.has(n.name?.value)) {
      const text = literalText(n.value);
      if (text && LETTER.test(text)) found.add(tidy(text));
    }
    if (n.type === "CallExpression" && calleeName(n.callee)?.name === "toast") {
      const text = literalText(n.arguments[0]?.expression);
      if (text && LETTER.test(text)) found.add(tidy(text));
    }
  });
  return [...found].sort();
}

/** Literal keys handed to a translator, each under the namespace of the nearest binding. */
function usedKeys(ast) {
  const bindings = []; // { name, at, namespace }: namespace null when it isn't a translator
  const calls = [];
  visit(ast, (n) => {
    if (n.type === "VariableDeclarator" && n.id.type === "Identifier") {
      const init = n.init?.type === "AwaitExpression" ? n.init.argument : n.init;
      let namespace = null;
      if (init?.type === "CallExpression" && TRANSLATORS.has(calleeName(init.callee)?.name)) {
        const arg = init.arguments[0]?.expression;
        namespace =
          arg?.type === "StringLiteral"
            ? arg.value
            : arg?.type === "ObjectExpression"
              ? (arg.properties.find((p) => p.key?.value === "namespace")?.value?.value ?? "")
              : "";
      }
      bindings.push({ name: n.id.value, at: n.span.start, namespace });
    }
    for (const param of n.params ?? [])
      visit(param, (p) => {
        if (p.type === "Identifier")
          bindings.push({ name: p.value, at: p.span.start, namespace: null });
      });
    if (n.type === "CallExpression") {
      const callee = calleeName(n.callee);
      const arg = n.arguments[0]?.expression;
      if (callee && arg?.type === "StringLiteral" && callee.member !== "has")
        calls.push({ ...callee, key: arg.value, at: n.span.start });
    }
  });
  const keys = [];
  for (const call of calls) {
    const binding = bindings
      .filter((b) => b.name === call.name && b.at <= call.at)
      .sort((a, b) => b.at - a.at)[0];
    if (!binding || binding.namespace === null) continue;
    if (call.member && !["rich", "markup", "raw"].includes(call.member)) continue;
    const key = binding.namespace ? `${binding.namespace}.${call.key}` : call.key;
    keys.push({ key, raw: call.member === "raw" });
  }
  return keys;
}

export async function checkCopy(root) {
  const errors = [];
  const catalog = flatten(JSON.parse(readFileSync(join(root, "messages/en.json"), "utf8")));
  for (const [key, value] of catalog) {
    if (value && typeof value === "object") continue;
    if (typeof value !== "string" || value === "") errors.push(`messages/en.json: ${key} is empty`);
    else if (FORBIDDEN.some((re) => re.test(value)))
      errors.push(`messages/en.json: ${key} says "tenant" or "organization": ${value}`);
    else if (value.includes("'")) errors.push(`messages/en.json: ${key} has an ASCII apostrophe`);
    else if (value.includes("...")) errors.push(`messages/en.json: ${key} has "..." for "…"`);
  }

  const parse = await parser();
  const files = [...new Set([...KEY_DIRS, ...COPY_DIRS].flatMap((d) => walkFiles(root, d)))];
  for (const file of files.sort()) {
    const ast = await parse(file, readFileSync(join(root, file), "utf8"));
    for (const { key, raw } of usedKeys(ast)) {
      const value = catalog.get(key);
      if (value === undefined || (!raw && typeof value !== "string"))
        errors.push(`${file}: the key ${key} is not in messages/en.json`);
    }
    if (COPY_DIRS.some((d) => file.startsWith(`${d}/`)))
      for (const text of hardCoded(ast))
        errors.push(`${file}: hard-coded copy "${text}"; move it to messages/en.json`);
  }
  const strings = [...catalog.values()].filter((v) => typeof v === "string").length;
  return { errors, strings, files: files.length };
}

async function main() {
  const root = join(fileURLToPath(import.meta.url), "..", "..");
  const { errors, strings, files } = await checkCopy(root);
  for (const e of errors) console.error(`✗ ${e}`);
  if (errors.length) {
    console.error(`\ncopy check FAILED: ${errors.length} problem(s)`);
    process.exit(1);
  }
  console.log(`copy check passed: ${strings} strings in messages/en.json, ${files} files read`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  await main();
