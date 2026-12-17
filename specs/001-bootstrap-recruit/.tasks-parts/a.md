---
description: "Task list for 001-bootstrap-recruit: port the first recruit module by module, each module conformed to the spec before it merges"
---

# Tasks: Bootstrap recruit from the first recruit

**Input**: design documents in `specs/001-bootstrap-recruit/`: plan.md, spec.md, research.md,
data-model.md, contracts/, quickstart.md, first-recruit-reference.md

**Tests**: required. FR-270 makes every acceptance scenario one Playwright checkpoint (730 ids),
the request asked that every path be tested, and constitution VI gates every change on the pure and
server modules at ≥ 95 % of lines and the journeys' line reach at ≥ 95 % (research R8, R9). Each
story phase writes its journey and its unit tests before its code.

**Organization**: one phase per user story, in plan.md's nine slices (each ends green), not
strictly by priority: slice 1 carries the cross-cutting stories US14–US16, US22 and US23 beside
sign-in and the shell. Each phase header gives the story's priority and slice.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story from spec.md (US1–US26)

## Conventions for every task

- **Port, conformed** (research R1): a task that ports a module copies it from iblai/recruit at
  `c687339` (`git show c687339:<path>`) to the same path here, then makes the changes the task
  lists before anything merges; nothing unconformed lands. Paths are the same in both repositories
  unless a task says otherwise. The facts a port needs are in first-recruit-reference.md, cited by
  section ("reference: <section>").
- **Unit tests**: under `__tests__/`, mirroring the source path for new tests; the first recruit's
  tests (`__tests__/<name>.test.ts`) keep their names. Every file in `vitest.config.ts`
  `coverage.include` stays at ≥ 95 % of lines (R9).
- **Journeys**: one test per checkpoint id, titled `<id>: …`, in
  `e2e/journeys/<prefix>.journey.spec.ts`, registered in `e2e/coverage.json` in the same change
  (contracts/journey-registry.md). A scenario that cites two ids is two tests. Records a journey
  makes are `E2E`-named and swept after the run. The fixture of T011 runs axe and fails on a console
  error on every page.
- **Waiting**: a checkpoint whose feature waits on the platform or the SDK is `test.fixme` with its
  reason and `"status": "pending"` in the registry, and its row stays in spec.md's "Waiting on the
  Platform and the SDK" (T023).
- **Sample answers**: a task that adds a read adds its answer to the sample in the same change
  (constitution II; R13).
- **Copy**: every string a task adds is a key in `messages/en.json`; `pnpm copy:check` passes.
- **Probes**: a phase whose features rely on a probe (R14) runs `pnpm probe` first and records the
  result in the hand-over; a failing probe keeps its feature hidden, saying why.
- **Commits**: agents never commit; the maintainer commits and pushes.
- **Done**: a phase is done when quickstart §2's gates pass and its journeys pass locally against
  the build that would ship, with the run named in the hand-over (constitution VI).
- **(maintainer)**: the task needs rei: a decision, a credential, a Mac or a device.

---

## Phase 1: Setup (the repository and the platform)

**Purpose**: an empty, building Next.js app with recruit's identity, and a throwaway platform to
run against.

- [ ] T001 Prepare the repository at the workspace root of this checkout for iblai/recruit's `revamp` branch (R12): `git init -b revamp`, the iblai/recruit remote, and `.gitignore` (node_modules, .next, .env*, iblai.env, e2e/.env.development, e2e/.auth, test-results, playwright-report, src-tauri/target); the maintainer makes the root commit and pushes
- [ ] T002 Create `package.json` from the first recruit's (plan, Technical Context): name `ibl-recruit`, version `0.1.0` (the release makes it 0.2.0, R12), Node ≥ 22, pnpm 12; the carried dependencies with `@iblai/iblai-js` exactly `3.5.0` (R2) and `@tauri-apps/plugin-opener` dropped unless T022 finds an importer; dev dependencies carried plus `@axe-core/playwright` and `husky`; the carried scripts (reference: Stack, configuration and operations) plus `copy:check`, `test:coverage`, `e2e:coverage`, `e2e:accounts`, `e2e:stand-ins` and `probe`
- [ ] T003 [P] Port the root configuration: `tsconfig.json`, `next.config.ts` (`output: "standalone"` unless on Vercel; React strict mode off only while spec.md lists the voice-hook wait), `postcss.config.mjs`, `.oxlintrc.json`, `.oxfmtrc.json`, `components.json`, `pnpm-workspace.yaml`, `.tool-versions` (Node 22, pnpm 12), `vercel.json`, `.vercelignore`, `Dockerfile`, `.dockerignore` and `.env.example` (public keys only)
- [ ] T004 [P] Port `app/globals.css`, `app/iblai-styles.css` and the root `app/layout.tsx` (fonts, the title template "%s · ibl.ai/recruit", the viewport with `viewport-fit=cover`, the safe-area shell height; reference: Sign-in, storage and the shell); the layout reads the request's nonce and nothing else (R3)
- [ ] T005 (maintainer) Create the throwaway platform's `iblai.env` with `/iblai-vibe-connect --origin http://localhost:3000` from an empty directory and move it here unprinted; the platform has role-based access on and accepts localhost, the tunnel host and staging as sign-in returns (quickstart, Prerequisites)
- [ ] T006 (maintainer) Create recruit's staging Vercel project and the public https tunnel the agents' journeys use, the project matching `vercel.json` (quickstart, Prerequisites; R10)
- [ ] T007 Run `pnpm install` to write `pnpm-lock.yaml`, then `pnpm build` on the scaffold: it builds with no route but the root layout

---

## Phase 2: Foundational (gates, test infrastructure, the policy, the client, the sample, the shell frame)

**Purpose**: what every story builds on. No story phase starts before this one ends.

### Gates and test infrastructure

- [ ] T008 Write `vitest.config.ts`: tests in `__tests__/**/*.test.{ts,tsx}`, v8 coverage over `coverage.include` (`lib/**`, `proxy.ts`'s policy builder, the MCP modules, the sample, the public side's data and metadata), the line threshold at 95 %; `pnpm test:coverage` runs it (R9)
- [ ] T009 [P] Port the rebuilt CRM's `scripts/check-copy.mjs` (vibeapps-new/crm at `3d4d3fc`) as `pnpm copy:check` over `messages/en.json`: a key used but missing, an empty value, "tenant", "organization" naming the platform, an ASCII apostrophe; no baseline file (R7; FR-241)
- [ ] T010 [P] Wire next-intl to the one catalog, `messages/en.json`, pinned to `en`, and pin the SDK's components to English the way the rebuilt CRM does; no language detection, cookie or profile sync (R7; FR-240)
- [ ] T011 [P] Write `e2e/playwright.config.ts` (desktop Chrome; a 390 × 844 project for the phone journeys; the base address from the environment; the run against `pnpm build && pnpm start`), `e2e/auth.setup.ts` (each account signed in through the real sign-in app) and `e2e/fixtures/test.ts`, whose `test` runs axe-core on every page a test visits and fails on a WCAG 2.1 AA violation or a console error (R8; a11y-12, con-01)
- [ ] T012 [P] Port the rebuilt CRM's `e2e/scripts/check-journey-coverage.mjs` as `pnpm e2e:coverage`: spec.md's ids against `e2e/coverage.json` and the tests' titles, both ways; each journey's routes against spec.md's route inventory; the density floor; the line reach of 95 %; run inside `pnpm test` (contracts/journey-registry.md)
- [ ] T013 [P] Port the rebuilt CRM's `e2e/create-accounts.mjs` as `pnpm e2e:accounts`: an admin, a member for each CRM role the platform lets a journey hold, and a user holding only the community platform (made once by sign-up), written to `e2e/.env.development` unprinted (R10; FR-271)
- [ ] T014 [P] Build the test-only stand-ins in `e2e/stand-ins/server.mjs` and `e2e/stand-ins/fixtures/`: an MCP server (Streamable HTTP, JSON) naming the seven Apify scrapers' tools (reference: Channels) that return synthetic public posts and profiles, and a mail tool that records what it is asked to send; `pnpm e2e:stand-ins` starts it behind the tunnel, and `e2e/create-accounts.mjs` registers it as connectors on the throwaway platform (R10; FR-272)
- [ ] T015 [P] Write `scripts/probe.mjs` as `pnpm probe`: each probe of R14 against the platform in `iblai.env`, one pass or fail line per probe and no secret printed (contracts/platform-api.md, "probe")
- [ ] T016 Write `__tests__/server-shape.test.ts`: it fails when a file under `app/(app)` reads cookies or headers, fetches, or imports server-only code, and when any route handler, server action or proxy exists beyond `proxy.ts`, `app/api/mcp/[tenantKey]/route.ts`, `app/api/mcp/[tenantKey]/recruit/route.ts` and the public side's two pages (R3; FR-006)
- [ ] T017 [P] Add the gates to `.github/workflows/ci.yml` (typecheck, lint, format:check, copy:check, test:coverage, build on every pull request; no journey run, constitution VI) and a husky pre-push hook in `.husky/pre-push` running the same gates, as the rebuilt CRM does

### The policy, the client, the sample and the shell frame

- [ ] T018 Write `proxy.ts` and its pure builder `lib/security/policy.ts` (contracts/public-side.md; R3; FR-006, FR-104, FR-016): the SDK's `applyCsp` nonce policy on every page, enforced outside development; `frame-ancestors 'none'` on the signed-in app; on `/chat/<platform>` `'self'` plus data-model.md Recruit's settings.websiteOrigins; on `/p/<platform>/…` the ad-tag hosts (reference: Ad tags) when data-model.md Recruit's settings.googleTagId or Recruit's settings.metaPixelId is set; the platform's public settings read once per request with no cache and forwarded to the page in a request header; static files and `/api/mcp` outside the matcher
- [ ] T019 Port the sign-in and platform plumbing, conformed: `lib/iblai/config.ts` (one configured address for every return, FR-017; the defaults in reference: Stack, configuration and operations), `lib/iblai/tenant.ts`, `lib/iblai/auth-utils.ts` (no sign-in hop), `lib/iblai/sso-redirect.ts`, `providers/iblai-providers.tsx` (the SDK's token log lines muted, FR-016), `store/iblai-store.ts` and `hooks/use-session.ts`; the device keys only as data-model.md "On the device" lists them
- [ ] T020 Port the CRM client, conformed: `lib/crm/api.ts`, `lib/crm/types.ts`, `lib/crm/app.ts`, `lib/crm/format.ts` and `lib/crm/errors.ts` (from `components/crm/people/crm-error.ts`): `app=recruit` on every call; the scope confirmed by the overview's echo before the first list of a visit and kept per platform in memory, never across platforms (FR-005, err-11); 401 signs in again; "Network error — check your connection."; "You don’t have permission to do that" for a 403; English formats for dates, numbers and amounts (FR-242); reference: Records, fields and the platform's CRM rules
- [ ] T021 Port the sample seam, conformed: `lib/recruit/sample/mode.ts` (everyone on `main`), `lib/recruit/sample/respond.ts`, `lib/recruit/sample/data.ts`, `lib/recruit/demo-data.ts` and `scripts/seed-demo.ts`; a sample write opens the upgrade dialog with no toast (FR-220, FR-221; R13; reference: The sample's answers); the stories add their answers
- [ ] T022 Port the shell frame the stories build on: `app/(app)/platform/[tenantKey]/layout.tsx` (the gates: first run, scope, the admin gate of reference: The admin gate; Admin mode), `components/crm/top-bar.tsx`, `components/crm/app-sidebar.tsx` (the SDK's `SidebarProvider` → `PlatformSidebar` + `SidebarInset`, rows per FR-014), `components/crm/admin-mode.tsx`, `components/crm/admin-mode-switch.tsx`, `components/crm/page-header.tsx`, `components/crm/scope-gate.tsx` and `components/loading-screen.tsx` (the SDK spinner alone, the text its accessible name; FR-251); confirm which first-recruit dependencies 3.5.0 still needs (T002)
- [ ] T023 Check the SDK at 3.5.0 (R2): confirm the footer's rows and dialog and the credit badge, and reword spec.md's nav-09, mem-07, house-22 and house-23 to the SDK as shipped; check each SDK row of spec.md's Waiting table against 3.5.0 and drop the fixed ones; run axe on the shell for the muted grey and, if it still fails, darken recruit's copy in `app/iblai-styles.css` and add its Waiting row; keep the Waiting table current through every later phase
- [ ] T024 Run `pnpm probe` against the throwaway platform and record each probe's result in the hand-over; rows of spec.md's Waiting table follow the results (R14)

**Checkpoint**: the gates pass on the scaffold, the probes are recorded, and the registry check runs
with no journey yet.

---
