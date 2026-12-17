# Contract: routes

Every address recruit serves. "Per request" means the server renders the page per request only to
carry its content policy (research R3); a signed-in page fetches nothing on the server. The stories
and checkpoints for each are in [spec.md](../spec.md#route-inventory).

## Signed-in app (client pages, rendered per request for the policy)

| Route                                               | Parameters                                                              | Who                                                            | Notes                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------ |
| `/`                                                 | —                                                                       | signed-in users                                                | picks the platform (FR-012); a visitor goes to sign-in |
| `/sso-login-complete`                               | `data`, `redirect-path` (`^/(?![/\\])`)                                 | the sign-in app's return                                       | the SDK's landing                                      |
| `/mobile-sso-login`                                 | `data`                                                                  | the native apps' return                                        | the SDK's landing; no data → `/error/400`              |
| `/error/[code]`                                     | `code`                                                                  | anyone                                                         | 400, 403, 404, any other                               |
| `/platform/[tenantKey]`                             | —                                                                       | members, admins; others see the preview                        | Home                                                   |
| `/platform/[tenantKey]/dashboard`                   | —                                                                       | members, admins                                                | Funnel                                                 |
| `/platform/[tenantKey]/prospects[/[id]]`            | `?new=1`, filters                                                       | members, admins                                                |                                                        |
| `/platform/[tenantKey]/schools[/[id]]`              | `?new=1`                                                                | members, admins                                                |                                                        |
| `/platform/[tenantKey]/applications[/[id]]`         | `?new=1&person=&organization=`                                          | members, admins                                                | Board or Table                                         |
| `/platform/[tenantKey]/activities`                  | `?new=1`                                                                | members, admins                                                |                                                        |
| `/platform/[tenantKey]/tags`                        | —                                                                       | members, admins                                                |                                                        |
| `/platform/[tenantKey]/landing-pages[/[slug]]`      | `?new=1`                                                                | members read; admins in Admin mode edit                        |                                                        |
| `/platform/[tenantKey]/needs-you`                   | —                                                                       | every member                                                   |                                                        |
| `/platform/[tenantKey]/conversations[/[sessionId]]` | —                                                                       | admins in Admin mode; a handed-over chat for its counselor     |                                                        |
| `/platform/[tenantKey]/scoreboard`                  | —                                                                       | admins in Admin mode                                           |                                                        |
| `/platform/[tenantKey]/recruit`                     | —                                                                       | admins in Admin mode                                           |                                                        |
| `/platform/[tenantKey]/settings`                    | `?tab=agent\|schedule\|connectors\|pipelines\|sources\|branding\|about` | admins in Admin mode; CRM Managers (pipelines, sources, about) | unknown tab → agent                                    |
| `/platform/[tenantKey]/notifications[/[id]]`        | —                                                                       | everyone signed in                                             |                                                        |
| `/platform/[tenantKey]/onboarding[/[agentId]]`      | `?flow=admin\|user`                                                     | first run; agent links                                         | inside the shell                                       |
| `/platform/[tenantKey]/admin/users`                 | —                                                                       | admins in Admin mode                                           | Users & roles                                          |
| any other address                                   | —                                                                       | anyone                                                         | recruit's not-found notice                             |

On `main` every signed-in route answers from the sample (FR-220); Users & roles opens the upgrade
dialog.

## The public side (server components, per request)

| Route                   | Parameters                                     | Who    | Contract                         |
| ----------------------- | ---------------------------------------------- | ------ | -------------------------------- |
| `/p/[tenantKey]/[slug]` | `utm_*`, `gclid`, `gbraid`, `wbraid`, `fbclid` | anyone | [public-side.md](public-side.md) |
| `/chat/[tenantKey]`     | `page`, `frame=page`, `embed=true`             | anyone | [public-side.md](public-side.md) |

## The tool endpoints (route handlers)

| Route                               | Caller                                      | Contract                               |
| ----------------------------------- | ------------------------------------------- | -------------------------------------- |
| `POST /api/mcp/[tenantKey]`         | the platform, with the Chief of Staff's key | [tool-endpoints.md](tool-endpoints.md) |
| `POST /api/mcp/[tenantKey]/recruit` | the platform, with Recruit's key            | [tool-endpoints.md](tool-endpoints.md) |

## Static files

`/embed.js` (the launcher), `/sw.js` (the service worker), `/manifest.webmanifest`, the icons.

## Hand-offs out of recruit

| To                                                           | When                                   | Returns to                    |
| ------------------------------------------------------------ | -------------------------------------- | ----------------------------- |
| `<auth>/login?app=mentor&redirect-to=<recruit>[&tenant=<p>]` | sign-in, switch, sign in again         | `/sso-login-complete`         |
| `<auth>/join?tenant=<p>&redirect-to=<address>`               | Join on a preview                      | the same address              |
| `<dm>/…/stripe/checkout/redirect/credits-free-plan/…`        | Upgrade for free, Create Your Platform | the sign-in app, then recruit |
| the SDK's pricing session                                    | Upgrade Plan                           | the sign-in app, then recruit |
| the OS (`https://os.ibl.ai`)                                 | Tune in the Agentic OS                 | —                             |

Not served: `/api/auth-redirect`, `/api/admin/*`, `/p/__sample__/*` (spec, Changes).
