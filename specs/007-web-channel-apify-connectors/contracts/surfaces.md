# Contract: what changes on screen, and its words

Every string is a key in `messages/en.json`, written with `’` and `…`. Each line below is a
proposal until the maintainer confirms it (spec FR-X01, tasks T002), but for "Web", his word for
the channel. Nothing is added that competes for attention: the Finding card's rows take the place
of its address and Copy, in the card's own quiet list style, and a status is grey text, never a
coloured chip.

## Settings → Connectors → Finding (`components/finder/settings/connectors-tab.tsx`)

The card keeps its title and "Why the school may contact people it finds". Its body loses the
clause that is no longer true, "through an Apify connector limited to the scrapers below":

| Key | Text | Was |
| --- | --- | --- |
| `body` | The Chief of Staff can look for students who say in public that they want your programs, on the channels switched on below. A person reviews every shortlist. | "…that they want your programs, through an Apify connector limited to the scrapers below. A person reviews every shortlist." |

Below them, in place of the address, Copy and Share the key:

| Key | Text | Where |
| --- | --- | --- |
| `channels.title` | Channels | above the five rows |
| `channels.on` | On · {n} tools | a row whose check passed |
| `channels.waiting` | Connect Apify to turn this on | a social channel set to on, before Apify is connected |
| `channels.rekey` | Replace the Apify key to turn this on | a social channel set to on whose connector holds no key while another's does |
| `channels.failing` | {channel} isn’t on: {why} | a row whose check didn’t pass, and a switch on that the platform refused |
| `channels.noTools` | the platform listed no tools | {why}, when the platform gives no reason of its own |
| `channels.missingTools` | it doesn’t list {tools} | {why}, when the list lacks a tool the channel needs |
| `channels.notKept` | the Chief of Staff’s connectors didn’t keep the change | {why}, when the read back after an attach or a detach lacks it |
| `channels.offFailed` | {channel} wasn’t switched off: {why} | where they pressed |
| `channels.detached` | {channel} isn’t on: its connector isn’t on the Chief of Staff. Switch it off and on again. | the switch is on and the connector isn't there |
| `channels.leftOn` | {channel} was switched off, but its connector is on the Chief of Staff. Switch it off to take it off. | the switch was off and the connector is there; the row’s switch shows on |
| `channels.turnedOn` | {channel} is on · {n} tools | toast |
| `channels.turnedOff` | {channel} is off | toast |
| `channels.tooLong` | {channel} can’t be turned on: its connector’s address is longer than the platform holds. | where they pressed (FR-C07) |
| `channels.offAsk` | {n} saved searches look on {channel}. They will keep running and skip it. | the confirmation before a channel goes off |
| `channels.switchOff` | Switch {channel} off | that confirmation’s title and button |
| `apify.key` | Apify API key | the field's label, masked |
| `apify.hint` | Your Apify API token, for Instagram, Reddit, X and YouTube. X’s scrapers need a paid Apify plan. | under the field |
| `apify.connect` | Connect Apify | the button |
| `apify.connected` | Apify connected · {n} channels on ("1 channel") | toast |
| `apify.connectedState` | Apify connected | the card, with Replace key and Disconnect |
| `apify.failed` | Apify isn’t connected: {why} | where they pressed |
| `apify.replace`, `apify.disconnect` | Replace key, Disconnect | |
| `apify.replaceAsk` | Every channel will use the new key from now on. | the confirmation before the key is replaced |
| `apify.replaced` | Apify key replaced | toast |
| `apify.disconnectAsk` | Instagram, Reddit, X and YouTube will stop finding people until Apify is connected again. Web isn’t touched. | the confirmation before Disconnect |
| `apify.disconnected` | Apify disconnected | toast |
| `apify.disconnectFailed` | Apify wasn’t disconnected: {why} | where they pressed |
| `firecrawl.key` | Firecrawl API key (optional) | the field's label, masked, under Web’s row |
| `firecrawl.hint` | Web works without a key, within a daily limit every school on the platform shares. A key gives the school its own. | under the field |
| `firecrawl.add` | Add key | the button |
| `firecrawl.added` | Firecrawl key added | toast |
| `firecrawl.addedNote` | With a key, Firecrawl also gives the Chief of Staff tools that look people and companies up. It is told never to use them. | on the card while a key is added |
| `firecrawl.failed` | The key wasn’t added: {why} | where they pressed |
| `firecrawl.replace`, `firecrawl.remove` | Replace key, Remove key | |
| `firecrawl.replaced` | Firecrawl key replaced | toast |
| `firecrawl.removed` | Firecrawl key removed | toast |
| `firecrawl.removeFailed` | The key wasn’t removed: {why} | where they pressed |
| `notOurs` | {name} wasn’t set up by finder: remove it in the list below, then connect here  | a connector finder didn't make  |
| `keyLeft` | The key is still on the platform. | after the reason, when a key that failed couldn't be taken off again |
| `stray` | {name} was made but couldn’t be saved or removed: remove it in the list below, then try again. | where they pressed, when a new connector's id couldn't be saved and its removal was refused too |

Removed, seven keys of the card (conn-08, conn-10): `address`, `copy`, `copied`, `addressHint`,
`keyIgnored`, `shareKey` and `keyShared`. Changed: `open`, the warning for an Apify connector
that isn't limited (conn-09), ends after "not only the scrapers.", since "Replace its address
with the one above." has no address to point at. Unchanged: the status error (conn-11), and the
platform's own connector list below the cards (conn-12).

- Each row is a channel's name, its switch and its status on one line. The rows start on the
  line the card's title starts on, and the switches end on the line the card's buttons end on.
- The Apify key's field is above the rows and the Firecrawl key's is under Web's row. Both
  start on the line the rows start on.
- Save stands under "Why the school may contact people it finds", which is all it saves: every
  press on the channels acts at once.
- Once Apify is connected its field goes; Replace key asks for the new key in its confirmation. The
  Web's Replace key does the same, and Remove key acts at once.
- Until the card's status is read it shows the SDK's spinner alone, and after a read that fails the
  error alone: neither a key asked for that is there nor a switch is drawn on a guess.
- A replaced key that fails says why under the key for the channels that are off, whose rows say
  nothing. Enter in a key's field sends it. A failure after the tab was left shows as a toast.
- Every switch and key is disabled while one press runs, since each changes the same list on the
  Chief of Staff, and for anyone who isn't an admin in Admin mode.
- The confirmation before a channel goes off (`channels.offAsk`) is the card's, and shows only
  when at least one saved search looks there. A connector left on (`channels.leftOn`) is taken off
  with no question: the searches already skip that channel.

## Settings → Schedule → Saved searches (feature 006's form)

| Key | Text | Note |
| --- | --- | --- |
| `savedSearches.noChannel` | Turn a channel on in Settings → Connectors first. | under Channels when a basis is written and no channel is on; Save search disabled |

Channels lists the channels that are on, all ticked at first (chan-17): those whose switch is on
and whose connector is on the Chief of Staff (contract `connections.md`, "The saved-search form's
reads"). With no basis written, the form is disabled with sched-08's sentence alone, whatever
the channels. Nothing else of 006's form changes.

## The shortlist's review (`components/finder/needs-you/shortlist-dialog.tsx`)

| Key | Text | Was, for a social channel |
| --- | --- | --- |
| `shortlist.onWeb` | {site} · Web | "@{handle} on {channel}", which stays for the four |
| `shortlist.openPage` | Open page | "Open post", which stays for the four |

`{site}` is the page's host. The line links to the page, as a handle links to a profile.

## A prospect's Found (`components/finder/found-card.tsx`)

| Key | Text | Note |
| --- | --- | --- |
| `found.site` | {site} | where the @handle stands, linked to the page |
| `found.openPage` | Open page | beside "What they said" |

No Enrich and no "Profile read" for a Web person; nothing says why, as for a contact found at a
published address (enr-11).

## Why a message is refused (`contact.*`)

| Key | Text | Note |
| --- | --- | --- |
| `contact.found_page` | Found on the Web: never written to | where an email or a text to a Web person is refused (web-11) |

`contact.found_social`, "Found on a social channel: written to there, by hand", stays for the
four social channels: it would be untrue of someone found on the Web.

## A channel's name where a record carries it

Not catalog keys: written into records by finder's code, beside feature 001's own
(`lib/finder/found.ts`, `lib/finder/crm-app.ts`, `lib/finder/follow-ups.ts`).

| Where | Text |
| --- | --- |
| a channel connector's name and description, which the platform's own connector list shows | ibl.ai/finder · <label>, and "Finds people on <label> for the Chief of Staff. Made by ibl.ai/finder."   |
| the tag on a kept person, in finder and in the CRM app, and the title of the CRM app's note  | Found on the Web, the channel's own `tag` (data-model): its label alone would give "Found on Web" |
| the CRM app's note | Found on the Web by Finder: “<words>” <page>  |
| what a tool answers when an email or a text is refused | They were found on the Web: they are never written to. |
| the Scoreboard's row, a saved search's tick, the run's closing line | Web |

## What isn't changed

The card's title, the Scoreboard's "Where students are talking" and its other words, the
shortlist holder's name, Needs you, and every string of the four social channels.
