---
description: "Task list for 008-rename-to-finder: the app and its public agent are named Finder, nothing keeps the earlier name, and a platform's settings and agents cross over by one command"
---

# Tasks: the app and its public agent are named Finder

**Input**: design documents in `specs/008-rename-to-finder/`: plan.md, spec.md, research.md,
data-model.md, contracts/, quickstart.md

**Tests**: required (constitution VI). The closing line and the move write their unit tests
before their code, and they fail first; the journey tests (`ren-NN`, `mov-NN`) land with the
code. Every `lib/` file touched stays at ≥ 95 % of lines.

**Conventions**: feature 001's (its tasks.md, "Conventions for every task"), and:

- No file this feature writes or changes spells the earlier name, this one included. Where a
  command needs it, it is typed on the command line.
- One test per checkpoint id, titled `ren-NN: …` or `mov-NN: …`, registered in
  `e2e/coverage.json` in the same change. The journey files are the written steps of a Chrome
  pass; nothing runs them, so a journey test is proven in T030, not when it is written.
- A stage ends with every gate of quickstart §1 green and is committed on its own: staged by
  file, one line under 100 characters, never pushed.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [x] T001 Record the audit's count before the change in `specs/008-rename-to-finder/contracts/names.md` (3,489 lines in 322 files, 110 tracked paths; no file names Finder), so a later empty answer is the rename and not a broken search
- [ ] T002 (maintainer; left as proposed for now, 2026-12-29) Confirm or change each row of `specs/008-rename-to-finder/contracts/words.md` and record each change under this task. The pass applies the rows as proposed; a changed row is one edit of the catalog and of the files that quote it
- [x] T003 Copy the untracked `specs/004-outreach-tasks/` and `specs/005-mcp-api-key-auth/` to a folder under `/tmp` before T004, since git cannot restore them

## Phase 2: Foundational: the pass

**Purpose**: the name leaves every file and path (contracts/names.md, "The pass, in order").
Both stories stand on it.

- [x] T004 Rewrite by hand the citations of things outside the repo (names.md step 1): feature 001's Input line and its four citations of a remote branch in `specs/001-bootstrap-*/spec.md`, `research.md` and `first-*-reference.md`; the knowledge-base path in `specs/002-platform-switch-and-credits/tasks.md`; the README's anchor in `README.md`
- [x] T005 Apply every row of `contracts/words.md` across the tree: `messages/en.json` (with the key `prospects.record.admissions` and its one caller in `app/(app)/platform/[tenantKey]/prospects/[id]/page.tsx`), the agents' text in `agent-setup.ts`, `found.ts` and `lib/mcp/tools.ts`, `package.json`, `public/manifest.webmanifest`, `src-tauri/tauri.conf.json`, `README.md`, `CHANGELOG.md`, the comments and test names, `e2e/journeys/*.ts`, `e2e/coverage.json`, `e2e/fixtures/old-instructions.ts` and features 001 to 007
- [x] T006 Check that no form of an ordinary word is left (names.md step 3); a line the check lists gets a row in `contracts/words.md` and is rewritten
- [x] T007 Apply the three case-preserving rules to every file (names.md step 4), then `a` before a vowel (step 5)
- [x] T008 Move the paths of names.md "The paths" with `git mv`, and with plain `mv` inside the untracked specs
- [x] T009 Format the changed files with `./node_modules/.bin/oxfmt`, then fix what the gates of quickstart §1 report (import order, sorted expectations, a line a test quotes) until each is green; confirm feature 001's route inventory names `/platform/[tenantKey]/finder` and `/api/mcp/[tenantKey]/finder` and that `pnpm e2e:coverage` reads `specs/001-bootstrap-finder/spec.md`
- [x] T010 Commit the pass

## Phase 3: User Story 1 - Everyone reads Finder, and a platform holds Finder's names (Priority: P1) 🎯 MVP

**Goal**: FR-N01 to FR-N06, FR-V01 to FR-V04. **Independent test**: spec.md, User Story 1.

### Tests for User Story 1

- [x] T011 [P] [US1] In `__tests__/found.test.ts` and `__tests__/follow-ups.test.ts`, replace the tests of the line as it read before with tests of an earlier closing line by shape (data-model.md, "The closing line"): any one word where `outreach` stands is taken away and the current line stands once; another institution's or channel's line is left alone; a body with two earlier lines ends with one current line. They fail first

### Implementation for User Story 1

- [x] T012 [US1] In `lib/finder/found.ts` replace the earlier-wording constant and `lineBefore` with the matcher of research R5, and use it in `withLine` and `shownDraft` of `lib/finder/follow-ups.ts`, to pass T011; then edit `srch-11` as spec.md "Changes to earlier features" words it, in feature 006's scenario, its entry in `e2e/coverage.json` and its test in `e2e/journeys/srch.journey.spec.ts`
- [x] T013 [P] [US1] In `public/sw.js` clear every cache the worker made under any earlier prefix, by the shape `<word>-cache-<version>`, keeping the current one, so a browser on the earlier address drops its old copy
- [x] T014 [US1] Outside names (names.md, "Names that follow", the row Outside): `package.json`, `lib/iblai/config.ts` defaults with `__tests__/config.test.ts`, `.env.example`, `README.md`, `docs/university-landing-page.md`, `Dockerfile`; confirm each follows from the pass and reads right
- [x] T015 [US1] The native shell's eight places and its identity (names.md, "The native shell's eight places"; research R8): `src-tauri/tauri.conf.json`, `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/AppxManifest.xml`, `src-tauri/setup-test-cert.ps1`, `src-tauri/build-msix.ps1`, `src-tauri/capabilities/default.json`, the generated projects under `src-tauri/gen/`, `scripts/mobile-init.sh`; then `cargo fmt --check` and `RUSTFLAGS=-Dwarnings cargo test` in `src-tauri`, and `pnpm shell:smoke`
- [x] T016 [US1] Write `e2e/journeys/ren.journey.spec.ts` with `ren-01`, `ren-02` and `ren-03` and register the journey in `e2e/coverage.json` with the routes it opens
- [x] T017 [US1] Gates of quickstart §1; commit

## Phase 4: User Story 2 - A platform's settings and agents cross over once (Priority: P1)

**Goal**: FR-M01 to FR-M10. **Independent test**: spec.md, User Story 2; quickstart §3.

### Tests for User Story 2

- [x] T018 [US2] Write `__tests__/move-app.test.ts` against a stubbed platform and a neutral earlier name, one test per id, each named in the file: `mov-01` (a dry run lists and writes nothing), `mov-02` (the one settings write, the renames, the mark, the report), `mov-06` (both keys hold settings; someone asked not to be contacted), `mov-07` (a refusal part-way, then a second run that repeats nothing), `mov-08` (a rewritten greeting kept, a default one rewritten), `mov-09` (nothing to move; a refused credential). They fail first

### Implementation for User Story 2

- [x] T019 [P] [US2] Move the hidden reader and the credential's shapes out of `scripts/seed-demo.ts` into `scripts/credential.ts`, which both scripts import; the seed behaves as before
- [x] T020 [US2] Write `lib/move-app.ts`: the earlier names made from one argument (contracts/move.md, "The earlier names"), the states of data-model.md "The move's states", and steps 1 to 8 over an injected call, to pass T018 at ≥ 95 % of its lines
- [x] T021 [US2] Write `scripts/move-app.ts` (arguments, the credential, the calls, the report, the exit codes of contracts/move.md), add `move:app` to `package.json` and a row for it to the README's Gates table
- [x] T022 [US2] Write `e2e/journeys/mov.journey.spec.ts` with `mov-03`, `mov-04` and `mov-05`, and register the journey in `e2e/coverage.json`, the six ids of T018 with `__tests__/move-app.test.ts` as their proof
- [x] T023 [US2] Gates of quickstart §1; commit

## Phase 5: Polish & cross-cutting

- [x] T024 Run the audit of contracts/names.md; anything it prints is fixed and the gates run again; then delete the copy made in T003
- [x] T025 Amend nothing further in the constitution; confirm its Sync Impact Report's follow-up list matches what this feature changed
- [ ] T026 (maintainer) Outside the repo: make `finder.iblai.me` and keep the earlier domain serving the same deployment; set `NEXT_PUBLIC_APP_URL`; rename the repository and rename or delete its remote branch that carries the earlier name; move the product page; remake the Windows test certificate; check `.env.local`
- [ ] T027 (maintainer; the demo platform moved on 2026-12-29, its seed and tutorial page still to do) For each platform that used the app before, right after the deploy: quickstart §3. The first real run proves research R3 and R4; a refusal there stops it and is reported. Then `pnpm seed:demo` on the demo platform and the tutorial's page made again by hand. The token in `iblai.env` is refused today (research R11): the dry run was not driven in the session that built this
- [ ] T028 (maintainer) Retake the tutorial's screenshots under `docs/images/` and look at the icons in `public/`, which no search reads
- [x] T029 Report what was verified for the knowledge base, under project `finder`: the maintainer's decisions of 2026-12-29, the two platform behaviours refuted by reading with their rechecks, the trap that hid the first one, and what the move's first run returned
- [ ] T030 The Chrome pass of quickstart §4, through `claude --chrome`: `ren-01` to `ren-03`, `mov-03` to `mov-05`, every checkpoint whose words changed, and every sidebar page as an admin and as a member. Not possible in a session without the `claude-in-chrome` tools: the report says so
  - **Admin part, 2026-12-29**, against the deployed build at `finder.iblai.me` (`c1742ac`), as
    the e2e admin on the platform `iblai.env` names, which had not been moved. Screenshots timed
    out on the tab, so each page was read through its text and structure.
    - `ren-01` passed: on the 16 sidebar pages the tab reads `ibl.ai/finder` and the row reads
      Finder; the row opens `/platform/<platform>/finder` under the heading Finder.
    - Every page, with Settings' Chief of Staff, Connectors and About tabs: no request answered
      400 or above (Resource Timing), no console error, and no page showed the earlier name.
    - Words seen as `contracts/words.md` has them: the app's description, the Funnel's first-run
      title, Prospects' description and empty text, Schools' empty text, the Scoreboard's
      description, the Admissions section with its twelve fields (`pro-25`), the Residency
      tooltip, a school with no prospects (`sch-13`), and About. A test prospect and a test
      school were made for the last three and deleted.
    - Not driven, for the platform's state: `ren-02`, `ren-03` as written, `mov-03` to `mov-05`,
      the greeting (`chat-05`), the closing line (`srch-10`, `srch-11`), the agent-saved toast
      (`cos-23`), the Chief of Staff's setup card, and the archived chip's hint.
    - Found: Finder's key already holds a Chief of Staff's id that is not the earlier one, so the
      move refuses this platform until that is settled; the chat and the tutorial's page say they
      are not available; About's docs link is dead until the repository is renamed; and
      Applications reads "No admissions funnel yet" on such a platform, which `ren-03` and
      `mov-03` now expect.
  - **Member part, 2026-12-29**, the same build, as the e2e member: the 11 pages a member has
    (Home to Onboarding) read `ibl.ai/finder`, show nine sidebar rows with none for the public
    agent and no Admin mode switch, and none showed the earlier name. One request failed, the
    403 on `core/user-groups` on Notifications with its console error: the standing item
    `e2e/fixtures/test.ts` allows. The five admin addresses (`/finder`, `/settings`,
    `/conversations`, `/scoreboard`, `/admin/users`) each opened Home.
  - **After the move, 2026-12-29**, the same build, as the e2e admin, once the maintainer had run
    the move with `--replace` and pressed Re-sync for the Chief of Staff:
    - `mov-03` passed: Settings reads the earlier Chief of Staff as set up with its tool server
      at `finder.iblai.me/api/mcp/<platform>`; Finder's page shows its tabs and no setup card;
      Schools, Applications and Landing pages are empty and Prospects holds the two carried
      people.
    - `mov-04` and `chat-05` passed: the chat greets “Hi, I’m Finder, an AI agent for …” under
      the AI line, with its starters; the tutorial's page says it is not available.
    - `mov-10` and `mov-11` held on the platform: the settings name the earlier Chief of Staff,
      not the one set up in between; both carried records show Do not contact with its first
      date, and "They asked not to be contacted, so nothing more is gathered about them."
    - `ren-02` in part: the names of the two agents, the mail relay and the tool server, and the
      key `finder-tools`. The public agent has no tool server here, before or after, so nothing
      was read for it or for `finder-student-tools`.
    - `mov-05` not yet: the two earlier keys are still listed.
    - Found: a connector made by hand in the platform's own dialog still carries the earlier
      name, which the move leaves alone as the settings do not name it; the greeting names the
      institution it was first written for; the chat's two 401s for a signed-in member of staff
      are the standing item `e2e/fixtures/visitor.ts` allows. One record failed to open while
      the machine's network changed (`net::ERR_NETWORK_CHANGED`) and opened on the next try.
  - **Later that day**, at the maintainer's word: the Chief of Staff that had been set up between
    the deploy and the move was deleted (the platform answered 204, then 404 for it, and the
    settings' own Chief of Staff still answered), and the connector made by hand was renamed
    "apify finder", still attached. After `pnpm seed:demo` Finder's scope held 14 prospects, 3
    schools, 12 applications, 5 tags, one funnel and the page `request-information`; the
    tutorial's page was not there yet, so its address still says it is not available.
  - **Still owed**: the rest of `ren-02` on a platform whose public agent has tools, `srch-10`,
    `srch-11`, `cos-23`, `smp-10` with the community account, and a pass that can take
    screenshots. `ren-03` can no longer be seen on this platform: it has crossed over. `mov-05`
    will not be seen here either: the maintainer leaves the two earlier keys in place
    (2026-12-29).
- [ ] T031 (maintainer) Once the last platform has moved, delete `lib/move-app.ts`, `scripts/move-app.ts`, `__tests__/move-app.test.ts`, the `move:app` script and its README row, and mark `mov-01`, `mov-02` and `mov-06` to `mov-09` as proven by the run (FR-M10)
- [x] T032 Last of all, with everything committed: the workspace folder becomes `finder/`; the session that does it ends there

## Phase 6: after the first pass

- [x] T033 [US2] Add `mov-10` to `__tests__/move-app.test.ts`: with `--replace` a platform whose two keys both hold settings is moved, Finder's key emptied first, and the report names each agent and tool server displaced; without it the refusal names the flag. It fails first
- [x] T034 [US2] Add `replace` to `lib/move-app.ts` and `--replace` to `scripts/move-app.ts` (FR-M11, contracts/move.md), to pass T033
- [x] T035 [US2] Register `mov-10` in `e2e/coverage.json` with `__tests__/move-app.test.ts` as its proof; gates of quickstart §1; commit

- [x] T036 [US2] Replace the refusal's test with `mov-11` in `__tests__/move-app.test.ts`: the people who asked not to be contacted are carried once, one already in Finder's scope by the same email is marked, a run cut short carries nobody twice, and the earlier records are untouched. It fails first
- [x] T037 [US2] In `lib/move-app.ts` carry them in a step of its own before the settings write (FR-M03, contracts/move.md step 3), to pass T036
- [x] T038 [US2] Register `mov-11` with its proof, reword `mov-06` in `e2e/coverage.json`; gates of quickstart §1; commit

- [x] T039 [US2] Add `mov-12` to `__tests__/move-app.test.ts` and make `lib/move-app.ts` name the earlier keys as left when the credential may not list keys; `Refused` carries what `--replace` displaced; `scripts/move-app.ts` says when a stop happened in a dry run. Written with its code in one change, after the maintainer's dry run stopped there
- [x] T040 [US2] Register `mov-12` with its proof in `e2e/coverage.json`; gates of quickstart §1; commit

## Dependencies & Execution Order

### Phase Dependencies

- Setup before everything. T002 blocks nothing: its rows are applied as proposed and a change
  to one is a small edit afterwards.
- The pass (T004 to T010) blocks both stories: every later path and name is the new one.
- User Story 1 and User Story 2 are independent of each other after the pass.
- Polish after both. T026 and T027 are the maintainer's and gate the deploy, not the commits.

### User Story Dependencies

- **US1**: needs the pass. T011 before T012.
- **US2**: needs the pass. T018 before T020; T019 before T021.

### Within Each User Story

Tests first and failing; then the code; then the journey file and its registry entry; then the
gates and one commit.

### Parallel Opportunities

T011 and T013 touch different files, as do T019 and T018. The pass is one ordered run and
nothing in it is parallel.

## Implementation Strategy

### MVP First

The pass and User Story 1: the repo, the app and a new platform read Finder everywhere, and the
audit prints nothing. Nothing ships to a platform that used the app before until User Story 2
is in and the maintainer has done T026.

### Incremental Delivery

1. The pass, committed alone, so its diff is names and words and nothing else.
2. User Story 1: the closing line, the worker's caches, the shell, `ren-` journeys.
3. User Story 2: the move, `mov-` journeys.
4. The audit, the report, the folder.

## Notes

- A platform's records are never touched (research R1). A platform with real records waits for
  a move on the platform's side, which this feature leaves possible.
- The platform `iblai.env` names is hosted and carries the README's example: nothing here writes
  to it but the maintainer's own run of T027.
