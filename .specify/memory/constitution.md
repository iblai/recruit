<!--
Sync Impact Report
Version change: template → 1.0.0 (first ratification)
Modified principles: none (first version)
Added sections: Core Principles I–VII, Platform & Stack Constraints, Development Workflow,
Governance
Removed sections: none
Deferred placeholders: none
Follow-up: the workspace CLAUDE.md's exception to "i18n is not optional" names only the CRM and
SIS; Principle V needs it to name recruit too (the maintainer writes that line).
-->

# Recruit Constitution

Recruit is a student-recruitment app for universities, K-12 schools and other organizations that
recruit students, built on the ibl.ai SDK. It is a single-page app on the ibl.ai platform: every
record lives in the DM's CRM app, its agent is a platform agent, and its one piece of server code
is the agent's tool endpoint. Its product page is https://sovereignuniversity.ai/recruit.

## Core Principles

### I. Looks and Behaves Like the OS

- The shell MUST be the SDK's `SidebarProvider` → `PlatformSidebar` + `SidebarInset`. SDK
  components MUST be used as shipped, never copied, forked or rebuilt; an SDK gap is fixed in
  the SDK, in a paired SDK checkout.
- A local workaround for an SDK defect is allowed only while its paired SDK fix is open: it is
  listed under "Waiting on the Platform and the SDK" in the feature's spec, and the workaround
  MUST be removed when the fix ships.
- SDK components MUST sit in a full-width `flex-1 min-h-0` wrapper with no card or border;
  analytics run full-bleed on `#f5f7fb`; the main content area owns the scrollbar at its right
  edge.
- Loading MUST be the SDK `Spinner` alone: no caption (the text stays its accessible name), and
  never a half-built screen that rearranges as data arrives.
- The UI MUST recede: neutral before accent, and nothing new that competes for attention
  without the maintainer's approval. Everything that starts a row in a column MUST start on one
  vertical line, checked with `getBoundingClientRect`, not by eye.
- The admin's first-run setup MUST be the SDK `OnboardingShell` screen inside the app shell, as
  in the first recruit, never a tab of another page.
- Pages MUST meet WCAG 2.1 AA: every control has an accessible name and is reachable by
  keyboard, and the e2e journeys run axe on every page they visit.

Rationale: the workspace's standing requirement for apps on the SDK
(`smooth notes workspace apps-built-on-the-sdk`, corrected by `smooth show b75be6bf`). The
first-run placement departs on purpose from that note, which puts setup outside the shell: the
maintainer chose inside for the first recruit on 2026-10-31 (`smooth show 3793763b`), as the SIS
has it.

### II. Existing Endpoints, One Tool Endpoint

- Every record MUST live on the ibl.ai platform, in the DM's CRM app under the `recruit` app
  scope, and MUST be read and written through endpoints that are in production; the agent and
  its conversations live on the platform too. Recruit MUST NOT add a database, a new DM route,
  or an endpoint of its own other than the agent's tool endpoint. A school's own CRM or SIS is
  reached only through the platform's connectors.
- The agent's tool endpoint is the MCP server the platform's agent calls. It MUST store nothing
  and keep no state between calls; it calls the platform only with the token the platform
  presents (the Platform API Token in the agent's MCP connection), so the DM authorizes every
  call; each tool MUST be built from existing endpoints; and one call MUST NOT fan out into an
  unbounded number of platform calls.
- Changing an existing route's behaviour, permissions, filters, columns or settings is allowed,
  in a paired checkout of the repo that owns it; a compat column or a new configuration key
  counts as a change. A new route is never written: it is proposed under "Waiting on the
  Platform and the SDK" in the feature's spec.
- A feature that waits on a platform change MUST stay out of the app. It is listed under
  "Waiting on the Platform and the SDK" in the feature's spec, with what the app does today,
  what it needs, and the pull request when one carries it.
- Lists MUST use the DM's search, ordering, filters and pagination; the browser never emulates
  them, and a capped list is never a lookup table.
- Every page and request MUST be scoped to the platform in the URL (`/platform/[tenantKey]`); a
  user with a platform of their own never defaults to `main`.
- The community platform (`main`) is answered by a sample: everyone there, its admins included,
  works in synthetic data answered in the browser with the DM's list parameters, and main's
  real records are never shown or changed through this app, the agent's tools included.
  Everyone there also gets Admin mode and Settings over the sample. Every read recruit adds
  MUST have a sample answer, and a sample write never reaches the DM: it opens the upgrade path.

Rationale: the SIS's and the CRM's rule: a new endpoint is the platform's decision, so recruit
proposes it and never writes it. The tool endpoint is the maintainer's exception of 2026-12-01,
so the agent can act on recruit's records as the first recruit's does through
`app/api/mcp/[tenantKey]`; holding no secret and no state, it keeps nothing to leak. The
community sample is the CRM's, so anyone can try the whole app on `main` and nobody works on
main's real records here.

### III. Fail Loudly, Never Fake

- A failed or blocked operation MUST show its error where the user acted, and a list that
  failed is an error, never an empty list: the first recruit's Prospects page read "No
  prospects yet" on a platform that ignored the app scope. The UI MUST NOT report a success the
  platform has not confirmed; an optimistic change rolls back and says why when the DM refuses
  it.
- A stand-in MUST NOT imitate a missing backend. The community sample (Principle II) is the one
  stand-in allowed: its data is synthetic and it never takes a write.
- A capability that depends on platform setup (the `recruit` scope's own funnel and sources, the
  CRM roles, the agent and its MCP connection) MUST be proven on the target platform by a probe
  before a feature relies on it; when it is missing, the UI says so plainly.
- When a loud failure has a known trigger, the trigger is removed; the failure is never
  softened.

Rationale: a recruiting app that fakes a save loses an inquiry or an application without anyone
knowing, and a funnel that reads empty when it failed tells a school it has no prospects.

### IV. Student Records Stay Private

- Access MUST follow the signed-in user's CRM role (Viewer, User, Manager, Inviter) and admin
  status on the platform in the URL. Admin means `is_admin` there, and on every platform but
  the community one (Principle II's sample), admin surfaces need admin AND Admin mode. The UI
  gate mirrors the DM's permission check and never replaces it.
- Sign-in, sessions and tokens MUST come from the SDK and the Auth SPA. Recruit MUST NOT mint,
  refresh or store a credential of its own, in the browser or in the tool endpoint, with one
  exception: the admin's agent setup mints the agent's Platform API Token through the
  platform's own endpoint, and the platform keeps it in the agent's MCP connection. A
  credential the platform does not hand over is a gap, listed under "Waiting on the Platform
  and the SDK" in the feature's spec.
- Recruit MUST NOT copy student or family records into browser storage, logs, analytics, error
  reports or any third-party service.
- Code, fixtures, tests, screenshots and memory entries MUST NOT hold a real person's data, a
  real platform key, username or email, or any secret. Fixtures are synthetic and
  deterministic; every record a journey creates is `E2E`-prefixed and swept after the run.

Rationale: recruit holds personal data about prospective students, often minors, and their
families, none of whom signed up to it; the platform's permissions are the boundary, and the
app keeps no second copy to leak.

### V. One Vocabulary, in English

- Recruit is English only. Every user-visible string MUST be a key in one English message
  catalog, never copy hard-coded in a component. There are no other catalogs and no language
  detection, sync or language cookies, and the SDK's own components are pinned to English.
- Copy is short and plain, with typographic `’` and `…`.
- The house vocabulary is the first recruit's, over the CRM API's names: prospects (persons),
  schools (organizations), applications (deals), the funnel and its stages (the pipeline and
  stages), activities, landing pages (web forms), sources (lead sources) and tags. In every
  string recruit renders, what a user signs in to and switches between is a "platform", never a
  "tenant" or an "organization"; SDK identifiers such as `tenantKey` keep their names. A new
  word is the maintainer's call, never a plan's.
- A word the SDK renders follows the SDK. When one is wrong, a paired SDK change fixes it; until
  that change is released it is listed under "Waiting on the Platform and the SDK" in the
  feature's spec, and recruit then takes the release.
- `pnpm copy:check` MUST fail on a key used but missing, an empty value, a banned word or an
  ASCII apostrophe.
- Dates and numbers MUST be formatted with the English locale, never by hand.

Rationale: the maintainer's decision of 2026-12-01 to ship recruit in English only, as the CRM
and the SIS. This departs on purpose from the workspace rule that i18n is not optional, whose
exception must name recruit. One catalog keeps every string in one place, so languages can
return by adding catalogs. Schools are the CRM's organizations, so "organization" never names
the platform.

### VI. Done Means Proven End to End

- Before anything is called working, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`,
  `pnpm copy:check`, `pnpm test:coverage` and `pnpm build` MUST pass, and every pure module a
  change touches (the files in `vitest.config.ts` `coverage.include`) MUST have ≥ 95 % line
  coverage. The agent's tool endpoint is always in that list.
- Pages and components are proven by their journeys instead: every change in behaviour MUST
  come with a journey that fails before it and passes after, and the journey gate MUST hold line
  reach (the share of the app's lines in files the journeys' pages import) at ≥ 95 %.
- A feature is done only when its Playwright journeys pass on a throwaway platform against the
  build that would ship, and the announcement names that run (build, browser, counts); no e2e
  run is required on the PR. A whole-app touch test is driven live with
  `npx @playwright/cli@latest`, headless Chrome, one command at a time, never a crawler script.
- A native shell, when there is one, MUST pass `pnpm shell:smoke`; the desktop app is proven
  in a macOS VM.
- Hooks MUST NOT be bypassed with `--no-verify`; a failing gate is fixed at its root cause.
- An SDK upgrade is a change of its own and MUST re-run every journey.

Rationale: a green build proves the code compiles, not that an admissions officer can move an
application; only a journey on a real platform proves that. Pages and components meet the real
SDK and platform only in a journey, so journeys hold them, as the SIS decided on 2026-12-01; no
CI runs the CRM's or the SIS's journeys on a pull request either (`smooth show 3a76b5cc`).

### VII. Staff Stay in Charge

- The agent MUST tell a student or family that it is an AI agent, and MUST hand the
  conversation, with its transcript, to a person when they ask or when it cannot answer.
- The agent MUST NOT decide an admission, a denial or an aid award; staff decide, and the agent
  relays only what the school has recorded.
- Answers about programs, costs and deadlines MUST come from the school's own sources, with the
  source shown.
- Outreach MUST go only to people who opted in, within the school's quiet hours, and MUST stop
  at an opt-out. A contact restriction copied between systems only ever tightens: a sync adds a
  Do not contact and never removes one.
- No message or landing page the agent drafts goes out until staff approve it, unless an admin
  has turned that approval off.
- The agent answers in the language the student or family writes in; its replies are not the
  app's copy, which stays English (Principle V).

Rationale: the promises recruit's product page makes to schools
(https://sovereignuniversity.ai/recruit, read 2026-12-01): a school lets an agent talk to its
prospective students only if staff keep the decisions and everyone knows who is talking. A
feature that cannot keep these promises on today's platform waits on it (Principle II). The
one-way Do not contact is the first recruit's lesson (`smooth show a6805b26`).

## Platform & Stack Constraints

- Recruit is a single-page app: its pages are static and talk to the platform from the browser
  with the SDK's session. The agent's tool endpoint (Principle II) is its only server code: no
  other route handler, server action, proxy or middleware.
- Next.js App Router and TypeScript on `@iblai/iblai-js` pinned to an exact version, with
  next-intl, Vitest, Playwright and pnpm. A dependency is added only when the SDK, the platform
  and the browser do not already cover the need.
- Recruit's records are the DM's CRM app under the `recruit` app scope: every CRM request, the
  public form routes' and the tool endpoint's included, sends `app=recruit`, and nothing is
  written until the platform has confirmed that scope, so the CRM's own records never show
  here.
- A native shell (Tauri), when there is one, points `build.devUrl` and `build.frontendDist` at
  the deployed app's host with no `beforeDevCommand`, and holds no app logic.
- Development and e2e run on a throwaway platform with test accounts created by script; only
  the community-sample journeys visit `main`, and nothing they do writes to it.

## Development Workflow

- Every feature goes through Spec Kit: `/speckit-specify`, `/speckit-clarify`, `/speckit-plan`,
  `/speckit-tasks`, `/speckit-implement`. Each plan names the existing endpoints it uses and the
  agent tools and sample answers it adds; a gap found while planning is added under "Waiting on
  the Platform and the SDK" in the feature's spec, not into the design.
- A change touches only what its task names, reuses the SDK and existing code before adding
  any, and adds no abstraction its spec does not need.
- Work that spans repos uses paired checkouts in the workspace, named for the same feature in
  each repo (the SDK, the DM); recruit ships only on what those repos have in production.

## Governance

- This constitution governs recruit and supersedes any conflicting practice in this repo. Where
  it restates a workspace rule (the workspace's `CLAUDE.md`, smooth standing notes), that rule
  is the source, and a change there is carried here by amendment.
- Amendments go through `/speckit-constitution` with the maintainer's approval. Versions follow
  semver: MAJOR removes or redefines a principle, MINOR adds or materially expands a principle
  or section, PATCH clarifies wording.
- Every `/speckit-plan` MUST pass the Constitution Check before Phase 0 research and again after
  Phase 1 design. A violation stands only with a Complexity Tracking entry naming the simpler
  alternative and why it was rejected.
- Every review checks compliance with this constitution and ends with a verdict: Approved or
  Changes requested.
- Runtime guidance: the workspace `CLAUDE.md` files and the knowledge base
  (`smooth find -p recruit <term>`), which holds the first recruit's lessons.

**Version**: 1.0.0 | **Ratified**: 2026-12-01 | **Last Amended**: 2026-12-01
