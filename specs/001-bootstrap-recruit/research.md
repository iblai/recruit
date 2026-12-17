# Research: Bootstrap recruit from the first recruit

Phase 0 decisions for [plan.md](plan.md). Each settles an unknown of the Technical Context or a
choice the spec leaves to the plan. "The first recruit" is iblai/recruit at `c687339`; the facts it
carries are in [first-recruit-reference.md](first-recruit-reference.md).

## R1. How the code comes over

- **Decision**: port the first recruit module by module, each module conformed to the spec (its
  Changes and Waiting entries) before it merges. No bulk copy lands first, so nothing the
  constitution forbids is ever on the branch, and the constitution needs no port rule (spec,
  Assumptions).
- **Rationale**: the rebuild changes the first recruit's shape more than the CRM's port changed
  its own: six server routes move to the browser, the three extra catalogs go, skeletons become the
  spinner, about twenty browser-side lists move to the platform, and the SDK changes major version
  (R2). A copy-first port would merge each of those as carried behaviour and touch every module
  twice. The reference maps the first recruit's modules one to one, and its 211 source files (34k
  lines of app code, 7.4k of unit tests, 2.4k of journeys and scripts, 1k of Rust) port in the
  plan's slices.
- **Alternatives considered**: copy then refactor, as the CRM and the SIS did (needs the CRM's port
  rule in the constitution and keeps forbidden behaviour on the branch for several slices); base's
  starter and a rewrite of every feature (rewrites 34k lines to reach where the port starts).

## R2. The SDK pin, and what 3.x changes

- **Decision**: pin `@iblai/iblai-js` 3.12.0 exactly, the last 3.x release (published
  2026-12-03). The rebuild started on 3.5.0 (published 2026-12-01) and moved to 3.12.0 on
  2026-12-04 with no typecheck, unit or journey change; every journey runs on it (T166). The first
  recruit's 2.59.0 is not carried (no bulk copy, R1). A later upgrade, 4.x included, is a change
  of its own and re-runs every journey (constitution VI).
- **What 3.x changes against the spec**: on 3.1.0 every footer row opens one dialog named
  "Organization settings", Secrets and API replace Integrations, and the credit badge reaches
  Stripe only through its plan picker (memory `7f88f52b`). Scenarios nav-09, mem-07, house-22 and
  house-23 follow the SDK as shipped (Principle I): slice 1 confirmed the rows on 3.5.0 and
  updated those scenarios' wording in the spec, the journeys check them on the pin, and they find
  the dialog by its name, as the OS's journey 28 does.
- **SDK gaps**: the spec's waits (the "Organization" words, a dialog leaving the page
  unclickable, tokens in console logging, the voice hook under strict mode, the hard-coded `main`)
  are each checked against the pin (3.5.0 in slice 1, 3.12.0 since) and dropped from the list once
  it fixes them; none has gone on 3.12.0. The CRM found a sixth: the SDK's muted grey (`#717985`, 4.39:1
  on white) fails AA contrast. Slice 1's axe run checks it; while the pin still has it, recruit
  darkens its own copy of the style and the spec lists the wait, as the CRM did.
- **Alternatives considered**: 3.1.0, the CRM's pin (older, and recruit has no copied baseline to
  hold steady); 3.5.0, the first pin (3.12.0 changed nothing recruit relies on); 4.x (a new major,
  published from 2026-12-05, after the move); a caret range (the constitution requires an exact
  pin).

## R3. One server: the pages, the policy, the tools and the public side

- **Decision**: one Next.js 16 App Router app whose server holds only Principle II's three things:
  1. **The per-request content policy**: `proxy.ts` applies the SDK's nonce policy (`applyCsp`) to
     every page; `frame-ancestors 'none'` on the signed-in app; on `/chat/<platform>` the sites the
     platform listed; on `/p/<platform>/…` the ad-tag hosts when that platform set tags. For the
     last two it reads the platform's public settings once and forwards them to the page in a
     request header, so a public request reads them once; each answer is kept 60 seconds, as
     below. Static assets and the tool endpoints are outside its matcher. The root layout reads
     the nonce, so every page renders per request.
  2. **The tool endpoints**: two route handlers, `app/api/mcp/[tenantKey]/route.ts` (the Chief of
     Staff) and `app/api/mcp/[tenantKey]/recruit/route.ts` (Recruit) (R5).
  3. **The public side**: server components for `app/(public)/p/[tenantKey]/[slug]` and
     `app/(embed)/chat/[tenantKey]`, with `generateMetadata` (R6).
- **Public reads kept a minute** (constitution 3.1.0, rei, 2026-12-09): `lib/iblai/kept.ts` keeps
  each answer to the settings read and the form read in the server's memory for 60 seconds, by
  platform and by page, and shares a read under way; a read that fails is never kept, and no copy
  older than 60 seconds is served (the first recruit kept 60 seconds too, but served stale copies
  past them). Why: the DM throttles signed-out reads per address (`AnonRateThrottle`,
  `ANONYMOUS_THROTTLE_RATE` default 60/min, dm/v2@6f83450c0), and every visitor reads through
  the server's, so per-request reads let one burst of visitors spend the budget for all of them.
  Next's data cache can't hold them: `fetch`'s cache options have no effect in Proxy (Next 16),
  so the memory is per server instance. Rejected: a credential held on the server for these
  reads (a secret per platform), the platform keying the throttle per visitor or per platform
  (its decision and timeline), and a shared store (a database, which Principle II rules out).
- **Guard for FR-006**: every signed-in page is a client component, and the signed-in layout reads
  nothing on the server but the nonce. A unit test fails when a file under `app/(app)` reads
  cookies or headers (other than the nonce), fetches, or imports a server-only module, and when the
  app holds a route handler, server action or proxy beyond the three.
- **Deploy**: Vercel for staging and production, and a standalone container image for
  self-hosted platforms, as the first recruit and the CRM ship.
- **Rationale**: constitution 3.0.0 (rei, 2026-12-01): every page keeps the nonce policy the first
  recruit, the CRM and the SIS have; the server fetches nothing for a signed-in page.
- **Alternatives considered** (settled by rei): static pages with a fixed policy that allows inline
  scripts; a Vite build for the signed-in app with a strict static policy.

## R4. The six admin flows, in the browser

- **Decision**: each runs as the signed-in person with the SDK's session, making the platform calls
  the first recruit's route made (reference):
  - the Chief of Staff's and Recruit's setup, which mint each agent's key in the page and never
    store it
  - the sending agent's setup
  - Approve and send, Enrich and drafting a page, each one agent turn
  - keeping found students, including the CRM app's copy (the scope line's one exception)
- **Agent turns**: a turn opens a fresh session and goes through the SDK's chat transport, the
  socket the browser already uses for every chat; the HTTP chat endpoint the first recruit's server
  used (`/api/mentor/chat/`) is the fallback if the platform accepts recruit's origin on it.
- **Probes first** (Principle III; R14): before the slice that needs it, a probe proves that the
  platform's token, policy and agent routes answer recruit's origin with the session (setup), and
  that a one-shot turn completes from the browser (send, enrich, draft). Until a probe passes, its
  controls are hidden and say why (spec, Waiting on the Platform and the SDK).
- **Rationale**: none of those routes holds a secret; each forwarded the caller's token (memory
  `95303b58` and its later correction). The CRM's and SIS's browsers already
  reach the platform's API families cross-origin.

## R5. The tool endpoints

- **Decision**: port the first recruit's MCP module (`lib/mcp/protocol.ts`: Streamable HTTP in
  JSON mode, about 330 lines, unit-tested) and its two tool sets (28 tools and 4) as pure modules
  the route handlers call ([contracts/tool-endpoints.md](contracts/tool-endpoints.md)). No MCP SDK
  dependency: the module is small and tested, and the constitution adds a dependency only when
  nothing covers the need.
- **Changes** (FR-155, FR-132):
  - no settings cache and no module-level scope flag: each call reads the platform's settings and
    confirms the scope with the presented key
  - a budget in each call's context counts platform calls and stops the call with a message the
    agent can read; its size (300 by default) is set in slice 5 against the throwaway platform's
    heaviest real run
  - list_outreach_due and shortlist_found_students read through the platform's filters and paging,
    so a normal day fits the budget; the first recruit could make about 2,000 calls in one
  - both endpoints refuse a key whose platform is the community platform
  - Recruit's in-memory limit of 30 writes a minute goes; the platform limit is a wait
- **Alternatives considered**: the official MCP TypeScript SDK (a dependency for what a tested
  330-line module already does); one endpoint serving both tool sets (the two agents hold different
  keys and must never reach each other's tools).

## R6. The public side

- **Decision**: server components render the landing page, the event, the taster course and the
  chat from the platform's public reads (the web form, and the settings the proxy forwarded).
  `generateMetadata` gives each page its title, description and image, and marks an unavailable page
  and every chat page noindex. A platform failure renders "This page can’t load right now…",
  distinct from "This page is not available". The form posts from the visitor's browser to the
  platform's public route, as in the first recruit. On `main` the sample module answers on the
  server, and the page's form and chat send nothing.
- **Alternatives considered**: the first recruit's 60-second cache with a stale fallback (the
  constitution's "keeping nothing between requests", and Principle III).

## R7. English only, and the copy check

- **Decision**: one `messages/en.json` through next-intl, the SDK's components pinned to English the
  way the rebuilt CRM pins them, and the rebuilt CRM's `scripts/check-copy.mjs` as
  `pnpm copy:check`, with recruit's banned words ("tenant", and "organization" for the platform). No
  baseline file: the CRM's held its carried copy, and recruit starts clean (R1).
- The first recruit's Spanish, French and Chinese catalogs, its locale module and its reads of the
  visitor's language are not ported.

## R8. Checkpoints and the journey registry

- **Decision**: one Playwright test per checkpoint id (`<prefix>-NN: <title>`), registered in
  `e2e/coverage.json`. The rebuilt CRM's `e2e/scripts/check-journey-coverage.mjs` checks the ids
  both ways against spec.md, each journey's routes against the route inventory, the density floor
  (six checkpoints per 1,000 app lines) and line reach (95 % or more)
  ([contracts/journey-registry.md](contracts/journey-registry.md)). Journeys run axe-core on every
  page they visit (a11y-12) and fail a visit that logs a console error (con-01).
- **Rationale**: the spec gives every scenario a unique id (731), and the CRM's checker already
  does the rest.

## R9. The coverage gate

- **Decision**: constitution VI as the SIS reads it: Vitest with v8 coverage over
  `vitest.config.ts` `coverage.include` at 95 % of lines or more: every pure module (`lib/**`), the
  two tool sets and the MCP module, the sample responder, the public side's data and metadata, and
  the proxy's policy builder. Pages and components are proven by their journeys, whose line reach
  the registry check holds at 95 % or more. The first recruit's 7.4k lines of unit tests port with
  their modules.
- **Alternatives considered**: the CRM's per-touched-file gate (`check-test-coverage.sh`), which is
  the CRM's Principle VI, not recruit's.

## R10. Running the journeys

- **Decision**: locally, against the build that would ship, with the run named in the hand-over
  (constitution VI; no pull-request journey run). The platform must reach recruit's tool endpoints
  over https, so the agents' journeys run the build behind a public https tunnel or against the
  staging deployment ([quickstart.md](quickstart.md)).
- **Accounts by script**: the rebuilt CRM's `e2e/create-accounts.mjs`, adapted: an admin, a member
  for each CRM role the platform lets a journey hold, and a user holding only the community
  platform (made once by sign-up, as the SIS does), on recruit's throwaway platform. Records are
  `E2E`-prefixed and swept after the run.
- **Third-party stand-ins** (FR-272): a test-only MCP server in `e2e/stand-ins/` offers the seven
  Apify scrapers' shapes (synthetic public posts and profiles) and a mail tool that records what it
  is asked to send. It runs beside the journeys behind the same tunnel, and the accounts script
  registers it as connectors on the throwaway platform. It never ships with recruit's server.
- **Not ported**: the first recruit's development-only `__sample__` pages; the checkpoints that ran
  on them (P1, P3, P4) now run on throwaway-platform pages.

## R11. Email consent and quiet hours

- **Consent**: the prospect's metadata holds `email_consent` (true or false), `email_consent_at` and
  `email_consent_by` (`form`, `chat`, or the staff member's id); `sms_consent` stays.
  - A page's form records it with a system question every recruit page carries: key
    `email_consent`, a checkbox mapped to the prospect's metadata, which the public form sends
    checked and the editor shows admins as a locked row. The platform files it with the submission,
    filling it only where it is empty.
  - Recruit's sign-up and inquiry tools set it for the email the visitor gave, only where it is
    empty.
  - Staff set it to Yes or No on the prospect. No other tool sets it (FR-154).
- **Quiet hours**: `apps.recruit.timeZone` (an IANA zone, with no default) and
  `apps.recruit.sendWindow` (8:00 to 21:00 by default). Approve and send, one or a batch, checks the
  window in the school's zone at the press and refuses outside it with when it opens; a hand send
  shows the same warning. Until the time zone is set, Approve and send, daily outreach and saved
  searches ask for it first, rather than guessing a zone.
- **Rationale**: the platform's public form files only declared questions, and the visitor holds no
  credential, so consent rides on the submission itself; a missing zone fails loudly
  (Principle III).
- **Alternatives considered**: deriving consent at send time from submissions and chat notes (more
  reads per person, and no record a person can read or change); a visible checkbox (adds a control
  the spec does not ask for, and changes FR-175's meaning).

## R12. Repository and identity

- **Decision**: this directory becomes the repository, with the first recruit's identity: the name
  "ibl.ai/recruit" (the native app "Recruit"), the sign-in app `mentor`, the scheme
  `iblai-recruit`, and the identifier `ai.ibl.recruit`. It lives in iblai/recruit on a `revamp`
  branch, and reaches `main` by `git merge -s ours --allow-unrelated-histories` and a fast-forward
  when the maintainer releases it, as the CRM plans. The first recruit's `feat/recruit-agent`
  (pushed, no pull request) is the reference and is not merged. The first release is 0.2.0, one
  step above `main`'s 0.1.0; iblai/recruit has no tags.
- **Alternatives considered**: a new identity (a new sign-in entry, scheme and store listings, for
  no user benefit).

## R13. The community sample

- **Decision**: port the first recruit's sample (`lib/recruit/sample/*`, `lib/recruit/demo-data.ts`)
  and extend it to answer every read recruit adds (FR-220): recruit's settings, Needs you's
  markers, Conversations and a transcript, the scoreboard's reads, Recruit's page, the board, and
  the public form and its pages. The sample sits in front of the scope check, as in the first
  recruit; a sample write opens the upgrade dialog with no toast. Each slice adds the sample
  answers for the reads it adds (constitution II); the sample's own journeys run in slice 8.

## R14. Probes

- **Decision**: `pnpm probe`, a script run against the target platform, never a route. It checks the
  app scope (the overview's echo), keys limited by role, the board, member search, the public form
  read and submit, an agent turn and the token routes from recruit's origin, and the platform
  reaching an https tool endpoint. Each slice runs the probes its features rely on before it
  starts (Principle III), and the result goes in the hand-over.

## R15. The native shell

- **Decision**: port `src-tauri/` with the spec's changes: ibl.ai allowed in the window, the SDK's
  network check answered, the offline notice from the catalog, icons of 192, 512 and 1024 pixels
  with one theme color, the iOS URL scheme committed. The app reads the platform lock
  (`get_locked_tenant`) and the purchase flag (`allow_in_app_purchase`) at start, and shows the
  SDK's restriction notice on an iOS build without in-app purchase. The first recruit's shell smoke
  and touch scripts come with it; the desktop app is proven in a macOS VM.

## R16. The page-load measure

- **Decision**: SC-010 is measured unthrottled in the staging touch test, as the CRM measures its
  own.

## R17. A session the platform has ended

- **Decision** (rei, 2026-12-12): a 403 from the DM first asks whether the session holds, as the
  CRM (crm@fcc748b) and the SIS do. The DM answers an expired or revoked token 403
  `{"detail":"Invalid token."}` on its default-class views, where session authentication comes
  first and sends no challenge: every CRM view and the platform reads. Only views that challenge
  first answer 401. `lib/iblai/session-check.ts` asks one of those,
  `GET <dm>/api/ai-mentor/orgs/<platform>/users/<username>/recently-accessed-mentors/`, with the
  session's token, no cookies and a ten-second limit:
  - a 401 signs in again, once a page, with logout, forced past the SDK's skip for a sign-in newer
    than the last sign-out, which a revoked token's stored dates would trip;
  - any other answer, or none, leaves the refusal standing;
  - refusals that arrive together share one ask.

  The CRM client's base query, `platformFetch`, the data layer's `403` handler and
  `TenantProvider`'s `onAuthFailure`, before the 403 notice, ask it.
- **Rationale**: FR-010. Before this, a session that ended mid-use left every read on "You don’t
  have permission to do that", and a failed join went to `/error/403`.
- **Cost**: one request per refusal; a genuine refusal shows as before, one round trip later.
- **Proof**: auth-21 (a 403 "Invalid token." and the check's 401 send the page through sign-in
  once, with `redirect-to` naming it); err-13 is the control (a live session's refused write keeps
  its message).
- **Alternatives considered**: treating every 403 as an ended session (a real refusal would sign
  the user out); matching the 403's "Invalid token." text (the SDK's generated client hands its
  handler an empty body); waiting for the DM to answer 401 (iblai-platform#3111, Waiting on the
  Platform and the SDK). Remove the module and its four call sites when that ships.
