## Phase 26: User Story 25 - Try recruit on the community platform, start or join a platform, and set it up (Priority: P3, slice 8)

**Goal**: the whole app on synthetic data on `main`, nothing reaching the platform; the preview, the
free checkout and the first run.

**Independent Test**: spec US25: as a community-only user walk every page of the sample in Admin
mode, try a write and follow Upgrade for free; open another platform's address and join; finish
setup as a new admin; answer a member's form (journeys `smp`, `house`).

### Tests for User Story 25

- [ ] T154 [US25] Write `e2e/journeys/smp.journey.spec.ts` (smp-01 to smp-16, as the community-only user; it writes nothing to `main` and fails if any request reaches main's records) and `e2e/journeys/house.journey.spec.ts` (house-01 to house-24), registered
- [ ] T155 [P] [US25] Unit tests first for `lib/recruit/sample/respond.ts` over every read recruit makes (contracts/platform-api.md) and `lib/iblai/house-journeys.ts` (the free checkout's address pinned byte for byte; reference: Sign-in, storage and the shell)

### Implementation for User Story 25

- [ ] T156 [US25] Finish the sample in `lib/recruit/sample/respond.ts` and `lib/recruit/sample/data.ts`: audit every read of contracts/platform-api.md for a sample answer, recruit's settings read from the sample on `main`, Settings, Conversations, Scoreboard and Recruit opening over it, no first run on `main`, and a write opening the upgrade dialog with no toast (smp-01 to smp-16; FR-220, FR-221)
- [ ] T157 [US25] Port the house pieces, conformed: `components/house/first-run-gate.tsx` (once a session; a failed check says so with Try again), `app/(app)/platform/[tenantKey]/onboarding/[[...agentId]]/page.tsx` with `components/house/onboarding-page.tsx` (inside the shell), `components/house/organization-preview.tsx`, `components/house/upgrade-modal.tsx` and `components/house/sample-notice.tsx` (announced) (house-01 to house-24; FR-222 to FR-224)

**Checkpoint**: journeys `smp` and `house` green.

---

## Phase 27: User Story 24 - Use recruit on a phone (Priority: P3, slice 8)

**Goal**: every page and control at 390 × 844.

**Independent Test**: spec US24: every page from the sheet, the panel, the switch, search, and the
safe area on a notched phone (journey `mob`).

### Tests for User Story 24

- [ ] T158 [US24] Write `e2e/journeys/mob.journey.spec.ts`: mob-01 to mob-09 on the 390 × 844 project, registered

### Implementation for User Story 24

- [ ] T159 [US24] Finish the phone layout across the shell (`components/crm/app-sidebar.tsx`, `components/crm/top-bar.tsx`, `components/crm/breadcrumbs.tsx`, `components/recruit/chief-of-staff/assistant-panel.tsx`): the sidebar as a sheet (mob-01), the switch and the credit badge in the profile menu (mob-02, with T035), the Chief of Staff toggle's name (mob-03), the panel over the page inside the safe area (mob-04, mob-05; reference: Sign-in, storage and the shell), truncating breadcrumbs (mob-06), search from the sheet (mob-07), the sample notice wrapping (mob-08), the onboarding canvas (mob-09) (FR-252)

**Checkpoint**: slice 8 done: journeys `smp`, `house` and `mob` green, the run named.

---

## Phase 28: User Story 26 - Use recruit as a desktop or mobile app (Priority: P4, slice 9)

**Goal**: the Tauri shells around the deployed recruit, signing in through the system, and the
platform lock and purchase rules.

**Independent Test**: spec US26: the smoke test on each desktop, the macOS VM, the phone touch
tests, a cold-start deep link, an outside link, a locked build (journey `nat`, run by the shell
tests).

### Tests for User Story 26

- [ ] T160 [US26] Register nat-01 to nat-09, nat-11, nat-12 and nat-15 to nat-26 in `e2e/coverage.json` against the shell tests that prove them (`scripts/shell-test.sh` and its per-OS siblings), with nat-21 to nat-25 also as browser tests in `e2e/journeys/nat.journey.spec.ts` that stub the shell's commands

### Implementation for User Story 26

- [ ] T161 [US26] Port `src-tauri/` (Cargo files, `tauri.conf.json`, capabilities, `src/lib.rs`, `build.rs`, `gen/android`, `gen/apple`), conformed (contracts/native-links.md): identity, the deployed host as `devUrl` and `frontendDist` with no dev hook, the allowed hosts with ibl.ai added (nat-02), the network status command answered (nat-17), the iOS URL scheme committed (nat-20) (FR-260)
- [ ] T162 [US26] Read the shell's commands at start in a new `lib/iblai/native.ts`: the platform lock (`get_locked_tenant`) in `components/tenant-redirect.tsx`, `components/crm/user-menu.tsx` and the platform layout (nat-21 to nat-24), the SDK's restriction notice on an iOS build without in-app purchase (nat-25), the checkout opened outside the app (nat-15, nat-26) (FR-261, FR-262)
- [ ] T163 [P] [US26] Port `public/sw.js` with the offline notice from the catalog (nat-16) and the update toast (nat-18), and write `public/manifest.webmanifest` naming Recruit with icons of 192, 512 and 1024 pixels and one theme color (nat-19; FR-263)
- [ ] T164 [US26] Port the shell tests and workflows: `scripts/shell-test.sh`, `scripts/shell-test.ps1`, `scripts/shell-test-ios.sh`, `scripts/shell-test-android.sh`, `scripts/shell-test-clear.sh` and `.github/workflows/tauri-*.yml`; `pnpm shell:smoke` passes on each desktop (nat-01 to nat-09, nat-11, nat-12; FR-273)
- [ ] T165 [US26] (maintainer) Prove the desktop app in a macOS VM and run the iOS and Android touch tests on devices with `scripts/shell-test-ios.sh` and `scripts/shell-test-android.sh`, recorded in the hand-over

**Checkpoint**: slice 9 done: the shells' smoke and touch tests pass, the macOS VM run recorded.

---

## Phase 29: Polish & cross-cutting concerns

- [ ] T166 Run every journey (`e2e/playwright.config.ts`) against the build that would ship: all 730 checkpoints, the pending ones listed with their Waiting rows, and the run named in the hand-over (SC-001)
- [ ] T167 Drive the whole-app touch test live with `npx @playwright/cli@latest`, headless Chrome, one command at a time, at 1440 and at 390 pixels, as an admin, a member and a signed-out visitor; read SC-010's timings on staging, unthrottled (quickstart §6)
- [ ] T168 [P] Run `pnpm e2e:coverage` for the release: every route of spec.md's inventory has its journey, the density and the line reach hold (SC-002, SC-011)
- [ ] T169 [P] Review spec.md's "Waiting on the Platform and the SDK" row by row: drop what shipped, add pull request links, and confirm every pending checkpoint has its row
- [ ] T170 [P] Audit the copy in `messages/en.json`: `pnpm copy:check` clean; nothing says "tenant", or "organization" for the platform, or "the university" where the institution's name or "the school" belongs (FR-243)
- [ ] T171 Remove every SDK workaround whose fix the pinned SDK now carries (T023, T045: `components/radix-pointer-events-guard.tsx`, the muted logging in `providers/iblai-providers.tsx`, strict mode in `next.config.ts`), re-running every journey
- [ ] T172 (maintainer) Release 0.2.0 from `revamp` (`package.json`) when the maintainer decides, one step above `main`'s 0.1.0 (R12)

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)** first; **Foundational (Phase 2)** next, and it blocks every story phase.
- **Slices in order**, each ending green before the next starts:
  1. Phases 3–9: US1 → US2 → US15, US16, US14, US22, US23 (the last five in any order after US2)
  2. Phases 10–13: US3, US5, US8, US20 (US5's timeline before US8's Timeline tab, T074)
  3. Phases 14–16: US4 (Set up admissions before any application journey), US7, US13
  4. Phases 17–19: US6, then US18 and US21
  5. Phases 20–22: US9 (the tool endpoint and the agent turn), then US11 and US12
  6. Phases 23–24: US10 (needs US6's pages and US18's lessons), then US19
  7. Phase 25: US17 (needs US9's tool endpoint, US11's shortlist list, T060's CRM-app copy)
  8. Phases 26–27: US25 (needs every read in place), US24
  9. Phase 28: US26
- **Polish (Phase 29)** last.

### Inside each story phase

- Tests first (the journey and the unit tests), then the probes, then the ports, then the sample's
  answers; the phase ends with its checkpoint line.
- A shared file is touched by one task at a time: `lib/mcp/tools.ts` (T116, T127, T149, T151),
  `lib/recruit/sample/respond.ts` (every sample task), `e2e/coverage.json` (every journey task).

### Cross-story links

- `lib/recruit/agent-turn.ts` (T129) serves Approve and send, drafting (T140) and enrichment (T151).
- `lib/recruit/crm-app.ts` (T060) serves Do not contact (US3), Recruit's opt-out (T136) and keeping
  found students (T150).
- `lib/recruit/quiet-hours.ts` (T128) serves Approve and send (US12), saved searches (T152) and the
  scoreboard's office hours (T145).

## Parallel Example: User Story 3

```bash
# With the journey written (T053), these run together:
Task: "T054 Unit tests first for lib/recruit/fields.ts, vocabulary.ts, crm-app.ts, hooks/use-members.ts and lib/crm/api.ts's persons calls"
Task: "T063 Add the sample's answers for persons, a person, search and members"
# Then the ports that touch different files:
Task: "T055 Port lib/recruit/fields.ts and lib/recruit/vocabulary.ts"
Task: "T057 Pick counselors by search: hooks/use-members.ts and components/crm/owner-select.tsx"
```

## Parallel Example: Phase 2

```bash
Task: "T009 Port the copy check as pnpm copy:check"
Task: "T010 Wire next-intl to the one English catalog"
Task: "T011 Write the Playwright config, auth setup and the axe and console fixture"
Task: "T012 Port the journey-registry check"
Task: "T013 Port the accounts script"
Task: "T014 Build the Apify and mail stand-ins"
Task: "T015 Write scripts/probe.mjs"
```

## Implementation Strategy

### MVP first

1. Phases 1 and 2.
2. Slice 1's US1 and US2, then slice 2's US3 and US5, slice 3's US4 and slice 4's US6: the six P1
   stories. Stop and validate: a school can sign in, keep prospects, log the work, move
   applications through the funnel, and take sign-ups from a published page.
3. Demo the MVP from staging.

### Incremental delivery

Each slice ends green and named (constitution VI) and can be shown on its own: the shell and its
quality (slice 1), the records (2), the funnel (3), the public side (4), the Chief of Staff and
outreach (5), Recruit (6), finding (7), the sample and the phone (8), the native apps (9).

### Notes

- [P] tasks touch different files and depend on nothing unfinished.
- Every task names the spec ids it proves; a phase is not done until those ids pass.
- The maintainer commits; agents never do.
