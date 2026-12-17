<!--
Sync Impact Report
Version change: 3.1.0 → 4.0.0 (MAJOR by the last amendment's own test, "nothing that complied
stops complying": a Playwright journey run as the proof of done, a headless `@playwright/cli`
touch test and a sign-in submitted by automation complied and no longer do. No principle is
removed, so the maintainer may rule it MINOR, 3.2.0.)
Modified principles:
  VI. Done Means Proven End to End: e2e is a Claude-driven Chrome pass through `claude --chrome`
      against the build that would ship — every checkpoint the change touches in full, and every
      sidebar page as an admin and as a member with the console and network read; a pass over
      every checkpoint when the maintainer asks. The Playwright journey files are the steps the
      pass follows and nothing runs them; the journey gate's line reach stays. Each test account
      has its own Chrome profile, signed in by the maintainer; automation submits no sign-in,
      works around no bot check and never targets `stg.iblai.app`. An SDK upgrade's pass treats
      every page with an SDK component as touched (was: re-run every journey). The touch-test
      bullet folds into the pass. The rationale says why: the sign-in app's bot check.
Added sections: none
Removed sections: none
Deferred placeholders: none
Follow-up: the workspace CLAUDE.md carries the rule this restates (2026-12-16). Feature 001's
quickstart (§4–§6), plan.md (Testing, the Constitution Check's row VI) and tasks.md (T176),
features 002's and 003's quickstart (§3, §4), README.md (Testing) and the header of
`e2e/playwright.config.ts` carry the change.
-->

# Recruit Constitution

Recruit is a student-recruitment app for universities, K-12 schools and other organizations that
recruit students, built on the ibl.ai SDK. It runs on the ibl.ai platform: every record lives in
the DM's CRM app, and its agents are platform agents. Its pages run in the browser and talk to
the platform from there; its one server renders each page with a per-request content policy,
holds the agents' tool endpoints, and renders its public pages. Its product page is
https://sovereignuniversity.ai/recruit.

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

### II. Existing Endpoints, One Server

- Every record MUST live on the ibl.ai platform, in the DM's CRM app under the `recruit` app
  scope, and MUST be read and written through endpoints that are in production; the agents and
  their conversations live on the platform too. Recruit MUST NOT add a database, a new DM route,
  or any endpoint of its own beyond its one server. A school's own CRM or SIS is reached only
  through the platform's connectors.
- Recruit's one server MUST hold exactly three things, and no other route, server action, proxy
  or middleware:
  - the per-request content policy: it renders every page per request with a nonce-based content
    policy and its framing rule (the signed-in app refuses all framing; the chat names the sites
    the platform listed; a landing page allows the ad-tag hosts its platform set), reading only
    the request and the platform's public settings, and keeping nothing between requests but
    those settings, as the public side keeps its reads. The signed-in pages are rendered this way
    only to carry the policy: they fetch nothing on the server, read no session there, and talk
    to the platform from the browser;
  - the agents' tool endpoints, one per agent (the Chief of Staff's and Recruit's), each called
    by the platform with that agent's own key. They store nothing and keep no state between
    calls, call the platform only with the key the platform presents, so the DM authorizes every
    call, build each tool from existing endpoints, stop each call at a fixed budget of platform
    calls, and refuse the community platform;
  - the public side, which renders `/p/<platform>/<slug>` and `/chat/<platform>` per request from
    the platform's public reads, holding no credential, with each page's link preview, a content
    policy for that request, and the chat's frame rule naming the sites the platform listed. It
    keeps each answer the platform gives to a public read in the server's memory for at most 60
    seconds, shared by every request in that time, and nothing else between requests: a read
    that fails is never kept, and no copy older than 60 seconds is served.
- Changing an existing route's behaviour, permissions, filters, columns or settings is allowed,
  in a paired checkout of the repo that owns it; a compat column or a new configuration key
  counts as a change. A new route is never written: it is proposed under "Waiting on the
  Platform and the SDK" in the feature's spec.
- A feature that waits on a platform change MUST stay out of the app. It is listed under
  "Waiting on the Platform and the SDK" in the feature's spec, with what the app does today,
  what it needs, and the pull request when one carries it.
- Lists MUST use the DM's search, ordering, filters and pagination; the browser never emulates
  them, and a capped list is never a lookup table.
- Every page and request of the signed-in app MUST be scoped to the platform in the URL
  (`/platform/[tenantKey]`); the public side names it in its own addresses
  (`/p/<platform>/<slug>`, `/chat/<platform>`). A user with a platform of their own never
  defaults to `main`.
- The community platform (`main`) is answered by a sample: everyone there, its admins included,
  works in synthetic data answered in the browser with the DM's list parameters, and main's
  real records are never shown or changed through this app, the agents' tools and the public
  side included. Everyone there also gets Admin mode and Settings over the sample. Every read
  recruit adds MUST have a sample answer, and a sample write never reaches the DM: it opens the
  upgrade path.

Rationale: the SIS's and the CRM's rule: a new endpoint is the platform's decision, so recruit
proposes it and never writes it. The one server is the maintainer's exception in three parts,
all of 2026-12-01: the tool endpoints, so the agents can act on recruit's records as the first
recruit's do; the public side (2.0.0), so a shared page keeps its own link preview and only a
school's listed sites can show the chat; and the per-request policy (3.0.0), chosen over static
pages whose fixed policy would have to allow inline scripts, so every page keeps the nonce policy
the first recruit, the CRM and the SIS have. Holding no secret, and no state but the platform's
public answers for a minute, it keeps nothing to leak. The minute (3.1.0, the maintainer's choice
of 2026-12-09) is there because the platform throttles signed-out reads per address and every
visitor of a deployment reads through its server's: read per request, one burst of visitors could
spend that budget for all of them.
The community sample is the CRM's, so anyone can try the whole app on `main` and nobody works on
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
  CRM roles, the agents and their MCP connections) MUST be proven on the target platform by a
  probe before a feature relies on it; when it is missing, the UI says so plainly.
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
  refresh or store a credential of its own, in the browser or on its server, with one exception:
  each agent's setup, run by an admin, mints that agent's key through the platform's own
  endpoint, and the platform keeps it in that agent's MCP connection. The public side holds no
  credential. A credential the platform does not hand over is a gap, listed under "Waiting on
  the Platform and the SDK" in the feature's spec.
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
and the SIS, kept after he learned the first recruit ships four languages. This departs on
purpose from the workspace rule that i18n is not optional, whose exception must name recruit.
One catalog keeps every string in one place, so languages can return by adding catalogs. Schools
are the CRM's organizations, so "organization" never names the platform.

### VI. Done Means Proven End to End

- Before anything is called working, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`,
  `pnpm copy:check`, `pnpm test:coverage` and `pnpm build` MUST pass, and every pure module a
  change touches (the files in `vitest.config.ts` `coverage.include`) MUST have ≥ 95 % line
  coverage. Recruit's server modules are always in that list.
- Pages and components are proven by their checkpoints instead: every change in behaviour MUST
  come with a checkpoint that fails before it and passes after, driven in Chrome, and the
  journey gate MUST hold line reach (the share of the app's lines in files the journeys' pages
  import) at ≥ 95 %.
- A feature is done only when a Claude-driven Chrome pass, through `claude --chrome` against the
  build that would ship on a throwaway platform, has driven every checkpoint the change touches
  in full and opened every sidebar page as an admin and as a member with the console and network
  read; the announcement names that pass (build, checkpoints, pages, findings), and no e2e run is
  required on the PR. A pass over every checkpoint runs when the maintainer asks.
- The Playwright journey files are the written steps and expectations the pass follows; nothing
  runs them.
- Each test account MUST have its own Chrome profile, signed in by the maintainer by hand and
  picked under `/chrome`, never his everyday profile; automation MUST NOT type or submit a
  sign-in, work around a bot check, or target `stg.iblai.app`. A pass reads the account on screen
  before its first action and stops on any other.
- A native shell, when there is one, MUST pass `pnpm shell:smoke`; the desktop app is proven
  in a macOS VM.
- Hooks MUST NOT be bypassed with `--no-verify`; a failing gate is fixed at its root cause.
- An SDK upgrade is a change of its own, and its pass MUST treat every page that renders an SDK
  component as touched.

Rationale: a green build proves the code compiles, not that an admissions officer can move an
application; only driving it on a real platform proves that. Pages and components meet the real
SDK and platform only there, so checkpoints hold them, as the SIS decided on 2026-12-01; no CI
runs the CRM's or the SIS's journeys on a pull request either (`smooth show 3a76b5cc`). The
sign-in app's bot check refuses automation at sign-in and sign-up (reCAPTCHA since 2026-12-02,
with more coming to the sign-in app and the platform), so Playwright can no longer sign in, and
the maintainer moved e2e to a Claude-driven Chrome pass in profiles he signs in to (2026-12-16);
the journey files keep the exact steps the pass needs.

### VII. Staff Stay in Charge

- The agents MUST tell a student or family that they are AI agents, and MUST hand the
  conversation, with its transcript, to a person when they ask or when the agent cannot answer.
- An agent MUST NOT decide an admission, a denial or an aid award; staff decide, and the agents
  relay only what the school has recorded.
- Answers about programs, costs and deadlines MUST come from the school's own sources, with the
  source shown.
- Outreach MUST go only to people who opted in, within the school's quiet hours (its time zone
  and sending window, enforced when a person approves a send), and MUST stop at an opt-out. A
  person opts in to email by giving their email on a page form, at a sign-up or in the chat, or
  when staff record it; texts need SMS consent; only a person sets consent. A contact
  restriction copied between systems only ever tightens: a sync adds a Do not contact and never
  removes one.
- The one exception to opt-in is people found in public, and finding MUST stay off until an
  admin writes why the school may contact people it finds. A student found on a social channel
  and kept by a person may get one first message, sent by hand by staff on that channel (none on
  YouTube), saying who is writing and how to stop, and never an email or a text. A contact found
  at a published work address may be emailed, each email saying who is writing, where the
  address was found, how to stop, and the school's postal address.
- No message or landing page an agent drafts goes out until staff approve it, unless an admin
  has turned that approval off.
- The agents answer in the language the student or family writes in; their replies are not the
  app's copy, which stays English (Principle V).

Rationale: the promises recruit's product page makes to schools
(https://sovereignuniversity.ai/recruit, read 2026-12-01): a school lets an agent talk to its
prospective students only if staff keep the decisions and everyone knows who is talking. A
feature that cannot keep these promises on today's platform waits on it (Principle II). The
carve-out for people found in public is the maintainer's decision of 2026-12-01, keeping the
first recruit's finding as it runs: each first message is sent by a person, says who is writing,
and offers a way to stop. The one-way Do not contact is the first recruit's lesson
(`smooth show a6805b26`).

## Platform & Stack Constraints

- Recruit's signed-in pages run in the browser and talk to the platform from there with the SDK's
  session; the server renders each per request only to give it its content policy (Principle II)
  and fetches nothing for it. The one server is recruit's only server code.
- Next.js App Router and TypeScript on `@iblai/iblai-js` pinned to an exact version, with
  next-intl, Vitest, Playwright and pnpm. A dependency is added only when the SDK, the platform
  and the browser do not already cover the need.
- Recruit's records are the DM's CRM app under the `recruit` app scope: every CRM request, the
  public side's and the tool endpoints' included, sends `app=recruit`, and nothing is written
  until the platform has confirmed that scope, so the CRM's own records never show here. The one
  exception is the copy of a kept student into the CRM app's own records: it only creates the
  copy, tags it, notes it, and adds Do not contact, never removing one.
- A native shell (Tauri), when there is one, points `build.devUrl` and `build.frontendDist` at
  the deployed app's host with no `beforeDevCommand`, and holds no app logic.
- Development and e2e run on a throwaway platform with test accounts created by script; only
  the community-sample journeys visit `main`, and nothing they do writes to it.

## Development Workflow

- Every feature goes through Spec Kit: `/speckit-specify`, `/speckit-clarify`, `/speckit-plan`,
  `/speckit-tasks`, `/speckit-implement`. Each plan names the existing endpoints it uses and the
  tools and sample answers it adds; a gap found while planning is added under "Waiting on the
  Platform and the SDK" in the feature's spec, not into the design.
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

**Version**: 4.0.0 | **Ratified**: 2026-12-01 | **Last Amended**: 2026-12-16
