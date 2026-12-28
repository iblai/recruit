import { describe, expect, it } from "vitest";
import {
  CHANNELS,
  PLATFORMS,
  channelTag,
  cleanCandidate,
  cleanProfile,
  dmLine,
  earlierLine,
  enrichPrompt,
  enrichRefusal,
  foundOf,
  foundPerson,
  handleOf,
  hasBasis,
  idOf,
  lookGuide,
  namesHandle,
  pageOf,
  postOn,
  profileUrl,
  readWith,
  shortlistOf,
  uniqueIdOf,
  webIdOf,
  webLink,
  type FoundCandidate,
} from "@/lib/finder/found";
import { FINDING_ACTORS } from "@/lib/finder/connectors";
import { contactRefusal, followUpOf } from "@/lib/finder/follow-ups";

const maya = {
  name: "Maya Park",
  platform: "instagram",
  handle: "@Maya.Park_27",
  said: "Just toured two nursing schools, so excited to apply this fall!",
  post_url: "https://www.instagram.com/p/Cabc123/?igsh=tracking#frag",
  why: "Says she is applying to nursing programs this fall.",
  program: "Nursing",
  city: "Dayton",
  state: "Ohio",
  graduation_year: "2027",
};

describe("handles and links", () => {
  it("reads a handle the way the channel writes it, and refuses what is not one", () => {
    expect(handleOf("instagram", "@Maya.Park_27")).toBe("maya.park_27");
    expect(handleOf("reddit", "u/Future_RN-27")).toBe("future_rn-27");
    expect(handleOf("reddit", "/u/ab")).toBe("");
    for (const bad of ["maya park", "maya/../x", "a".repeat(31), "", null, "maya?x=1"])
      expect(handleOf("instagram", bad)).toBe("");
  });

  it("builds the profile address itself, and one id per person and channel", () => {
    expect(profileUrl("instagram", "maya.park_27")).toBe("https://www.instagram.com/maya.park_27/");
    expect(profileUrl("reddit", "future_rn-27")).toBe("https://www.reddit.com/user/future_rn-27/");
    expect(uniqueIdOf("instagram", "maya.park_27")).toBe("instagram:maya.park_27");
  });

  it("keeps a post link only on that channel's own https host, without its query", () => {
    expect(postOn("instagram", maya.post_url)).toBe("https://www.instagram.com/p/Cabc123/");
    expect(postOn("reddit", "https://old.reddit.com/r/nursing/comments/1abc/x/?utm=1")).toBe(
      "https://old.reddit.com/r/nursing/comments/1abc/x/",
    );
    for (const bad of [
      "http://www.instagram.com/p/x/",
      "https://instagram.com.evil.example/p/x/",
      "https://evil.example/www.instagram.com/p/x/",
      "https://user@www.instagram.com/p/x/",
      "https://www.instagram.com:8443/p/x/",
      "data:text/html,x",
      "https://www.reddit.com/r/x/",
      "",
    ])
      expect(postOn("instagram", bad)).toBe("");
  });
});

describe("cleanCandidate", () => {
  it("keeps a candidate with the handle normalized and the link cleaned", () => {
    expect(cleanCandidate(maya)).toEqual({
      ...maya,
      handle: "maya.park_27",
      post_url: "https://www.instagram.com/p/Cabc123/",
    });
  });

  it("says why it cannot keep one", () => {
    const why = (over: object) => cleanCandidate({ ...maya, ...over });
    expect(why({ platform: "facebook" })).toMatch(/channel is one of: instagram, reddit/);
    expect(why({ handle: "not a handle" })).toMatch(/not a handle on Instagram/);
    expect(why({ said: " " })).toBe('"said" is missing.');
    expect(why({ why: "" })).toBe('"why" is missing.');
    expect(why({ said: "x".repeat(501) })).toMatch(/"said" is longer than 500/);
    expect(why({ graduation_year: "next year" })).toMatch(/four digits/);
    expect(why({ post_url: "https://evil.example/p/x" })).toMatch(/not an https link on Instagram/);
    expect(cleanCandidate(null)).toMatch(/channel/);
  });

  it("drops what it was not asked for", () => {
    const out = cleanCandidate({
      ...maya,
      email: "maya@x.io",
      race: "x",
      profile_url: "https://x",
    });
    expect(out).not.toHaveProperty("email");
    expect(out).not.toHaveProperty("race");
    expect(out).not.toHaveProperty("profile_url");
  });
});

describe("shortlistOf", () => {
  const list = {
    criteria: "Nursing, Ohio",
    source: "#futurenurse",
    basis: "Public posts",
    at: "t",
  };

  it("reads a stored shortlist, leaving out anyone who is no longer valid", () => {
    const stored = {
      shortlist: { ...list, proposed: 3, people: [maya, { ...maya, handle: "?" }] },
    };
    const out = shortlistOf({ metadata: stored });
    expect(out).toMatchObject({ ...list, proposed: 3 });
    expect(out?.people.map((p) => p.handle)).toEqual(["maya.park_27"]);
  });

  it("is null for any other activity", () => {
    expect(shortlistOf({ metadata: { follow_up: {} } })).toBeNull();
    expect(shortlistOf({})).toBeNull();
  });
});

describe("a found person", () => {
  const list = { criteria: "Nursing, Ohio", source: "#futurenurse", basis: "Public posts" };
  const candidate = cleanCandidate(maya);
  if (typeof candidate === "string") throw new Error(candidate);
  const person = foundPerson(candidate, list, new Date("2027-01-05T10:00:00Z"));

  it("is created with one id per handle, no email, and where they came from", () => {
    expect(person).toEqual({
      name: "Maya Park",
      unique_id: "instagram:maya.park_27",
      job_title: "Nursing",
      lifecycle_stage: "lead",
      metadata: {
        found: {
          platform: "instagram",
          handle: "maya.park_27",
          profile_url: "https://www.instagram.com/maya.park_27/",
          said: maya.said,
          post_url: "https://www.instagram.com/p/Cabc123/",
          ...list,
          at: "2027-01-05T10:00:00.000Z",
        },
        city: "Dayton",
        state: "Ohio",
        graduation_year: "2027",
      },
    });
  });

  it("reads back with the profile built from the handle, whatever link was stored", () => {
    const stored = person.metadata?.found as Record<string, unknown>;
    const tampered = { metadata: { found: { ...stored, profile_url: "https://evil.example/x" } } };
    expect(foundOf(tampered)?.profile_url).toBe("https://www.instagram.com/maya.park_27/");
    expect(
      foundOf({ metadata: { found: { ...stored, post_url: "data:text/html,x" } } }),
    ).not.toHaveProperty("post_url");
    // Someone found through a list, as before: no channel.
    expect(
      foundOf({ metadata: { found: { source: "a fair list", basis: "b", at: "t" } } }),
    ).toEqual({
      source: "a fair list",
      basis: "b",
      at: "t",
    });
    expect(foundOf({ metadata: {} })).toBeNull();
  });

  it("can be messaged on the channel while they have a profile and have not said stop", () => {
    expect(contactRefusal(person, "dm")).toBe("");
    // Never at an address they published, even once their record has one.
    const social = "They were found on a social channel: they are written to there, by hand.";
    expect(contactRefusal(person, "email")).toBe(social);
    expect(contactRefusal({ ...person, primary_email: "jo@x.io" }, "email")).toBe(social);
    expect(
      contactRefusal(
        {
          ...person,
          contact_numbers: ["+15550100"],
          metadata: { ...person.metadata, sms_consent: true },
        },
        "text",
      ),
    ).toBe(social);
    expect(contactRefusal({ metadata: { ...person.metadata, opted_out: true } }, "dm")).toBe(
      "They asked not to be contacted.",
    );
    expect(contactRefusal({ primary_email: "a@x.io", metadata: {} }, "dm")).toBe(
      "There is no profile on file.",
    );
  });

  it("gets a line saying who writes, where they were seen, and how to stop", () => {
    expect(dmLine("Northfield University", "reddit")).toBe(
      "This is the outreach team at Northfield University. We saw your public post on Reddit. If you would rather not hear from us, say so and we will not message you again.",
    );
  });
});

describe("followUpOf", () => {
  it("reads a message for the channel, and the step it answers", () => {
    expect(
      followUpOf({ metadata: { follow_up: { channel: "dm", kind: "introduction", step: "x" } } }),
    ).toEqual({ channel: "dm", kind: "introduction", step: "x" });
    expect(followUpOf({ metadata: { follow_up: { channel: "fax" } } })?.channel).toBe("email");
    expect(
      followUpOf({
        metadata: { follow_up: { channel: "email", discarded: { at: "t", by: "x" } } },
      }),
    ).toMatchObject({ discarded: { at: "t", by: "x" } });
  });
});

describe("X and YouTube", () => {
  it("read each channel's handles, and build the profile and the tag from them", () => {
    expect(handleOf("x", "@Maya_P27")).toBe("maya_p27");
    expect(handleOf("x", "maya.p")).toBe("");
    expect(handleOf("x", "a".repeat(16))).toBe("");
    expect(handleOf("youtube", "@Maya.Park-27")).toBe("maya.park-27");
    expect(handleOf("youtube", "@mañana_rn")).toBe("mañana_rn");
    expect(handleOf("youtube", "ab")).toBe("");
    expect(profileUrl("x", "maya_p27")).toBe("https://x.com/maya_p27");
    expect(profileUrl("youtube", "mañana_rn")).toBe("https://www.youtube.com/@ma%C3%B1ana_rn");
    expect(channelTag("youtube")).toBe("Found on YouTube");
  });

  it("keep a YouTube comment's video and comment ids, and nothing else in the query", () => {
    expect(
      postOn("youtube", "https://www.youtube.com/watch?v=dQw4w9WgXcQ&lc=UgxK-1.a&si=track&t=30"),
    ).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ&lc=UgxK-1.a");
    expect(postOn("youtube", "https://youtube.com/watch?v=%3Cscript%3E")).toBe(
      "https://youtube.com/watch",
    );
    expect(postOn("x", "https://twitter.com/maya_p27/status/1234?s=20")).toBe(
      "https://twitter.com/maya_p27/status/1234",
    );
    expect(postOn("x", "https://x.com.evil.example/maya/status/1")).toBe("");
    expect(postOn("youtube", "https://:pw@www.youtube.com/watch?v=x")).toBe("");
  });

  it("never write to someone found on YouTube, which has no direct messages", () => {
    const on = (platform: string) => ({
      primary_email: "",
      contact_numbers: [],
      metadata: { found: { platform, handle: "maya_p27", source: "s", basis: "b", at: "t" } },
    });
    expect(contactRefusal(on("x"), "dm")).toBe("");
    expect(contactRefusal(on("youtube"), "dm")).toMatch(/YouTube has no direct messages/);
  });
});

describe("a profile read", () => {
  it("keeps short, plain fields and links on the right hosts", () => {
    expect(
      cleanProfile("instagram", {
        bio: " Future nurse ",
        website: "https://linktr.ee/maya?utm_source=ig#x",
        city: "Dayton",
        graduation_year: "2027",
        interests: ["anatomy", " volunteering "],
        posts: [
          { said: "Shadowed an ER nurse", post_url: "https://www.instagram.com/p/C1/?igsh=1" },
        ],
        followers: 1200,
      }),
    ).toEqual({
      bio: "Future nurse",
      website: "https://linktr.ee/maya",
      city: "Dayton",
      graduation_year: "2027",
      interests: ["anatomy", "volunteering"],
      posts: [{ said: "Shadowed an ER nurse", post_url: "https://www.instagram.com/p/C1/" }],
    });
  });

  it("says why it cannot keep one", () => {
    const why = (raw: object) => cleanProfile("reddit", raw);
    expect(why({ bio: "x".repeat(301) })).toMatch(/"bio" is longer than 300/);
    expect(why({ website: "ftp://linktr.ee/maya" })).toMatch(/not an https link/);
    expect(why({ website: "https://localhost/x" })).toMatch(/not an https link/);
    expect(why({ graduation_year: "27" })).toMatch(/four digits/);
    expect(why({ interests: ["a", "b", "c", "d", "e", "f"] })).toMatch(/up to 5/);
    expect(why({ interests: "nursing" })).toMatch(/up to 5/);
    expect(why({ posts: [{ said: "" }] })).toMatch(/1 to 500/);
    expect(why({ posts: [{ said: "x", post_url: "https://evil.example/r/x" }] })).toMatch(
      /on Reddit/,
    );
    expect(why({})).toMatch(/Nothing was read/);
    expect(webLink("https://user:pw@linktr.ee/x")).toBe("");
  });

  it("reads back through the same checks, with when it was read", () => {
    const found = {
      platform: "instagram",
      handle: "maya.park_27",
      source: "s",
      basis: "b",
      at: "t",
      profile: {
        bio: "Future nurse",
        website: "http://evil.example",
        at: "2027-03-10T12:00:00.000Z",
      },
    };
    // A tampered link drops the whole read: nothing stored is trusted.
    expect(foundOf({ metadata: { found } })).not.toHaveProperty("profile");
    expect(
      foundOf({ metadata: { found: { ...found, profile: { bio: "Future nurse", at: "2027" } } } })
        ?.profile,
    ).toEqual({ bio: "Future nurse", at: "2027" });
  });

  it("is refused without a basis, for a merged record, off a social channel, or after a stop", () => {
    const basis = "They posted in public that they want to study nursing.";
    const found = { platform: "reddit", handle: "maya_p", source: "s", basis: "b", at: "t" };
    expect(enrichRefusal({ active: true, metadata: { found } }, basis)).toBe("");
    expect(enrichRefusal({ active: true, metadata: { found } }, "short")).toMatch(/Settings/);
    expect(enrichRefusal({ active: false, metadata: { found } }, basis)).toMatch(/merge/);
    expect(
      enrichRefusal(
        { active: true, metadata: { found: { source: "s", basis: "b", at: "t" } } },
        basis,
      ),
    ).toMatch(/social channel/);
    expect(enrichRefusal({ active: true, metadata: { found, opted_out: true } }, basis)).toMatch(
      /not to be contacted/,
    );
  });

  it("asks the agent to read their profile on that channel and nothing else", () => {
    const person = (platform: string, handle: string) => ({
      id: "p1",
      name: "Maya Park",
      metadata: { found: { platform, handle, source: "s", basis: "b", at: "t" } },
    });
    const ig = enrichPrompt(person("instagram", "maya.park_27"));
    expect(ig).toMatch(
      /apify--instagram-scraper with directUrls \["https:\/\/www\.instagram\.com\/maya\.park_27\/"\] and resultsType "details"/,
    );
    expect(ig).toMatch(/enrich_found_prospect with prospect_id p1/);
    expect(ig).toMatch(/Read nothing else/);
    // A name came from a stranger's page: it never reaches the prompt.
    expect(ig).not.toMatch(/Maya Park/);
    expect(enrichPrompt(person("reddit", "maya_p"))).toMatch(
      /trudax--reddit-scraper-lite with startUrls \[\{"url": "https:\/\/www\.reddit\.com\/user\/maya_p\/"\}\]/,
    );
    expect(enrichPrompt(person("x", "maya_p"))).toMatch(
      /apidojo--twitter-user-scraper with twitterHandles \["maya_p","maya_p","maya_p","maya_p","maya_p"\] and maxItems 5/,
    );
    expect(enrichPrompt(person("youtube", "maya.p"))).toMatch(
      /streamers--youtube-scraper with startUrls \[\{"url": "https:\/\/www\.youtube\.com\/@maya\.p"\}\] and maxResults 1/,
    );
    expect(enrichPrompt({ id: "p2", metadata: {} })).toBe("");
  });
});

describe("who comes in only through a shortlist", () => {
  it("is someone named by a channel's handle or a profile link on one", () => {
    for (const named of [
      "@maya.park",
      "Maya (@maya_p)",
      "u/future_rn",
      "found as /u/future_rn",
      "https://www.instagram.com/maya.park/",
      "see reddit.com/user/maya_p",
      "x.com/maya_p27",
    ])
      expect(namesHandle(named)).toBe(true);
    for (const plain of [
      "Maya Park",
      "maya@example.edu",
      "Met at the fair",
      "https://www.northfield.edu/visit",
      "max.com",
      "http://[bad",
    ])
      expect(namesHandle(plain)).toBe(false);
  });

  it("needs a basis an admin wrote: 10 to 300 characters", () => {
    expect(hasBasis("They asked at the fair.")).toBe(true);
    expect(hasBasis("short")).toBe(false);
    expect(hasBasis("x".repeat(301))).toBe(false);
    expect(hasBasis(undefined)).toBe(false);
  });
});

describe("a reviewed or expired shortlist", () => {
  it("keeps who reviewed it and whether it expired, and nothing malformed", () => {
    const stored = {
      shortlist: {
        criteria: "c",
        source: "s",
        basis: "b",
        at: "t",
        people: [],
        proposed: 4,
        kept: 1,
        reviewed: { at: "2027-03-01", by: "kim" },
        expired: true,
      },
    };
    expect(shortlistOf({ metadata: stored })).toEqual({
      criteria: "c",
      source: "s",
      basis: "b",
      at: "t",
      proposed: 4,
      people: [],
      kept: 1,
      reviewed: { at: "2027-03-01", by: "kim" },
      expired: true,
    });
    expect(shortlistOf({ metadata: { shortlist: { people: "x", reviewed: "no" } } })).toEqual({
      criteria: "",
      source: "",
      basis: "",
      at: "",
      proposed: 0,
      people: [],
    });
  });
});

describe("the five channels (spec 007)", () => {
  it("lists Web last, beside the four social channels", () => {
    expect(PLATFORMS).toEqual(["instagram", "reddit", "x", "youtube", "web"]);
  });

  it("has each channel say for itself whether it has handles, takes a message and can be enriched, and its tag", () => {
    const facts = Object.fromEntries(
      PLATFORMS.map((p) => {
        const { label, handles, dm, enrich, tag } = CHANNELS[p];
        return [p, { label, handles, dm, enrich, tag }];
      }),
    );
    const social = { handles: true, dm: true, enrich: true };
    expect(facts).toEqual({
      instagram: { label: "Instagram", ...social, tag: "Found on Instagram" },
      reddit: { label: "Reddit", ...social, tag: "Found on Reddit" },
      x: { label: "X", ...social, tag: "Found on X" },
      youtube: {
        label: "YouTube",
        handles: true,
        dm: false,
        enrich: true,
        tag: "Found on YouTube",
      },
      web: { label: "Web", handles: false, dm: false, enrich: false, tag: "Found on the Web" },
    });
    for (const p of PLATFORMS) expect(channelTag(p)).toBe(CHANNELS[p].tag);
  });

  it("gives Web no hosts or profile of its own, and no handle is ever one there", () => {
    expect(CHANNELS.web.hosts).toEqual([]);
    expect(profileUrl("web", "anyone")).toBe("");
    expect(readWith("web", "https://forum.example.com/t/1", "anyone")).toBe("");
    for (const raw of ["maya.park_27", "@maya", "u/maya_p", "a", "", null])
      expect(handleOf("web", raw)).toBe("");
  });

  it("ends the look guide for all five with Web's line", () => {
    expect(CHANNELS.web.look).toBe(
      "search for pages where such people write, then read each page you keep someone from, 20 at most; never search for one person",
    );
    expect(lookGuide(PLATFORMS).endsWith(`Web: ${CHANNELS.web.look}.`)).toBe(true);
  });
});

describe("a person found on the Web (spec 007)", () => {
  const PAGE = "https://forum.example.com/t/bookkeeping-courses?page=2";
  const rosa = {
    name: "Rosa Alvarez",
    platform: "web",
    post_url: `${PAGE}#post-7`,
    said: "I run a small shop and want to learn bookkeeping.",
    why: "Asks about bookkeeping courses.",
  };
  const list = { criteria: "Shop owners", source: "the open web", basis: "Public posts" };
  const why = (over: object) => cleanCandidate({ ...rosa, ...over });

  it("takes an email or a phone out of a Web person's words, and keeps the person (FR-W15)", () => {
    const said = (words: string) => (why({ said: words }) as FoundCandidate).said;
    for (const [words, kept] of [
      ["Write to me at rosa.alvarez+shop@mail.example.com please.", "Write to me at […] please."],
      ["I'm at rosa [at] example [dot] com.", "I'm at […]."],
      ["rosa(at)example.com or +1 (512) 555-0100, evenings", "[…] or […], evenings"],
      ["rosa at example dot com, or 512.555.0100", "[…], or […]"],
      ["Call 555-0100, or 02 12 34 56 78 from France.", "Call […], or […] from France."],
      ["https://wa.me/15125550100 is quickest", "https://wa.me/[…] is quickest"],
    ])
      expect(said(words)).toBe(kept);
    // Years, dates, prices and a time are no phone, and a word before a site is no address.
    for (const words of [
      "I start in 2026-2027, from 2026-12-29 10:30 or 12-29-2026 10:30.",
      "It costs $10,000-20,000 for 120 credits, 500-1000 words each.",
      "I work at a bakery, see bakery.example or @bakery.",
    ])
      expect(said(words)).toBe(words);
    // Every field a reviewer reads, the name before the id is made of it.
    expect(
      why({ why: "Gave a@b.example.", bio: "b@b.example baker", city: "Austin, tel 555-0100" }),
    ).toMatchObject({
      why: "Gave […].",
      bio: "[…] baker",
      city: "Austin, tel […]",
    });
    // Words that were nothing else are none.
    expect(why({ said: "rosa@example.com" })).toBe(why({ said: "" }));
    // The four social channels are as they were.
    expect(
      cleanCandidate({
        ...rosa,
        platform: "reddit",
        handle: "rosa_a",
        post_url: "",
        said: "a@b.example",
      }),
    ).toMatchObject({ said: "a@b.example" });
  });

  it("reads a stored Web person's words back without an email or a phone", () => {
    const found = {
      platform: "web",
      name: "Rosa Alvarez",
      post_url: PAGE,
      said: "At a@b.example.",
      bio: "+1 512 555 0100",
    };
    expect(foundOf({ metadata: { found } })).toMatchObject({ said: "At […]." });
    expect(foundOf({ metadata: { found } })).not.toHaveProperty("bio");
  });

  it("keeps a page's address with its query, and without its fragment", () => {
    expect(pageOf(` ${PAGE}#post-7 `)).toBe(PAGE);
    expect(pageOf("https://Forum.Example.com:443/a b?q=é")).toBe(
      "https://forum.example.com/a%20b?q=%C3%A9",
    );
    // One page has one address, so one id, however its host is written.
    expect(pageOf("https://forum.example.com./t/1")).toBe("https://forum.example.com/t/1");
    // Whole labels are compared: a host that only ends like a channel's is a page.
    for (const page of [
      "https://wix.com/shop",
      "https://www.netflix.com/title/1",
      "https://reddit.com.example.org/r/x",
      "https://notyoutu.be/x",
    ])
      expect(pageOf(page)).toBe(page);
  });

  it("refuses an address that is no public page, or is over 300 characters as kept", () => {
    for (const bad of [
      "http://forum.example.com/t/1",
      "https://localhost/t/1",
      "https://localhost./t/1",
      "https://user@forum.example.com/t/1",
      "https://:pw@forum.example.com/t/1",
      "https://forum.example.com:8443/t/1",
      "data:text/html,x",
      "forum.example.com/t/1",
      "",
      null,
    ])
      expect(pageOf(bad)).toBe("");
    const at = (n: number) => `https://e.example/${"p".repeat(n - "https://e.example/".length)}`;
    expect(pageOf(at(300))).toBe(at(300));
    expect(pageOf(`${at(300)}#fragment`)).toBe(at(300));
    expect(pageOf(at(301))).toBe("");
  });

  it("refuses a page on one of the four channels' sites, its subdomains and short links included", () => {
    const on: [string, string][] = [
      ["https://www.instagram.com/p/C1/", "Instagram"],
      ["https://np.reddit.com/r/smallbusiness/comments/1/", "Reddit"],
      ["https://instagram.com../maya", "Instagram"],
      ["https://www.reddit.com./r/smallbusiness/", "Reddit"],
      ["https://redd.it/1abc", "Reddit"],
      ["https://x.com/rosa/status/1", "X"],
      ["https://mobile.twitter.com/rosa/status/1", "X"],
      ["https://music.youtube.com/watch?v=1", "YouTube"],
      ["https://youtu.be/1", "YouTube"],
    ];
    for (const [post_url, channel] of on) {
      expect(pageOf(post_url)).toBe("");
      expect(why({ post_url })).toBe(
        `That page is on ${channel}, not the Web: nobody is proposed from it as found on the Web.`,
      );
    }
  });

  it("gives one id for a name on a page, whatever the name's case and spaces", () => {
    // The example data-model.md fixes: the id is stored, so the rule never changes.
    expect(webIdOf(PAGE, "E2E  Rosa Alvarez ")).toBe("web:c117e57bc226efce");
    expect(webIdOf(PAGE, "e2e\u00a0rosa\n ALVAREZ")).toBe("web:c117e57bc226efce");
    expect(webIdOf(PAGE, "Jose\u0301")).toBe(webIdOf(PAGE, "jos\u00e9"));
    // Zeros at the front are kept.
    expect(webIdOf("https://forum.example.com/t/338", "Rosa Alvarez")).toBe("web:000b4db0591f4d36");
    const id = webIdOf(PAGE, "Rosa Alvarez");
    expect(webIdOf(PAGE, "Rosa Alvares")).not.toBe(id);
    expect(webIdOf(PAGE.replace("page=2", "page=3"), "Rosa Alvarez")).not.toBe(id);
  });

  it("is a candidate with a page and no handle, known by that id", () => {
    const c = cleanCandidate(rosa);
    expect(c).toEqual({ ...rosa, post_url: PAGE });
    expect(c).not.toHaveProperty("handle");
    if (typeof c === "string") throw new Error(c);
    expect(idOf(c)).toBe(webIdOf(PAGE, "Rosa Alvarez"));
    const social = cleanCandidate(maya);
    if (typeof social === "string") throw new Error(social);
    expect(idOf(social)).toBe("instagram:maya.park_27");
    // An empty handle is no handle.
    expect(why({ handle: " " })).toEqual(c);
  });

  it("is refused by its own sentences, and by everyone's", () => {
    const noPage = "The page is not an https address anyone can open.";
    expect(why({ post_url: undefined })).toBe(noPage);
    expect(why({ post_url: "http://forum.example.com/t/1" })).toBe(noPage);
    expect(why({ handle: "@rosa" })).toBe(
      "A person found on the Web has no handle: give the page they wrote on.",
    );
    expect(why({ name: "" })).toBe('"name" is missing.');
    expect(why({ name: "x".repeat(81) })).toBe('"name" is longer than 80 characters.');
    expect(why({ said: "" })).toBe('"said" is missing.');
    expect(why({ why: "" })).toBe('"why" is missing.');
  });

  const candidate = cleanCandidate(rosa);
  if (typeof candidate === "string") throw new Error(candidate);
  const person = foundPerson(candidate, list, new Date("2027-01-05T10:00:00Z"));

  it("is kept with the name as found and the page, and no handle, email or phone", () => {
    expect(person).toEqual({
      name: "Rosa Alvarez",
      unique_id: webIdOf(PAGE, "Rosa Alvarez"),
      lifecycle_stage: "lead",
      metadata: {
        found: {
          platform: "web",
          name: "Rosa Alvarez",
          profile_url: PAGE,
          post_url: PAGE,
          said: rosa.said,
          ...list,
          at: "2027-01-05T10:00:00.000Z",
        },
      },
    });
  });

  it("reads back with the page as their profile, whatever address was stored beside it", () => {
    const stored = person.metadata?.found as Record<string, unknown>;
    const read = foundOf({
      metadata: {
        found: {
          ...stored,
          handle: "rosa",
          profile_url: "https://evil.example/x",
          profile: { bio: "Read elsewhere", at: "2027" },
        },
      },
    });
    expect(read).toEqual({
      platform: "web",
      name: "Rosa Alvarez",
      profile_url: PAGE,
      post_url: PAGE,
      said: rosa.said,
      ...list,
      at: "2027-01-05T10:00:00.000Z",
    });
  });

  it("stays found on the Web when the stored page no longer passes, never a published contact", () => {
    const stored = person.metadata?.found as Record<string, unknown>;
    for (const post_url of ["http://forum.example.com/t/1", "https://x.com/rosa", undefined]) {
      const read = foundOf({ metadata: { found: { ...stored, post_url } } });
      expect(read).toMatchObject({ platform: "web", name: "Rosa Alvarez", said: rosa.said });
      expect(read).not.toHaveProperty("post_url");
      expect(read).not.toHaveProperty("profile_url");
    }
  });

  it("is never enriched", () => {
    const basis = "They posted in public that they want to study with us.";
    const kept = { ...person, id: "p1", active: true };
    expect(enrichRefusal(kept, basis)).toBe(
      "A person found on the Web is not looked up beyond the page they wrote on.",
    );
    expect(enrichPrompt(kept)).toBe("");
  });

  it("is read back from a stored shortlist", () => {
    const stored = { shortlist: { ...list, people: [candidate, { ...candidate, post_url: "x" }] } };
    expect(shortlistOf({ metadata: stored })?.people).toEqual([candidate]);
  });
});

describe("the look guide", () => {
  it("has a line for each channel, and none names a scraper", () => {
    const named = FINDING_ACTORS.flatMap((actor) => [actor, actor.replace("/", "--")]);
    for (const p of PLATFORMS) {
      expect(CHANNELS[p].look.length).toBeGreaterThan(10);
      for (const name of named) expect(CHANNELS[p].look).not.toContain(name);
      expect(CHANNELS[p].look).not.toContain("--");
    }
    expect(CHANNELS.reddit.look).toBe(
      "a named community's public listing; its scraper cannot search",
    );
  });

  it("gives the lines of the channels asked for, in their order, each under its label", () => {
    expect(lookGuide(["reddit", "instagram"])).toBe(
      "Reddit: a named community's public listing; its scraper cannot search. Instagram: public hashtags and places.",
    );
    expect(lookGuide(["youtube"])).toBe(
      "YouTube: videos found by search, then their comments, whose authors are the handles.",
    );
    expect(lookGuide(["x"])).toBe("X: search terms, near a place when one is asked for.");
    expect(lookGuide([])).toBe("");
  });
});

describe("a closing line as it read before", () => {
  const worded = (line: string, team: string) =>
    line.replace("the outreach team", `the ${team} team`);

  it("is the same line with any one word for the team, for each channel", () => {
    for (const p of PLATFORMS) {
      const line = dmLine("Northfield University", p);
      expect(line).toMatch(/^This is the outreach team at Northfield University\. /);
      for (const team of ["admissions", "welcome"])
        expect(worded(line, team).replace(earlierLine(line)!, "")).toBe("");
      // The line as it reads now is not an earlier one.
      expect(earlierLine(line)!.test(line)).toBe(false);
    }
  });

  it("is not another school's line, another channel's, or two words for the team", () => {
    const line = dmLine("A+ Academy (North)", "reddit");
    const not = (text: string) => expect(earlierLine(line)!.test(text)).toBe(false);
    expect(earlierLine(line)!.test(worded(line, "admissions"))).toBe(true);
    not(worded(dmLine("A Academy (North)", "reddit"), "admissions"));
    not(worded(dmLine("A+ Academy (North)", "instagram"), "admissions"));
    not(worded(line, "student admissions"));
  });

  it("is nothing for a line that had no earlier wording", () => {
    expect(earlierLine("")).toBeNull();
    expect(earlierLine("This message is from Northfield. We found your address…")).toBeNull();
    expect(earlierLine("PS: This is the outreach team at Northfield.")).toBeNull();
  });
});
