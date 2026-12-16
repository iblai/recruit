# Quickstart: proving recruit end to end

How to show that a slice, or the whole rebuild, works: the gates, the probes, the journeys, the
touch test and the shells. What each checks is in [plan.md](plan.md) and
[contracts/](contracts/); this file is the run order.

## Prerequisites

- Node 22 or later and pnpm 12; Rust (stable) and the Tauri prerequisites for the shells.
- A throwaway platform (never `main`) with role-based access on, so keys can be limited by role,
  and with the CRM's app scope. Its connection details go in the local `iblai.env`, which is never
  committed and never read into a document.
- A public https address for recruit while the agents' journeys run: the staging deployment, or a
  tunnel to the local build. The platform calls recruit's tool endpoints and the test stand-ins
  there.
- Google Chrome with one profile per test account, each with the Claude in Chrome extension and
  signed in to claude.ai, and a Claude Code session started with `claude --chrome`.

## 1. Install and build what would ship

```bash
pnpm install
pnpm build          # the production build the journeys run against
```

## 2. The gates (constitution VI)

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm copy:check && pnpm test:coverage && pnpm build
```

Expected: all pass. `pnpm test:coverage` holds 95 % of lines on every file in `coverage.include`
(research R9); `pnpm test` also runs the journey-registry check ([contracts/journey-registry.md](contracts/journey-registry.md))
and the server-shape guard (research R3). Hooks are never skipped with `--no-verify`.

## 3. The probes (constitution III)

```bash
pnpm probe          # against the throwaway platform in iblai.env
```

Expected: each probe the slice relies on passes (research R14): the app scope, keys limited by
role, the board, member search, the public form, an agent turn and the token routes from recruit's
origin, and the platform reaching the https tool endpoints. A failing probe keeps its feature out
and its entry stays under the spec's "Waiting on the Platform and the SDK".

## 4. Accounts and stand-ins

```bash
pnpm e2e:accounts   # an admin, a member per CRM role the platform allows, a community-only user
pnpm e2e:stand-ins  # the Apify-shaped and mail stand-ins, behind the public https address
```

The accounts land in `e2e/.env.development` (never committed), at plus-addresses of the inbox its
`E2E_INBOX` names when set, else at `example.com`. The sign-in app's bot check refuses a sign-in
sent by automation, so each account gets its own Chrome profile, which you sign in to by hand
(constitution VI); a pass asks you to pick the profile under `/chrome` when it changes account.
The stand-ins hold only synthetic people (FR-272).

## 5. The Chrome pass

Claude drives the build from step 1 live in Chrome through `claude --chrome`
(`/iblai-vibe-ops-test`, "Touch test in the browser"), one action at a time; nothing runs
Playwright (constitution VI):

1. Every checkpoint the change touches, in full, following its test in `e2e/journeys/` as the
   written steps and expectations. A request a step routes (`route.fulfill`, `page.route`) is
   answered by a `window.fetch` patch in the page; a fixture's platform call is made from a
   script that prints no token.
2. Every sidebar page as an admin and as a member, a public page and the chat signed out, with
   the console and the network read.
3. The phone: the window resized to 390 pixels, `innerWidth` read and reported.

Before the first action in each profile, read the account the app shows: it must be the e2e
account that profile is for. The community-sample checkpoints visit `main` and write nothing
there. Name the pass in the hand-over: the build, the checkpoints driven, the pages opened and the
findings.

## 6. The whole app

A pass over every checkpoint runs when the maintainer asks. SC-010's timings are read in such a
pass, unthrottled, on staging: recruit's own staging deployment against the hosted platform,
never `stg.iblai.app`.

## 7. The native shells

```bash
pnpm shell:smoke    # each desktop OS
pnpm shell:touch    # per OS, including iOS and Android
```

The desktop app is proven in a macOS VM (constitution VI).

## Done means

All of the above green for the slice's stories, with the journey run named, before the slice is
called working.
