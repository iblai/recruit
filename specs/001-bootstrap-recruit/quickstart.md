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
- Playwright's Chrome: `pnpm exec playwright install chrome`.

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
pnpm e2e:sign-in    # optional: each account signed in ahead of a run, one at a time
pnpm e2e:sign-in:by-hand  # the same, each signed in by you in a visible Chrome
```

The accounts land in `e2e/.env.development` (never committed), at plus-addresses of the inbox its
`E2E_INBOX` names when set, else at `example.com`. Each signs in with its password once, when a
journey first needs it; the session is kept in `e2e/.auth/` and renewed without the password while
the sign-in app's own session lasts. The stand-ins hold only synthetic people (FR-272).

## 5. The journeys

```bash
pnpm test:e2e       # every journey, desktop Chrome, against the build from step 1
```

Expected: every registered checkpoint passes, axe finds no WCAG 2.1 AA violation, and no page logs
a console error. The community-sample journeys visit `main` and write nothing there. Name the run in
the hand-over: the build, the browser and the counts (constitution VI).

## 6. The touch test

Drive the whole app live, headless Chrome, one command at a time, with
`npx @playwright/cli@latest` (`/iblai-vibe-ops-test`, "The whole app, headless"): every sidebar
page as an admin and as a member, a public page and the chat signed out, at 1440 and at 390
pixels wide. SC-010's timings are read here, unthrottled, on staging.

## 7. The native shells

```bash
pnpm shell:smoke    # each desktop OS
pnpm shell:touch    # per OS, including iOS and Android
```

The desktop app is proven in a macOS VM (constitution VI).

## Done means

All of the above green for the slice's stories, with the journey run named, before the slice is
called working.
