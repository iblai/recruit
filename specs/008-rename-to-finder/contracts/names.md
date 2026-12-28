# Contract: the names

`<earlier>` stands for the earlier name. This file never spells it; the pass is given it once, on
the command line.

## The pass, in order

1. **Citations of things outside the repo** (FR-H02), by hand:
   - feature 001's Input line names the earlier app's checkout by a path in the workspace: it
     becomes "the earlier app's checkout";
   - a remote branch named for the earlier name (four places in feature 001) is cited by its
     commit alone, `c687339`;
   - a knowledge-base entry cited by its path under the earlier project (feature 002's tasks) is
     cited by its session folder and file, without the project;
   - the product page's address ends `/finder`;
   - the README's own anchor follows its heading.
2. **The ordinary words**, sentence by sentence: [words.md](./words.md).
3. **A check**: no form of an ordinary word is left. Anything listed gets a row in `words.md`.
4. **The name**, three rules, case-sensitive, applied to every file:
   - upper case → `FINDER`
   - capitalised → `Finder`
   - lower case → `finder`
5. **`a` before a vowel**: "a admissions", "a outreach" → "an …".
6. **The paths**, with `git mv` (plain `mv` for the untracked specs).

Left out of the pass: `.git`, `node_modules`, ignored build output, `pnpm-lock.yaml` (no match),
`.env.local` (the maintainer's, unread), and this feature's own folder (no match).

## The paths

| Was | Is |
| --- | --- |
| `lib/<earlier>/` (36 files, with `use-<earlier>-settings.ts`) | `lib/finder/`, `use-finder-settings.ts` |
| `components/<earlier>/` (23 files) | `components/finder/` |
| `__tests__/lib/<earlier>/` (16 files), `__tests__/<earlier>-settings.test.ts` | `__tests__/lib/finder/`, `__tests__/finder-settings.test.ts` |
| `app/(app)/platform/[tenantKey]/<earlier>/page.tsx` | `…/finder/page.tsx` |
| `app/api/mcp/[tenantKey]/<earlier>/route.ts` | `…/finder/route.ts` |
| `specs/001-bootstrap-<earlier>/`, `first-<earlier>-reference.md` | `specs/001-bootstrap-finder/`, `first-finder-reference.md` |
| `src-tauri/gen/android/**/java/ai/ibl/<earlier>/` (three Kotlin files) | `…/ai/ibl/finder/` |
| `src-tauri/gen/apple/ibl-<earlier>.xcodeproj/`, `ibl-<earlier>_iOS/` (with its entitlements file and scheme), `Sources/ibl-<earlier>/` | `ibl-finder.xcodeproj/`, `ibl-finder_iOS/`, `Sources/ibl-finder/` |

## Names that follow from the three rules

| Kind | Is |
| --- | --- |
| The scope, the settings key, the found mark | `finder`, `apps.finder`, `finder_found` |
| Keys; chat source; `utm_source` fallback | `finder-tools`, `finder-student-tools`; `finder-chat`; `finder` |
| The SDK's app name | `currentSPA="finder"` |
| Agents | `Finder`, `Finder Outbox` |
| Tool servers; their info names | `ibl.ai/finder tools`, `ibl.ai/finder public tools`, `ibl.ai/finder · <channel>`; `iblai-finder`, `iblai-finder-public` |
| Routes | `/platform/[tenantKey]/finder`, `/api/mcp/[tenantKey]/finder` |
| Browser | `finder:user-mode:<platform>`, `finder-cache-<version>`, `/__finder-offline-copy`, `/__finder-in-shell` |
| Catalog keys | `nav.finder`, `finderAgent`, `prospects.record.admissions` |
| Code | `lib/finder`, `useFinderSettings`, `FinderSettings`, `readFinderSettings`, `finderWrite`, `finderOf`, `setupFinder`, `askFinder`, `FINDER_TOOLS`, `FINDER_MCP_INFO`, `AdmissionsField` |
| Outside | `finder.iblai.me`, `finder.example.edu`, `github.com/iblai/finder`, `ibl-finder` (npm, Cargo, the executable), `ai.ibl.finder`, `iblai-finder://`, `CN=ibl-finder-dev`, `Theme.ibl_finder` |

Checkpoint ids keep their prefixes (FR-N06).

## The native shell's eight places

`src-tauri/tauri.conf.json` (`productName`, `identifier`, both addresses, the scheme, the long
description), `src-tauri/src/lib.rs` (the scheme, the window's title, its tests' addresses),
Android `strings.xml`, Apple `project.yml` and the generated `project.pbxproj`, `AppxManifest.xml`
(name, publisher, display name, description, executable), `setup-test-cert.ps1`,
`public/manifest.webmanifest`, and `Cargo.toml` with `Cargo.lock`.

## The audit (FR-X01)

```bash
rg -i --hidden -g '!.git' <earlier>          # prints nothing
git ls-files | rg -i <earlier>               # prints nothing
rg -i --hidden -g '!.git' -c finder | wc -l  # prints a number: the search reads the tree
```

Before the pass the first printed 3,489 lines in 322 files and the second 110 paths.
