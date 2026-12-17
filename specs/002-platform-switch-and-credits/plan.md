# Implementation Plan: Platform switching and running out of credits

**Branch**: `002-platform-switch-and-credits` (nominal; the work lives on `revamp`) | **Date**:
2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-platform-switch-and-credits/spec.md`

## Summary

Bring recruit to the SDK's current switching and credits design, on the SDK it already pins
(3.12.0, research R1):

- **Out of credits**: one handler per platform page receives every credits refusal (the chat's,
  the SDK settings tabs', the data layer's, and recruit's own `platformFetch` and agent turns
  through a `creditsexhausted` DOM event) and hands it to the SDK's `handle402Error` (R5).
  - An admin, in either mode, gets the SDK plan picker in change mode over the page; Add One-Time
    Credits turns Admin mode on if it was off and opens Account › Billing (R4). On a platform with
    no paywall, where Account has no Billing tab, a notice says ibl.ai adds the credits, with
    Contact ibl.ai (cred-07).
  - A trial user, an advertising platform's member or a refusal with a pricing table gets the SDK's
    four-card "Choose Your Plan"; the house trial gate keeps "Upgrade for free", told apart by a
    reason marker beside the SDK's shared flag (R6).
  - The contact notice and the Apple notice stay as feature 001 mounts them. Every billing
    component names the SDK's main platform (R7).
- **Switching**: Organizations offered to everyone in an unlocked build (R9); the tab follow
  triggered by the new session instead of the platform key (R8); a tab holding unsaved edits or a
  running request stays with a quiet notice and Go, follows once idle (R12), and its writes on the
  old platform fail before anything is sent (R13).
- **The registry**: the journey check reads every feature's checkpoints (R10).

The maintainer settled both open points on 2026-12-11 (spec, Session 2026-12-11): cred-07 is a
notice in recruit with Contact ibl.ai (R4, T013), and the User-mode reading of constitution IV
stands.

## Technical Context

**Language/Version**: TypeScript on Node ≥ 22, pnpm 12 (feature 001's).

**Primary Dependencies**: `@iblai/iblai-js` 3.12.0, unchanged: web-utils 3.2.0
(`use402ErrorCheck`, `SubscriptionConfigProvider`, `useSubscriptionConfig`,
`isTenantSwitchInProgress`, `setOpenPricingModal`), web-containers 2.12.0
(`UpgradePackageModal`, `ContactAdminModal`, `AppleRestrictionModal`, `UserProfileDropdown`,
`PlatformAccountSheet`), data-layer 2.4.0 (`useGetAccountBillingInfoQuery`). No new dependency.

**Storage**: none on the platform or the device. The change-mode picker reads the platform's
billing answer when it opens; the upgrade reason and the work-in-progress count live in memory for
the tab (constitution II).

**Testing**: Vitest at ≥ 95 % lines for the new and changed pure modules under `lib/`; Playwright
journeys `cred` and `sw` (new prefixes) on a throwaway platform with axe on every page, refusals
made by routing the chat socket and REST answers (house-24's technique), never by spending real
credits.

**Target Platform**: the web app and its Tauri shells (sw-08, cred-16).

**Project Type**: Next.js web app (feature 001's layout).

**Performance Goals**: a refusal's next step within one second of the refusal; an idle follower tab
settled within 10 s of the new session (SC-003).

**Constraints**: English only; the SDK's components as shipped; no new route, server code or
endpoint; the files feature 001's session holds uncommitted (R11) are edited only after they land.

**Scale/Scope**: about nineteen source files changed (ten of them the house upgrade openers, a
one-line change each, plus the audited edit forms of R12), eight added; 28 checkpoints (cred-01 to
cred-17, sw-01 to sw-11).

## Constitution Check

*Gate before Phase 0 and again after Phase 1.* Constitution 3.1.0 (the working tree's; HEAD has
3.0.0, and the 3.1.0 change is the public side's 60-second read cache, which this feature does not
touch).

| Principle | Check | Result |
| --- | --- | --- |
| I. Looks and behaves like the OS | SDK picker, notices, profile menu and Account sheet as shipped; the switch notice uses the sample notice's quiet band, no accent; Spinner-only loading while the plan is read | Pass |
| I. Workarounds only while an SDK fix is open | Add One-Time Credits → Account › Billing is listed under Waiting (no exported `AddCreditsModal`) | Pass |
| II. Existing endpoints, one server | reads the billing account through the SDK hook; no route, server code or proxy added | Pass |
| II. Community platform's sample | the sample makes no credits-spending call; sample writes still open "Upgrade for free" (cred-17) | Pass |
| III. Fail loudly | a failed plan read says so (FR-C04); local errors stay beside the global step (FR-C05); no SDK path left pushing a parameter recruit ignores (FR-C09); a stale tab's write fails before sending (FR-S06) | Pass |
| IV. Records private; admin gate | admin decided by `is_admin` on the address's platform. The picker opens in User mode too and Admin mode is entered only on Add One-Time Credits: the user's decision of 2026-12-09, read as "a dialog, not an admin surface", confirmed by the maintainer on 2026-12-11; the constitution is not amended | Pass |
| V. English, "platform" | new strings in `messages/en.json`; the SDK's "organization" toasts listed under Waiting | Pass |
| VI. Done end to end | gates, then journeys `cred` and `sw` on a throwaway platform; no SDK bump (R1) | Pass |
| VII. Staff in charge | not touched | n/a |
| Workflow: plans name endpoints and sample answers | below | Pass |

**Endpoints used** (all in production, all through the SDK): `GET /dm/api/billing/account/
?platform_key=<key>` (`useGetAccountBillingInfoQuery`, data-layer 2.4.0), the Stripe pricing-page
session and plan change the picker calls, and the sign-in app's `/me?action=switch-tenant`
(`openTenantSwitcher`). **Sample answers added**: none; the sample serves no read this feature
adds.

**Re-check after Phase 1**: unchanged. The contracts add a DOM event, two providers, a store slice
and an in-memory counter, all in the browser.

## Project Structure

### Documentation (this feature)

```text
specs/002-platform-switch-and-credits/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── credits-handler.md
│   └── platform-switch.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
lib/iblai/
├── credits.ts                    # new, pure: isCreditsRefusal, currentPlanKey, repeat gate, the event
├── tenant-follow.ts              # new, pure: marksStale, mayFollow
├── work-in-progress.ts           # new, pure: the tab's count of edit holders and running requests
└── platform.ts                   # 402 → creditsexhausted; counts running requests; refuses a stale write
lib/crm/api.ts                    # refuses a stale write; house upgrade through openHouseUpgrade
lib/recruit/agent-turn.ts         # a 402 refusal → creditsexhausted; counts its turn
store/upgrade-reason.ts           # new: the reason slice; store/iblai-store.ts registers it
hooks/use-holds-edits.ts          # new: a dirty form registers while dirty
components/house/
├── credit-exhaustion.tsx         # new: CreditsProvider (SubscriptionConfigProvider, change-mode picker, listener)
├── switch-follow.tsx             # new: the follow (moved from the providers) and its notice
├── upgrade-modal.tsx             # reason → "Upgrade for free" or "Choose Your Plan"; SDK main key
└── credit-badge.tsx              # mainPlatformKey from useSubscriptionConfig
components/crm/
├── account-sheet.tsx             # new: the Account sheet's tab lifted into a context (openAccount)
├── app-sidebar.tsx               # uses that context; openHouseUpgrade; SDK main key
└── user-menu.tsx                 # showOrganizationsLink={!locked}; SDK main key
components/recruit/chief-of-staff/chat.tsx   # navigateToAdminBilling → the provider's openBillingTab
the other house openers (R6)       # openHouseUpgrade
recruit's edit forms (R12)         # useHoldsEdits(dirty)
app/(app)/platform/[tenantKey]/layout.tsx    # AccountSheetProvider, CreditsProvider (inside AdminModeProvider), SwitchFollow
providers/iblai-providers.tsx     # data layer 402 → creditsexhausted; the old follow effect removed
e2e/scripts/check-journey-coverage.mjs       # checkpoint ids from every specs/*/spec.md
e2e/journeys/cred.journey.spec.ts, e2e/journeys/sw.journey.spec.ts   # new
e2e/coverage.json, messages/en.json
__tests__/lib/iblai/{credits,tenant-follow,work-in-progress}.test.ts
```

**Structure Decision**: feature 001's single Next.js app; new code sits beside the house and shell
components it extends. The handler and the follow move into the platform layout because both need
state below `providers/iblai-providers.tsx`: the picker, the Account sheet's tab, Admin mode, and
the shell the notice shows in.

## Complexity Tracking

No violations.
