# Implementation Plan: Bootstrap recruit from the first recruit

**Branch**: `001-bootstrap-recruit` (nominal: the work lives on iblai/recruit's `revamp` branch,
research R12) | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-bootstrap-recruit/spec.md`

## Summary

Rebuild recruit by porting the first recruit (iblai/recruit at `c687339`) module by module, each
module conformed to the spec before it merges (research R1). It keeps the first recruit's routes,
identity, agents and native shell, and the spec's 26 stories and 731 checkpoints define done.

Constitution 3.1.0 governs it:

- recruit's one server holds three things: the per-request content policy on every page, the
  agents' tool endpoints, and the public side (R3), which keeps each public read a minute; a
  signed-in page fetches nothing on the server
- every record comes from the platform's production routes, and lists, counts and order come from
  the platform (contracts/platform-api.md); what waits on the platform stays out, listed in the spec
- English only, from one catalog, with the SDK pinned to English (R7)
- the spinner alone for loading, the SDK as shipped (3.12.0, R2), WCAG 2.1 AA checked by axe in
  every journey
- outreach only with consent and inside the school's quiet hours, and the carve-out for people
  found in public exactly as constitution VII words it (R11)
- done means the gates, pure modules at 95 % of lines, journey line reach at 95 %, and the
  journeys run locally against the build that would ship, named in the hand-over (R8 to R10)

[research.md](research.md) settles the port, the SDK pin, the server's shape, the six admin flows
in the browser, the tool endpoints, the public side, the copy check, the registry, the coverage
gate, how the journeys run, consent and quiet hours, the repository, the sample, the probes, the
shell and the page-load measure.

Work proceeds in slices that each end green (quickstart). Each adds the sample answers for the
reads it adds (R13) and runs the probes its features rely on first (R14):

1. The scaffold, the gates, the policy and the shell: sign-in, errors, ⌘K, notifications, the
   team, accessibility and English (US1, US2, US14, US15, US16, US22, US23)
2. Prospects, schools, activities and tags (US3, US5, US8, US20)
3. Applications and funnels, the Funnel dashboard, and Settings' funnels and sources (US4, US7,
   US13)
4. Landing pages and the public side, events and taster courses, branding and ad tags (US6, US18,
   US21)
5. The Chief of Staff and its tool endpoint, Needs you, outreach and the sending agent (US9, US11,
   US12)
6. Recruit, its tool endpoint and the public chat; Conversations and the Scoreboard (US10, US19)
7. Finding students and enrichment (US17)
8. The community platform and the house flows; phones (US25, US24)
9. The native apps (US26)

No platform or SDK change runs beside them: what would need one stays out, listed under the spec's
"Waiting on the Platform and the SDK".

## Technical Context

**Language/Version**: TypeScript 7 on Node ≥ 22 with pnpm 12; Rust (stable) for the native shell.

**Primary Dependencies**:

- Carried from the first recruit: Next.js 16 (App Router) and React 19; `@iblai/iblai-js` pinned
  exactly at 3.12.0 (R2); next-intl 4; Redux Toolkit and React Redux (the SDK's store); Base UI with
  shadcn/ui, Tailwind 4, class-variance-authority, clsx, tailwind-merge and tw-animate-css;
  dnd-kit (the board and stage order); recharts (Funnel); cmdk (⌘K); date-fns, sonner and
  lucide-react; LiveKit (the SDK's voice and video peers); Tauri 2 with the opener and os plugins.
- Dev, carried: Vitest 5, Playwright, oxlint, oxfmt, tsx, dotenv, cross-env, the Tauri CLI.
- Added, dev-only: `@axe-core/playwright` (axe on every journey page, Principle I). Taken from the
  rebuilt CRM: the copy check, the journey-registry check and the accounts script (R7, R8, R10).

**Storage**: none of its own (Principle II). Records live in the platform's CRM, settings in the
platform's metadata, agents on the platform. The device keeps only the SDK's session, Admin or User
mode per platform, the panel and brief toggles, the applications view, the ad-tag choice on public
pages, the first-run marker and the sidebar state ([data-model.md](data-model.md)).

**Testing**:

- Vitest 5 with v8 coverage at 95 % of lines over every pure module and recruit's server modules
  (R9), plus the server-shape guard (R3) and the registry check (R8) in `pnpm test`.
- Playwright journey files (36 journeys, 731 checkpoints, the phone journey at 390 × 844) as the
  written steps of a Claude-driven Chrome pass through `claude --chrome`, never run: the pass
  drives the touched checkpoints and a page smoke as an admin and a member against the build that
  would ship on a throwaway platform, with stand-ins for Apify and the mail connector (R10), in
  one Chrome profile per test account.
- For the shell, `cargo test`, the smoke test and a touch test per OS, and the desktop app in a
  macOS VM.

**Target Platform**:

- Web: evergreen desktop and mobile browsers; Vercel for staging and production (the hosted
  address is a deployment decision), and a container image for self-hosted platforms.
- Native shells: macOS ≥ 10.15, Windows 10+, Linux (AppImage), iOS ≥ 15, Android ≥ 7 (API 24).

**Project Type**: a Next.js web app whose server holds only Principle II's three things, plus the
Tauri shell project.

**Performance Goals**: every signed-in page's content within 3 s and a public page within 2 s,
unthrottled in the staging touch test (SC-010, R16); each tool call within its budget of platform
calls (R5).

**Constraints**:

- Production platform routes only; a gap is listed and its feature stays out.
- English only: one catalog, the SDK pinned to English, the copy check.
- WCAG 2.1 AA on every page, contrast included; spinner-only loading.
- A nonce policy on every page; the signed-in app refuses framing; the chat only in listed sites.
- No records in device storage, logs or third parties; no tokens in logs; the agents' keys never
  stored by recruit.
- Outreach only with consent, inside quiet hours, and on a person's press.

**Scale/Scope**:

- 26 stories, 36 journeys, 731 checkpoints, 108 functional requirements, 25 signed-in page routes,
  2 public routes and 2 tool endpoints.
- To port from the first recruit: 211 source files (34k lines of app code), 7.4k lines of unit
  tests, 2.4k lines of journeys and scripts, 1k lines of Rust, and 301 English message keys.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._ (Constitution v3.1.0)

| Principle                          | What this plan does                                                                                                                                                                                                                                                                                                                                                  | Before research | After design |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------ |
| I. Looks and behaves like the OS   | the SDK shell as shipped (3.12.0, footer per R2); spinner-only loading; first run inside the shell; WCAG AA with axe in every journey; each local SDK workaround listed in the spec and checked against 3.12.0                                                                                                                                                       | PASS            | PASS         |
| II. Existing endpoints, one server | every call to a production route (contracts/platform-api.md), none written or changed; the server holds exactly the policy, the two tool endpoints and the public side, guarded by a test (R3); lists, counts and order from the platform; the sample answers every read (R13); the public addresses name the platform outside `/platform/[tenantKey]`, as II allows | PASS            | PASS         |
| III. Fail loudly, never fake       | probes before each slice's features (R14); errors where the user acted, never an empty list or a zero; the scope confirmed before the first list; a missing time zone asks rather than guesses (R11); the sample is the one stand-in                                                                                                                                 | PASS            | PASS         |
| IV. Student records stay private   | sessions from the SDK and the sign-in app; each agent's key minted in the page and never stored (R4); the public side holds no credential; no records on the device, in logs or with the ad tags; synthetic fixtures; `E2E` records swept; admin surfaces need admin AND Admin mode except on `main`                                                                 | PASS            | PASS         |
| V. One vocabulary, in English      | one English catalog; the SDK pinned to English; `pnpm copy:check` with recruit's banned words (R7); "platform" for what users sign in to; a wrong SDK word stays, listed                                                                                                                                                                                             | PASS            | PASS         |
| VI. Done means proven end to end   | the six gates; pure and server modules at 95 % of lines (R9); checkpoints driven in a Claude-driven Chrome pass against the build that would ship and named in the hand-over (R8, R10), the journey gate's line reach at 95 %; shell smoke; the desktop app in a macOS VM; an SDK upgrade's pass treats every page with an SDK component as touched                  | PASS            | PASS         |
| VII. Staff stay in charge          | the agents' AI notice, no decisions, sourced answers and handoffs; consent and quiet hours enforced at Approve and send (R11); the found-people carve-out as worded; every message and page waits for a person's press                                                                                                                                               | PASS            | PASS         |
| Platform & Stack                   | Next.js App Router, TypeScript, exact SDK pin, next-intl, Vitest, Playwright, pnpm; one dev-only addition (axe-core), which nothing else covers; every CRM call with `app=recruit` but the CRM app's copy; the shell loads the deployed host with no dev hook; e2e on a throwaway platform, `main` only for the sample's journeys                                    | PASS            | PASS         |
| Development workflow               | Spec Kit end to end; the plan names its platform routes, its tools and its sample answers (contracts/, data-model.md); gaps go under the spec's "Waiting on the Platform and the SDK"; no paired checkout, since no platform or SDK change is made                                                                                                                   | PASS            | PASS         |

No violation, re-checked against 3.0.0 on 2026-12-01 after Phase 1. Complexity Tracking is empty.
Re-checked against 3.1.0 on 2026-12-09: II now lets the public side keep each answer to a public
read a minute, and the plan keeps it in the server's memory and nothing else (R3): no violation.

## Project Structure

### Documentation (this feature)

```text
specs/001-bootstrap-recruit/
├── spec.md                       # what recruit does (26 stories, 731 checkpoints)
├── first-recruit-reference.md    # the first recruit's implementation facts, folded in
├── plan.md                       # this file
├── research.md                   # Phase 0 decisions (R1–R16)
├── data-model.md                 # records, settings, markers, state, device, sample
├── quickstart.md                 # how to prove it end to end
├── contracts/
│   ├── routes.md                 # every address, parameter and hand-off
│   ├── platform-api.md           # the platform routes used, and the probes
│   ├── tool-endpoints.md         # the two MCP servers and their tools
│   ├── public-side.md            # the per-request policy, /p, /chat, the launcher
│   ├── journey-registry.md       # ids, titles, coverage.json, the check
│   └── native-links.md           # the window, schemes, returns, lock and purchase
├── checklists/requirements.md
└── tasks.md                      # /speckit-tasks, not this command
```

### Source Code (repository root)

```text
app/
├── layout.tsx · not-found.tsx
├── (app)/                         # the signed-in app: client pages (R3)
│   ├── page.tsx · error/[code]/ · sso-login-complete/ · mobile-sso-login/
│   └── platform/[tenantKey]/
│       ├── layout.tsx             # gates, Admin mode, the shell, the Chief of Staff panel
│       ├── page.tsx               # Home
│       ├── dashboard/ · prospects/ · schools/ · applications/   # lists, and [id]/
│       ├── activities/ · tags/ · landing-pages/[slug]/ · needs-you/
│       ├── conversations/[sessionId]/ · scoreboard/ · recruit/ · settings/
│       └── notifications/[[...id]]/ · onboarding/[[...agentId]]/ · admin/users/
├── (public)/p/[tenantKey]/[slug]/ # the public side
├── (embed)/chat/[tenantKey]/      # the public chat
└── api/mcp/[tenantKey]/route.ts · api/mcp/[tenantKey]/recruit/route.ts   # the tool endpoints
proxy.ts                           # the per-request content policy
components/                        # crm/ · recruit/ · house/ · landing/ · chat/ · ui/
lib/
├── crm/                           # the CRM client, types, scope, format, errors, sample/
├── recruit/                       # fields, vocabulary, outreach, follow-ups, outbox, found,
│                                  #   connectors, schedule, scoreboard, landing pages, ad tags,
│                                  #   settings, agents' setup, consent and quiet hours
├── mcp/                           # protocol, the Chief of Staff's tools, Recruit's tools
└── iblai/                         # config, platform resolution, sign-in helpers, house journeys
hooks/ · providers/ · store/
messages/en.json                   # the one catalog
public/                            # embed.js · sw.js · manifest.webmanifest · icons (static files)
__tests__/                         # unit tests, the server-shape guard
e2e/                               # journeys/, page-objects/, fixtures/, stand-ins/, scripts/,
                                   #   coverage.json, create-accounts.mjs, playwright.config.ts
scripts/                           # check-copy.mjs, probe.mjs, shell tests, seed-demo
src-tauri/                         # the native shell; gen/android and gen/apple committed
.github/workflows/                 # the gates, the shell check, release builds
```

**Structure Decision**: one Next.js app whose server holds only Principle II's three things (the
policy, the tool endpoints, the public side), plus the Tauri shell project. It keeps the first
recruit's layout directory for directory, so each slice ports its modules where the reference names
them, and the registry's routes map onto the route inventory one to one.

## Complexity Tracking

No constitution violations to justify.
