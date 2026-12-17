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
`messages/en.json`; agents never commit. A task marked **(open: words)** carries copy proposed in
contracts/credits-handler.md until the maintainer confirms it.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1–US4 from spec.md

---

## Phase 1: Setup

- [X] T001 Confirm feature 001's uncommitted changes are committed (research R11) and `git status` is clean; confirm `package.json` pins `@iblai/iblai-js` at exactly `3.12.0` and `node_modules` holds it (R1). Stop if either is false
  - 2026-12-12: clean at f0c1ed4; `package.json` pins `3.12.0`, which resolves to web-utils 3.2.0, web-containers 2.12.0 and data-layer 2.4.0.
- [X] T002 (maintainer) Answer cred-07 in spec.md or accept research R4's default, and confirm or reject the User-mode reading of constitution IV (plan, Constitution Check); a rejection changes T012's Admin-mode handling and cred-05
  - Answered 2026-12-11 (spec, Session 2026-12-11): cred-07 is a notice in recruit with Contact ibl.ai; the User-mode reading is confirmed and the constitution is not amended.

---

## Phase 2: Foundational (blocks every story)

- [X] T003 Make the registry check read checkpoint ids from every `specs/*/spec.md` (ids unique across specs) and keep the route inventory from `specs/001-bootstrap-recruit/spec.md`, in `e2e/scripts/check-journey-coverage.mjs`, with its unit test (R10, FR-X02); carried by 003's T003
- [X] T004 [P] Register the journeys `cred` (`e2e/journeys/cred.journey.spec.ts`) and `sw` (`e2e/journeys/sw.journey.spec.ts`) with routes `/platform/[tenantKey]` and their 28 checkpoints (cred-01 to cred-17, sw-01 to sw-11) in `e2e/coverage.json` (sw-08 as a shell proof, `{ description, proof: "scripts/shell-test.sh" }`)
  - All 28 registered `"pending"`, each a `test.fixme` until its story's tests replace it, so `pnpm e2e:coverage` passes throughout; sw-08 becomes a proof with T024's step in `scripts/shell-test.sh`, which a proof entry must name.
- [X] T005 [P] Write `__tests__/lib/iblai/credits.test.ts` for the contract in contracts/credits-handler.md: `bodyOf` (spread body, `{ status, body, message }`), `isCreditsRefusal` (false for `has_access`, `item_type`, `pricing`; data-model.md Credits refusal), `repeatGate` (1 000 ms), `currentPlanKey` (data-model.md Platform plan.`free_trial`, `platform_key`, `plan_key`), `billingOn`, `dispatchCreditsExhausted`
- [X] T006 Implement `lib/iblai/credits.ts` to pass T005
- [X] T007 Lift the Account sheet's tab out of `components/crm/app-sidebar.tsx` into `components/crm/account-sheet.tsx` (`AccountSheetProvider`, `useOpenAccount()`; one `PlatformAccountSheet` and one `InviteUserDialog` still mounted once), mounted in `app/(app)/platform/[tenantKey]/layout.tsx` inside `AdminModeProvider`; the footer rows behave as before
  - `<AccountSheet />` sits beside `<AppSidebar />`, where the sidebar rendered the sheet before; the footer rows open it through `useOpenAccount()` and `useOpenInvite()`. nav, house and smp on a build served at :3006, 2026-12-12: 61 of 62; house-16 (the preview without a logo) waited 60 s for the platform's name once, then passed with house-12 on a rerun (18 s).
- [X] T008 Add `CreditsProvider` in `components/house/credit-exhaustion.tsx` per contracts/credits-handler.md (the `SubscriptionConfigProvider` values, `openBillingTab`, the `creditsexhausted` listener with the repeat gate and the no-stacking rule) and mount it in `app/(app)/platform/[tenantKey]/layout.tsx` inside `AdminModeProvider` and `AccountSheetProvider`, around the shell and `UpgradeModal`; the change-mode picker comes in US1
  - Mounted inside `AdminModeProvider` and `AccountSheetProvider`, around the whole shell. The listener skips while any of the four is open: the SDK's pricing, contact and Apple flags and the provider's own step. An item paywall's 402 is dropped where it is dispatched (`dispatchCreditsExhausted`), since the event carries only `error`, `message` and `pricing_table`.
- [X] T009 [P] Name the SDK's main platform in every billing mount: `useSubscriptionConfig().mainTenantKey` for `mainPlatformKey` in `components/house/upgrade-modal.tsx`, `components/house/credit-badge.tsx`, `components/crm/user-menu.tsx` and the Account sheet (T007) (R7, FR-C08)
  - Done with T007; `pnpm typecheck` passed. The keys recruit still reads from its own env (`config.mainTenantKey()`) name its community platform (the sample, the first-run gate), not a billing mount.

**Checkpoint**: gates green; nav, house and smp journeys unchanged.

---

## Phase 3: User Story 1 — the admin's picker in place (P1) 🎯 MVP

**Goal**: an admin out of credits gets the SDK's plan picker over the page, in change mode, in
either mode. **Independent test**: cred-01 to cred-07.

- [X] T010 [P] [US1] Journey tests cred-01 to cred-07 in `e2e/journeys/cred.journey.spec.ts`: the admin's chat turn refused by a routed socket frame (`status_code: 402`); the billing read answered by `route.fulfill` for the trial case (cred-02), a failed read (cred-06) and a confirmed change (cred-03); cred-04 and cred-05 start in User mode and assert the mode stays User until Add One-Time Credits, then Admin with Account › Billing open; cred-07 on the throwaway platform as it is (no paywall): the notice, Contact ibl.ai's `mailto:` to the support address, and no new tab
  - 2026-12-12: cred-01 to cred-07 pass on a build served at :3006 (8 of 8 with setup, 1.3 min). cred-04 starts in Admin mode and cred-05 in User mode, so both sides of “turns Admin mode on if it was off” run. The plans, the billing read, the credits bought and a plan change are answered by `route.fulfill`; no plan changes. “No other tab” listens for the page's `popup`s: axe's `finishRun` opens an `about:blank` page in the context, and a `noopener` `window.open` to a real address is a popup (checked by hand). The SDK's Billing tab paints its auto-recharge chip at 4.4:1; 001's Waiting table lists it and the audit skips that chip only.
- [X] T011 [US1] In `components/house/credit-exhaustion.tsx`, render the change-mode `UpgradePackageModal` once the plan is read: `currentPlanKey` from `currentPlanKey()` (data-model.md Platform plan), `onPlanChanged` refetching the billing query, no `checkoutUrl`; the Spinner while reading; the `credits.planFailed` toast and no picker on a failed read (FR-C03, FR-C04)
  - `ChangePlan` reads the plan with `useLazyGetAccountBillingInfoQuery` (a fresh read each time it opens; the read refreshes the credit badge's cache entry too), shows the SDK spinner over a quiet backdrop meanwhile, and opens nothing on a failed read (cred-06).
- [X] T012 [US1] `onAddCredits`: close the picker, `setAdminMode(true)` from `useAdminMode()` when it is off, then `useOpenAccount()("billing")`; nothing else in the handler changes Admin mode (FR-C03, the user's decision of 2026-12-09)
  - cred-04 and cred-05.
- [X] T013 [US1] `openBillingTab` for a platform where `billingOn()` is false: cred-07's notice in the confirm dialog's style, with Contact ibl.ai opening `mailto:` the support address (`config.supportEmail()`), in either mode; no other app opens (contracts/credits-handler.md) **(open: words)**
  - The words are contracts/credits-handler.md's proposal, waiting for the maintainer's confirmation.
- [X] T014 [US1] Point the chat's `navigateToAdminBilling` at the provider's `openBillingTab` (`useOpenBilling()`) in `components/recruit/chief-of-staff/chat.tsx` (FR-C09)
  - The chat's `mainTenantKey` is `useSubscriptionConfig().mainTenantKey` too (FR-C08); the OS tab it opened is gone.
- [X] T015 [P] [US1] Add `credits.planFailed` and cred-07's `credits.noPaywall` keys to `messages/en.json` (contracts/credits-handler.md); `pnpm copy:check` **(open: words)**
  - `pnpm copy:check` passed (1 740 strings). The words wait for the maintainer, as in T013.

**Checkpoint**: cred-01 to cred-07 pass; house-19 to house-24 still pass.

---

## Phase 4: User Story 2 — every refusal reaches one place (P1)

**Goal**: refusals outside the chat open the same next step once, keeping their local errors.
**Independent test**: cred-08 to cred-12.

- [X] T016 [P] [US2] Journey tests cred-08 to cred-12 in `e2e/journeys/cred.journey.spec.ts`: a page draft and an enrichment refused (402 on the session `POST`); as an admin, a training request in Recruit's Sources (`AgentDatasetsTab`) refused (cred-09: the picker, no new tab); the same refusal dispatched twice within a second; an item paywall's 402; a refusal while the contact notice is open
  - 2026-12-12: cred-08 to cred-12 pass on a build served at :3006. cred-08's enrichment is refused at the session `POST` and its page draft by the socket frame, as each turn reaches the platform. cred-09 waits up to 90 s: the data layer asks again five times (1 + 2 + 4 + 8 + 16 s) before its 402 handler runs, so Sources reads “Submitting” for about 31 s first; 001's Waiting table lists it.
- [X] T017 [P] [US2] Unit tests: a 402 from `platformFetch` dispatches `creditsexhausted` and still throws its `CrmApiError` (`__tests__/lib/iblai/platform.test.ts`); a 402 session answer or socket frame dispatches and still rejects with `NotStarted` (`__tests__/lib/recruit/agent-turn.test.ts`)
  - Written red first; with T018, the credits, platform, agent-turn and store suites pass (38 tests).
- [X] T018 [US2] Dispatch in `lib/iblai/platform.ts` (`platformFetch`, on `response.status === 402`) and `lib/recruit/agent-turn.ts` (session refusal and frame), each through `dispatchCreditsExhausted` (FR-C05)
  - `platformFetch` dispatches before it throws, so the conversation's refused `POST` reaches the handler through it. The chat hands its refusals to the same handler (`ChatConfig.on402Error`), so the repeat gate sees them beside the data layer's copy; cred-03 therefore waits out the 1 s window before its second refusal.
- [X] T019 [US2] Add `402: (e) => dispatchCreditsExhausted(bodyOf(e))`, guarded by `isCreditsRefusal`, to `initializeDataLayer`'s handler map in `providers/iblai-providers.tsx` (FR-C01, FR-C07)
  - The guard sits in `dispatchCreditsExhausted`, which drops an item paywall's 402 for every caller (cred-11).

**Checkpoint**: cred-08 to cred-12 pass; `pnpm test:coverage` holds 95 % on the changed `lib/` files.

---

## Phase 5: User Story 3 — members and trial users (P2)

**Goal**: the SDK's routing for everyone but admins, with "Choose Your Plan" for refusals and
"Upgrade for free" kept for the house gate. **Independent test**: cred-13 to cred-17.

- [X] T020 [P] [US3] Journey tests cred-13 to cred-17 in `e2e/journeys/cred.journey.spec.ts`: the member's contact notice and Contact Now's mail link; a refusal with a pricing table → a dialog headed "Choose Your Plan" holding `plan-card-*` cards and no "Upgrade for free" button (cred-14); an advertising platform's member (its flag answered by `route.fulfill` on the platforms list); the Apple notice in a build without in-app purchase (`shell().noCheckout`, as nat-25 sets it); after closing a "Choose Your Plan", a trial user's footer row opens "Upgrade for free" (cred-17)
  - 2026-12-12: cred-13 to cred-17 pass on a build served at :3006; the whole file, 17 of 17 (3.0 min). The SDK reads the advertising flag and the support address from the platform's `metadata` in the platforms list it stores (`is_advertising`, `support_email`), so cred-13 and cred-15 answer that list. cred-16 runs in the stubbed shell as nat-25 does (`inShell(page, { os: "ios" })`, in-app purchase off).
- [X] T021 [US3] Add `store/upgrade-reason.ts` (`upgradeReason: "house" | null`, `setUpgradeReason`, `openHouseUpgrade(dispatch)`) and register it in `store/iblai-store.ts` (data-model.md Upgrade reason.`upgradeReason`; FR-C10)
  - `__tests__/store/upgrade-reason.test.ts`.
- [X] T022 [US3] Replace each of recruit's direct `setOpenPricingModal(true)` with `openHouseUpgrade`: `components/crm/app-sidebar.tsx` (2), `lib/recruit/use-recruit-settings.ts`, `lib/crm/api.ts` (through `api.dispatch`), `components/recruit/chief-of-staff/setup-card.tsx`, `components/house/sample-notice.tsx`, `app/(app)/platform/[tenantKey]/admin/users/page.tsx`, `app/(app)/platform/[tenantKey]/recruit/page.tsx`, and 003's `components/recruit/sis/sis-invite-button.tsx` and `app/(app)/platform/[tenantKey]/applications/page.tsx` (research R6: ten); re-run `rg -n 'setOpenPricingModal\(true\)' app components lib` and expect only `store/upgrade-reason.ts`
  - The grep finds only `store/upgrade-reason.ts`. On the build at :3006, 2026-12-12: house, smp, nav and nat whole, and the openers' tests in home, mem, notif, page, rec, set and sis, 81 of 81 (10.5 min). No SDK component recruit mounts raises the flag itself: the credit badge opens a picker of its own, and the SDK's banner and subscription flow are not mounted.
- [X] T023 [US3] In `components/house/upgrade-modal.tsx`, render "Upgrade for free" (`checkoutUrl`, `ctaLabel`) when the reason is `house` and "Choose Your Plan" (no `checkoutUrl`) otherwise; clear flag and reason on close (contracts/credits-handler.md)
  - cred-14 and cred-17.

**Checkpoint**: cred-13 to cred-17, house-19 to house-24 and the smp journeys pass.

---

## Phase 6: User Story 4 — switching through the chooser (P2)

**Goal**: Organizations for everyone; every idle tab lands on the chosen platform, a busy one
keeps its work and says so. **Independent test**: sw-01 to sw-11.

- [X] T024 [P] [US4] Journey tests sw-01 to sw-07 and sw-09 to sw-11 in `e2e/journeys/sw.journey.spec.ts` (two-platform account; chooser stubbed as auth-08 does; sw-01 also as an account holding one platform; sw-05 holds the stub sign-in past the 8 s lock and asserts where both tabs settle, the CRM's timeline check; sw-09 to sw-11 with an edit dialog holding a change, and separately a save held open by `route`, in the second tab; sw-11 asserts no request leaves); sw-08 as a shell proof step in `scripts/shell-test.sh`
  - 2026-12-12, on the build at :3006: sw-01 to sw-07 and sw-09 to sw-11, 10 of 10, with auth-08, auth-09, err-16, nav-15 and nat-22 (16 with the setup, 2.9 min). sw-05 waits until the switch lock is over 8 s old and two polls more: the first tab stays, sends nothing to sign-in, and follows once the hand-back lands. sw-04 hands the session back the way the chooser does (`window.opener.location.href`, then `window.close()`). sw-10 also answers the held save with a refusal (400): the tab still follows. sw-06 found a defect, fixed in `components/crm/user-menu.tsx` (see T031). sw-08 is step 9 of `scripts/shell-test.sh`'s touch test (and step 7 and 8 of the iOS and Android lists); the registry names that file as its proof.
- [X] T025 [P] [US4] Write `__tests__/lib/iblai/tenant-follow.test.ts` (`marksStale`, `mayFollow`, `staleWrite`) and `__tests__/lib/iblai/work-in-progress.test.ts` (`holdEdits`, `startRequest`, `isBusy`, `onIdle`, a failed request still ending its count) per contracts/platform-switch.md
  - Red first (the modules missing); 12 and 4 tests. A later test, "lets a read go without reading the session", came from the full suite: the refusal read `localStorage` on every CRM read, which broke `__tests__/hooks/use-members.test.tsx`; `staleWriteRefusal` now returns before reading for a GET.
- [X] T026 [US4] Implement `lib/iblai/tenant-follow.ts` and `lib/iblai/work-in-progress.ts`; add `hooks/use-holds-edits.ts`
  - `marksStale` takes `{ token, storedTenant, tabTenant }`, read on each check, not a `storage` event's `{ key, newValue }`: the sign-in landing writes its keys one by one, and a token written with the value it already had fires no event (research R8, contracts/platform-switch.md). `whileRunning(work)` beside `startRequest`; `changedFrom(opened, now)` beside `useHoldsEdits`.
- [X] T027 [US4] Add `components/house/switch-follow.tsx` (the follow on `marksStale` + `mayFollow`, polling every 2 s and on idle; the notice band with Go in the sample notice's style) and mount it in `app/(app)/platform/[tenantKey]/layout.tsx` under the top bar; remove the old follow effect from `providers/iblai-providers.tsx` (R8, R12, FR-S03, FR-S05)
  - The notice is an `<output>` with Go as an underlined text button, the sample notice's own button, rather than an outline button. Previews return before the shell, so they have no follow.
  - 2026-12-16: every check that said follow assigned `/` again (a write ending, a hold released, each poll), cancelling the navigation under way. sw-10 failed once on it in the full run (`waitForURL`: `net::ERR_ABORTED`, two navigations 5 ms apart), and with `/` held 5 s the tab never landed: nine navigations in the 30 s the test waited, each cancelled by the next. `leaver` (`lib/iblai/tenant-follow.ts`) follows once in 10 s, Go still at once; sw-10 now holds `/` for 5 s and counts one navigation.
- [X] T028 [US4] Count running requests: wrap `platformFetch` and `agentTurn` in `startRequest`, and read the CRM API's pending mutations from the store in `switch-follow.tsx`
  - `platformFetch` and `agentTurn` run in `whileRunning`; the follow counts the store's `crmApi` mutations with status `pending` and checks again when they drop to zero.
- [X] T029 [US4] Register unsaved edits with `useHoldsEdits(dirty)` in recruit's edit forms: audit with `rg -l 'useForm|onSubmit|<form' components app` and cover at least the prospect, school, activity and application dialogs, the inline fields, recruit's Settings tabs, the landing-page editor and the outbox draft editor (R12); list the audited files in the hand-over
  - `rg -l 'useForm|onSubmit|<form' components app` lists ten files. Holding edits: `person-dialog`, `organization-dialog`, `deal-dialog` (an edited flag: its draft fills itself), `lost-dialog`, `lead-sources-tab`, `pipelines-tab` (funnel and stage dialogs), `landing-page-dialog`. Not held: `person-link-user-dialog` (picks a user, holds no draft), `name-code-fields` (fields inside the funnel, stage and source dialogs, which hold), `components/landing/landing-form` (the public page's sign-up form, outside any platform tab). Beyond the grep, with no `<form>`: `activity-dialog`, `inline-field` (and the funnel editors' rows through it), the outbox's `follow-up-dialog`, the landing-page editor (`landing-pages/[slug]/page.tsx`) and Settings' Branding (both cards), Chief of Staff, Connectors (mail and finding), Schedule and saved searches. The About tab holds no form.
  - 2026-12-15: a sweep for text fields (`rg -l '<Input|<Textarea' components app`) found drafts this audit missed, now held: New tag's name and color, the timeline's quick log (`ActivityComposer`), the Chief of Staff's setup card, Recruit's set-up, voice, website and handoffs (compared as Save would store them, so a saved change doesn't hold the tab), and the application page's own date and notes fields. Not held: the lists' search boxes, the merge dialog's search, the fields and lessons editors (their values are the landing-page editor's, which holds). sw-09 now also holds a timeline's note and New tag's name. Settings' writes trim every string (`recruitWrite`), and Branding, Connectors' postal address and the Chief of Staff's name compared the raw draft, so a value saved with a trailing space held the tab for good; they compare trimmed now, as the new holders do (sw-10: a tab whose only edit is a space follows).
  - 2026-12-15, later: a tag's "Custom hex" (its card's color and New tag) passes a valid hex on as it is typed, so it holds only a partial one; sw-09 now also holds a tab with `#12` typed there, which followed on the build before. A swatch picked now puts its hex in the field even when the color stays the same, so that hold ends with the pick (001's tag-03, which failed before with `#12` left in the field).
- [X] T030 [US4] Refuse stale writes before sending in `lib/crm/api.ts` (base query) and `lib/iblai/platform.ts`, through `staleWrite`, failing with `switch.staleWrite` (R13, FR-S06), with unit tests in `__tests__/lib/crm/api.test.ts` and `__tests__/lib/iblai/platform.test.ts`
  - A refused write fails with `{ status: "STALE", detail }` before anything is sent: the CRM base query returns it, `platformFetch` throws it. sw-11 proves both on the build: Save branding and Create prospect each toast the switch's words, and no CRM or settings write leaves the tab.
- [X] T031 [US4] Set `showOrganizationsLink={!locked}` in `components/crm/user-menu.tsx` (FR-S01); update nav-15's journey assertion to match
  - Also `enableRbac={config.enableRBAC() || !isAdmin}`: with RBAC off (this build: `NEXT_PUBLIC_ENABLE_RBAC` unset), the SDK's `checkRbacPermission` lets everyone through, so every member's platform row opened the platform's settings (sw-06 failed for member, viewer, manager and inviter alike). A non-admin's row now follows the permissions the SDK's `TenantProvider` loads; an admin's menu keeps the build's setting, since the settings' API tab asks for `/apitokens/#list`, which the SDK never loads. Recorded in contracts/platform-switch.md and the spec's Waiting table.
- [X] T032 [P] [US4] Add `switch.notice`, `switch.go`, `switch.staleWrite` to `messages/en.json`; `pnpm copy:check`
  - `pnpm copy:check` passed (1743 strings, 220 files).

**Checkpoint**: sw-01 to sw-11, auth-08, auth-09, err-16 and nav-15 pass.

---

## Phase 7: Polish and cross-cutting

- [X] T033 Update feature 001's spec rows this feature changes (nav-15's and house-24's wording, the Waiting rows added here) once its session's edits are committed, or leave them to that session with this list (spec "Changes to feature 001")
  - nav-15 (Organizations for everyone, sw-01), err-16 (unless it holds work in progress, sw-09) and house-24 (the SDK's "Choose Your Plan", cred-14) in 001's acceptance scenarios; its Waiting table already holds the auto-recharge chip and the data layer's 402 retries. The "(none)" row has no 001 checkpoint to change.
- [X] T034 [P] Format (oxfmt) only the files this feature changed; `pnpm typecheck`, `rtk proxy ./node_modules/.bin/oxlint --max-warnings 0`, `pnpm format:check`, `pnpm copy:check`, `pnpm test:coverage`, `pnpm e2e:coverage`, `pnpm build`
  - oxfmt on the 56 changed code files (one needed it: `organization-dialog.tsx`); typecheck, oxlint (a `debugger` control file is flagged, so the empty output is a pass), format:check (371 files), copy:check, `pnpm test:coverage` (68 files, 865 tests; every changed `lib/` file at 100 % of lines: `api.ts`, `credits.ts`, `platform.ts`, `tenant-follow.ts`, `work-in-progress.ts`, `agent-turn.ts`), e2e:coverage and the build all pass.
- [X] T035 Run quickstart §3 against the build that would ship (the `cred`, `sw`, `auth`, `err`, `nav`, `house` and `smp` journeys) and §4's touch test; name the run in the hand-over
  - 2026-12-12, on the build at :3006 (made after the last code change; nothing under `app`, `components`, `lib`, `providers`, `store`, `messages` or `hooks` is newer): cred, sw, auth, err, nav, house and smp, 119 of 121 (17.3 min). Neither failure is this feature's: nav-20, the New tag dialog wipes a typed name when the tags list lands after it opened (its reset runs on `[open, defaultColor]`; a probe holding the list reproduces it; `tag-dialog.tsx` unchanged since 1271c97); nav-18, the platform now answers the conversation read for the made-up `e2e-session` with 400 "is not a valid UUID", logged whenever the read finishes before the test leaves (it passed on a rerun). §4's touch test, `npx @playwright/cli@latest`, headless Chrome, as the admin: Home, Prospects and Settings at 1440 and 390 each show the SDK's toast and, this platform having no paywall, cred-07's notice in place of the picker; no sideways scroll, no console error, no refused request.
  - 2026-12-15, both fixed: nav-20's cause is 001's new tag-11 (New tag resets only when it opens, its color the palette's next until one is picked), which failed on the build before the fix with the typed name read back `""`; nav-18 stands in for the transcript as conv-05 does, since the platform answers 400 “No conversation found for provided filters” to any id it doesn't hold, UUID-shaped or not.
- [X] T036 Report what was verified to the coordinator for the knowledge base (subagents don't write entries)
  - Saved by this session (not a subagent): `recruit/1797006344-session-check-403/spec-002-us4-switch.md`, seven facts (the RBAC row live and its admin trap, the row's "User Profile" dialog, no cookie sync on localhost, the state-read follow, the touch test's `alertdialog` wait, the tag dialog race, the conversation read's UUID check), with the touch step's `step.sh` and `config.json` as assets.

---

## Dependencies

- T001 → everything. T002 (answered 2026-12-11) settles T012 (the User-mode reading) and T013 (cred-07).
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
