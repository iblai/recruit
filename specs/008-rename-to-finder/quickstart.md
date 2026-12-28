# Quickstart: proving the rename

## 1. The gates

After each stage, as the pre-push hook runs them:

```bash
pnpm typecheck
rtk proxy ./node_modules/.bin/oxlint --max-warnings 0
pnpm format:check
pnpm copy:check
pnpm test:coverage     # 95 % of lines for each file under lib/**
pnpm e2e:coverage
pnpm build
```

The shell, after stage C: `cargo fmt --check` and `RUSTFLAGS=-Dwarnings cargo test` in
`src-tauri`, then `pnpm shell:smoke`.

## 2. The audit

The three commands of [contracts/names.md](./contracts/names.md), with the earlier name typed
once on the command line. The first two print nothing; the third prints a number.

## 3. The move, on the demo platform

Prerequisites: the platform `iblai.env` names, set up on the build before this feature with the
demo workspace, both agents, the mail connector and a published page; this build deployed at a
public https address; the maintainer's admin credential, which he types.

| Step | Expect | Checkpoint |
| --- | --- | --- |
| Open the platform before the move | a platform never set up: no records, both setup cards, no error | ren-03 |
| `pnpm move:app … --dry-run` | the list of what would move, the counts that would stay, nothing changed | mov-01 |
| `pnpm move:app …` (with `--replace` where Finder's key already holds a setting) | settings, agents, servers and the mark moved; two keys, the emptied key and the counts named as left; what was displaced | mov-02, mov-10 |
| Open Settings, the Chief of Staff's tab, Finder's page, Connectors | everything as it was before; Prospects and Landing pages empty | mov-03 |
| Open `/chat/<platform>` and the old page's address | the chat greets as Finder; the page says it is not available | mov-04 |
| Press Re-sync twice, run the command again | both agents have tools; the keys are gone; what only the platform can remove is named | mov-05 |
| `pnpm seed:demo --platform <key>` | the demo workspace is back, under Finder's scope | |

The tutorial's page is then made again by hand, following `docs/university-landing-page.md`.

## 4. The Chrome pass

Through `claude --chrome`, in the maintainer's signed-in profiles, against that build:

- ren-01 to ren-03 and mov-03 to mov-05, in full;
- every checkpoint whose words changed (the rows of [contracts/words.md](./contracts/words.md)
  under "What people read", the greeting, the closing line);
- every sidebar page as an admin and as a member, with the console and the network read.

No pass can run in a session without the `claude-in-chrome` tools; the report says which pass it
rests on, or that none has run.

## 5. What this machine cannot prove

The Apple, Android and Windows projects; sign-in returning on the new scheme in an installed
shell; the tutorial's screenshots and the icons, which no search reads.
