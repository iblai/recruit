# Data model: a Web channel, and a connector for each channel

Finder stores two more values in its settings on the platform, makes up to five platform records
it then reuses, and lets a found person be someone without a handle. Nothing is stored on
finder's server or in the browser (constitution II, IV). Decisions are in
[research.md](research.md); the calls and texts are in [contracts/](contracts/).

## Channel (in code, `lib/finder/found.ts`)

Each channel says for itself what the rest of the app asks of it. `web` is new, and so are
`handles`, `enrich` and `tag`, which the four social channels answer as the app behaves today.

| Field | Instagram, Reddit, X | YouTube | Web |
| --- | --- | --- | --- |
| `label` | its name | "YouTube" | "Web" |
| `handles` | yes: a handle of the channel's own shape | yes | no |
| `hosts` | the channel's sites | its sites | none of its own; the four channels' sites are refused ("The page's address") |
| `dm` (a first message can be sent there) | yes | no | no |
| `enrich` (Enrich is offered) | yes | yes | no |
| `look` (006's look guide; required of every channel) | 006's line | 006's line | contract `web-person.md`, "How to look" |
| `tag` (the tag on a kept person, and the title of the CRM app's note) | "Found on <label>" | "Found on YouTube" | "Found on the Web" |

## Channel connector (in code, `lib/finder/connectors.ts`)

| Channel | Tools its address names | The check must list | `auth_type` | Address |
| --- | --- | --- | --- | --- |
| `instagram` | `apify/instagram-scraper`, `apify/instagram-hashtag-scraper` | both, as the platform lists them: `/` written `--` | `token` | the Apify address and `?tools=` with the two |
| `reddit` | `trudax/reddit-scraper-lite` | it, likewise | `token` | likewise, with the one |
| `x` | `apidojo/tweet-scraper`, `apidojo/twitter-user-scraper` | both, likewise | `token` | likewise |
| `youtube` | `streamers/youtube-scraper`, `streamers/youtube-comments-scraper` | both, likewise | `token` | likewise |
| `web` | none named: the connector's own | `firecrawl_search` and `firecrawl_scrape` | `none`, or `token` while the school's Firecrawl key is added | the Firecrawl address |

- **The two base addresses** come from the build's configuration: `https://mcp.apify.com` and
  `https://mcp.firecrawl.dev/v2/mcp` unless it says otherwise (research R5, R17).
- **Length**: an address MUST be 200 characters at most, the platform's field. One constant, one
  function; a channel whose address is longer can't be switched on (FR-C07).
- **Name**: `ibl.ai/finder · <label>`, different for each, since the platform keys an agent's
  connectors by name (research R1).
- **Every one** is `auth_scope: "platform"`, `transport: "streamable_http"`, `is_enabled: true`
  and `is_featured: false`. Nothing else is sent: `clean_output`, which setup sends for
  finder's own two, is not a field the platform's API takes, so every connector made through it
  has the platform's default, which strips the HTML from what a connector returns (research R2).
- **The check passes** when the platform's list holds every tool of "The check must list". A
  list that is empty, or holds only what Apify adds to every connector, doesn't pass (FR-C09).
- **The seven scrapers** stay exported as one list, `FINDING_ACTORS`, now built from this table:
  three unit tests, the `prm` journey and the journeys' fixture read it today. Their one address
  (`FINDING_CONNECTOR_URL`) goes.
- **Not ours**: a connector on the Chief of Staff whose id isn't in `channelServerIds` and whose
  address is on `mcp.apify.com` or `mcp.firecrawl.dev`, or begins with one of the two base
  addresses. The second half is what tells the stand-ins apart in the journeys' build, where
  every stand-in shares a host. Whether such an Apify connector is limited stays feature 001's
  reading: its address names scrapers among the seven and nothing else.

## Finder's settings (`apps.finder` in the platform's public metadata)

Added to `FinderSettings` (`lib/finder/org-settings.ts`), written by an admin's session with
`PUT /api/core/orgs/<p>/metadata/`, which merges.

| Key | Type | Written by | Read by |
| --- | --- | --- | --- |
| `channels` | a boolean for each of the five channels, any of them absent | a channel's switch | the card; the saved-search form; the finding tool |
| `channelServerIds` | a connector id for each of the five channels, any of them absent | Connect Apify, Replace key, Web's switch and Add key, as soon as a connector exists | the card; the saved-search form; every later connect and switch |

- **`channels` unset, or a channel absent from it**: on for the four social channels, off for Web
  (FR-C12).
- **`channelServerIds`** is saved before anything else is done with a new connector. If that
  write is refused, the connector just made is deleted again, so a failure never leaves one
  finder can't find (contract `connections.md`).
- Both are public, as every key of these settings is. Neither is a secret: a position and an id.
- Feature 005's `findingServerId` is never written.

## A channel's state (derived, shown on the card)

Inputs, each read from the platform when the card opens (contract `connections.md`, "The card's
status"): the two settings; the Chief of Staff's `mcp_servers`; for each connector finder
saved, whether it exists and holds a key; and the platform's `verify` for each whose switch is
on.

| State | Rule | The row shows |
| --- | --- | --- |
| `off` | the switch is off and the connector isn't on the Chief of Staff | the switch, off |
| `waiting` | the switch is on, the channel needs Apify, and its connector doesn't exist or holds no key | "Connect Apify to turn this on"; once another channel holds the key, "Replace the Apify key to turn this on" |
| `on` | the switch is on, the connector is on the Chief of Staff, and the check passes | "On · N tools", N the length of the platform's list |
| `failing` | the switch is on, the connector exists with its key (Web: exists), and the check doesn't pass | "<Channel> isn’t on: <the platform’s reason>" |
| `detached` | the switch is on and the connector isn't on the Chief of Staff, though the check passes; or it is Web's and is gone | "<Channel> isn’t on: its connector isn’t on the Chief of Staff. Switch it off and on again." |
| `left on` | the switch is off and the connector is on the Chief of Staff | the switch shown on, with "<Channel> was switched off, but its connector is on the Chief of Staff. Switch it off to take it off." |
| `unknown` | the Chief of Staff's settings can't be read | feature 001's status error (conn-11) |

`detached` and `left on` are never made by a press that succeeds. They come from a write that
failed halfway, or from someone moving one of finder's connectors in the platform's own dialog.
The card says so and changes nothing until the admin moves the switch (FR-C09, chan-21,
chan-22). Neither way out asks the platform's check first, so neither can be blocked by it:
`left on` is left by a switch off, and `detached` by a switch off and then on.

| From | To | When |
| --- | --- | --- |
| `off` | `on` | the switch: the check passes, the connector goes on, the position is saved |
| `off` | `off` | the switch, and the check doesn't pass: nothing is put on and the position stays off |
| `off` | `waiting` | the switch, for a social channel whose connector holds no key |
| `waiting` | `on` | Connect Apify or Replace key, and the check passes |
| `waiting` | `failing` | Connect Apify or Replace key, and the check doesn't pass for this channel alone |
| `waiting`, `on`, `failing`, `detached` | `off` | the switch |
| `on` | `failing` | the key is revoked, the connector's side is down, or its row was changed by hand |
| `on`, `failing` | `waiting` | Disconnect, for the four social channels |
| `left on` | `off` | the switch: the connector is taken off and the position saved, with no check |

**On, outside the card** (the saved-search form, and the count of searches before a channel goes
off): the switch is on and the connector is on the Chief of Staff. Two reads, finder's settings
and the Chief of Staff's, and no check (FR-C11): a channel the card shows as `failing` while its
connector is on the Chief of Staff still counts as on here.

**Switched on, for the finding tool**: the switch alone, read from finder's settings on the
server (FR-C15).

**Apify connected** is itself derived: at least one of the four social channels' connectors
holds a key on the platform. Web is never `waiting`.

**Firecrawl key added** is derived too: Web's connector holds a key on the platform. No setting
records it. The connector is `token` only while it holds one: Add key writes the key before
it changes the type, Remove key changes the type before it deletes the key, and Web's switch
sets the type by whether a key is held before it checks (contract `connections.md`).

| From | To | When |
| --- | --- | --- |
| no key | key added | Add key, and the check passes |
| no key | no key | Add key, and a write or the check fails: the connector is `none` and holds no key, as before |
| key added | key added | Replace key |
| key added | no key | Remove key |
| key added | key added | Remove key, and the delete fails: the connector is `none` again and Remove key is still offered |

Beside the rows, a connector on the Chief of Staff that is **not ours** (above) is named on the
card and never changed (chan-14).

## A found person (`lib/finder/found.ts`, feature 001's, widened)

The candidate the finding tool takes, and what a kept person carries in `metadata.found`:

| Field | A social channel | Web |
| --- | --- | --- |
| `platform` | one of the four | `web` |
| `handle` | required, the channel's shape | absent; one that is given is refused |
| `post_url` | optional, on the channel's hosts | required: the page |
| `profile_url` (kept person) | built from the handle | the page |
| `name` (kept person, in `metadata.found`) | not kept there | the name as the page showed it, 80 characters at most |
| `name` (the candidate, and the record's own) | as their profile shows it, 80 characters at most | as the page shows it, likewise |
| `said`, `why`, the optional `bio`, `program`, `city`, `state`, `graduation_year` | as today | as today, each email and phone in a text hidden, as in the name (contracts/web-person.md, "Contact details in what is given") |

- **Why the name is kept twice for the Web**: the record's own name and `unique_id` are fields
  staff edit. The CRM app's copy, and Do not contact's copy after it, are found by an id built
  from `metadata.found` alone, as a handle's is today. For the Web that is the page and the name
  as found.
- **Read back**: a stored `platform: "web"` is kept whatever became of the page. A record whose
  page no longer passes the check reads as a Web person with no page to open and no id for a
  copy. It never reads as a contact found at a published address, so an email or a text stays
  refused (web-11).

### The page's address

`https`; a host with a dot, any at its end dropped; no user, password or port; 300 characters at most; the fragment
dropped and the query kept; and not on one of the four channels' sites: the host isn't
`instagram.com`, `reddit.com`, `redd.it`, `x.com`, `twitter.com`, `youtube.com` or `youtu.be`,
nor a subdomain of one. Whole labels are compared: `wix.com` and `netflix.com` are kept.

### Who a Web person is

| | Rule |
| --- | --- |
| id (`unique_id`) | `web:` and 16 hexadecimal characters, the digest of the page's address and the folded name |
| folded name | in Unicode's NFC form, trimmed, lower case, each run of white space (what a regular expression's `\s` matches) made one space |
| digest | 64-bit FNV-1a over the UTF-8 bytes of the page's address as kept (what the URL parser writes for its origin, path and query), a line feed, and the folded name; written as 16 lower-case hexadecimal characters, zeros kept at the front |
| same person | the same id: the same name on the same page |
| passed over | only the id is kept for the 90 days, as only a handle's id is |
| rebuilt | from `metadata.found.post_url` and `metadata.found.name`, for the CRM app's copy; from a source and a name, by the tool for contacts with a published address (web-17) |

The digest is one pure function, used by the tools on the server and by the review in the
browser. The id is stored, so the rule is fixed here: a change to it would orphan every kept Web
person's copy. One example for the tests: the page
`https://forum.example.com/t/bookkeeping-courses?page=2` and the name "E2E  Rosa Alvarez " fold to
`e2e rosa alvarez` and give `web:c117e57bc226efce`.

## The finding tool's arguments (`lib/mcp/tools.ts`)

| Argument | Change | Lands in |
| --- | --- | --- |
| `people[].platform` | the enum gains `web`; a channel whose switch is off is refused in code (FR-C15) | Phase 2 for the enum, which is the list of channels; User Story 1 for the switch |
| `people[].handle` | no longer required by the schema; required in code for the four social channels | User Story 2 |
| `people[].post_url` | required in code for `web` | User Story 2 |
| the rest, and every limit | unchanged | |

Between Phase 2 and User Story 2 a Web person is refused for want of a handle.

## The tool for contacts with a published address (`lib/mcp/tools.ts`, `add_found_prospects`)

Its arguments don't change. One refusal is added (contract `web-person.md`, "The other tool").

| Given | Decided on |
| --- | --- |
| a `source` that passes "The page's address", and a person's `name` | the id of "Who a Web person is": refused when someone under that id is waiting on a shortlist, kept, or passed over in the last 90 days |
| a `source` that is a name, or an address that doesn't pass | nothing is recognised; as today |

## A saved search's channels (`lib/finder/schedule.ts`, feature 006's, widened)

| | 006 | Now |
| --- | --- | --- |
| `channels` | at least one of four | at least one of five, of those that are on when it is saved ("On, outside the card") |
| reading a search back | its sentence, from the request's first line | and its channels, from the request's `Channels:` line, to count the searches that look on one (chan-08) |
| the request's closing step | the count for each channel | when Web is ticked, also the pages that gave no one, a limit it stopped at, and what to do when the Web's search refuses (contract `web-person.md`, "A saved search's request") |

The count before a channel goes off reads the list feature 006 shows, every page of it, and
counts the searches whose `Channels:` line names the channel. A search that is turned off on the
platform isn't listed there and isn't counted.
