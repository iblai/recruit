# Quickstart: proving platform switching and running out of credits

## 1. Before starting

- Feature 001's uncommitted changes are committed (research R11); `git status` is clean.
- cred-07 is answered and the User-mode reading of constitution IV confirmed (the maintainer,
  2026-12-11; spec, Session 2026-12-11).
- Test accounts exist (`pnpm e2e:accounts`): an admin and a member of a throwaway platform with a
  paywall, the admin also linked to a second throwaway platform (the CRM's two-platform setup,
  `smooth show f2e2b7cd`), and a trial account holding only the community platform, each in its
  own Chrome profile, signed in by hand (constitution VI).

## 2. Gates

`pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm copy:check`, `pnpm test:coverage`
(`lib/iblai/credits.ts`, `lib/iblai/tenant-follow.ts`, `lib/iblai/work-in-progress.ts`,
`lib/iblai/platform.ts`, `lib/crm/api.ts` and `lib/recruit/agent-turn.ts` at ≥ 95 % lines), `pnpm e2e:coverage` (now reading 002's checkpoints),
`pnpm build`.

## 3. Journeys

Against the build that would ship, on the throwaway platform:

- `cred`: refusals made by routing the chat socket (`status_code: 402`, as house-24) and the REST
  answers (`route.fulfill({ status: 402, … })`). No real credits are spent. Expected: one next step
  per refusal (cred-10, cred-12), the admin's picker over the same page with the current plan
  marked (cred-01, cred-02), Add One-Time Credits → Admin mode on, then Account › Billing (cred-04,
  cred-05), a pricing table → "Choose Your Plan" with its cards (cred-14), a trial footer row →
  still "Upgrade for free" (cred-17).
- `sw`: Organizations opens the chooser tab (stubbed as auth-08 does); the hand-back by
  `sso-login-complete?data=` for the second platform. sw-05 holds the stub sign-in longer than the
  SDK's 8 s lock and prints where both tabs settle; it passes only when the second tab ends on the
  new platform's Home with `tenant` set to it. sw-09 to sw-11 open an edit dialog with a change
  (and, separately, hold a routed save open) in the second tab: it stays with the notice, a save
  fails with the switch message and sends no request, and once the dialog is closed it follows.
- Re-run auth-08, auth-09, err-16, nav-15 (now everyone), house-19 to house-24 and smp (the house
  openers now go through the reason marker).

Since constitution 4.0.0 these checkpoints are driven in Chrome through `claude --chrome`, not run
by Playwright: their tests are the written steps, a request a step routes is answered by a
`window.fetch` patch in the page, and a fixture's platform call is made from a script that prints
no token. The hand-over names the pass: the build, the checkpoints driven, the pages and the
findings.

## 4. Touch test

Through `claude --chrome`, in the Chrome profile kept for tests, one action at a time
(constitution VI): as the admin, dispatch
`document.dispatchEvent(new CustomEvent('creditsexhausted', { detail: { type: 'credits.exhausted' } }))`
on Home, Prospects and Settings: a toast, then the picker over each page; console clean; no
sideways scroll at 390 px, or at the narrowest width the window reaches, named in the report.
