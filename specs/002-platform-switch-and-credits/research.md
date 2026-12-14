# Research: Platform switching and running out of credits

Every fact here was read on 2026-12-09 from this checkout's working tree (`revamp`, HEAD
`git rev-parse --short HEAD` at the time of reading), the installed SDK
(`node_modules/.pnpm/@iblai+iblai-js@3.12.0_*`: web-utils 3.2.0, web-containers 2.12.0,
data-layer 2.4.0) and the published 4.2.1 (web-utils 3.3.0, web-containers 3.2.1, from the npm
registry and jsDelivr). Paths are this repo's unless they name another checkout.

## R1. The SDK pin: stay on 3.12.0

- **Decision**: no bump in this feature.
- **Rationale**: everything the feature uses is in 3.12.0. `use402ErrorCheck` and
  `openTenantSwitcher` are byte-identical between web-utils 3.2.0 and 3.3.0;
  `UpgradePackageModalProps` (with `currentPlanKey`, `onPlanChanged`, `onAddCredits`) is identical
  between web-containers 2.12.0 and 3.2.1; the profile menu's Organizations click is the same code.
  4.x is a major release (web-containers 3.x) and constitution VI makes an SDK upgrade a change of
  its own that re-runs every journey.
- **Note**: the 3.12.0 pin is itself uncommitted in this tree (HEAD's `package.json` holds 3.5.0;
  001's plan records "3.12.0 since 2026-12-04"). 3.5.0's web-containers 2.5.0 also has the
  change-mode props, so the plan holds on either.
- **Alternatives**: 4.2.1 now — rejected: unrelated breakage would land inside a billing feature.

## R2. What recruit has today (the audit)

| Piece | Where | State |
| --- | --- | --- |
| Organizations item | `components/crm/user-menu.tsx` | `showOrganizationsLink={!locked && tenants.length > 1}`, no `onOrganizationsClick`: the SDK default runs `openTenantSwitcher({ authUrl, tenant, popup: true })` — the same call the CRM's `openOrganizationChooser` makes |
| Platform row | same | `showTenantSwitcher={!locked}` with `enableRbac` and `rbacPermissions` passed: the row is gated as the SDK's `canOpenOrganizationSettings` intends |
| Hand-back | `app/(app)/sso-login-complete/page.tsx`, `lib/iblai/sso-redirect.ts` | the SDK's `SsoLogin`; a path on another platform resolves to `/`, which opens the session's platform (auth-05) |
| Tab follow | `providers/iblai-providers.tsx` | a `storage` event on `tenant` marks the tab stale; a 2 s poll sends it to `/` once `isTenantSwitchInProgress()` is false and the stored platform differs (auth-09, err-16) |
| Store slices | `store/iblai-store.ts` | `subscription`, `topBanner`, `appleRestriction` mounted |
| Dialogs | `components/house/upgrade-modal.tsx`, mounted once in the platform layout | renders the Apple notice, `ContactAdminModal`, and `UpgradePackageModal` with `checkoutUrl` = the $0 "Upgrade for free" checkout, from the store's flags |
| Chat 402 | `components/recruit/chief-of-staff/chat.tsx` | the SDK chat's default `on402Error` (`use402ErrorCheck`) with `navigateToAdminBilling` opening the Agentic OS at `/platform/<key>` in a new tab |
| SDK tabs' 402 | `app/(app)/platform/[tenantKey]/recruit/page.tsx` (`AgentDatasetsTab`, `AgentSettingsTab`) | no `SubscriptionConfigProvider`, so an admin's step is the default `openBillingTab`: it pushes `?profileTab=billing`, which recruit never reads — a silent dead end |
| Data layer 402 | `initializeDataLayer(..., { 401 })` | no 402 entry |
| Recruit's own calls | `lib/iblai/platform.ts` (`platformFetch`), `lib/recruit/agent-turn.ts` | a 402 becomes a local refusal (`NotStarted`), shown where the user acted; nobody is told credits are out |
| `mainPlatformKey` | user menu, credit badge, upgrade modal, account sheet | `config.mainTenantKey()` (`NEXT_PUBLIC_MAIN_TENANT_KEY`, default `main`) |
| Billing page | — | none of recruit's own; the SDK's `PlatformAccountSheet` (`components/crm/app-sidebar.tsx`) opens Account on any `PlatformAccountTab`, `billing` included; Account shows Billing only when the platform has `show_paywall` and the user is its admin (web-containers 2.12.0 `account-sheet.js:71`) |

## R3. The SDK's routing of a 402 (web-utils 3.2.0 `use402ErrorCheck`)

Toast first, then: framed and the host handles it → park the frame (never in recruit: the signed-in
app refuses framing); Apple build without in-app purchase → Apple notice; `useIsAdmin()` (the
stored `current_tenant.is_admin`, not recruit's mode) → `navigateToAdminBilling ?? openBillingTab`;
`!isAdmin && (pricing_table || useUserIsOnTrial())` or an advertising platform's non-admin →
`setPricingModalData` (with a table) + `setOpenPricingModal(true)`; else
`setOpenContactAdminModal(true)`. `useUserIsOnTrial` needs one platform, the SDK's
`mainTenantKey`, not admin, billing on. `isStripeActivated` = `stripeEnabled && (show_paywall ||
key === "main")`.

## R4. The admin's step: the change-mode picker in place

- **Decision**: mount `SubscriptionConfigProvider` once in the platform layout with
  `openBillingTab` opening the SDK's `UpgradePackageModal` in change mode; the chat's
  `navigateToAdminBilling` calls the same function, so both paths are one (FR-C09).
  `currentPlanKey` = `null` when `billing.free_trial && billing.platform_key === mainTenantKey`,
  else `billing.plan_key`, from `useGetAccountBillingInfoQuery({ platform_key })` read when the
  picker opens (FR-C04). `onPlanChanged` refetches that query (the credit badge reads the same
  cache). `onAddCredits` closes the picker, calls `setAdminMode(true)` from recruit's
  `useAdminMode()` when it is off, and opens `PlatformAccountSheet` on `billing`: the SDK exports
  no `AddCreditsModal` (absent from both 2.12.0 and 3.2.1 `index.d.ts`; `CreditBalance`, a
  positive control, is in both). `CreditsProvider` therefore sits inside `AdminModeProvider`.
- **User mode** (the user's decision, 2026-12-09): the picker opens in either mode; Admin mode is
  entered only by Add One-Time Credits. Reading of constitution IV: the picker is a dialog, not an
  admin surface. The maintainer confirmed that reading on 2026-12-11 (plan, Constitution Check).
- **Rationale**: the decision now taken for vibe-starter; the house-journeys skill already asks
  that `navigateToAdminBilling` open Account's Billing tab, not another app.
- **On a platform without a paywall** (cred-07, the maintainer, 2026-12-11): Account has no
  Billing tab there, so the picker's Add One-Time Credits would land nowhere. `openBillingTab`
  shows a notice in recruit instead, in either mode: the platform is out of credits and ibl.ai adds
  them, with Contact ibl.ai opening `mailto:` the support address (`config.supportEmail()`,
  `NEXT_PUBLIC_SUPPORT_EMAIL`). No other app opens; the earlier default (the Agentic OS in a new
  tab) was rejected.
- **Alternatives**: navigating to a recruit Billing page (none exists, and a new page is scope);
  keeping the OS tab for everyone (the user asked for the popup).

## R5. One handler for every refusal

- **Decision**: a DOM event `creditsexhausted` on `document`, dispatched by the data layer's 402
  handler, `platformFetch` and `agentTurn` (each keeps its own error), and listened to by one
  component in the platform layout that calls `handle402Error`, dropping repeats within 1 s and
  ignoring an item paywall's 402 (`has_access`, `item_type`, `pricing` in the body).
- **Rationale**: vibe-starter's contract (`assets/credit-exhaustion-handler.tsx`); the data layer
  calls its handler twice for one REST refusal.
- **No stacking** (cred-12): the store flags are booleans and the change-mode picker is one state,
  so a second refusal re-sets what is already open; the handler also skips while any of the four is
  open.

## R6. "Choose Your Plan" for a refusal, "Upgrade for free" for the house gate (cred-14, answered)

- **Decision** (the user, 2026-12-09): a refusal that the SDK routes to the plan picker (a trial
  user, an advertising platform's non-admin, a pricing table) opens the SDK's four-card
  "Choose Your Plan": `UpgradePackageModal` without `checkoutUrl`. The house trial gate keeps
  "Upgrade for free" (`checkoutUrl` = the $0 checkout). Both read the SDK's one
  `subscription.openPricingModal` flag, so a marker beside it says why it opened.
- **The marker's direction**: recruit marks its *own* openers, not the refusals. The SDK opens the
  flag from inside `handle402Error`, where recruit cannot add a marker; recruit's house openers are
  eight known call sites (`rg -n 'setOpenPricingModal\(true\)'` at 1271c97: `components/crm/app-sidebar.tsx:86,123`,
  `lib/recruit/use-recruit-settings.ts:40`, `lib/crm/api.ts:174`,
  `components/recruit/chief-of-staff/setup-card.tsx:67`, `components/house/sample-notice.tsx:19`,
  `app/(app)/platform/[tenantKey]/admin/users/page.tsx:32`,
  `app/(app)/platform/[tenantKey]/recruit/page.tsx:221`), and ten at f0c1ed4, where feature 003
  added `components/recruit/sis/sis-invite-button.tsx:81` and
  `app/(app)/platform/[tenantKey]/applications/page.tsx:171`. Each becomes `openHouseUpgrade()`, which
  sets `upgradeReason: "house"` in a small recruit slice (`store/upgrade-reason.ts`) and the SDK
  flag. `UpgradeModal` renders "Upgrade for free" when the reason is `house`, "Choose Your Plan"
  otherwise, and clears the reason on close. `lib/crm/api.ts` dispatches through `api.dispatch`, so
  the marker is a Redux action, not React state.
- **house-24** stays green: its locator is a dialog headed `^(Choose|Change) Your Plan$`
  (`e2e/journeys/house.journey.spec.ts:89-92`), which both forms carry; what it shows changes.
- **Alternative rejected**: marking refusals instead (would miss every SDK-internal
  `handle402Error`).

## R7. `mainPlatformKey` from the SDK

- **Decision**: every billing component reads `useSubscriptionConfig().mainTenantKey`; the provider
  leaves `mainTenantKey` unset (the SDK default `main`). Recruit's community key
  (`config.mainTenantKey()`) keeps its own uses (the sample, `decideEntry`).
- **Rationale**: vibe's rule: with an app's own key in that slot, Change Plan is refused and the
  trial rules misfire. On the hosted platform both are `main` today, so nothing visible changes.

## R8. The tab follow: trigger on the new session

- **Decision**: a tab is stale once a session token is stored and the stored `tenant` differs
  from the tab's, never on `tenant` alone; the lock guard, the poll and `/` stay. A pure helper
  decides it, for coverage.
- **Changed in implementation**: the follow moved from `providers/iblai-providers.tsx` into
  `components/house/switch-follow.tsx`, under the platform layout's top bar, and reads that state
  on each check instead of waiting for a `storage` event on `dm_token`: the sign-in landing
  (`SsoLogin`) writes its keys one by one, so the token can arrive before the new `tenant`, and a
  token written with the value it already had fires no event (sw-04, sw-05).
- **Rationale**: web-utils 3.2.0 `handleTenantSwitch` (`dist/index.esm.js:1058-1108`) clears
  storage and writes the new `tenant` *before* leaving for the sign-in app, with an 8 s lock. The
  CRM's timeline (`smooth show 43dc0864`) had the round trip land at 10.7 s, so recruit's guard can
  expire mid-switch and send the other tab to `/` with no session, where it falls to the sign-in
  page — the CRM's bug. auth-09 stubs the sign-in and lands at once, so it cannot see this; sw-05
  waits out a sign-in longer than the lock and records where both tabs settle.
- **Alternative**: copy the CRM's `use-follow-tenant-switch.ts` (immediate `location.assign`, no
  lock guard) — rejected: recruit's lock guard already proved auth-09.

## R9. Organizations for everyone (sw-01, answered)

- **Decision** (the user, 2026-12-09): `showOrganizationsLink={!locked}`, the SDK's default, as the
  CRM passes it. The chooser fetches its own list ("deliberately NOT gated on the tenants this app
  happens to know about", web-containers 2.12.0 `user-profile-dropdown/index.js`, above
  `renderOrganizationsLink`).
- **Consequence**: nav-15's "two or more platforms" changes (001's wording follows in T033); a
  trial user on `main` sees the item and a chooser with one platform.

## R10. The registry check reads only feature 001

`e2e/scripts/check-journey-coverage.mjs` hard-codes `SPEC = "specs/001-bootstrap-recruit/spec.md"`
for ids and the route inventory. This feature's `sw-NN` and `cred-NN` would fail "is not a
checkpoint of spec.md". **Decision**: the checker reads checkpoint ids from every
`specs/*/spec.md` (ids unique across them) and the route inventory from 001's; its own unit test
covers both.

## R11. Uncommitted files this feature must touch

`providers/iblai-providers.tsx`, `lib/iblai/platform.ts`, `lib/crm/api.ts`,
`lib/recruit/use-recruit-settings.ts`, `components/crm/app-sidebar.tsx`, several edit dialogs
(`components/crm/activities/activity-dialog.tsx`, `components/crm/organizations/organization-dialog.tsx`,
the Settings tabs), `components/recruit/chief-of-staff/chat.tsx`, `package.json`, `messages/en.json`
and every journey file are modified in the working tree by feature 001's session. Implementation starts after those
changes are committed, so this feature's edits land on top of them, never mixed in.

## R12. A tab with work in progress does not follow (the user, 2026-12-09)

- **Decision**: the follow (R8) asks one question before moving: does this tab hold work in
  progress? A pure registry, `lib/iblai/work-in-progress.ts`, counts holders of unsaved edits and
  running requests; `hooks/use-holds-edits.ts` lets a form register while it is dirty; running
  requests are counted by `platformFetch`, `agentTurn` and the CRM API's pending mutations
  (`crmApi` mutations in the store with status `pending`). Busy → the tab shows a notice ("You
  switched to {platform} in another tab." + Go) in the sample notice's quiet band style, and the
  poll follows once the registry is empty. Go goes at once (the user's choice to leave).
- **Which forms**: recruit's own edit dialogs and editors (the prospect, school, activity and
  application dialogs, the inline fields, the Settings tabs recruit renders, the landing-page
  editor, the outbox's draft editor). The SDK's own dialogs are not covered (spec Assumptions).
  The implementing task audits the list with `rg -l 'useForm|onSubmit|<form' components app`.
- **Alternatives**: `beforeunload`-style confirm (a browser dialog the tab can't style or name);
  follow regardless (the CRM's behaviour; loses work).

## R13. Writes from a stale tab fail loudly

- **Decision**: the CRM base query (`lib/crm/api.ts`) and `platformFetch` refuse a write (any
  method but GET) when the stored `tenant` is not the platform in the tab's address, with a
  `CrmApiError` whose detail is sw-11's message, before anything is sent. Reads are left alone (a
  read with the new session on the old platform answers 403 already, shown as today).
- **Rationale**: after a switch the stored session is the new platform's; a write from the old
  tab would go out with the new platform's token under the old platform's address. Constitution
  III: the trigger is removed (nothing is sent) and the failure is said where they acted.
