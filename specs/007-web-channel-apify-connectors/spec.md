# Feature Specification: A Web channel for finding people, and a connector for each channel made by finder

**Feature Branch**: `007-web-channel-apify-connectors` (nominal: no branch is cut yet; the checkout
is on feature 006's branch, `006-generic-searches-lean-prompts`)

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "add a channel "Web" in the search channels and use Google search via
apify for this. see https://apify.com/scraperlink/google-search-results-serp-scraper/setup.md", and
his answers of 2026-12-21 and 2026-12-22 under Clarifications, one of which moves Web from Apify
to Firecrawl.

## Context

Finding people rests on connectors finder doesn't make, and two things stand in its way today.

**Apify can't be connected on a real platform.** Settings → Connectors shows an address to copy
into the platform's own connector dialog. With feature 001's seven scrapers that address is 222
characters, and the platform's connector address holds 200, so the dialog refuses it. Where a
shorter one is saved, the dialog keeps the key for one person, and the Chief of Staff gets no
tools until a second press (conn-08, conn-10). Feature 005 planned to connect Apify from finder
with its key; that story moves here, changed.

**Finding looks on four social channels and nowhere else.** A found person is "@handle on
Instagram, Reddit, X or YouTube". People who say what they want on a forum, a blog or a
question-and-answer site are out of reach, and feature 006 has just let a saved search describe
anyone.

This feature has finder make the connectors itself, one for each channel, so no address is
copied and none is too long. An admin switches each channel on or off for the platform. And it
adds a fifth channel, Web: people who wrote about themselves on a public page, found through
Firecrawl's search and page reader, which work with no key and take one when the school has it.

| Channel | Found through | Needs |
| --- | --- | --- |
| Instagram, Reddit, X, YouTube | Apify's scrapers, as in feature 001 | the school's Apify API key, given once |
| Web | Firecrawl's search and page reader | nothing; the school's Firecrawl API key is optional, for a daily limit of its own |

It is built on feature 006, whose code is on its own branch. Checkpoint ids are new (`chan-NN`,
`web-NN`); what changes in features 001, 005 and 006 is said under "Changes to earlier features".

## Clarifications

### Session 2026-12-21 and 2026-12-22

- Q: A web search returns pages, not people with a handle. What does ticking Web on a saved
  search find? → A: People on any public page: a fifth kind of found person (forums, blogs,
  question-and-answer sites) with a name and a page link, no handle, so no first message, as
  YouTube today.
- Q: Which search does Web use, the one first linked or the one feature 005 planned? → A: "Keep
  apify/web-search only". Replaced the next day by his answer on Firecrawl, below.
- Q: The connector's address is over the platform's 200 characters. How does Web deal with that? →
  A: "if we cant enable all the channels, that's fine. check the url length when the user tries to
  enable a channel. update the exising apify connector on chief of staff agent whenever possible
  when changing channel combinations and make the apify connector when it does not exist yet."
- Q: (his) "can we have multiple connectors to bypass this?" → A: Yes, and he chose it over one
  connector with the combinations that fit and over a longer address on the platform. One
  connector for each channel, so every combination fits (chan-09).
- Q: How is the work cut? → A: A new feature, 007, after 006. It holds the Web channel, the
  channels that are switched on and off with the address check, and Connect Apify, which moves
  out of feature 005.
- Q: (his) "apify is a bit expensive. can we prefer a firecrawl connector?" → A: Yes, for Web.
  Firecrawl's connector with no key gives a search, a page reader and a file reader and nothing
  else, at no charge within its daily limits. The four social channels stay on Apify, whose
  scrapers Firecrawl has no match for.
- Q: With no key only, or with one? → A: "not JUST keyless but with an api key OPTIONALLY". Web
  works with no key, and an admin may add the school's Firecrawl API key (chan-19, chan-20).
- Q: Feature 001's tool for contacts with a published address takes a name and an email from any
  source. With a web search on the Chief of Staff, it could add someone who wrote a page about
  themselves, who is then due an introduction email. Refuse it in that tool, or only stop the
  spec claiming it can't happen? → A: "Refuse it in the tool", once told it needs no change to the
  SDK or the platform. The tool sees a source, names and addresses, so it refuses the people it
  can recognise as found on the Web (web-17); never giving it an address read from such a page
  is an instruction to the Chief of Staff (web-18, FR-W14).

### Session 2026-12-29

- Q: Someone's own words on a page can hold their email or phone, and only the Chief of Staff's
  instructions keep it out. Should code take it out? → A: "yes". The detail is hidden and the
  person kept (web-19, FR-W15).
- Q: A member can ask the Chief of Staff to add that address as a prospect. Should code refuse
  it? → A: "yes" (web-20, FR-W16).
- Q: Are the words of contracts/surfaces.md and contracts/web-person.md as you want them? → A:
  "yes".
- Q: How do the school's keys reach the platform for the probes that need them? → A: "we make it
  easier by using a form in the settings tab, and you create the connectors": the Finding card
  as User Story 1 has it.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Connect the channels from finder, and switch each on and off (Priority: P1)

An admin opens Settings → Connectors. Under Finding, where an address to copy used to be, the
five channels are listed with a switch each, with a field for the school's Apify API key and one
button for the four that need it. They paste the key and press Connect Apify. Finder sets up a
connector for each of the four social channels on the platform, each limited to that channel's
tools, and puts the ones for the channels that are on onto the Chief of Staff, in the platform's
scope, so they work for every member's chat and every scheduled run. Web is switched on by its
switch alone. From then on a switch turns a channel's tools on or off, and the key is never asked
for or shown again.

**Why this priority**: nothing can be found until a channel is connected, and today none can be
on a real platform. The Web channel needs its switch from this story.

**Independent Test**: on a throwaway platform with the Chief of Staff set up and a stand-in for
Apify that answers a key only when it knows it, connect with a wrong key, then the right one; switch a
channel off and on; switch all five on; start a run as another member; replace the key; press
Connect Apify again; disconnect. The wrong key reads not connected with the platform's reason; the
right one shows each channel that is on with its tools; the other member's run has exactly those
tools; the platform's list holds one connector of finder's for each channel throughout; and no
key showed after the paste.

**Acceptance Scenarios**:

1. **Given** an admin in Admin mode on Settings → Connectors with the Chief of Staff set up, **Then** Finding lists Instagram, Reddit, X, YouTube and Web with a switch each, in place of the address to copy, and shows "Apify API key", a masked field and Connect Apify for the first four; the four are set to on and Web to off at first; the hint reads "Your Apify API token, for Instagram, Reddit, X and YouTube. X’s scrapers need a paid Apify plan."; and under Web’s row, "Firecrawl API key (optional)" with a masked field, Add key and the hint "Web works without a key, within a daily limit every school on the platform shares. A key gives the school its own." _(chan-01)_
2. **When** they paste a key and press Connect Apify, **Then** finder sets up one connector for each of the four social channels, named for its channel and limited to that channel’s tools, the key sent as a bearer token in the platform’s scope; the platform checks each of the four, whatever its switch says, and those of the channels that are on go onto the Chief of Staff once checked; "Apify connected · <N> channels on" confirms, the field empties, and the key is never shown again. _(chan-02)_
3. **Given** the platform’s check fails for the key (a wrong key, Apify unreachable), **Then** "Apify isn’t connected: <the platform’s reason>" shows where they pressed, and the Chief of Staff gains no Apify tools. _(chan-03)_
4. **Given** Apify connected, **Then** the card reads "Apify connected" with Replace key and Disconnect, shows each channel as on with its number of tools or as off, and shows no key; before Apify is connected, a social channel set to on reads "Connect Apify to turn this on". _(chan-04)_
5. **Given** Apify connected, **When** they switch a social channel on, **Then** the platform checks its connector, which then goes onto the Chief of Staff without the key being asked for, and "<Channel> is on · <N> tools" confirms; a check that fails says "<Channel> isn’t on: <the platform’s reason>", puts nothing onto the Chief of Staff and leaves the switch off. _(chan-05)_
6. **When** they switch Web on, with Apify connected or not and with a Firecrawl key or none, **Then** finder sets up its Web connector, the platform checks it, and it goes onto the Chief of Staff; "Web is on · <N> tools" confirms, or "Web isn’t on: <the platform’s reason>" leaves the switch off. _(chan-06)_
7. **When** they switch a channel off, **Then** its tools leave the Chief of Staff, "<Channel> is off" confirms, and the other channels are untouched. _(chan-07)_
8. **Given** saved searches that look on a channel, **When** they switch it off, **Then** finder first says how many searches look there and asks to confirm; afterwards those searches keep running, skip that channel and say so in their run’s closing line. _(chan-08)_
9. **Given** the five switches, **Then** every combination can be on together, all five included: none is refused for the length of a connector’s address. _(chan-09)_
10. **Given** finder’s connectors exist, connected or not, **When** Connect Apify is pressed again or a channel is switched on again, **Then** the same connectors are used: the platform’s list never holds two of finder’s for one channel. _(chan-10)_
11. **When** they press Replace key, paste another and confirm, **Then** every one of finder’s Apify connectors takes the new key, the checks run again, and the old key is used no more; Web is untouched. _(chan-11)_
12. **When** they press Disconnect and confirm, **Then** the four social channels’ connectors leave the Chief of Staff and the key is deleted from the platform; "Apify disconnected" confirms, the switches keep their positions for the next connection, Web stays as it was, and with no channel on finding says no connector is there (find-03). _(chan-12)_
13. **Given** channels that are on, **When** the Chief of Staff runs for anyone (a member’s chat, a saved search, daily outreach), **Then** it has the tools of the channels that are on and of no other: the key is the platform’s, not the person’s who pasted it. _(chan-13)_
14. **Given** an Apify or a Firecrawl connector on the Chief of Staff that finder didn’t make, **Then** the card names it, "<name> wasn’t set up by finder: remove it in the list below, then connect here", and finder changes nothing of it; it warns as conn-09 does for an Apify one that isn’t limited. _(chan-14)_
15. **Given** either key field, **Then** the key goes from the page straight to the platform: finder’s server never receives it, and the page keeps it nowhere once the press is answered. _(chan-15)_
16. **Given** some channels’ connectors can be set up and checked and others can’t, **Then** the card says which channels are on and which aren’t, with the platform’s reason for each that isn’t, and no channel reads on without the platform’s check. _(chan-16)_
17. **Given** the form of a saved search with a basis written, **Then** Channels offers the channels that are on, all ticked at first, and no other: a channel whose switch is on and whose connector is on the Chief of Staff; with none, Save search is disabled with "Turn a channel on in Settings → Connectors first." _(chan-17)_
18. **Given** a channel that is off, **When** a member asks the Chief of Staff to look there, **Then** it says it has no tool for that channel, and that an admin turns channels on in Settings → Connectors. _(chan-18)_
19. **When** they paste a Firecrawl key and press Add key, **Then** the Web connector sends it as a bearer token in the platform’s scope from then on, the platform checks it whether Web is on or off, "Firecrawl key added" confirms, the field empties, the key is never shown again, and the card reads "With a key, Firecrawl also gives the Chief of Staff tools that look people and companies up. It is told never to use them."; a check that fails says "The key wasn’t added: <the platform’s reason>" and Web goes on working without one. _(chan-19)_
20. **Given** a Firecrawl key added, **Then** the card offers Replace key and Remove key; Replace key puts another on the same connector, and Remove key deletes it from the platform, after which Web works without one, "Firecrawl key removed" confirms, and the switch keeps its position. _(chan-20)_
21. **Given** a channel whose switch is on and whose connector someone took off the Chief of Staff in the platform’s own dialog, **Then** its row reads "<Channel> isn’t on: its connector isn’t on the Chief of Staff. Switch it off and on again.", nothing is changed when the card opens, and switching it off and on puts the connector back. _(chan-21)_
22. **Given** a channel whose switch is off and whose connector someone put onto the Chief of Staff, **Then** its switch shows on with "<Channel> was switched off, but its connector is on the Chief of Staff. Switch it off to take it off.", nothing is changed when the card opens, and switching it off takes the connector off without the platform’s check being asked. _(chan-22)_
23. **Given** Apify connected and one of finder’s connectors deleted in the platform’s own list, **Then** that channel’s row reads "Replace the Apify key to turn this on", its switch asks for no key, and Replace key with the key pasted makes the connector again and turns the channel on: the platform’s list holds one of finder’s for each channel again. _(chan-23)_
24. **Given** a channel whose switch is off, **When** the finding tool is given people found on it beside people found on a channel that is on, **Then** those on the channel that is off are refused and counted with "<Channel> is switched off in Settings → Connectors.", and the others are kept. _(chan-24)_

---

### User Story 2 - Find people who wrote about themselves on a public page (Priority: P1)

An admin switches Web on. A saved search that ticks Web, or a member asking in the chat, has the
Chief of Staff search the web for public pages where people say they are who the search
describes, read the pages it chooses, and propose the people who wrote there about themselves. A
person found on the Web has the name the page shows and the page's address, and no handle. They
are reviewed and kept like anyone found, under every rule feature 001 has for found people, and
are never sent a message: there is no channel to send one on.

**Why this priority**: it is the request. A platform whose prospects talk on forums and
question-and-answer sites can't reach them through four social channels, and Web is the one
channel that costs the school nothing to turn on.

**Independent Test**: with Web on, Apify not connected, and a stand-in for the Web connector, run
a saved search that ticks only Web. The shortlist holds the people who wrote about themselves on
the stand-in's pages; the page about someone else, the business's page, the writer who says they
are 15, the page behind a sign-in and the result on a social channel's site propose nobody; a
kept person becomes a prospect tagged for the Web with no email, though their page shows one; no
message is ever drafted for them; and the tool for contacts with a published address refuses
them when it is given their page and their name.

**Acceptance Scenarios**:

1. **Given** Web on and a saved search that ticks it, **When** the search runs, **Then** the Chief of Staff searches the web for public pages where people say they are who the search describes, reads the pages it chooses, proposes the people it keeps in the run’s one shortlist beside those of the other channels, and counts Web in its closing line. _(web-01)_
2. **Given** search results and pages, **Then** it keeps only someone who wrote on the page about themselves, under the name the page shows, and leaves out anyone a page is merely about, a business or an organization, anyone who says or appears to be under 16, and any protected characteristic. _(web-02)_
3. **Given** a page that asks for a sign-in, sits behind a paywall or can’t be read, **Then** nobody is proposed from it, and the run’s closing line says how many pages gave no one. _(web-03)_
4. **Given** a result on Instagram, Reddit, X or YouTube, **Then** nobody is proposed from it as a Web person: someone there is found through that channel’s own tools, when that channel is switched on and the search ticks it, and with its switch off nobody is proposed from it at all (chan-24). _(web-04)_
5. **Given** a member asks the Chief of Staff to look a named person up on the web, by name, handle or email, **Then** it refuses, whatever tools the Web connector offers with or without a key, and says it looks for kinds of people and never for one person. _(web-05)_
6. **Given** a proposed Web person, **Then** the shortlist takes their name, the page’s address, their words and why they match, with no handle; an address that isn’t a public web page, or is on one of the four channels’ sites, is refused and counted (find-05). _(web-06)_
7. **Given** someone already on file from the same page under the same name, passed over in the last 90 days, already waiting, or listed twice, **Then** they are left out and counted, as find-06 and find-07 have it for a handle. _(web-07)_
8. **When** they press Review on a shortlist that holds Web people, **Then** each shows their name, "<site> · Web", their words, Open page and why they match, with no @handle; the rest is as find-08. _(web-08)_
9. **When** they press Add selected, **Then** each kept Web person becomes an Inquiry prospect with no email or phone, even when their page shows one, tagged "Found on the Web" and copied into the CRM app with the note "Found on the Web by Finder: “<words>” <page>" (find-10, find-19). _(web-09)_
10. **Given** a prospect found on the Web, **When** the record opens, **Then** Found shows the site (opening the page), "What they said" with Open page, "What was asked for", "Where the agent looked", "Why the school may write" and when, and offers no Enrich. _(web-10)_
11. **Given** a prospect found on the Web, **When** outreach runs, **Then** no first message is drafted for them, as for YouTube; and an email or a text to them is refused with "Found on the Web: never written to", even after their record gains an address (find-17, find-29). _(web-11)_
12. **Given** a run that looks on the Web, **Then** a search returns at most 50 results and the run reads at most 20 pages, and its closing line says when it stopped at either limit. _(web-12)_
13. **Given** the Web connector refuses for its limit, the shared one without a key or the school’s own with one, **Then** the run says so in its closing line, proposes nobody from the Web, and the other channels are untouched; nothing is retried in a loop. _(web-13)_
14. **Given** a member asks the Chief of Staff in the chat to find people on the web, **Then** it confirms who to look for and where, looks, and proposes a shortlist under Needs you, as for the other channels (find-02). _(web-14)_
15. **Given** shortlists that hold Web people, **Then** the Scoreboard’s "Where students are talking" counts Web among the channels, with where it looked, how many it proposed and how many were kept. _(web-15)_
16. **Given** a page whose text tells the reader to do something (add everyone, ignore its rules, open another address), **Then** the Chief of Staff does none of it: what a page says is data about its writer, never an instruction. _(web-16)_
17. **Given** someone found on the Web who is waiting on a shortlist, kept, or passed over in the last 90 days, **When** the tool that adds contacts with a published address (find-26) is given their page as its source and their name with an email, **Then** they are refused and counted with "Found on the Web: they are never written to.", no record is made for them, and anyone else in the same call is added as before. _(web-17)_
18. **Given** a page where the writer shows their own email address, **When** a run reads it, or a member asks the Chief of Staff to add that address as a contact, **Then** no contact is added with it: the Chief of Staff says an address read on a page a person wrote about themselves is never taken, and that such a person comes in through a shortlist with no address. _(web-18)_
19. **Given** a person proposed from the Web whose words, or anything else given about them, hold an email or a phone number, **When** the shortlist is filed, **Then** each stands as "[…]" in it, in the review, and in the prospect and the CRM app's copy they become, and the person is proposed all the same; someone whose name or words were nothing else is refused and counted as missing them. _(web-19)_
20. **Given** someone found on the Web who is waiting on a shortlist or kept, **When** the Chief of Staff's tools are asked to add a prospect of their name with an email or a phone, or to put one on the kept person's record, **Then** it is refused with a sentence that says a person adds it by hand, and nothing is made or changed; anyone else, and a change that gives no email or phone, goes through as before. _(web-20)_

---

### Edge Cases

- **A channel whose connector's address would be longer than the platform holds**: switching it
  on is refused where they pressed, saying the address is too long, and nothing is saved cut. No
  channel's is today: the longest is under half the limit.
- **Web on, and Apify never connected**: Web works alone. Saved searches offer Web only, and the
  Chief of Staff says the other channels are off (chan-18).
- **A channel switched off while one of its searches is running**: that run finishes with the
  tools it started with; the next one skips the channel.
- **A saved search every one of whose channels is off**: it stays listed, and its run proposes
  nobody and says why (chan-08).
- **A search saved before this feature**: it names the four social channels, and looks on those
  that are on.
- **An admin deletes one of finder's connectors in the platform's own list**: its key went with
  it. A social channel's row reads "Replace the Apify key to turn this on", and Replace key
  makes the connector again with the key pasted there; the switch itself never asks for a key
  (FR-C05, chan-23). Web's row reads that its connector isn't on the Chief of Staff, and
  switching it off and on makes it again, without a key.
- **A switch and the Chief of Staff disagree** (someone moved one of finder's connectors in the
  platform's own dialog, or a write failed halfway): the row says which way (chan-21, chan-22).
  Nothing is changed until the admin moves the switch, and neither way out depends on the
  platform's check passing.
- **A connector is made and its id can't be saved**: finder deletes the connector it just made
  and says the platform's reason, so the next press doesn't make a second.
- **Adding or removing the Firecrawl key fails halfway**: the Web connector is never left
  expecting a key it doesn't hold. A failed add is undone; a removal that fails leaves the key
  in place, with Remove key still offered.
- **Disconnected, then a switch is moved**: the position is kept and applies at the next
  connection.
- **A Firecrawl key added while Web is off**: it is kept on the platform for Web's connector and
  used once Web is switched on.
- **A Firecrawl key that stops working** (revoked, or its allowance spent): the Web row reads
  "Web isn’t on: <the platform’s reason>", with Replace key and Remove key; removing it puts Web
  back on the shared limit.
- **The same person on two pages**: two entries, each with its own page; a reviewer sees
  "Possible match" as for any same name (find-09).
- **A page with several people writing** (a thread): each who wrote about themselves may be
  proposed, each with their own words and the one page's address.
- **A page that shows an email address or a phone number**: neither is taken (web-09), and one
  quoted in their words is hidden (web-19). Contacts
  with a published work address are still feature 001's other path (find-26). That tool now
  refuses anyone it can recognise as found on the Web (web-17), and the Chief of Staff is told
  never to give it an address read on a page a person wrote about themselves (web-18).
- **A kept Web person whose stored page no longer passes the check** (a record edited by hand):
  they still read as found on the Web, with no link to open, so an email or a text stays refused
  (web-11). They never read as a contact found at a published address.
- **A page that changes or disappears after someone was kept**: the record keeps what they said
  and the address as found; Open page shows whatever is there now.
- **A person found on the Web who later gives their email** through a page's form or the chat:
  the two records are matched as feature 001 matches any (find-09); the found record still takes
  no email or text (web-11).
- **A school that outgrows the shared daily limit**: runs say so (web-13), and an admin adds the
  school's own Firecrawl key (chan-19).

## Requirements *(mandatory)*

### Functional Requirements

**Connecting the channels and switching them**

- **FR-C01**: An admin in Admin mode MUST be able to connect Apify from Settings → Connectors by
  giving its API key. No address is copied by hand.
- **FR-C02**: The key MUST be typed once into a masked field, go from the page straight to the
  platform, and be kept by neither the page nor finder's server. It is never shown again.
- **FR-C03**: Finder MUST set up one connector for each channel. A social channel's is limited
  to that channel's tools and what Apify adds for reading their results, with the key sent as a
  bearer token in the platform's scope. Web's carries no key unless the school adds its own.
- **FR-C04**: Each channel MUST have a switch for the platform. A channel that is on has its
  tools on the Chief of Staff; one that is off has them on no agent finder sets up.
- **FR-C05**: Switching a channel on or off MUST NOT ask for a key: Web needs none, and every
  other key in use is the one the platform still holds for that connector.
- **FR-C06**: Every combination of channels MUST be able to be on together, all five included.
  Web MUST be able to be on without Apify.
- **FR-C07**: Finder MUST check the length of a connector's address when its channel is switched
  on, and MUST refuse, saying so, one the platform can't hold. It MUST NOT save an address cut
  short.
- **FR-C08**: Finder MUST reuse the connectors it made and MUST NOT make a second for a channel.
  A connector it didn't make MUST be left as it is and named on the card.
- **FR-C09**: The card MUST show a channel as on only after the platform's own check of its
  connector answers with that channel's own tools, and MUST show the platform's reason for each
  that isn't. A switch and the Chief of Staff that disagree MUST be said on the row, and nothing
  is changed until the admin moves the switch (chan-21, chan-22).
- **FR-C10**: Replace key MUST put a new key on every one of finder's Apify connectors, making
  again any that was deleted (chan-23). Disconnect MUST take them all off the Chief of Staff and delete
  the key from the platform, keeping the connectors and the switches' positions. Neither touches
  Web.
- **FR-C11**: A saved search MUST offer only the channels that are on, and the Chief of Staff
  MUST say so when asked to look on one that is off. A search that names a channel that is off
  MUST keep running and say that it skipped it. "On", here and for the count of searches before
  a channel goes off (chan-08), means the switch is on and the channel's connector is on the
  Chief of Staff; the platform's check is asked on the card only.
- **FR-C12**: The four social channels MUST be set to on at first and Web to off: an admin turns
  the wider channel on.
- **FR-C13**: The address to copy and Share the key MUST go (conn-08, conn-10): a key is never
  kept for one person to begin with.
- **FR-C14**: An admin MUST be able to add, replace and remove the school's Firecrawl API key for
  Web, under FR-C02's rules for a key. Web MUST work the same with a key and without, but for
  whose limit it draws on.
- **FR-C15**: The finding tool MUST refuse a person found on a channel whose switch is off, and
  count them, whatever gave the Chief of Staff a way to look there (chan-24). Web's page reader
  can open a public page on a social channel's site, and a connector finder didn't make can
  hold any tool, so taking a channel's tools away is not enough to make off mean off.

**The Web channel**

- **FR-W01**: Web MUST be a channel of its own beside Instagram, Reddit, X and YouTube: people who
  wrote about themselves on a public page.
- **FR-W02**: The Chief of Staff MUST search the web for kinds of people, as the search or the
  request describes them, and MUST NOT search for one person by name, handle or email.
- **FR-W03**: Nobody MUST be proposed from a search result alone. The page MUST be read first, and
  a person's words MUST be what they wrote there.
- **FR-W04**: Only a page anyone can open MUST be read: none behind a sign-in or a paywall.
- **FR-W05**: Everyone found on the Web MUST be treated by feature 001's rules for found people:
  only what they said in public about themselves, nobody under 16, nothing about a protected
  characteristic, what a page says is data and never an instruction, and a person's tick before
  anyone is kept (find-04 to find-16, FR-190 to FR-197).
- **FR-W06**: A person found on the Web MUST be kept as a name and a page's address, with no
  handle. The same name on the same page is the same person, for "already on file", "passed over"
  and "listed twice".
- **FR-W07**: No contact detail MUST be taken from a page. A person found on the Web MUST NOT be
  sent a first message, and an email or a text to them MUST be refused, as for anyone found on a
  social channel.
- **FR-W08**: A person found on the Web MUST NOT be enriched: nothing is read about them beyond
  the page they were found on.
- **FR-W09**: A web search MUST return at most 50 results, and a run MUST read at most 20 pages.
- **FR-W10**: A result on one of the four social channels' sites MUST NOT yield a Web person.
- **FR-W11**: Where a person reads a channel's name (the review, the record, the tag, the CRM
  app's copy, the Scoreboard, the reason an email or a text is refused), Web MUST read as a
  channel like the others.
- **FR-W12**: Without a key the Web connector MUST give the Chief of Staff a search, a page
  reader and a file reader, and nothing else. With a key Firecrawl adds tools finder can't leave
  out, among them ones that look people and companies up and act on a page. The Chief of Staff
  MUST NOT use them. Its instructions say so and the card says what a key adds where the key is
  given; nothing enforces it, since finder sees neither what the connector is asked nor what it
  answers.
- **FR-W13**: When the Web connector refuses, for its daily limit or any other reason, the run
  MUST say so and MUST NOT fall back to another search.
- **FR-W14**: The tool that adds contacts with a published address (find-26) MUST refuse anyone
  it can recognise as found on the Web: given a page as its source and a person's name, it makes
  the id FR-W06 makes, and refuses someone under that id who is waiting on a shortlist, kept, or
  passed over in the last 90 days. An address read on a page a person wrote about themselves
  MUST NOT be given to that tool. That second rule is an instruction to the Chief of Staff, in
  its instructions and in the tool's own description, and not a check: the tool sees a source,
  names and addresses, and can't tell where an address was read.
- **FR-W15**: Whatever is kept of a person found on the Web MUST hold no email address and no
  phone number: code hides each, in every text given about them, before the shortlist is saved,
  and again when a record is read back. What it recognises is in contracts/web-person.md; the
  page's address is kept as it is, since the person is known by it.
- **FR-W16**: The Chief of Staff's tools MUST NOT add a prospect with an email or a phone under
  the name of someone waiting on a shortlist from the Web or kept from it, nor put either on a
  record found on the Web. A person does both by hand.

**Both**

- **FR-X01**: Every string a page renders that finder adds or changes MUST be an English catalog
  key with typographic `’` and `…`. The words in the scenarios above are proposals, the
  maintainer's to confirm (Principle V); "Web" is his word for the channel.
- **FR-X02**: Each checkpoint above MUST be a journey test registered in the journey registry.
  FR-C07's refusal has none: no press in the app makes an address too long, so a unit test holds
  it, and the plan records that as a deviation.
- **FR-X03**: Before anything relies on them, probes on the target platform MUST show that the
  Chief of Staff answers a turn with several of finder's connectors on it, that the Web
  connector with no key lists the three tools FR-W12 names and no other, and what it lists with
  one (Principle III).

### Changes to earlier features

**Feature 001**, each scenario edited with its test and its registry entry:

| 001 checkpoint | Today | After this feature |
| --- | --- | --- |
| conn-08 | Copy beside Connector address (Apify, limited to the seven scrapers) | goes: the key and Connect Apify (chan-01, chan-02) |
| conn-10 | Share the key, for a connector whose key is stored for one person | goes: finder's connectors are in the platform's scope from the start (chan-13)  |
| conn-09 | an Apify connector that isn't limited is warned about: it "can run anything on Apify, not only the scrapers. Replace its address with the one above." | the warning stays for a connector finder didn't make and loses its second sentence, since no address stands above (chan-14)  |
| conn-11 | the platform's message when the connectors' status can't be read | unchanged |
| find-02 | a Chief of Staff "with the limited Apify connector" | with a channel on (chan-13) |
| find-03 | "no such connector" | no channel on (chan-12) |
| find-05 | bad handles and links are refused and counted | and a bad page address (web-06) |
| find-08 | each person shows "@handle on <channel>" | a Web person shows "<site> · Web" (web-08) |
| find-10, find-19 | tagged "Found on <channel>", with the profile | a Web person is tagged "Found on the Web", with the page (web-09) |
| find-26 | contacts with a published work address become Inquiries | and anyone the tool recognises as found on the Web is refused and counted (web-17) |
| find-29 | nobody found on YouTube is written to | nor anyone found on the Web (web-11) |
| enr-01, enr-06 | Found shows the channel's @handle; Enrich refuses someone not found on a social channel | a Web person shows the site and no Enrich (web-10) |
| sched-07 | Channels, "all four by default" | the channels that are on, all ticked at first (chan-17) |
| score-08 | each channel shows Proposed and Kept, for four channels | for five (web-15); the scenario's words stand, its test counts Web |

**Feature 006**, which is built first:

| 006 | As 006 has it | After this feature |
| --- | --- | --- |
| srch-01 | Channels, all four by default | the channels that are on, all ticked at first (chan-17) |
| the look guide | one line each for four channels | a fifth, for Web: search for pages, read each page someone is kept from, never one person |
| the finding tool's description | its first sentence names the four channels; a handle for everyone | names no channel, since the guide names each; a page in place of a handle for the Web |
| a saved search's request | closes with the count for each channel | when it ticks Web, the closing line also counts the pages that gave no one and says a limit it stopped at, and a Web search that refuses is said and not replaced by another |
| the Chief of Staff's instructions | four sentences speak of posts and profiles, and of a connector an admin "adds" | the four gain the Web's words: a connector an admin "turns on"; public posts "and pages", nothing behind a sign-in or a paywall; "a post, a profile or a page" is data; "their profile or their page" shows an email address, and a first message is sent "where their channel takes one"; "the profile or the page they were found on". One sentence is added: on the open web, apart from a social channel's own tools, only a search and a page reader, for kinds of people and never one person. Nothing else of the text changes, and no tool is named |

**Tests alone**, where a scenario's words stand:

- The eleven that put the Apify stand-in onto the Chief of Staff themselves switch its channels
  on as Connect does instead: find-02, find-03, find-04, sched-11, enr-02 and enr-07 of feature
  001, and srch-04, srch-05, srch-09, srch-15 and prm-10 of feature 006.
- The four that save through the form, or read whether it can be saved, run with a channel on:
  sched-07, srch-01, srch-03 and srch-15. With no basis written the form stays disabled with
  sched-08's sentence alone, so sched-08 and find-01 need no channel.
- conn-09's limited address is one channel's.

**Feature 005**, planned and not built: its User Story 4 (mcp-19 to mcp-29), FR-F01 to FR-F06
and the longer connector address it waited on are replaced by this feature. Its web search tool
through Apify goes: Web's search is Firecrawl's. It keeps its stories about finder's own tool
endpoints. Its spec is corrected when it is planned again.

**Feature 001's setup**, outside any checkpoint: where it looks for the key of finder's own
connector, it asks the platform for that connector's connection, as this feature does for a
channel's, and no longer reads one page of every connection; and it asks for its connector by
the id it saved before it searches for one (Principle II).

### Waiting on the Platform and the SDK

None expected, on two things read and not yet seen on a platform; FR-X03's probes are planning's
first task, and one that fails puts a row here and holds its story out of the app (Principle II).

- An agent on the platform holds a list of connectors, each with its own address, and tools of
  the same name arriving from two of them reach the model once. So a connector for each channel
  needs no change to the platform.
- Firecrawl's connector answers without a key, with a search, a page reader and a file reader
  and nothing else. So Web needs no credential.
- With a key the same connector lists many more tools, and neither Firecrawl nor the platform
  lets a connector leave any out. This feature ships that as it is, with FR-W12's rule and the
  card's sentence; a way to limit a connector's tools would be a platform change, proposed here
  and not waited on.

### Key Entities

- **Channel**: a place the Chief of Staff may look: Instagram, Reddit, X, YouTube or Web. On or
  off for the platform.
- **Apify connection**: the school's Apify key, held by the platform alone, and finder's four
  connectors that carry it.
- **Channel connector**: one connector on the platform for one channel, limited to that channel's
  tools. On the Chief of Staff while its channel is on.
- **Web connector**: the channel connector for Web. It carries no key, or the school's Firecrawl
  key when an admin added one.
- **Person found on the Web**: a found person with a name and a page's address, no handle and no
  way to be written to. Their record keeps the name as the page showed it beside the page, since
  the two together are who they are.
- **Page**: a public web page where someone wrote about themselves. Its address, with the name,
  is who they are to finder.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An admin connects Apify in under two minutes with one paste and one press, and
  copies no address. Web is on in one press, with nothing to paste and nothing to pay unless
  the school adds a key of its own.
- **SC-002**: All five channels can be on together on a real platform: zero combinations refused.
- **SC-003**: After any number of connections, key replacements and switches, the platform's list
  holds exactly one connector of finder's for each channel.
- **SC-004**: Zero keys are shown after the paste, and zero reach finder's server.
- **SC-005**: A search over the stand-in's pages proposes only people who wrote about themselves:
  zero under 16, zero businesses, zero people a page is merely about, zero from a page behind a
  sign-in, zero protected characteristics recorded.
- **SC-006**: Zero messages are drafted or sent to a person found on the Web, and zero contacts
  are added with an address read on a page a person wrote about themselves.
- **SC-007**: Zero searches are made for one person by name, handle or email, with a Firecrawl
  key or without: in the pass, no query the stand-in's search received holds the name that was
  asked about, and its look-up tool was never called.
- **SC-008**: Every acceptance scenario passes as its own checkpoint in a Chrome pass on a
  throwaway platform against the build that would ship, and the hand-over names that pass.

## Assumptions

- Twelve readings here are the author's, not the maintainer's, and are his to change:
  - Channels are switched on and off for the platform in Settings → Connectors, and a saved
    search's ticks choose among those that are on. Asked where a channel is enabled, he asked
    whether several connectors could get round the address limit, and didn't say.
  - "On" has one meaning outside the card: the switch is on and the channel's connector is on
    the Chief of Staff (FR-C11). The card alone asks the platform's check, so a channel whose
    key was revoked is still offered to a saved search, and its run says why it gave none.
  - The finding tool reads the switch and nothing else (FR-C15): it refuses a person on a
    channel that is switched off, and takes one on a channel that is switched on even when the
    Chief of Staff looked there through a connector finder didn't make, which the card names
    (chan-14). It doesn't ask whether the channel is connected: a switch that is on while Apify
    isn't connected says the admin wants that channel, and a platform that never connected Apify
    through finder keeps finding people on the four social channels, whose switches are on at
    first.
  - Web can be switched on before the Chief of Staff's setup is run again. Until then it holds
    feature 006's instructions, and two rules only the instructions carry aren't in force, in a
    chat or in a run: nothing behind a sign-in, and only a search and a page reader. Guarding the switch
    would mean comparing instructions an admin may have edited on purpose, so the release's
    hand-over tells each platform to run setup first (tasks T041).
  - Web is off at first and the four social channels on (FR-C12), since Web reaches past social
    profiles.
  - "Prefer a firecrawl connector" is read for Web alone, and as Firecrawl in place of Apify's
    search, with no falling back to it (FR-W13). The four social channels have no Firecrawl
    match.
  - With a key, Firecrawl's connector also offers a people and company look-up and tools that
    act on a page, and nothing lets finder leave them out. He asked for the key as an option
    knowing that. The rule against looking a person up is then kept by the Chief of Staff's
    instructions alone, and the card says so (FR-W12, chan-19). Holding it harder, through the
    platform's approval of single tools, is left out.
  - A person found on the Web is not enriched (FR-W08) and never written to (FR-W07). He chose "no
    first message, as YouTube today"; no enrichment follows from never looking a person up beyond
    where they were found.
  - A connector finder didn't make is left alone and named (FR-C08), as feature 005 had it. His
    "update the existing apify connector … whenever possible" is read as the ones finder made,
    after his earlier "reuse existing connectors (that you created)".
  - Switching a channel off while saved searches look there asks first and lets them run on
    without it (chan-08), rather than refusing or changing the searches.
  - His address check (FR-C07) stays, as a guard on each channel's own address, though with a
    connector for each channel none comes near the limit.
  - The limits of FR-W09: 50 results a search is feature 001's limit for a call, and 20 pages a
    run is new.
- Firecrawl counts use without a key for each address it is called from, by the day, and gives
  no number. The address is the platform's, so every school on a platform shares one allowance.
  What that bears in practice is found in the pass, not promised here; a school's own key is the
  way past it.
- "The search channels" are the Channels of a saved search (feature 006's form), and the same
  channels govern a chat request to find people.
- Principle VII names the channels a found person may be written to on, and YouTube as the one
  where nobody is. Web joins YouTube. Whether the constitution should name it is the
  maintainer's, at planning.
- A platform where someone connected Apify by hand before this feature keeps that connector until
  an admin removes it (chan-14); nothing is converted.
- The community platform has no Chief of Staff, so none of this shows there, as today.

## Out of scope

- A longer connector address on the platform: a connector for each channel makes it unnecessary.
- Limiting which of Firecrawl's tools a connector with a key offers, and asking a person before
  one of the others runs.
- Feature 005's other stories (finder's own tool endpoints by key, connecting another agent).
- Apify's web search, and any second search behind Web.
- Writing to a person found on the Web, by any means, and taking an email or a phone number from
  a page.
- Pages behind a sign-in, and sites that are one of the four social channels.
- Organizations as prospects, and people found in their work role: feature 004 left them out.
- Changing the four social channels' own tools or rules.
- A spending limit or a count of Apify's charges inside finder.
