# Data model: Platform switching and running out of credits

Nothing is stored by recruit. These are the shapes the feature reads and passes around.

## Credits refusal (from the platform)

The body of a 402 for spent credits, as the chat socket frame or a REST answer carries it.

| Field | Type | Notes |
| --- | --- | --- |
| `error` | string | the platform's sentence |
| `message` | string, optional | |
| `pricing_table` | `{ pricing_table_id, publishable_key, client_reference_id }`, optional | only for the account owner on a trial |

**Not a credits refusal**: a body naming `has_access`, `item_type` or `pricing` (an item paywall's
402, FR-C07).

## `creditsexhausted` event (in the browser)

`document.dispatchEvent(new CustomEvent("creditsexhausted", { detail }))`, `detail` =
`{ type: "credits.exhausted", error?, message?, pricing_table? }`. Dispatched by the data layer's
402 handler, the SDK chat's `on402Error`, `platformFetch` and `agentTurn`; listened to by the one
`CreditsProvider` of the page.
A second event within 1 000 ms of the last handled one is dropped (FR-C06).

## Platform plan (read when the change-mode picker opens)

From `GET /dm/api/billing/account/?platform_key=<key>` (`useGetAccountBillingInfoQuery`).

| Field | Use |
| --- | --- |
| `plan_key` | `currentPlanKey` unless the trial rule holds |
| `free_trial`, `platform_key` | trial rule: `free_trial && platform_key === mainTenantKey` → `currentPlanKey = null` |

States: `loading` (SDK Spinner), `ready` (picker opens), `failed` (FR-C04: a message, no picker).
The same rule as the SDK's credit badge (web-containers 2.12.0 `credit-balance.js:97,105`).

## Next step (what the handler shows)

`apple` | `admin-picker` (change mode, either Admin mode) | `admin-no-paywall` (cred-07: the
notice that ibl.ai adds the credits, with Contact ibl.ai, either mode) | `choose-plan` (the SDK's
four cards) | `contact`. `admin-picker` and `admin-no-paywall` are the provider's own state; the
others are the SDK's store flags.

## Upgrade reason (`store/upgrade-reason.ts`)

| Field | Values | Set by | Cleared |
| --- | --- | --- | --- |
| `upgradeReason` | `"house"` \| `null` | `openHouseUpgrade()` (recruit's ten house openers), dispatched with `setOpenPricingModal(true)` | when `UpgradeModal` closes |

`UpgradeModal` renders "Upgrade for free" (`checkoutUrl` = the $0 checkout) for `"house"`, and
"Choose Your Plan" (no `checkoutUrl`) for `null`, which is how the SDK's `handle402Error` leaves it.

## Work in progress (`lib/iblai/work-in-progress.ts`, per tab, in memory)

| Field | Meaning |
| --- | --- |
| `edits` | forms of recruit's that hold unsaved changes (`useHoldsEdits(dirty)` registers and unregisters) |
| `running` | requests under way: `platformFetch` calls, agent turns, the CRM API's pending mutations |

`busy = edits > 0 || running > 0`. A failed request still ends its count.

## Platform switch

| Phase | Signal | A follower tab |
| --- | --- | --- |
| started (address-driven) | `tenant` written, storage cleared, 8 s lock | waits |
| started (chooser) | nothing in this browser's storage until the hand-back | waits |
| finished | `dm_token` written by the hand-back, with `tenant` | marked stale when stored `tenant` ≠ its platform |
| settled, idle | lock released, not busy | goes to `/`, which opens the session's platform |
| settled, busy | lock released, busy | stays; notice "You switched to {platform} in another tab." + Go; its writes refused (FR-S06); follows when no longer busy |
