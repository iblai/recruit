# Contract: native links and the shell

The Tauri 2 shell (`src-tauri/`, identifier `ai.ibl.recruit`, product Recruit) loads the deployed
recruit and holds no app logic (constitution, Platform & Stack).

## The window

- `build.devUrl` and `build.frontendDist` point at the deployed recruit's host, with no
  `beforeDevCommand`.
- Allowed in the window: recruit's host, `*.iblai.app`, `*.iblai.org`, `*.stripe.com`, `ibl.ai`
  and localhost; anything else is blocked and only its origin is logged.
- Self-hosted platforms add their hosts to the allowed list; every origin, `iblai-recruit://`
  included, must be an allowed sign-in return on each platform.

## Schemes and returns

| Link                                    | From                                                                                                         | Becomes                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| `iblai-mentor://…/sso-login-complete?…` | a password sign-in in the window                                                                             | `<recruit>/sso-login-complete?…`                               |
| `iblai-recruit://…`                     | provider sign-in (macOS and iOS sign-in sessions, Android's browser, the Windows and Linux "Sign In" window) | `<recruit>/sso-login-complete?…` or `/mobile-sso-login?data=…` |
| any other path                          | —                                                                                                            | ignored                                                        |

A deep link that arrives before the window exists (a cold start on a phone) is loaded when it
opens. Sign-in from the shell goes straight to the sign-in app with `scheme=iblai-recruit`.

## Commands the app reads

| Command                        | Build flag                  | The app does                                                                                                                                      |
| ------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_locked_tenant` → string   | `IBL_TENANT`                | locks the app to that platform: sign-in asks for it, no switcher, another platform's address opens its home, a non-member sees Join only (FR-261) |
| `allow_in_app_purchase` → bool | `IBL_ALLOW_IN_APP_PURCHASE` | iOS without it: the SDK's restriction notice replaces every checkout (FR-262)                                                                     |
| `open_external_url`            | —                           | outside links and the checkout open outside the app                                                                                               |
| the network status command     | —                           | answers the SDK's network check                                                                                                                   |

## Proof

`pnpm shell:smoke` on each desktop, the touch tests per OS, and the desktop app in a macOS VM
(FR-273, constitution VI).
