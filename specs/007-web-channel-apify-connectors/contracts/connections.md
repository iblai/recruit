# Contract: finder's channel connectors on the platform

Every call exists in production (research R2). Finder's setup already makes the writes, for
its own tool endpoints, and `pnpm e2e:accounts` the check. The read of one connector, the
filtered read of a connection and the two deletes are in the platform's source and new to finder.
`<as>` is `/api/ai-mentor/orgs/<p>/users/<u>`, in the admin's own session. Nothing here goes
through finder's server.

## The pieces

| Piece | Call | Body or reading |
| --- | --- | --- |
| read ours | `GET <as>/mcp-servers/<id>/` for a saved id | a 404 means: make one |
| make | `POST <as>/mcp-servers/` | `{name: "ibl.ai/finder · <label>", description, url: <the channel's address>, transport: "streamable_http", auth_type: "token" (Web: "none"), auth_scope: "platform", is_enabled: true, is_featured: false}`  |
| remember | `PUT /api/core/orgs/<p>/metadata/` | `channelServerIds.<channel>`, as soon as the connector exists. Refused: the connector just made is deleted, `DELETE <as>/mcp-servers/<id>/`, and the press stops with the platform's reason. If that delete is refused too, the press names the connector it couldn't save or remove, for the admin to remove in the platform's list (contract `surfaces.md`): finder can't find it again, and the next press makes another  |
| mend | `PATCH <as>/mcp-servers/<id>/` | `{url}` when the address isn't the channel's; `{auth_type}` when Web's type doesn't match whether it holds a key |
| its key | `GET <as>/mcp-server-connections/?server=<id>&scope=platform` | that connector's own connection in the platform's scope, asked for by the platform's `server` and `scope` filters; a row that is active means it holds a key. Two admins connecting at once can leave more than one row: a key write keeps one and deletes the rest, and `unkey` deletes them all |
| key | its key, then `POST <as>/mcp-server-connections/` or `PATCH …/<connection>/` | `{server, scope: "platform", auth_type: "token", credentials: <the key>, authorization_scheme: "Bearer"}`; `PATCH` with `{credentials, authorization_scheme: "Bearer", is_active: true}` |
| unkey | its key, then `DELETE <as>/mcp-server-connections/<connection>/` | nothing to delete is success, a row gone in between included |
| check | `POST <as>/mcp-servers/<id>/verify/` | on a connector whether or not it is on the Chief of Staff. Passed when `tools` holds every tool the channel's check must list (data-model, "Channel connector"); the count shown is the list's length. Else the reason is `tools_error`, else `tools_failure.reason`, else that the platform listed no tools, else the tools it doesn't list (contract `surfaces.md`). A check the platform refuses is one that didn't pass, with its reason: it stops no press, and a key already replaced or removed is reported so |
| attach, detach | `GET` then `PUT <as>/mentors/<chief>/settings/`, then `GET` again | `mcp_servers` with the id added or removed, `can_use_tools: true`, and `tool_slugs` only to add `mcp` when the agent lacks it: a write replaces the agent's tools, which the read lists as `mentor_tools`, not `tool_slugs`. Already so: nothing is written. The read back must show the change, and one that doesn't is said (contract `surfaces.md`) |
| position | `PUT /api/core/orgs/<p>/metadata/` | `channels.<channel>` |

- A connection is never looked for in a page of every connection: the platform's list is capped
  at 30 rows, and a capped list is not a lookup table (constitution II). The same read replaces
  the page of 100 that feature 001's setup reads for finder's own connector
  (`lib/finder/agent-setup.ts`, step `connection`). Setup's step `server` asks for the id it
  saved first, `GET <as>/mcp-servers/<id>/`, and searches by name only when it saved none or
  that id is gone.
- Before `make` or `mend`, the address is measured: one over the platform's length stops there
  with the address message (FR-C07) and no call is made.
- One press runs at a time on a page, the count of saved searches before a channel goes off
  included, and it goes on when the tab is left: each writes the Chief of Staff's whole list.
- A press stops at the first call the platform refuses, a check apart, says the platform's reason where the
  admin pressed, and undoes only what this contract says it undoes. An undo that is itself
  refused is said too, and leaves a state the card names when it next opens.

## Connect Apify, and Replace key

The same steps, for each of the four social channels in order. A channel whose check doesn't
pass is recorded and the next goes on. A call the platform refuses stops the press there, and
what the earlier channels did stands.

1. read ours, else make; remember.
2. mend, when the address isn't the channel's.
3. key.
4. check, whatever the channel's switch says.
5. attach, when the switch is on and the check passed.

- **Every channel failed its check, and none held a key before the press** (a first connect with
  a wrong key): each is unkeyed again. Nothing was attached, so the Chief of Staff gains no Apify
  tools, and the card shows the first reason (chan-03).
- **Some failed**: those keep the key, stay off the Chief of Staff and read `failing`, each with
  its reason; the rest are on (chan-16).
- **Replace key with a key that fails**: the new key stays in place and the rows read `failing`.
  The admin asked for that key. A connector that was on the Chief of Staff stays there.
- **A connector deleted in the platform's own list** is made again at step 1 of the next Replace
  key, which is the only press that has the key to give it (chan-23).
- The key is held in the field's state from the paste to the press, which clears it. It is in no other request, no storage and no log (FR-C02).

## A switch

| Switch | Calls, in order | When one fails |
| --- | --- | --- |
| a social channel, on, its connector holds a key | read ours; check; attach; position | a failed check or attach changes nothing and leaves the switch off; a failed position write detaches again |
| a social channel, on, its connector missing or without a key | position only: the row reads `waiting` | the switch stays as it was |
| Web, on | read ours, else make and remember; mend, so its address is the channel's and its type is `token` when it holds a key and `none` when it doesn't; check; attach; position | as for a social channel |
| any channel, off | detach; position | a failed detach leaves the switch on; a failed position write is said, and the row then reads `detached` |
| a row that reads `left on`, off | detach; position. Its switch shows on, so off is the one press it offers | as for any channel, off |

- The switch never asks for a key and never sends one (FR-C05).
- Switching off never asks the platform's check, so a connector whose check fails can always be
  taken off (chan-22). A row that reads `detached` is put right by off, then on (chan-21).
- Before a channel goes off, the saved searches that look there are counted (data-model, "A
  saved search's channels") and the admin confirms on the card (chan-08).

## Disconnect (Apify)

Each of the four is detached and unkeyed. The connector rows, the saved ids and the positions
stay. Web is not touched.

## Firecrawl's key (Web)

Ordered so that the connector is never `token` with no key, which the platform would leave out
of a turn without a word (research R7): the key is written before the type changes, and deleted
after it changes back. The platform takes a key for a connector whose type is `none`.

| Press | Calls, in order | When one fails |
| --- | --- | --- |
| Add key | read ours, else make and remember; key; mend to `auth_type: "token"`; check, whether Web is on or off | a refused key write changes nothing; a refused mend unkeys; a failed check mends back to `none`, then unkeys (chan-19) |
| Replace key | key; check | the new key stays, as for Apify's |
| Remove key | mend to `auth_type: "none"`; unkey; check (chan-20) | a failed mend changes nothing; a failed unkey leaves the key on the platform and the connector working without it, and Remove key is still offered |

A key added while Web is off is kept on the connector and used when Web goes on.

## The card's status, when it opens

1. `GET /api/core/orgs/<p>/metadata/`: finder's settings, read again before every press too, so an
   id another admin saved a moment ago is used and no second connector is made.
2. `GET <as>/mentors/<chief>/settings/`: what is on the Chief of Staff.
3. For each connector finder saved: read ours, and its key.
4. For each of those whose switch is on, and which holds a key or is Web's: check.

Nothing is written. A connector on the Chief of Staff that is not ours (data-model, "Channel
connector") is named (chan-14) and nothing is called on it. A read the platform refuses shows
the card's status error with its reason (conn-11); a check it refuses shows that row as
`failing` with its reason.

## The saved-search form's reads

Reads 1 and 2 above, and nothing else: a channel is offered when its switch is on and its
connector is on the Chief of Staff (chan-17).

## What finder never does

- change, key, attach or remove a connector whose id it didn't save, but for the one it made a
  moment before and couldn't save;
- make a second connector for a channel while its saved one answers;
- send a key anywhere but the platform's connection write;
- set a connector's scope to anything but the platform's;
- look a connection up in a list it didn't filter to one connector;
- write anything when the card opens.

## Known limits

- The platform's check prefers a connection the asking admin holds for themself on that connector:
  one whose own key is on finder's connector sees that key checked, not the platform's.
- The check doesn't look at whether a connector is enabled. The platform's own dialog has no
  control for it, so a connector disabled through the API would read as on.
