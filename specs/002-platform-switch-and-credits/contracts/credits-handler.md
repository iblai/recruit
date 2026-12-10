# Contract: the credits handler

## `CreditsProvider` (`components/house/credit-exhaustion.tsx`)

Mounted once in `app/(app)/platform/[tenantKey]/layout.tsx`, inside `AdminModeProvider` and
`AccountSheetProvider`, around everything that can raise a refusal (the shell, the page, the
assistant panel, `UpgradeModal`).

- Wraps children in `SubscriptionConfigProvider` with `{ stripeEnabled: true, supportEmail:
  config.supportEmail(), openBillingTab }`; `mainTenantKey` is left to the SDK default.
- `openBillingTab()`:
  - billing on for the platform (`show_paywall`, or the community platform) → open the change-mode
    picker, in Admin or User mode;
  - otherwise → the cred-07 answer (default: `window.open(<osUrl>/platform/<key>, "_blank",
    "noopener")`, today's chat behaviour).
- The change-mode picker: `UpgradePackageModal` with `open`, `onClose`,
  `redirectUrl = loginReturnUrl(config.appUrl())`, `sourcePlatformKey = tenantKey`,
  `mainPlatformKey = useSubscriptionConfig().mainTenantKey`, `currentUserEmail`,
  `currentPlanKey` (data-model), `onPlanChanged` → refetch the billing query, and
  `onAddCredits` → close; `setAdminMode(true)` when `adminMode` is off; then
  `openAccount("billing")`. No `checkoutUrl`. Rendered only once the plan is read; a failed read
  shows the `credits.planFailed` toast instead. Nothing else changes Admin mode.
- Listens on `document` for `creditsexhausted`; for each event that passes `isCreditsRefusal` and
  the 1 s repeat gate, and while no dialog is open, calls `handle402Error({ error, message,
  pricing_table })`.
- Exposes `useOpenBilling()` for the chat's `navigateToAdminBilling`.

## `UpgradeModal` (`components/house/upgrade-modal.tsx`) and the reason

- `openHouseUpgrade(dispatch)` (in `store/upgrade-reason.ts`): dispatches `setUpgradeReason("house")`
  and the SDK's `setOpenPricingModal(true)`. It replaces every direct
  `setOpenPricingModal(true)` of recruit's (research R6 lists the eight).
- With the pricing flag set: reason `"house"` → `UpgradePackageModal` with `checkoutUrl` = the $0
  checkout and `ctaLabel` "Upgrade for free" (house-19 to house-21, cred-17); no reason → the same
  component with no `checkoutUrl`: "Choose Your Plan", the main platform's cards (cred-14, cred-15,
  house-24). Both pass `mainPlatformKey = useSubscriptionConfig().mainTenantKey` and
  `redirectUrl = loginReturnUrl(config.appUrl())`.
- Closing clears both the flag and the reason. The contact and Apple notices are unchanged.

## Dispatchers

| Source | Where | Keeps |
| --- | --- | --- |
| SDK data layer | `initializeDataLayer`'s handler map: `402: (e) => dispatchCreditsExhausted(bodyOf(e))` | the SDK's own error |
| `platformFetch` | before it throws a 402 | the thrown `CrmApiError` |
| `agentTurn` | a session `POST` answering 402, or a socket frame with `status_code: 402` | `NotStarted(402, …)` |
| SDK chat, SDK tabs | call `handle402Error` themselves (no dispatch) | |

## `lib/iblai/credits.ts` (pure, ≥ 95 % lines)

- `CREDITS_EVENT = "creditsexhausted"`, `REPEAT_WINDOW_MS = 1000`
- `bodyOf(error: unknown): Record<string, unknown>`: the data layer hands the body spread, or
  `{ status, body, message }`
- `isCreditsRefusal(body): boolean`: false for `has_access`, `item_type` or `pricing`
- `dispatchCreditsExhausted(body, target = document): void`
- `repeatGate(windowMs) → (now: number) => boolean`
- `currentPlanKey(billing, mainKey): string | null`
- `billingOn(tenant, stripeEnabled): boolean`: the SDK's `isStripeActivated` rule

## Copy (`messages/en.json`)

- `credits.planFailed`: "Recruit couldn’t read this platform’s plan. Try again in a moment."
