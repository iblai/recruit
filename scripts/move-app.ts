/**
 * Move a platform's settings and agents to finder's names, once (feature 008,
 * specs/008-rename-to-finder/contracts/move.md). It moves no record, and it is deleted once the
 * last platform has moved.
 *
 *   pnpm move:app --platform <key> --username <admin> --from <earlier name> [--dry-run] [--replace]
 *
 * It asks for the credential to act with (a platform admin's API key, or `Token <session token>`)
 * on hidden input, and keeps it nowhere.
 */
import { existsSync } from "node:fs";
import { detailOf } from "@/lib/crm/detail";
import { Refused, moveApp, type Call, type MoveReport } from "@/lib/move-app";
import { arg, fail, readCredential, toAuthorization } from "./credential";

// Before the config is read: the deployment's public values, and the platform's address.
for (const file of [".env.local", "iblai.env"]) if (existsSync(file)) process.loadEnvFile(file);

const USAGE =
  "Usage: pnpm move:app --platform <key> --username <admin> --from <earlier name> [--dry-run] [--replace]";

const DISPLACED = "Displaced, and still on the platform: delete what is not wanted";

function list(title: string, rows: string[]) {
  if (!rows.length) return;
  console.log(`\n${title}`);
  for (const row of rows) console.log(`  • ${row}`);
}

function print(report: MoveReport, platform: string, from: string) {
  if (report.nothing)
    return console.log(`\nNothing to move: ${platform} holds no settings under ${from}.\n`);
  list(report.dryRun ? "Would change" : "Changed", report.moved);
  list("Already as it should be", report.done);
  list("Left until a press", report.left);
  list("Only the platform can remove", report.platformOnly);
  list(DISPLACED, report.displaced);
  console.log(report.dryRun ? "\nDry run: nothing was written.\n" : "\n✓ Done.\n");
}

async function main() {
  const { default: config } = await import("@/lib/iblai/config");
  const platform = arg("--platform") ?? "";
  const username = arg("--username") ?? "";
  const from = arg("--from") ?? "";
  if (!platform || !username || !from) fail(USAGE, 2);
  if (platform === config.mainTenantKey())
    fail("The community platform runs on the sample: it holds nothing to move.", 2);
  let appUrl = "";
  try {
    appUrl = config.appUrl();
  } catch {
    fail(
      "Set NEXT_PUBLIC_APP_URL to the app’s public https address: the tool endpoints move to it.",
    );
  }
  const authorization = toAuthorization(await readCredential());
  if (!authorization) fail("No credential given.");

  const call: Call = async <T>(method: string, path: string, body?: unknown) => {
    const response = await fetch(`${config.dmUrl()}${path}`, {
      method,
      headers: { Authorization: authorization, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      data = undefined;
    }
    // The platform's own words, never the body whole: it can carry a person's details.
    if (!response.ok) throw { status: response.status, detail: detailOf(data) || undefined };
    return data as T;
  };

  const dryRun = process.argv.includes("--dry-run");
  try {
    const replace = process.argv.includes("--replace");
    const report = await moveApp({ platform, username, from, appUrl, dryRun, replace, call });
    print(report, platform, from);
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    // A dry run that stops has written nothing: never let its list read as done.
    list(
      dryRun ? "Would have changed (dry run: nothing was written)" : "Changed before it stopped",
      e.moved,
    );
    list(DISPLACED, e.displaced);
    const again = !dryRun && e.moved.length ? "\n  A second run finishes what is left." : "";
    fail(`Stopped at ${e.step}: ${e.message}${again}`, e.step === "arguments" ? 2 : 1);
  }
}

main().catch((e) => fail(e instanceof Error ? e.message : String(e)));
