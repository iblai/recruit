# Contract: the platform routes recruit uses

Production routes only (Principle II). The browser calls them with the SDK's session
(`Authorization: Token <dm_token>`); the tool endpoints call them with the key the platform
presents (`Api-Token <key>`); the public side calls the public ones with no credential. "Probe"
marks a route a slice proves on the target platform before relying on it (research R14). Shapes and
limits are in [first-recruit-reference.md](../first-recruit-reference.md).

## The CRM (`<dm>/api/crm`, every call with `app=recruit` but the CRM app's copy)

| Route                                                                          | Used for                                           | Notes                                              |
| ------------------------------------------------------------------------------ | -------------------------------------------------- | -------------------------------------------------- |
| `GET /overview/`                                                               | the scope check, Funnel, the brief                 | the `app` echo confirms the scope (probe)          |
| `GET POST PATCH DELETE /persons/` and `/persons/<id>/`                         | prospects                                          | search, filters, ordering, paging                  |
| `PATCH /persons/<id>/metadata/`                                                | recruitment fields, consent, Do not contact, found | merge patch; `null` removes                        |
| `POST /persons/merge/`, `/persons/<id>/link-user/`, `/persons/<id>/invite/`    | merge, link, invite                                | `is_admin` only from an admin in Admin mode        |
| `GET POST PATCH DELETE /organizations/` and `/<id>/`                           | schools                                            |                                                    |
| `GET POST PATCH DELETE /deals/` and `/<id>/`                                   | applications                                       | `search` over title and description                |
| `GET /deals/board/?pipeline=&limit=`                                           | the board                                          | per stage count, totals, `has_more` (probe)        |
| `POST /deals/<id>/move-stage/`, `/won/`, `/lost/`                              | moves, enroll, withdraw                            |                                                    |
| `GET POST PATCH DELETE /activities/` and `/<id>/`                              | activities, timelines, markers                     | `metadata__has_key` for markers                    |
| `GET POST PATCH DELETE /pipelines/`, `/pipelines/<id>/stages/`                 | funnels, stages                                    |                                                    |
| `POST /pipelines/<id>/stages/reorder/` (`{order: [every stage id]}`)           | a funnel's stage order, all or nothing             | 400 unless every stage is listed once              |
| `GET POST PATCH DELETE /lead-sources/`                                         | sources                                            |                                                    |
| `GET POST PATCH DELETE /tags/`, `POST/DELETE /<kind>/<id>/tags/`               | tags                                               |                                                    |
| `GET /members/?query=`                                                         | counselor pickers                                  | (probe)                                            |
| `GET /search/?q=&limit=`                                                       | ⌘K                                                 |                                                    |
| `GET POST PATCH DELETE /web-forms/` and `/<slug>/`, `GET /<slug>/submissions/` | landing pages                                      |                                                    |
| `GET /orgs/<p>/web-forms/<slug>/`                                              | the public page                                    | no credential (probe)                              |
| `POST /orgs/<p>/web-forms/<slug>/submissions/`                                 | the public form                                    | no credential, 20 a minute per network (probe)     |
| the CRM app's own `/persons/`, `/tags/`, `/activities/` with no `app`          | the CRM app's copy of a kept student               | create, tag, note, Do not contact; never remove it |

## Core (`<dm>/api/core`)

| Route                                                                               | Used for                            | Notes                                          |
| ----------------------------------------------------------------------------------- | ----------------------------------- | ---------------------------------------------- |
| `GET PUT /orgs/<p>/metadata/`                                                       | recruit's settings (`apps.recruit`) | the GET is public; a PUT merges; `null` unsets |
| `GET /users/platforms/`                                                             | memberships                         | through the SDK                                |
| `GET /orgs/<p>/logo/`                                                               | logos                               |                                                |
| `DELETE /platform/api-tokens/<name>?platform_key=<p>`, `POST /platform/api-tokens/` | each agent's key                    | from the browser as an admin (probe)           |
| `GET /rbac/policies/?name=CRM%20User`                                               | the key's policy                    | (probe)                                        |

## Agents (`<dm>/api/ai-mentor`, through the SDK where it has a hook)

| Route                                                                            | Used for                                      | Notes                                 |
| -------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------- |
| `POST /orgs/<p>/users/<u>/mentor-with-settings/`                                 | creating each agent                           | template `ai-mentor`                  |
| `GET PUT /orgs/<p>/users/<u>/mentors/<id>/settings/`                             | prompts, tools, visibility, safety            |                                       |
| `GET POST PATCH /orgs/<p>/users/<u>/mcp-servers/` and `/mcp-server-connections/` | the tool endpoints, the mail connector, Apify | `auth_scope` `platform`               |
| `POST /orgs/<p>/users/<u>/mcp-servers/<id>/verify/`                              | listing a connector's tools                   |                                       |
| `POST /orgs/<p>/users/<u>/sessions/` and the chat transport                      | one agent turn (send, enrich, draft)          | from the browser (probe, research R4) |
| the platform's agent tasks (through the SDK)                                     | daily outreach, saved searches                | crontab in UTC                        |
| prompts search and create (`/api/search/…/prompts/`, `/api/ai-prompt/…/prompt/`) | suggested prompts                             | best effort                           |
| `GET /orgs/<p>/users/<u>/recently-accessed-mentors/`                             | whether a 403 came from an ended session      | an ended session: 401 (research R17)  |

## Payments and sign-in

The free checkout and the pricing session (`<dm>/api/service/stripe/…`), the sign-in app's login,
switch, logout and join addresses: [routes.md](routes.md), hand-offs.

## No new route

This plan writes no new platform route and changes none. What waits on the platform is listed in
the spec's "Waiting on the Platform and the SDK".
