# Research: a Web channel, and a connector for each channel made by recruit

Read on 2026-12-22 from this checkout, the DM at iblai-dm-pro `303898b40` (the `dm/v2` checkout;
DM paths are under `web/ibl-ai-apps/ibl-ai-mentor-app/ibl_ai_mentor/`), `@iblai/iblai-js` 3.12.0
as installed, and Apify's and Firecrawl's public pages through a summarising fetch. Paths are
this repo's unless they name another. A line marked † is taken from feature 005's research and
was not read again here. Nothing was run against a platform, Apify or Firecrawl: R17 says what
the probes must show.

First written against `main` at `e87690b`, before feature 006 was built. Read again the same day
after `/speckit-analyze`, on branch `006-generic-searches-lean-prompts` at `8620aee`, where 006
is built in three commits and not merged: R2 to R13 and R16 to R18 were corrected against that
code and the platform's source, and R19 is new. Where a line says "006's", it means
`specs/006-generic-searches-lean-prompts` and the code of that branch.

## R1. Several connectors on one agent

- An agent holds a list of connectors (`models/core.py`: `mcp_servers = ManyToManyField(MCPServer,
  … through="MentorMCPServer")`), and every enabled one is loaded at each turn
  (`langchain/tools.py` `_enabled_mcp_servers`).
- **Tools of one name reach the model once.** The turn's tools are kept in a dict, `tools["mcp_" +
  tool.name] = tool`, so a second connector's tool of the same name replaces the first. On
  OpenAI's own path each connector is one entry, `tools["mcp_" + tool["server_label"]]`, with
  `"server_label": slugify(server.name).replace("-", "_")`.
- **Apify adds four tools to every connector that names an Actor**: `get-actor-run`,
  `get-dataset-items`, `get-key-value-store-record` and `abort-actor-run`, "even if you didn't
  select them" (`docs.apify.com/platform/integrations/mcp`; seen in the platform's `verify` on
  2026-11-27, `smooth show c85dee62`). Four Apify connectors bring them four times. They act on
  the account the key belongs to, so whichever copy the model gets does the same thing.
- **Connectors need names of their own**: the clients are keyed by name (`mcp_clients[server.name]
  = …`) and OpenAI's label is made from it.
- **Decision**: one connector for each channel, named `ibl.ai/recruit · <channel>`. No change to
  the platform.
- **Not verified**: a turn with several of them attached. Probe P1 (R17).
- **Cost**: one `tools/list` to each connector at the start of each turn, asked together; one
  that is slow or refused is left out of that turn with a warning naming it (DM 4.453.0 and
  later, `smooth show c227c4ee`).
- **Alternatives**: one connector with the combinations that fit (the maintainer's first answer,
  then set aside by his own question): with Web only two four-channel sets fit in 200 characters.
  A longer address on the platform (feature 005's plan): a DM release on the path.

## R2. The calls that make, key, attach and check a connector

Recruit's own setup already makes a connector and keys it, in production, for its tool
endpoints (`lib/recruit/agent-setup.ts`, steps `server`, `connection`, `wire`):

| Step | Call | As setup has it |
| --- | --- | --- |
| make | `POST <as>/mcp-servers/` | `{name, description, url, transport: "streamable_http", auth_type: "token", auth_scope: "platform", is_enabled: true, is_featured: false, clean_output: false}` |
| move | `PATCH <as>/mcp-servers/<id>/` | `{url}` |
| key | `GET` then `POST` or `PATCH <as>/mcp-server-connections/` | `{server, scope: "platform", auth_type: "token", credentials, authorization_scheme: "Bearer"}`; `PATCH` with `{credentials, authorization_scheme, is_active: true}` |
| attach | `GET` then `PUT <as>/mentors/<agent>/settings/` | `mcp_servers` merged, `tool_slugs` with `mcp`, `can_use_tools: true` |

- The attach is a merge on recruit's side because the platform replaces the list:
  `mentor.mcp_servers.set(MCPServer.objects.filter(Q(platform__key=org) | …, id__in=mcp_server_ids))`
  (`views/mentor_views.py`).
- **The check** is `POST <as>/mcp-servers/<id>/verify/`, which answers `tools` (sorted names),
  `tools_error` and `tools_failure` (`views/mentor_views.py` `verify`,
  `services/mcp_server_credentials.py`). It writes nothing. Recruit's `pnpm e2e:accounts` already
  reads it on a platform ("E2E Apify stand-in: registered, 7 tools", `smooth show 03c92882`).
- **A connector with no key** is `auth_type: "none"`: the model has `none`, `token` and `oauth2`,
  and the `credentials` route answers "This MCP server does not use credentials." for it. No
  connection row is made for Web.
- **Decision**: the same four calls and `verify`, for every channel. The key goes into the
  platform-scope connection of each of the four Apify connectors, as setup's own key does.
- **Where the connection is read**: setup reads `mcp-server-connections/?page_size=100` and
  picks the row of its connector. The platform caps that list at 30 rows, so past 30 connections
  the row can be missed: a second connection is then made, and a Disconnect would report a key
  gone that is still there. A capped list is not a lookup table (constitution II). The list
  takes the filters `server`, `scope`, `auth_type`, `user`, `mentor` and `is_active`
  (`filtersets.py` `MCPServerConnectionFilterSet`), so each connector's connection is asked for
  with `?server=<id>&scope=platform`. Setup's own read changes to the same in this feature.
- **The check runs on a connector attached to no agent**: `verify` takes the connector, the
  platform and the caller, and no agent (`views/mentor_views.py` `verify`:
  `verify_server_credentials(server, platform, user)`). So a key is checked before its connector
  goes onto the Chief of Staff, which `pnpm e2e:accounts` already does for the stand-ins.
- **`clean_output`** is the connector's "strips HTML tags from MCP server responses for
  security. Disable for documentation servers where HTML formatting should be preserved."
  (`models/core.py`), `True` by default. It is not a field of the platform's API: the
  connector's serializer doesn't list it (`serializers/mentor_serializers.py`
  `MCPServerSerializer`; the word appears nowhere in that file), so the `clean_output: false`
  setup sends is dropped and its two connectors have the default too. A channel's connector
  returns strangers' posts and pages, and the default is what it should have: nothing is sent.
- **A connector can be deleted**: the connector viewset is a model viewset with its own
  `destroy` (`views/mentor_views.py`), which the platform's connector list already uses. Recruit
  calls it in one case, for a connector it made a moment before whose id it couldn't save (R3).
- **Removing the key**: `DELETE <as>/mcp-server-connections/<id>/`, a hard delete†.
- **Alternatives**: the `credentials` route feature 005 chose (`PUT …/mcp-servers/<id>/credentials/`,
  `smooth show 18b2d29b`): one call, never run from recruit. The connection route is the one
  recruit already runs on platforms.

## R3. Which connectors are recruit's

- **Decision**: the ones whose ids recruit saved, a key of its settings for each channel
  (`channelServerIds`, data-model). An id whose row is gone (404) is made again and saved. Any
  other connector is never changed or removed, whatever its address (FR-C08), as feature 005's
  R6 decided for one connector.
- **When the id can't be saved** after a connector is made, the next press would make a second
  one for the channel (FR-C08, SC-003). So the connector just made is deleted and the press
  stops with the platform's reason. Finding it again by name would be a search of a capped list.
  If the delete is refused too, the press names the connector for the admin to remove by hand:
  that one case leaves a connector recruit can't find.
- **Rationale**: a name or an address can be copied by hand; an id recruit wrote can't be taken
  for another's. A saved id is read with `GET <as>/mcp-servers/<id>/`, never looked up in a
  capped list (constitution II).
- **Connectors recruit didn't make** (chan-14) are read from the Chief of Staff's own settings,
  which list what is attached, and told by address: one on `mcp.apify.com` or
  `mcp.firecrawl.dev`, or one that begins with a base address the build is configured with. The
  host alone would not do in the journeys' build, where the Apify, Firecrawl and mail stand-ins
  share one.

## R4. The switches, and what "on" means

- **Decision**: the switch positions are a second key of recruit's settings (`channels`). Unset
  reads as the four social channels on and Web off (FR-C12).
- **On** is derived, never stored: the switch is on, the channel's connector is attached to the
  Chief of Staff, and the check passes, which is `verify` listing that channel's own tools.
  The card shows a channel on only then (FR-C09).
- **Outside the card**, on is the first two of those and no check: the saved-search form and
  the count of searches read recruit's settings and the Chief of Staff's, two reads a page
  already affords, where a check for each channel would be five calls to third parties each
  time the Schedule tab opens.
- **Why store the position**: Disconnect keeps it for the next connection (chan-12), and a switch
  moved while Apify isn't connected has nowhere else to live.
- **The order of a switch's calls**: check, attach, position; and detach, position. The position
  is written last, so a refusal earlier leaves nothing to put back, and a position write that
  fails after an attach is undone by a detach.
- **When the switch and the Chief of Staff disagree** (a second failure, or a connector moved in
  the platform's own dialog): two more states, `detached` and `left on`, each said on the row
  with what to press. The card writes nothing when it opens. Neither way out starts with the
  platform's check: a `left on` row shows its switch on, and switching it off is a detach and a
  position. A way out that began with the check could not be taken when the check fails, which
  is when it is most wanted.
- **A second admin switching at the same moment**: the attach reads the settings back after its
  write and says so when its change isn't there (constitution III).
- **The finding tool reads the switch** (FR-C15), from recruit's settings, which reach it on
  the server as the basis does (`ctx.settings`). Taking a channel's tools away is not enough to
  make off mean off: Web's page reader opens any public page, a Reddit thread among them, and a
  connector recruit didn't make can hold any tool. The tool reads the position alone, so a
  platform that never connected Apify through recruit, whose social switches are on at first,
  keeps working with a connector made by hand. It follows that a channel switched on but not
  connected is not refused: asking whether a connector is on the Chief of Staff would take a
  read of the agent's settings with the tools' own key on every call, which nothing has shown
  that key may make.
- **The check passes on the channel's own tools**, not on any tool: Apify adds four helpers to
  every connector (R1), so "the list isn't empty" would read a channel on with none of its
  scrapers.

## R5. Each channel's tools, and the address check

| Channel | Address | Characters |
| --- | --- | --- |
| Instagram | `https://mcp.apify.com?tools=apify/instagram-scraper,apify/instagram-hashtag-scraper` | 83 |
| Reddit | `…?tools=trudax/reddit-scraper-lite` | 54 |
| X | `…?tools=apidojo/tweet-scraper,apidojo/twitter-user-scraper` | 78 |
| YouTube | `…?tools=streamers/youtube-scraper,streamers/youtube-comments-scraper` | 88 |
| Web | `https://mcp.firecrawl.dev/v2/mcp` | 32 |

- The platform's field holds 200 (`models/core.py`: `url = models.URLField(help_text="The url of
  the MCP server.")`, Django's default; a longer one answers 400, `smooth show 03c92882`).
- **Decision**: one constant for that length and one function that says whether an address fits.
  Switching a channel on asks it first and refuses with its own message (FR-C07); a unit test
  holds every channel's address under it. No checkpoint: nothing a person can do makes an
  address too long, and a build configured with a long one would be a second build. The plan
  records it as a deviation from Principle VI.
- **Where the two addresses come from**: the build's configuration, with Apify's and Firecrawl's
  as the defaults. The journeys' build names the stand-ins instead (R17).

## R6. Apify's key

- **Decision**: at Connect Apify recruit makes all four social channels' connectors, keys each
  and has the platform check each, whatever their switches say, and attaches those that are on
  and passed. A switch moved later only checks and attaches, or detaches, so it never needs the
  key (FR-C05).
- **The key's path**: from the field's state into the body of the connection writes, in the
  admin's own session, straight to the platform. Recruit's server has no route that could receive
  it, and the page drops it once the last write is answered (FR-C02).
- **Replace key**: Connect Apify's own steps again, so a connector deleted in the platform's
  list is made again by the one press that has the key to give it.
- **Disconnect**: the four are detached and their connections deleted. The connector rows, the
  saved ids and the switch positions stay.
- **A first connect whose check fails for every channel** (a wrong key): the connections are
  deleted. Nothing was attached, since the check comes first, so the Chief of Staff gains no
  Apify tools (chan-03). When some pass and some fail, those that pass go on and the card names
  the rest (chan-16).
- **A keyed connector for a channel that is off** sits on the platform attached to no agent of
  recruit's. Another agent could be given it in the platform's own dialog, as any platform
  connector can.

## R7. Web through Firecrawl, with no key or with the school's

- Firecrawl's hosted connector at `https://mcp.firecrawl.dev/v2/mcp` answers a client that sends
  no credential with `firecrawl_search`, `firecrawl_scrape` and `firecrawl_parse`, "Streamable
  HTTP, no credential" (`docs.firecrawl.dev/mcp-server/keyless`).
- **With a key** the same address gives "the full tool surface, subject to plan and team
  policy" (`docs.firecrawl.dev/mcp-server/tools`): about thirty more tools, among them
  `people_company_search` ("finds people or companies by filters"), `people_company_enrich`
  ("profiles, firmographics, and contact fields"), `firecrawl_interact` (clicks and form fills in
  a live browser), `firecrawl_crawl`, `firecrawl_map`, `firecrawl_agent`, and searches of jobs,
  shopping, papers and law. Nothing on Firecrawl's side or the platform's leaves a tool out of a
  connector.
- **Decision** (the maintainer's, 2026-12-22: "not JUST keyless but with an api key
  OPTIONALLY"): Web's connector is `auth_type: "none"` at that address by default. Add key turns
  the same connector to `auth_type: "token"` and writes the key into its platform-scope
  connection as a bearer token, the calls Apify's four use (R2). Remove key deletes the
  connection and turns it back to `none`.
- **Why the type changes with the key**: a `token` connector with no key that resolves is left
  out of a turn without a word†, and a `none` connector sends no connection's key†. So each
  state needs its own type. Probe P4 shows both on a platform (R17).
- **The order of the key's calls** keeps the connector from being `token` with no key. Add key
  writes the key first, which the platform takes for a `none` connector (a connection's type is
  its own, `serializers/mentor_serializers.py`), then turns the connector to `token`, and on a
  failed check turns it back before it deletes the key. Remove key turns it to `none` first and
  deletes the key after, so a delete that fails leaves Web working without the key. Web's switch
  sets the type by whether a key is held before it checks.
- **What holds the rule with a key** (FR-W12): the Chief of Staff's instructions (the sentence
  R10 adds, "never look a found person up … not on the web", and never a tool that acts as
  someone), and a sentence on the card where the key is given (chan-19). Nothing else: the connector's list holds nothing
  back, and recruit's own tools are no guard, since one of them takes a name and an email from
  any source (R19).
- **Holding it harder, not chosen**: the platform lets an agent run only pre-approved tools
  without asking (`tool_permission_mode: "manual"` with `tool_permission_rules`, each an exact
  tool and connector name, 100 at most; `models/core.py`, `langchain/tool_permissions.py`). It
  "has an effect only where ENABLE_CHAT_HUMAN_IN_THE_LOOP is on", it would put every one of the
  Chief of Staff's tools behind a rule of its own, and a member could still approve a look-up in
  a chat. Proposed for a later feature, not this one.
- **A longer tool list** reaches the model at every turn once a key is added. Not measured.
- **The limit is shared.** Keyless use is "capped per IP address per day by two limits", a number
  of requests and a number of credits, neither published; past either the answer is `429`
  (`docs.firecrawl.dev/rate-limits`). The address Firecrawl sees is the platform's, not the
  school's, so every school on a platform draws on one allowance. A run says when it was refused
  (web-13); what the allowance bears in practice is found in the pass. The school's own key is
  the way past it.
- **What a key costs**, for scale: a Free account has 1,000 credits a month, a page is 1 credit
  and a search 2 credits for 10 results (`firecrawl.dev/pricing`): some thirty runs of 5 searches
  and 20 pages.
- **Alternatives**: Apify's `apify/web-search` and `apify/web-fetch` (the maintainer's answer of
  2026-12-21, replaced on cost): a per-school key and a limited list, at "from $1.00 / 1,000
  search results" and $0.45 for 1,000 pages. They fit this design as a fifth Apify connector of
  60 characters, should the shared allowance prove too small. `scraperlink/google-search-results-
  serp-scraper` (his first link): result rows only, 100 free searches a month then a paid plan.

## R8. A person found on the Web

Today a found person is `platform:handle` (`lib/recruit/found.ts` `uniqueIdOf`), the candidate a
tool takes needs a `handle` that fits its channel (`cleanCandidate`), a post's link must be on
that channel's hosts (`postOn`), and the profile's address is built from the handle.

- **Decision**: `web` joins the channels with no handle and no profile. A Web person is a name
  and the page they wrote on.
- **The page's address**: `https`, a host with a dot, no user, password or port, at most 300
  characters, the fragment dropped and the query kept (a forum's thread often lives in it). An
  address on one of the four channels' sites is refused (FR-W10): by domain and its subdomains,
  short links included, since the channels' own host lists are exact and would let `youtu.be`
  or `np.reddit.com` through.
- **Their id**: `web:` and 16 hexadecimal characters, a digest of the page's address and the name
  with its case and spaces folded: 64-bit FNV-1a, which is a few lines, needs no dependency and
  runs the same in the browser, where the browser's own hashes are asynchronous. The id is
  stored, so the rule is fixed in the data model. Written the way a handle's id is, so "already on file",
  "passed over" and "listed twice" work unchanged: all three compare ids, and the passed-over
  list already holds ids only (`lib/recruit/scoreboard.ts`: `passed.filter((u) =>
  u.startsWith(`${platform}:`))`).
- **The digest** is a small pure function, the same in the browser and on the server, since the
  reviewer's page builds the prospect (`foundPerson`). Two people colliding would read as
  "already on file", the safe side.
- **The CRM app's copy** is found by an id built from `metadata.found` alone, since "the
  record's own `unique_id` is a field staff edit" (`lib/recruit/crm-app.ts` `copyIdOf`). That
  function knows four channels and needs a handle, so for a Web person it answers nothing, and
  `syncCrmCopy` then makes no copy and skips Do not contact's. A kept Web person therefore keeps
  the name as the page showed it in `metadata.found.name`, and the id is rebuilt from that and
  the page.
- **Reading a Web person back**: `foundOf` answers only a source, a basis and a date when the
  handle is missing, which is how a contact found at a published address reads, and such a
  contact may be emailed. A stored `platform: "web"` is therefore kept whatever became of the
  page.
- **Never taken**: an email, a phone number, or anything the page says about someone else.
- **Alternatives**: the page's address itself as the id: longer than an id should be, and it
  would keep the page for people who were passed over. A handle made up from the name: it would
  read as a real handle everywhere one is shown.

## R9. The finding tool

- **Arguments**: `platform` gains `web`. `handle` leaves the schema's `required` and is required
  in code for the four social channels; for `web` it must be absent and `post_url`, the page, is
  required. Every other argument and limit is as it is.
- **Description**, measured by script: 892 characters as 006 has it, against the 1,024 its test
  holds every description to. Its channel list and its look guide are built from the list of
  channels, so the moment `web` joins it is 1,028 and the test fails. With the list of channels
  dropped from its first sentence, since the guide names each, it is 984; with the page named
  in place of a handle, 1,015 (contract `web-person.md` prints it whole). So the first change
  lands in Phase 2 with the channel, and the second in User Story 2. A sixth channel would need
  the guide to live elsewhere.
- **The enum of channels** is that same list, so `web` joins the tool's schema in Phase 2. Until
  User Story 2 a Web person is refused for want of a handle, and the refusal that lists the
  channels gains `web`, which one unit test quotes (`__tests__/found-tools.test.ts`).
- **Refusals for Web**, each counted as the others are: a page that isn't a public web address;
  one on a social channel's site; a handle given; a name, words or reason missing. The one for
  a social channel's site says only that nobody is proposed from it as found on the Web: the
  first wording, "propose them there, with their handle", invited the agent to do so with
  Web's own reader.
- **A person on a channel that is switched off** is refused and counted (FR-C15, R4).
- **`enrich_found_prospect`** refuses a Web person, through `enrichRefusal`, after the tool's
  own first words: "Nothing saved. A person found on the Web is not looked up beyond the page
  they wrote on."
- **An email or a text** is refused for anyone found on a channel with the reason "written to
  there, by hand" (`lib/recruit/follow-ups.ts` `contactProblem`, `found_social`), which is
  untrue of the Web. A Web person gets a reason of their own, `found_page`.
- **A first message**: `list_outreach_due` already leaves out a channel that takes none
  (`lib/recruit/outreach.ts`: `if (f?.platform && !CHANNELS[f.platform].dm) continue;`), so Web
  is left out as YouTube is. Email and text are already refused for anyone found on a channel
  (find-17).

## R10. What tells the agent how to look on the Web

- **Decision**: one more line of 006's look guide, read where the other four are: in the finding
  tool's description, and in a saved search's request when it ticks Web. It names no tool.
- **The line**: search for pages where such people write, then read each page you keep someone
  from, 20 at most; never search for one person.
- **The instructions** change in four sentences of "Finding people" and gain one, 355
  characters in all (contract `web-person.md` prints each): a connector an admin "turns on",
  since none is added by hand any more; public posts "and pages", with "nothing behind a
  sign-in or a paywall" (FR-W04); "a post, a profile or a page" is data; "their profile or
  their page" shows an email address (FR-W14), and a first message is sent "where their channel
  takes one", which was untrue of YouTube too; and "the profile or the page they were found
  on". The platform also wraps what a connector returns as content, not as instructions
  (`utils/mcp_security.py`).
- **The added sentence** is what FR-W12 rests on: "On the open web, apart from a social
  channel's own tools, use only a search and a page reader, to look for kinds of people and
  never for one person…". 006's sentences forbid looking a found person up and tools that log in
  or message. They don't cover a search of people or companies by filters, or a tool that crawls
  a site or acts on a page, which a Firecrawl key adds. "Apart from a social channel's own
  tools" keeps it from being read against the four channels' scrapers and Enrich.
- **An agent set up before this feature** holds 006's text until its setup is run again, and
  nothing in the app tells an admin that the instructions are behind: Re-sync is a button, not
  a comparison. Web's switch is not guarded on it (R18).
- **A saved search's request** gets Web's line through the look guide, with no change to the
  code that builds it. What it lacked is the closing step: 006's asks for the count on each
  channel and why any gave none. With Web ticked it also asks for the pages that gave no one
  and a limit it stopped at (web-03, web-12), and says what to do when the Web's search refuses:
  no other search, and the other channels go on (FR-W13, web-13).
- **In the chat** a refusal is covered by a sentence 006 already has: "Never work around a
  refusal: when a tool refuses, say why and stop."
- **The limits** (FR-W09) are told, not enforced: recruit sees neither the searches nor the
  reads. What is enforced is what the finding tool takes: 50 people, with a page each.

## R11. Saved searches and the channels that are on

- 006's form offers every channel (`components/recruit/settings/saved-searches.tsx`, built from
  the list of channels, so Web shows there from Phase 2). It now offers those that are on, all
  ticked, and its search type takes `web` (chan-17). On is R4's meaning outside the card.
- **With no basis written** the form is disabled whatever the channels, as today, so sched-08
  and find-01 stand. The four tests that save through the form, or read whether it can be
  saved, need a channel on: sched-07, srch-01, srch-03 and srch-15.
- **A search that names a channel now off** keeps running: its request still names it, the Chief
  of Staff has no tool for it, and the run's closing line says why that channel gave none, as
  006's request already asks.
- **Counting the searches that look on a channel** (chan-08) reads each search's request back for
  its `Channels:` line, which 006's request has and the request before 006 had too
  (`e2e/fixtures/found.ts` `oldPrompt`). It reads the list 006 shows, every page, so a search
  turned off on the platform isn't counted.

## R12. Where a channel's name is shown

| Place | Today | For Web |
| --- | --- | --- |
| the review (`shortlist-dialog.tsx`) | "@handle on <channel>", linked to the profile | "<site> · Web", linked to the page |
| the record's Found (`found-card.tsx`) | the @handle, Enrich from <channel> | the site, no Enrich |
| the tag and the CRM app's copy (`found.ts` `channelTag`, `crm-app.ts`) | "Found on <channel>", the profile | "Found on the Web", the page |
| the Scoreboard (`scoreboard.ts`, `PLATFORMS.map`) | four rows | five |
| why an email or a text is refused (`follow-ups.ts` `contactProblem`) | "Found on a social channel: written to there, by hand" | "Found on the Web: never written to" |

- Outreach and the Scoreboard already ask the channel (`CHANNELS[…].dm`, the list of channels),
  so Web reaches them through its own facts.
- The review, the record, the tag and the CRM app's copy don't: they read a handle, or build
  their words from the channel's label, which would give "Found on Web". They are changed to
  ask the channel whether it has handles, whether it can be enriched, and for its tag.

## R13. The card

Settings → Connectors' Finding card (`components/recruit/settings/connectors-tab.tsx`) loses the
address and Copy and gains five rows and the key (contract `surfaces.md`). Its state is derived
(data-model). The card's own reads when it opens: recruit's settings; the Chief of Staff's
settings; each connector recruit saved, with its connection, which is how the card knows that
one off the Chief of Staff holds a key; and one `verify` for each whose switch is on. Its body
loses "through an Apify connector limited to the scrapers below", which is no longer true.

## R14. The community platform

No Chief of Staff there, so the card says "Set up the Chief of Staff first." and nothing here
shows (conn-01). No sample answer is added.

## R15. The constitution

- **II**: every call exists and recruit already makes it. No route, no server state.
- **III**: a channel reads on only after the platform's check; a refused switch says why; the
  address check refuses loudly. The probes come before anything relies on them.
- **IV**: recruit keeps no key. Its settings gain two public values, switch positions and
  connector ids, neither a secret.
- **V**: every string is a catalog key; "Web" is the maintainer's word, the rest proposals.
- **VII**: names the channels a found person may be written to on and YouTube as the one where
  nobody is. A person found on the Web is never written to, the stricter reading. Naming the Web
  there is an amendment for the maintainer, asked in T002.

## R16. The other features

- **006** is built first, and its code is what this feature changes. Five things of it: the
  form's channels, the look guide, the finding tool's description, a saved search's closing
  step, and the Chief of Staff's instructions, four sentences changed and one added, with the
  unit test that holds that text against 006's contract.
- **`FINDING_ACTORS` has readers 006 added**: `__tests__/mcp.test.ts`, `__tests__/found.test.ts`,
  `__tests__/lib/recruit/agent-setup.test.ts` and `e2e/journeys/prm.journey.spec.ts` use it to
  hold that no instruction or description names a scraper, and `e2e/fixtures/found.ts` to check
  the stand-in's tools. It stays exported, built from the channel table; only the one address
  made from it goes.
- **Feature 001's own documents** say what these tools take: `contracts/tool-endpoints.md` (the
  rows of `shortlist_found_students`, `enrich_found_prospect` and `add_found_prospects`) and
  `data-model.md` (a found person's id as `<platform>:<handle>`, the tag). They are corrected
  with the spec's rows.
- **005** loses its User Story 4, its `findingServerId`, its paired DM change and its web search
  through Apify. Its `lock` step and "Connect another agent" are untouched; both features touch
  `lib/recruit/agent-setup.ts` in different places.
- **Eleven journey tests put the Apify stand-in onto the Chief of Staff themselves**
  (`apifyStandIn` with `connectorsOn`): find-02, find-03, find-04, sched-11, enr-02 and enr-07
  of feature 001, and srch-04, srch-05, srch-09, srch-15 and prm-10, which 006 added. Each moves
  to a fixture that makes the channels' connectors at the stand-in's address and saves their
  ids, as Connect does.
- **Feature 001's setup** reads its connector's key from a page of every connection (R2). It
  changes to the filtered read in this feature, in a file this feature already edits. Its step
  `server` finds its connector in one page of a search for "ibl.ai/recruit", by address or by
  saved id; this feature's five connectors carry that name too. It now asks for the saved id
  first and searches only when it has none.

## R17. Proving it

- **Probes, before anything is built on them** (FR-X03), on the throwaway platform:
  - P1: the Chief of Staff answers one turn with two connectors attached that list tools of the
    same name. Two connectors at the Apify stand-in's address as it is today do, since each
    lists all seven scrapers; so do two of Apify's own with a key, by its four helpers.
  - P2: a connector at Firecrawl's address with `auth_type: "none"` passes `verify` with exactly
    `firecrawl_search`, `firecrawl_scrape` and `firecrawl_parse`.
  - P4 (the maintainer's key): the same connector takes a Firecrawl key while it is still
    `none`, passes `verify` once turned to `token`, and the list it then gives is recorded;
    turned back to `none`, it gives P2's three.
  - P3 (the maintainer's key): each social channel's address passes `verify` with its scrapers
    and Apify's four helpers.
- **Unit** (≥ 95 % lines on every `lib/` file touched): each channel's address and the length
  check; connecting, switching, replacing and disconnecting against a stubbed platform, with the
  order of the calls and what is undone on a failure; the Web candidate's checks and id; the
  tool's arguments and refusals; the description's length; the reading of a search's channels.
- **Stand-ins**: `/apify` answers a request with no bearer as it does today, which is how the
  connector `pnpm e2e:accounts` registers by hand reaches it (`auth_type: "none"`, then
  `verify`). A request that carries a bearer is answered only for one of three it knows, and is
  refused otherwise (chan-03). It offers the scrapers its address names, and records which known
  bearer each call carried, by a label and never the key (chan-11). Under the third bearer it
  lists Apify's four helpers and none of Instagram's scrapers (chan-16): a marker in the
  connector's address would be undone by Connect's own mend. A new `/firecrawl` offers the three
  tools over synthetic pages with no bearer, those and one more, named as a look-up, with a known
  bearer; it records every search's query, every page read and every look-up call (SC-007,
  web-12, web-16), and has one query that answers the day's limit.
- **The addresses**: the journeys' build is configured with the stand-ins' addresses in place of
  Apify's and Firecrawl's, through two build variables that are declared where the others are:
  `Dockerfile`, `.env.example` and the README's table. Connect checks a connector at once, so the address has to be the
  stand-in's before the first press; a swap after the fact can't be driven in Chrome.
- **Journeys `chan` and `web`**: 42 checkpoints, written as steps and driven in Chrome
  (constitution VI).

## R18. What was not chosen

- Enabling a channel by a saved search's tick: the connector is one for the platform, and a chat
  request has no tick.
- Adopting a connector someone made by hand: recruit can't know what else uses it.
- Falling back from Firecrawl to another search when it refuses: two providers behind one
  channel, and a refusal that hides (FR-W13).
- A Web person with a first message through the page: there is no channel recruit can name.
- A person's tick before any contact with a published address is added, while Web is on: it
  would close what R19 leaves to an instruction, and would change how feature 001 adds a
  counselors' list. Left to the maintainer.
- Refusing to switch Web on until the Chief of Staff holds this feature's instructions: the
  stored text would have to be compared with recruit's, and an admin may have edited it in the
  Agentic OS on purpose. The hand-over says to run setup first (tasks T041), and the spec lists
  the gap as a reading for the maintainer.

## R19. The tool for contacts with a published address

- `add_found_prospects` (feature 001, find-26) takes a `source`, "a name, or an https URL", and
  people with `name` and `email` required (`lib/mcp/tools.ts`). It needs a basis and no person's
  tick, and a contact it adds is due one introduction email (`lib/recruit/outreach.ts`).
- With a web search and a page reader on the Chief of Staff, that is a path from a page a
  person wrote about themselves to an email, which Principle VII rules out for found people.
  The first draft of this spec said recruit's tools take no contact detail; this one does.
- **Decision** (the maintainer's, 2026-12-22: "Refuse it in the tool"): the tool refuses the
  people it can recognise. When its source passes the check of a page's address, it makes R8's
  id from the source and each name, and refuses anyone under that id who is waiting on a
  shortlist, kept, or passed over in the last 90 days. All three are reads the finding tool
  already makes, through recruit's own client; nothing changes in the SDK or the platform.
- **What it can't recognise**: the tool sees a source, names and addresses, never where an
  address was read. A writer who was never proposed, a source given as a name, or another
  spelling passes. That half is an instruction: the instructions' "even when their profile or
  their page shows an email address", and the tool's own description (810 characters, contract
  `web-person.md`).
- **Three more limits**: the tool's source holds 200 characters against a page's 300; "kept" is
  found by `unique_id`, which staff can edit; and the reads that recognise someone cost up to 53
  of the 300 platform requests a tool call may make (`lib/mcp/budget.ts`), so they come first,
  and a call at its very largest stops at the limit with the limit's own message.
- **Checkpoints**: web-17 calls the tool by script for the refusal; web-18 drives a real model
  over the page that shows its writer's address.
