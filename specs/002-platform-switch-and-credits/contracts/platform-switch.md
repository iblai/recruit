# Contract: switching platforms

## The profile menu (`components/crm/user-menu.tsx`)

| Prop | Value |
| --- | --- |
| `showOrganizationsLink` | `!locked` (sw-01: everyone in an unlocked build) |
| `onOrganizationsClick` | unset: the SDK runs `openTenantSwitcher({ authUrl, tenant, popup: true })` |
| `showTenantSwitcher` | `!locked` (unchanged) |
| `enableRbac` | `config.enableRBAC() \|\| !isAdmin`: the SDK's `checkRbacPermission` lets everyone through when it is false, so a non-admin's row follows the platform's roles (sw-06); an admin's menu keeps the build's setting, since the settings' API tab asks for `/apitokens/#list`, which the SDK never loads |
| `rbacPermissions` | unchanged: the permissions the SDK's `TenantProvider` loads (`/platforms/<key>/`, `/groups/`, `/roles/`, `/policies/`, `/usergroups/`, `/watchedgroups/`) |
| `mainPlatformKey` | `useSubscriptionConfig().mainTenantKey` |

The chooser URL: `<authUrl>/me?action=switch-tenant&redirect-to=<origin>&tenant=<key>&popup=1`. In
the shell it replaces the app's page (no `popup` tab); the hand-back is
`/sso-login-complete?data=…`, resolved by `resolveSsoRedirectPath` to `/` when its path names
another platform.

## The follow (`components/house/switch-follow.tsx`, `lib/iblai/tenant-follow.ts`)

Moved from `providers/iblai-providers.tsx` into the platform layout, so its notice renders in the
shell. The providers' old effect is removed.

- `marksStale({ token, storedTenant, tabTenant }): boolean`: true when a session token is stored
  and the stored `tenant` is set and differs from the tab's platform. A switch that only starts
  clears storage and writes the new `tenant` with no token, so only the hand-back's session counts.
  Read from storage on each check, not from `storage` events: the sign-in landing writes its keys
  one by one, and a token written with the value it already had fires no event.
- `mayFollow({ stale, switchInProgress, busy }): "follow" | "notice" | "wait"`: `wait` while the
  switch lock is held or the tab isn't stale; `notice` when stale and busy; `follow` when stale and
  idle.
- Every 2 s, when the tab stops holding work (`onIdle`) and when its CRM writes drop to zero, the
  component asks `mayFollow`: `follow` → `window.location.href = "/"`; `notice` → the band below,
  naming the platform as stored then (its list may be stored after its session).
- `leaver(go, quiet = 10 000 ms)`: `follow` goes only when the tab hasn't left in the last `quiet`
  ms, since those checks arrive together and a navigation asked for again is cancelled and started
  over; `leave`, Go's, goes at once.

## The notice

A band under the top bar in the sample notice's style (`components/house/sample-notice.tsx`):
an `<output>` with neutral text and Go as its underlined text button. Previews have no shell, so no
band and no follow.

- `switch.notice`: "You switched to {platform} in another tab." (`{platform}` from
  `platformName(key, tenant)`)
- `switch.go`: "Go", which goes to `/` at once.

## Stale writes (`lib/crm/api.ts`, `lib/iblai/platform.ts`)

`staleWrite({ method, storedTenant, routeTenant }): boolean` (in `lib/iblai/tenant-follow.ts`):
true for any method but GET when the stored `tenant` is set and differs from the address's
platform. Such a request is not sent; `staleWriteRefusal(method, pathname)` returns its failure,
`{ status: "STALE", detail: <switch.staleWrite> }`: the CRM base query returns it as the error, and
`platformFetch` throws it, so each caller's error message shows it where they acted (sw-11).

- `switch.staleWrite`: "You switched to {platform} in another tab. Go there, or reload, to carry on."

## Work in progress (`lib/iblai/work-in-progress.ts`, `hooks/use-holds-edits.ts`)

`holdEdits(): () => void`, `startRequest(): () => void`, `whileRunning(work)`, `isBusy(): boolean`,
`onIdle(fn)`. A release ends its hold once, however often it is called. `useHoldsEdits(dirty:
boolean)` holds while `dirty`; `changedFrom(opened, now)` tells a form's edit. `platformFetch` and
`agentTurn` run their work in `whileRunning`; the CRM API's pending mutations are read from the
store.
