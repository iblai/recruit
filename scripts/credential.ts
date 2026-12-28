/**
 * What the scripts that act on a platform share: arguments, a loud exit, and the credential, taken
 * on hidden input and kept nowhere.
 */

export function fail(message: string, code = 1): never {
  console.error(`\n✗ ${message}\n`);
  process.exit(code);
}

export function arg(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** `Token …` and `Api-Token …` pass through; a bare value is a platform API key. */
export function toAuthorization(raw: string): string {
  const value = raw.trim();
  const scheme = /^(Api-Token|Token)\s+(\S+)$/.exec(value);
  if (scheme) return `${scheme[1]} ${scheme[2]}`;
  return /^\S+$/.test(value) ? `Api-Token ${value}` : "";
}

/** The first line piped in, or one typed at the terminal without echoing it. */
export async function readCredential(): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    let data = "";
    for await (const chunk of stdin) data += chunk;
    return data.split(/\r?\n/)[0] ?? "";
  }
  process.stdout.write("Platform API key, or `Token <session token>`: ");
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  let value = "";
  for await (const chunk of stdin) {
    for (const ch of chunk as string) {
      if (ch === "\u0003") process.exit(130);
      if (ch === "\r" || ch === "\n" || ch === "\u0004") {
        stdin.setRawMode(false);
        process.stdout.write("\n");
        return value;
      }
      value = ch === "\u007f" || ch === "\b" ? value.slice(0, -1) : value + ch;
    }
  }
  return value;
}
