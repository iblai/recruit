# Contract: switching platforms

## The profile menu (`components/crm/user-menu.tsx`)

| Prop | Value |
| --- | --- |
| `showOrganizationsLink` | `!locked` (sw-01: everyone in an unlocked build) |
| `onOrganizationsClick` | unset: the SDK runs `openTenantSwitcher({ authUrl, tenant, popup: true })` |
| `showTenantSwitcher` | `!locked` (unchanged) |
| `enableRbac`, `rbacPermissions` | unchanged: the row opens settings only for those who may manage the platform |
| `mainPlatformKey` | `useSubscriptionConfig().mainTenantKey` |

The chooser URL: `<authUrl>/me?action=switch-tenant&redirect-to=<origin>&tenant=<key>&popup=1`. In
the shell it replaces the app's page (no `popup` tab); the hand-back is
`/sso-login-complete?data=…`, resolved by `resolveSsoRedirectPath` to `/` when its path names
another platform.

## The follow (`components/house/switch-follow.tsx`, `lib/iblai/tenant-follow.ts`)

Moved from `providers/iblai-providers.tsx` into the platform layout, so its notice renders in the
shell. The providers' old effect is removed.

- `marksStale({ key, newValue, storedTenant, tabTenant }): boolean`: true only for `key ===
  "dm_token"` with a value, when the stored `tenant` is set and differs from the tab's platform.
- `mayFollow({ stale, switchInProgress, busy }): "follow" | "notice" | "wait"`: `wait` while the
  switch lock is held or the tab isn't stale; `notice` when stale and busy; `follow` when stale and
  idle.
- Every 2 s, and when the work-in-progress count drops to zero, the component asks `mayFollow`:
  `follow` → `window.location.href = "/"`; `notice` → the band below.

## The notice

A band under the top bar in the sample notice's style (`components/house/sample-notice.tsx`):
neutral text, one outline button.

- `switch.notice`: "You switched to {platform} in another tab." (`{platform}` from
  `platformName(key, tenant)`)
- `switch.go`: "Go", which goes to `/` at once.

## Stale writes (`lib/crm/api.ts`, `lib/iblai/platform.ts`)

`staleWrite({ method, storedTenant, routeTenant }): boolean` (in `lib/iblai/tenant-follow.ts`):
true for any method but GET when the stored `tenant` is set and differs from the address's
platform. Such a request is not sent; it fails with `{ status: "STALE", detail: <switch.staleWrite> }`.

- `switch.staleWrite`: "You switched to {platform} in another tab. Go there, or reload, to carry on."

## Work in progress (`lib/iblai/work-in-progress.ts`, `hooks/use-holds-edits.ts`)

`holdEdits(): () => void`, `startRequest(): () => void`, `isBusy(): boolean`, `onIdle(fn)`.
`useHoldsEdits(dirty: boolean)` holds while `dirty`. `platformFetch` and `agentTurn` wrap their
work in `startRequest`; the CRM API's pending mutations are read from the store.
