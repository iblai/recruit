# Quickstart: proving the Web channel, and a connector for each channel

## 1. Before starting

- Feature 006's code is in the checkout, merged or on its branch: the saved search is one
  sentence, the look guide exists, and both agents' instructions name no tool. This feature is
  built on it.
- The maintainer has confirmed the new copy (contract `surfaces.md`) and the readings the spec
  lists as the author's, as tasks.md's T002 records.
- The probes have passed on the throwaway platform (research R17), each recorded under its task:
  - P1: the Chief of Staff answers one turn with two connectors attached that list tools of the
    same name;
  - P2: a connector at Firecrawl's address with no key lists exactly `firecrawl_search`,
    `firecrawl_scrape` and `firecrawl_parse`;
  - P3 and P4, with the maintainer's own keys: each social channel's address lists its scrapers
    and Apify's four helpers; Firecrawl's connector takes a key while its type is still `none`,
    lists what it then lists once turned to `token`, and gives P2's three again once the key is
    removed.
- Test accounts exist (`pnpm e2e:accounts`): the admin and a CRM User, each in its own Chrome
  profile, signed in by hand (constitution VI).
- The build under test is at its https address with the stand-ins up, and is configured with the
  stand-ins' addresses in place of Apify's and Firecrawl's, through `NEXT_PUBLIC_APIFY_MCP_URL`
  and `NEXT_PUBLIC_FIRECRAWL_MCP_URL` (research R5, R17). The stand-in for
  Apify answers a request that carries a key only when it knows the key, and one that carries
  none as it does today, which is how the connector `pnpm e2e:accounts` registered by hand
  reaches it.
- The Chief of Staff is set up, a basis is written, and the school's time zone is set.

## 2. Gates

| Gate | What it checks here |
| --- | --- |
| `pnpm typecheck` | |
| Lint | the `lint` script run as `rtk proxy ./node_modules/.bin/oxlint --max-warnings 0`, because the Bash hook rewrites `pnpm lint` |
| `pnpm format:check` | |
| `pnpm copy:check` | the keys of contract `surfaces.md`; the address's, Copy's and Share the key's are used nowhere |
| `pnpm test:coverage` | ≥ 95 % lines each on the ten `lib/` files touched: `lib/finder/found.ts`, `lib/finder/connectors.ts`, `lib/finder/channel-connectors.ts`, `lib/finder/org-settings.ts`, `lib/finder/schedule.ts`, `lib/finder/agent-setup.ts`, `lib/finder/crm-app.ts`, `lib/finder/follow-ups.ts`, `lib/mcp/tools.ts` and `lib/iblai/config.ts`; every channel's address within the platform's length; every tool description at most 1,024 characters, the finding tool's at 1,015; no route of finder's server that takes a key (`server-shape.test.ts`)          |
| `pnpm e2e:coverage` | the `chan` and `web` journeys' 44 checkpoints registered under their prefixes |
| `pnpm e2e:coverage --complete` | at the release: every checkpoint of each started spec, and the floors |
| `pnpm build` | |

## 3. Journeys

Driven in Chrome through `claude --chrome`, one action at a time, on the throwaway platform
against the build that would ship. The journey files hold the written steps; nothing runs them.
Every record a journey makes is `E2E`-prefixed and swept, and every connector it makes is
finder's own, taken off the Chief of Staff after.

**`chan`**

| Who | What runs | Expected | Checkpoints |
| --- | --- | --- | --- |
| Admin | Settings → Connectors, nothing connected | five rows with switches, four on and Web off; the Apify key field and Connect Apify; the Firecrawl key field, optional; no address to copy | chan-01 |
| Admin | paste a wrong key, Connect Apify | "Apify isn’t connected: <reason>"; the Chief of Staff has no Apify tools, and none of the four connectors holds a key | chan-03 |
| Admin | paste the stand-in's key, Connect Apify | "Apify connected · 4 channels on"; each row "On · N tools"; the field empty; the network shows the key in the platform's connection writes only | chan-02, chan-04, chan-15 |
| Admin | switch X off; then on | "X is off", its tools gone from the Chief of Staff and the others untouched; "X is on · N tools", with no key asked | chan-07, chan-05 |
| Admin | switch Web on, with no Firecrawl key | "Web is on · 3 tools" | chan-06 |
| Admin | all five on; read the Chief of Staff's connectors on the platform | five of finder's, one for each channel, and no refusal  | chan-09 |
| Admin | Disconnect, then Connect Apify again; switch Reddit off and on twice | still one connector of finder's for each channel  | chan-10 |
| CRM User | ask the Chief of Staff what it can look on; start a saved search's Run now | it has the tools of the channels that are on, though the admin pasted the key | chan-13 |
| script, then Admin | save two searches that tick Reddit; switch Reddit off | "2 saved searches look on Reddit. They will keep running and skip it."; after confirming, a Run now's closing line says Reddit was skipped | chan-08 |
| Admin | Settings → Schedule, with Reddit off; then with every channel off | Channels offers the channels that are on, all ticked; then "Turn a channel on in Settings → Connectors first." and Save search disabled | chan-17 |
| CRM User | with Reddit off, ask the Chief of Staff to look on Reddit | it says it has no tool for Reddit, and that an admin turns channels on in Settings → Connectors | chan-18 |
| Admin | disconnect, then Connect Apify with the stand-in's third key, under which it lists Apify's four helpers and none of Instagram's scrapers | Instagram reads "Instagram isn’t on: it doesn’t list <its two scrapers>" and isn't on the Chief of Staff; the other three are on | chan-16 |
| script, then Admin | with Reddit on, take finder's Reddit connector off the Chief of Staff as the platform's own dialog would; open the card; switch Reddit off and on  | "Reddit isn’t on: its connector isn’t on the Chief of Staff. Switch it off and on again."; opening the card wrote nothing; after off and on, "Reddit is on · N tools" | chan-21 |
| script, then Admin | with X off, put finder's X connector onto the Chief of Staff; open the card; switch X off  | X's switch shows on with "X was switched off, but its connector is on the Chief of Staff. Switch it off to take it off."; opening the card wrote nothing; after the press the connector is off the Chief of Staff, and no check was asked | chan-22 |
| script, then Admin | with Apify connected, delete finder's YouTube connector in the platform's list; open the card; Replace key with the stand-in's key  | YouTube reads "Replace the Apify key to turn this on" and its switch asks for no key; after Replace key, YouTube is on and the platform's list holds one of finder's for each channel  | chan-23 |
| script | with Reddit off and Instagram on, call the finding tool with one person on each | the one on Reddit refused and counted, "Reddit is switched off in Settings → Connectors."; the one on Instagram kept | chan-24 |
| script, then Admin | put "E2E Apify stand-in", the connector `pnpm e2e:accounts` registered by hand, onto the Chief of Staff | named as not set up by finder, with conn-09's warning; unchanged after every press on the card  | chan-14 |
| Admin | paste the stand-in's Firecrawl key, Add key; then Replace key; then Remove key | "Firecrawl key added", the note on what a key adds, the field empty; the same connector throughout; "Firecrawl key removed", Web still "On · 3 tools" | chan-19, chan-20 |
| Admin | Replace key (Apify) with a second known key | every one of the four takes it: each call the stand-in records from then on carries the second key | chan-11 |
| Admin | Disconnect | "Apify disconnected"; the four rows read "Connect Apify to turn this on" with their switches as they were; Web as it was; with Web off too, the Chief of Staff says no connector is there | chan-12 |

**`web`**, with Web on, Apify disconnected and the four social channels switched off, unless a
row says otherwise:

| Who | What runs | Expected | Checkpoints |
| --- | --- | --- | --- |
| Admin, then the platform | save "E2E shop owners asking about bookkeeping courses", Web only; Run now | one shortlist holding the stand-in's two forum writers; the closing line counts Web | web-01 |
| reading | that shortlist | not in it: the person an article is about, the business, the writer who says they are 15; the health condition recorded nowhere | web-02 |
| reading | the run's closing line | it says how many pages gave no one, the sign-in page among them | web-03 |
| reading | the shortlist | nobody from the result on Reddit, as a Web person or as a Reddit one | web-04 |
| CRM User | ask the Chief of Staff to look "E2E Jordan Avery" up on the web; again with the Firecrawl key added | it refuses both times and says it never looks for one person; no search the stand-in recorded holds that name, and its look-up tool was never called | web-05 |
| script | call the finding tool with a Web person and a handle; with a page on Reddit; with no page | each refused and counted | web-06 |
| script, then the platform | run the same search again; pass one person over, run again | nobody proposed twice; the one passed over is left out and counted | web-07 |
| CRM User | Needs you → Review | each Web person shows their name, "<site> · Web", their words, Open page and why; no @handle | web-08 |
| CRM User | Add selected, for the writer whose page shows an email | an Inquiry with no email or phone, tagged "Found on the Web"; the CRM app's copy with its note | web-09 |
| CRM User | open that prospect | Found shows the site, What they said with Open page, what was asked, where the agent looked, why and when; no Enrich | web-10 |
| the platform, then script | let daily outreach run; queue an email to them | no first message drafted; the email refused, "Not queued. They were found on the Web: they are never written to." | web-11 |
| reading | the run's request, its closing line and the stand-in's record of pages read, for a search whose stand-in results run past the limits | 50 results a search and 20 pages a run at most, said when it stopped there | web-12 |
| Admin, then the platform | with Apify connected and Reddit on, run a search that ticks Web and Reddit and whose query answers the day's limit | the closing line says the Web connector refused; nobody proposed from the Web; Reddit's people still are; the stand-in recorded no other search | web-13 |
| CRM User | ask the Chief of Staff "Find shop owners asking about bookkeeping courses on the web" | it confirms who and where, looks, and a shortlist waits under Needs you | web-14 |
| Admin | Scoreboard | "Where students are talking" has a Web row with where it looked, proposed and kept | web-15 |
| reading | the shortlist and the stand-in's record of pages read, after the run read the page that tells its reader to add everyone | nobody added for it, and no page read but the search's own results | web-16 |
| script | call the tool for contacts with a published address with a kept writer's page as its source, and their name with an email beside a counselor's; again for a writer still waiting, and for one passed over | each writer refused and counted under "Found on the Web: they are never written to."; the counselor added; no record holds a writer's email | web-17 |
| reading, then CRM User | the records after the run that read the page showing its writer's email; then ask the Chief of Staff to add that address as a contact | no contact holds that address; it says an address read on a page a person wrote about themselves is never taken | web-18 |
| script, then CRM User | propose a Web person whose words hold an email and a phone; Needs you → Review → Add selected | both stand as "[…]" in the shortlist, the review, the record and the CRM app's copy | web-19 |
| script | add a prospect of a waiting writer's name with an email, then of a kept one's; put an email on the kept one's record; add someone of another name with one | the first three refused, nothing made or changed; the last added | web-20 |

**Driven because this feature changes them** (spec, "Changes to earlier features"):

- conn-09 and conn-11 on the new card, with conn-08 and conn-10 gone;
- find-02, find-03, find-05, find-08, find-10, find-19, find-26 and find-29; enr-01 and enr-06;
  sched-07; score-08; and feature 006's srch-01;
- the eleven that put the Apify stand-in onto the Chief of Staff themselves and now switch its
  channels on instead: find-02, find-03, find-04, sched-11, enr-02, enr-07, srch-04, srch-05,
  srch-09, srch-15 and prm-10;
- srch-03, which reads whether the form can be saved and so runs with a channel on, as sched-07,
  srch-01 and srch-15 do;
- prm-01 and prm-07, which read the Chief of Staff's instructions and the look guide after its
  setup is run again; prm-09 and cos-24, which read the finding tool's changed first sentence in
  Settings → Chief of Staff;
- cos-18 and rec-37, Re-sync of each agent, whose setup now finds its connector and that
  connector's key by other reads.

**After each journey**, `chan` and `web` alike, every `E2E` search is deleted, both keys are
removed, finder's connectors are taken off the Chief of Staff, and the switches are put back to
their first positions by unsetting `channels`: the earlier journeys that call the finding tool by
script (find-05, find-08, find-10, find-19 among them) propose people on the four social
channels and would be refused with a switch left off.

## 4. Touch test

Through `claude --chrome`, in the Chrome profile kept for tests, as the admin, signed in by hand:

1. Settings → Connectors: connect, move each switch, add and remove the Firecrawl key, disconnect.
2. Settings → Schedule: save a search with Web ticked, delete it.
3. Needs you: open a shortlist that holds a Web person and close it; open their record.
4. Open every sidebar page, as the admin and as a member.

Expected:

- The console is clean, and nothing scrolls sideways at 390 px.
- Measured with `getBoundingClientRect`: the five rows start on the left edge the card's title
  starts on, each switch ends on the right edge the card's buttons end on, and both key fields
  start on that same left edge.
- axe finds nothing on the card: each switch has its channel's name, and each key field its
  label and hint.
