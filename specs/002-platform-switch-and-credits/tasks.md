---
description: "Task list for 002-platform-switch-and-credits: one handler for every credits refusal, the admin's picker in place, the SDK's plan picker for refusals, and a switch every tab follows without losing work"
---

# Tasks: Platform switching and running out of credits

**Input**: design documents in `specs/002-platform-switch-and-credits/`: plan.md, spec.md,
research.md, data-model.md, contracts/, quickstart.md

**Tests**: required (constitution VI). Each story writes its journey tests (`cred-NN`, `sw-NN`)
and its unit tests before its code; pure modules under `lib/` at ≥ 95 % lines.

**Conventions**: feature 001's (its tasks.md, "Conventions for every task"): one test per
checkpoint id, registered in `e2e/coverage.json` in the same change; every string a key in
`messages/en.json`; agents never commit. A task marked **(open: cred-07)** changes if the
maintainer's answer differs from the spec's default.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1–US4 from spec.md

---

## Phase 1: Setup

- [ ] T001 Confirm feature 001's uncommitted changes are committed (research R11) and `git status` is clean; confirm `package.json` pins `@iblai/iblai-js` at exactly `3.12.0` and `node_modules` holds it (R1). Stop if either is false
- [ ] T002 (maintainer) Answer cred-07 in spec.md or accept research R4's default, and confirm or reject the User-mode reading of constitution IV (plan, Constitution Check); a rejection changes T012's Admin-mode handling and cred-05

---

## Phase 2: Foundational (blocks every story)

- [X] T003 Make the registry check read checkpoint ids from every `specs/*/spec.md` (ids unique across specs) and keep the route inventory from `specs/001-bootstrap-recruit/spec.md`, in `e2e/scripts/check-journey-coverage.mjs`, with its unit test (R10, FR-X02); carried by 003's T003
- [ ] T004 [P] Register the journeys `cred` (`e2e/journeys/cred.journey.spec.ts`) and `sw` (`e2e/journeys/sw.journey.spec.ts`) with routes `/platform/[tenantKey]` and their 28 checkpoints (cred-01 to cred-17, sw-01 to sw-11) in `e2e/coverage.json` (sw-08 as a shell proof, `{ description, proof: "scripts/shell-test.sh" }`)
- [ ] T005 [P] Write `__tests__/lib/iblai/credits.test.ts` for the contract in contracts/credits-handler.md: `bodyOf` (spread body, `{ status, body, message }`), `isCreditsRefusal` (false for `has_access`, `item_type`, `pricing`; data-model.md Credits refusal), `repeatGate` (1 000 ms), `currentPlanKey` (data-model.md Platform plan.`free_trial`, `platform_key`, `plan_key`), `billingOn`, `dispatchCreditsExhausted`
- [ ] T006 Implement `lib/iblai/credits.ts` to pass T005
- [ ] T007 Lift the Account sheet's tab out of `components/crm/app-sidebar.tsx` into `components/crm/account-sheet.tsx` (`AccountSheetProvider`, `useOpenAccount()`; one `PlatformAccountSheet` and one `InviteUserDialog` still mounted once), mounted in `app/(app)/platform/[tenantKey]/layout.tsx` inside `AdminModeProvider`; the footer rows behave as before
- [ ] T008 Add `CreditsProvider` in `components/house/credit-exhaustion.tsx` per contracts/credits-handler.md (the `SubscriptionConfigProvider` values, `openBillingTab`, the `creditsexhausted` listener with the repeat gate and the no-stacking rule) and mount it in `app/(app)/platform/[tenantKey]/layout.tsx` inside `AdminModeProvider` and `AccountSheetProvider`, around the shell and `UpgradeModal`; the change-mode picker comes in US1
- [ ] T009 [P] Name the SDK's main platform in every billing mount: `useSubscriptionConfig().mainTenantKey` for `mainPlatformKey` in `components/house/upgrade-modal.tsx`, `components/house/credit-badge.tsx`, `components/crm/user-menu.tsx` and the Account sheet (T007) (R7, FR-C08)

**Checkpoint**: gates green; nav, house and smp journeys unchanged.

---

## Phase 3: User Story 1 — the admin's picker in place (P1) 🎯 MVP

**Goal**: an admin out of credits gets the SDK's plan picker over the page, in change mode, in
either mode. **Independent test**: cred-01 to cred-07.

- [ ] T010 [P] [US1] Journey tests cred-01 to cred-07 in `e2e/journeys/cred.journey.spec.ts`: the admin's chat turn refused by a routed socket frame (`status_code: 402`); the billing read answered by `route.fulfill` for the trial case (cred-02), a failed read (cred-06) and a confirmed change (cred-03); cred-04 and cred-05 start in User mode and assert the mode stays User until Add One-Time Credits, then Admin with Account › Billing open; a platform without a paywall for cred-07 **(open: cred-07)**
- [ ] T011 [US1] In `components/house/credit-exhaustion.tsx`, render the change-mode `UpgradePackageModal` once the plan is read: `currentPlanKey` from `currentPlanKey()` (data-model.md Platform plan), `onPlanChanged` refetching the billing query, no `checkoutUrl`; the Spinner while reading; the `credits.planFailed` toast and no picker on a failed read (FR-C03, FR-C04)
- [ ] T012 [US1] `onAddCredits`: close the picker, `setAdminMode(true)` from `useAdminMode()` when it is off, then `useOpenAccount()("billing")`; nothing else in the handler changes Admin mode (FR-C03, the user's decision of 2026-12-09)
- [ ] T013 [US1] `openBillingTab` for a platform where `billingOn()` is false: open the Agentic OS for that platform in a new tab, as the chat does today **(open: cred-07)**
- [ ] T014 [US1] Point the chat's `navigateToAdminBilling` at the provider's `openBillingTab` (`useOpenBilling()`) in `components/recruit/chief-of-staff/chat.tsx` (FR-C09)
- [ ] T015 [P] [US1] Add `credits.planFailed` to `messages/en.json` (contracts/credits-handler.md); `pnpm copy:check`

**Checkpoint**: cred-01 to cred-07 pass; house-19 to house-24 still pass.

---

## Phase 4: User Story 2 — every refusal reaches one place (P1)

**Goal**: refusals outside the chat open the same next step once, keeping their local errors.
**Independent test**: cred-08 to cred-12.

- [ ] T016 [P] [US2] Journey tests cred-08 to cred-12 in `e2e/journeys/cred.journey.spec.ts`: a page draft and an enrichment refused (402 on the session `POST`); as an admin, a training request in Recruit's Sources (`AgentDatasetsTab`) refused (cred-09: the picker, no new tab); the same refusal dispatched twice within a second; an item paywall's 402; a refusal while the contact notice is open
- [ ] T017 [P] [US2] Unit tests: a 402 from `platformFetch` dispatches `creditsexhausted` and still throws its `CrmApiError` (`__tests__/lib/iblai/platform.test.ts`); a 402 session answer or socket frame dispatches and still rejects with `NotStarted` (`__tests__/lib/recruit/agent-turn.test.ts`)
- [ ] T018 [US2] Dispatch in `lib/iblai/platform.ts` (`platformFetch`, on `response.status === 402`) and `lib/recruit/agent-turn.ts` (session refusal and frame), each through `dispatchCreditsExhausted` (FR-C05)
- [ ] T019 [US2] Add `402: (e) => dispatchCreditsExhausted(bodyOf(e))`, guarded by `isCreditsRefusal`, to `initializeDataLayer`'s handler map in `providers/iblai-providers.tsx` (FR-C01, FR-C07)

**Checkpoint**: cred-08 to cred-12 pass; `pnpm test:coverage` holds 95 % on the changed `lib/` files.

---

## Phase 5: User Story 3 — members and trial users (P2)

**Goal**: the SDK's routing for everyone but admins, with "Choose Your Plan" for refusals and
"Upgrade for free" kept for the house gate. **Independent test**: cred-13 to cred-17.

- [ ] T020 [P] [US3] Journey tests cred-13 to cred-17 in `e2e/journeys/cred.journey.spec.ts`: the member's contact notice and Contact Now's mail link; a refusal with a pricing table → a dialog headed "Choose Your Plan" holding `plan-card-*` cards and no "Upgrade for free" button (cred-14); an advertising platform's member (its flag answered by `route.fulfill` on the platforms list); the Apple notice in a build without in-app purchase (`shell().noCheckout`, as nat-25 sets it); after closing a "Choose Your Plan", a trial user's footer row opens "Upgrade for free" (cred-17)
- [ ] T021 [US3] Add `store/upgrade-reason.ts` (`upgradeReason: "house" | null`, `setUpgradeReason`, `openHouseUpgrade(dispatch)`) and register it in `store/iblai-store.ts` (data-model.md Upgrade reason.`upgradeReason`; FR-C10)
- [ ] T022 [US3] Replace each of recruit's direct `setOpenPricingModal(true)` with `openHouseUpgrade`: `components/crm/app-sidebar.tsx` (2), `lib/recruit/use-recruit-settings.ts`, `lib/crm/api.ts` (through `api.dispatch`), `components/recruit/chief-of-staff/setup-card.tsx`, `components/house/sample-notice.tsx`, `app/(app)/platform/[tenantKey]/admin/users/page.tsx`, `app/(app)/platform/[tenantKey]/recruit/page.tsx` (research R6); re-run `rg -n 'setOpenPricingModal\(true\)' app components lib` and expect only `store/upgrade-reason.ts`
- [ ] T023 [US3] In `components/house/upgrade-modal.tsx`, render "Upgrade for free" (`checkoutUrl`, `ctaLabel`) when the reason is `house` and "Choose Your Plan" (no `checkoutUrl`) otherwise; clear flag and reason on close (contracts/credits-handler.md)

**Checkpoint**: cred-13 to cred-17, house-19 to house-24 and the smp journeys pass.

---

## Phase 6: User Story 4 — switching through the chooser (P2)

**Goal**: Organizations for everyone; every idle tab lands on the chosen platform, a busy one
keeps its work and says so. **Independent test**: sw-01 to sw-11.

- [ ] T024 [P] [US4] Journey tests sw-01 to sw-07 and sw-09 to sw-11 in `e2e/journeys/sw.journey.spec.ts` (two-platform account; chooser stubbed as auth-08 does; sw-01 also as an account holding one platform; sw-05 holds the stub sign-in past the 8 s lock and asserts where both tabs settle, the CRM's timeline check; sw-09 to sw-11 with an edit dialog holding a change, and separately a save held open by `route`, in the second tab; sw-11 asserts no request leaves); sw-08 as a shell proof step in `scripts/shell-test.sh`
- [ ] T025 [P] [US4] Write `__tests__/lib/iblai/tenant-follow.test.ts` (`marksStale`, `mayFollow`, `staleWrite`) and `__tests__/lib/iblai/work-in-progress.test.ts` (`holdEdits`, `startRequest`, `isBusy`, `onIdle`, a failed request still ending its count) per contracts/platform-switch.md
- [ ] T026 [US4] Implement `lib/iblai/tenant-follow.ts` and `lib/iblai/work-in-progress.ts`; add `hooks/use-holds-edits.ts`
- [ ] T027 [US4] Add `components/house/switch-follow.tsx` (the follow on `marksStale` + `mayFollow`, polling every 2 s and on idle; the notice band with Go in the sample notice's style) and mount it in `app/(app)/platform/[tenantKey]/layout.tsx` under the top bar; remove the old follow effect from `providers/iblai-providers.tsx` (R8, R12, FR-S03, FR-S05)
- [ ] T028 [US4] Count running requests: wrap `platformFetch` and `agentTurn` in `startRequest`, and read the CRM API's pending mutations from the store in `switch-follow.tsx`
- [ ] T029 [US4] Register unsaved edits with `useHoldsEdits(dirty)` in recruit's edit forms: audit with `rg -l 'useForm|onSubmit|<form' components app` and cover at least the prospect, school, activity and application dialogs, the inline fields, recruit's Settings tabs, the landing-page editor and the outbox draft editor (R12); list the audited files in the hand-over
- [ ] T030 [US4] Refuse stale writes before sending in `lib/crm/api.ts` (base query) and `lib/iblai/platform.ts`, through `staleWrite`, failing with `switch.staleWrite` (R13, FR-S06), with unit tests in `__tests__/lib/crm/api.test.ts` and `__tests__/lib/iblai/platform.test.ts`
- [ ] T031 [US4] Set `showOrganizationsLink={!locked}` in `components/crm/user-menu.tsx` (FR-S01); update nav-15's journey assertion to match
- [ ] T032 [P] [US4] Add `switch.notice`, `switch.go`, `switch.staleWrite` to `messages/en.json`; `pnpm copy:check`

**Checkpoint**: sw-01 to sw-11, auth-08, auth-09, err-16 and nav-15 pass.

---

## Phase 7: Polish and cross-cutting

- [ ] T033 Update feature 001's spec rows this feature changes (nav-15's and house-24's wording, the Waiting rows added here) once its session's edits are committed, or leave them to that session with this list (spec "Changes to feature 001")
- [ ] T034 [P] Format (oxfmt) only the files this feature changed; `pnpm typecheck`, `rtk proxy ./node_modules/.bin/oxlint --max-warnings 0`, `pnpm format:check`, `pnpm copy:check`, `pnpm test:coverage`, `pnpm e2e:coverage`, `pnpm build`
- [ ] T035 Run quickstart §3 against the build that would ship (the `cred`, `sw`, `auth`, `err`, `nav`, `house` and `smp` journeys) and §4's touch test; name the run in the hand-over
- [ ] T036 Report what was verified to the coordinator for the knowledge base (subagents don't write entries)

---

## Dependencies

- T001 → everything. T002 before T012 (the User-mode reading) and T013 (cred-07), or the defaults stand.
- Phase 2 (T003–T009) before every story. T006 before T008, T011, T018, T019. T007 before T011, T012.
- US1 before US2's no-stacking test (cred-12) uses the picker. T021 before T022 and T023.
  T026 before T027, T028, T029, T030. Otherwise US1–US4 are independent after Phase 2.
- T033–T036 last.

## Parallel examples

- Phase 2: T004, T005 and T009 together; then T006; then T007 and T008.
- US1: T010 and T015 beside T011; then T012.
- US2: T016 and T017 together, then T018 and T019.
- US3: T020 beside T021; then T022 and T023.
- US4: T024, T025 and T032 together; then T026; then T027 to T031.

## Implementation strategy

MVP = Phase 1, Phase 2 and US1: the admin's picker in place, which is what the user asked for.
Then US2 (every refusal reaches it), US3 (the SDK's plan picker for refusals), US4 (the switch and
its other tabs). Each phase ends with the gates green and its journeys passing.
