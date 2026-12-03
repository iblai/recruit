import { afterEach, describe, expect, it } from "vitest";
import type { PublicWebForm, WebForm, WebFormInput } from "@/lib/crm/types";
import {
  defaultZone,
  eventIsOpen,
  eventProblems,
  eventWhen,
  fromPublicWebForm,
  fromWebForm,
  isTimeZone,
  newEvent,
  newLandingPage,
  toWebForm,
  validateLandingPage,
  wallTime,
  withZone,
  zoneOptions,
  zonedInstant,
  type PageEvent,
} from "@/lib/recruit/landing-pages";

const now = new Date("2026-12-02T20:00:00Z");
// 10:00 to 1:00 PM in New York, sign-ups until 11:59 PM the Tuesday before.
const event: PageEvent = {
  startsAt: "2027-03-13T15:00:00Z",
  endsAt: "2027-03-13T18:00:00Z",
  timeZone: "America/New_York",
  place: "Simulation Lab, Harper Hall",
  signUpBy: "2027-03-10T04:59:00Z",
};
const saved = (input: WebFormInput) =>
  ({ id: 1, platform: 1, created_at: "", updated_at: "", ...input }) as WebForm;

// The rules never read the machine's own zone: each runs under every one of these, and the hour
// the machine reads at one instant proves the zone took.
const MACHINE: Record<string, number> = {
  UTC: 0,
  "Asia/Tokyo": 9,
  "America/Los_Angeles": 16,
  "Pacific/Chatham": 13,
};
const machine = process.env.TZ;
afterEach(() => {
  if (machine === undefined) delete process.env.TZ;
  else process.env.TZ = machine;
});
function inEveryZone(check: () => void) {
  for (const [zone, hour] of Object.entries(MACHINE)) {
    process.env.TZ = zone;
    expect(new Date("2027-01-01T00:00:00Z").getHours()).toBe(hour);
    check();
  }
}

describe("an event page (FR-110)", () => {
  const page = newLandingPage({ title: "Nursing open house", program: "Nursing", event }, now);

  it("keeps its event through a save, marks its sign-ups, and serves it to visitors", () => {
    const form = toWebForm(page);
    expect(form.metadata?.event).toEqual(event);
    expect(form.routing?.deal_metadata).toEqual({
      program: "Nursing",
      event: "nursing-open-house",
    });
    const back = fromWebForm(saved(form));
    expect(back.event).toEqual(event);
    expect(back.extra).toEqual({});
    expect(back.dealExtra).toEqual({});
    const visitor = { app: "recruit", ...form } as unknown as PublicWebForm;
    expect(fromPublicWebForm(visitor).event).toEqual(event);
  });

  it("is no longer an event once turned off and saved (page-36)", () => {
    const form = saved(toWebForm(page));
    const off = toWebForm({ ...fromWebForm(form), event: undefined });
    expect(off.metadata).not.toHaveProperty("event");
    expect(off.routing?.deal_metadata).toEqual({ program: "Nursing" });
    // A plain page never was one.
    const plain = toWebForm(newLandingPage({ title: "Request information" }, now));
    expect(plain.metadata).not.toHaveProperty("event");
    expect(plain.routing?.deal_metadata).toEqual({});
  });

  it("reads a stored event as it is, so what's wrong is named rather than dropped", () => {
    const form = saved(toWebForm(page));
    const read = (stored: unknown) =>
      fromWebForm({ ...form, metadata: { ...form.metadata, event: stored } }).event;
    const broken = read({
      startsAt: "soon",
      timeZone: "Mars/Olympus",
      place: "  Hall ",
      endsAt: 3,
    });
    expect(broken).toEqual({ startsAt: "soon", timeZone: "Mars/Olympus", place: "Hall" });
    expect(eventProblems(broken!)).toEqual([
      "Give the event a date and time.",
      "The event needs a time zone.",
    ]);
    expect(read({})).toEqual({ startsAt: "", timeZone: "" });
    for (const nothing of ["x", [], null, undefined]) expect(read(nothing)).toBeUndefined();
  });
});

describe("an event's problems (page-35)", () => {
  it("names each date that cannot be, and a long place", () => {
    expect(eventProblems(event)).toEqual([]);
    expect(eventProblems({ ...event, endsAt: "2027-03-13T14:00:00Z" })).toEqual([
      "The event ends after it starts.",
    ]);
    expect(eventProblems({ ...event, endsAt: event.startsAt })).toEqual([
      "The event ends after it starts.",
    ]);
    expect(eventProblems({ ...event, endsAt: "soon" })).toEqual([
      "The event ends after it starts.",
    ]);
    expect(eventProblems({ ...event, signUpBy: "2027-03-14T00:00:00Z" })).toEqual([
      "Sign-ups close before the event starts.",
    ]);
    // Sign-ups may close as it starts.
    expect(eventProblems({ ...event, signUpBy: event.startsAt })).toEqual([]);
    expect(eventProblems({ ...event, place: "x".repeat(200) })).toEqual([]);
    expect(eventProblems({ ...event, place: "x".repeat(201) })).toEqual([
      "Keep the place under 200 characters.",
    ]);
    // Without a start, the end and the deadline have nothing to be measured against.
    expect(eventProblems({ startsAt: "", timeZone: "", endsAt: "x", signUpBy: "y" })).toEqual([
      "Give the event a date and time.",
      "The event needs a time zone.",
    ]);
  });

  it("hold publishing, not a draft's save", () => {
    const page = newLandingPage(
      { title: "Open house", event: { ...event, endsAt: event.startsAt } },
      now,
    );
    expect(validateLandingPage(page)).toEqual([]);
    expect(validateLandingPage(page, { publish: true })).toEqual([
      { field: "event", message: "The event ends after it starts." },
    ]);
  });
});

describe("sign-ups (pub-25)", () => {
  it("are open until the deadline, else until the event starts", () => {
    expect(eventIsOpen(event, new Date("2027-03-10T04:58:59Z"))).toBe(true);
    expect(eventIsOpen(event, new Date("2027-03-10T04:59:00Z"))).toBe(false);
    for (const open of [
      { ...event, signUpBy: undefined },
      { ...event, signUpBy: "" },
    ]) {
      expect(eventIsOpen(open, new Date("2027-03-13T14:59:59Z"))).toBe(true);
      expect(eventIsOpen(open, new Date("2027-03-13T15:00:00Z"))).toBe(false);
    }
    expect(eventIsOpen({ ...event, signUpBy: "2999-01-01T00:00:00Z" })).toBe(true);
  });
});

describe("the date and time (pub-24, pub-26)", () => {
  it("shows in the event's own zone, whoever is looking", () => {
    inEveryZone(() => {
      expect(eventWhen(event)).toBe("Saturday, March 13 · 10:00 AM – 1:00 PM");
      expect(eventWhen({ ...event, timeZone: "Asia/Tokyo", endsAt: undefined })).toBe(
        "Sunday, March 14 · 12:00 AM",
      );
    });
  });

  it("shows only the start when the end is not after it, and both days when it ends on another", () => {
    expect(eventWhen({ ...event, endsAt: undefined })).toBe("Saturday, March 13 · 10:00 AM");
    expect(eventWhen({ ...event, endsAt: "2027-03-13T14:00:00Z" })).toBe(
      "Saturday, March 13 · 10:00 AM",
    );
    expect(eventWhen({ ...event, endsAt: "2027-03-14T18:00:00Z" })).toBe(
      "Saturday, March 13 · 10:00 AM – Sunday, March 14 · 2:00 PM",
    );
  });

  it("says nothing while the start or the zone can't be read", () => {
    expect(eventWhen({ ...event, startsAt: "" })).toBe("");
    expect(eventWhen({ ...event, timeZone: "Nowhere/At_All" })).toBe("");
  });
});

describe("the editor's dates, in the event's zone (page-33, page-67)", () => {
  it("turn a field's value into an instant in the event's zone and back, whatever the machine's", () => {
    inEveryZone(() => {
      const cases: [string, string, string][] = [
        ["2027-03-13T10:00", "America/New_York", "2027-03-13T15:00:00.000Z"],
        // The day the clocks go forward, and the hour that comes twice: its first time.
        ["2027-03-14T10:00", "America/New_York", "2027-03-14T14:00:00.000Z"],
        ["2027-11-07T01:30", "America/New_York", "2027-11-07T05:30:00.000Z"],
        ["2027-04-04T10:00", "Australia/Sydney", "2027-04-04T00:00:00.000Z"],
        ["2027-03-13T10:00", "Asia/Kathmandu", "2027-03-13T04:15:00.000Z"],
      ];
      for (const [wall, zone, instant] of cases) {
        expect(zonedInstant(wall, zone)).toBe(instant);
        expect(wallTime(instant, zone)).toBe(wall);
      }
    });
  });

  it("keep a year while it is typed digit by digit, and an empty or unreadable field empty", () => {
    inEveryZone(() => {
      for (const zone of ["America/New_York", "Asia/Tokyo", "Pacific/Chatham"])
        for (const typed of [
          "0002-12-12T10:00",
          "0020-12-12T10:00",
          "0202-12-12T10:00",
          "2026-12-12T10:00",
        ])
          expect(wallTime(zonedInstant(typed, zone), zone)).toBe(typed);
    });
    expect(zonedInstant("", "Asia/Tokyo")).toBe("");
    expect(zonedInstant("not a date", "Asia/Tokyo")).toBe("");
    expect(zonedInstant("2027-03-13T10:00", "Nowhere")).toBe("");
    for (const nothing of [undefined, "", "not a date"])
      expect(wallTime(nothing, "Asia/Tokyo")).toBe("");
    expect(wallTime(event.startsAt, "")).toBe("");
  });

  it("start a new event at 10:00 a week from today in the chosen zone", () => {
    inEveryZone(() => {
      // 8 PM in UTC is already tomorrow in Tokyo.
      expect(newEvent("Asia/Tokyo", now)).toEqual({
        startsAt: "2026-12-10T01:00:00.000Z",
        timeZone: "Asia/Tokyo",
      });
      expect(newEvent("America/Los_Angeles", now).startsAt).toBe("2026-12-09T18:00:00.000Z");
      // A week across the clocks going forward is still 10:00.
      expect(newEvent("America/New_York", new Date("2027-03-10T12:00:00Z")).startsAt).toBe(
        "2027-03-17T14:00:00.000Z",
      );
    });
    expect(newEvent("Nowhere", now)).toEqual({ startsAt: "", timeZone: "Nowhere" });
  });

  it("move to another zone keeping their wall-clock times", () => {
    inEveryZone(() => {
      expect(withZone(event, "Europe/Paris")).toEqual({
        startsAt: "2027-03-13T09:00:00.000Z",
        endsAt: "2027-03-13T12:00:00.000Z",
        signUpBy: "2027-03-09T22:59:00.000Z",
        timeZone: "Europe/Paris",
        place: event.place,
      });
    });
    expect(withZone({ startsAt: "", timeZone: "America/New_York" }, "Asia/Tokyo")).toEqual({
      startsAt: "",
      timeZone: "Asia/Tokyo",
    });
    // From a zone that can't be read, the instants stay.
    expect(withZone({ ...event, timeZone: "Nowhere" }, "Asia/Tokyo")).toEqual({
      ...event,
      timeZone: "Asia/Tokyo",
    });
  });

  it("default to the school's zone, else the browser's", () => {
    inEveryZone(() => {
      expect(defaultZone("Europe/Paris")).toBe("Europe/Paris");
      for (const none of [undefined, "", "Nowhere", 5])
        expect(defaultZone(none)).toBe(process.env.TZ);
    });
  });

  it("offer the IANA zones by what is typed, keeping one the list lacks", () => {
    const all = Intl.supportedValuesOf("timeZone");
    expect(zoneOptions("")).toEqual(all);
    expect(zoneOptions(" new york ")).toEqual(["America/New_York"]);
    expect(zoneOptions("NEW_YORK")).toEqual(["America/New_York"]);
    expect(zoneOptions("zzzz")).toEqual([]);
    expect(zoneOptions("", "UTC")).toEqual(["UTC", ...all]);
    expect(zoneOptions("", "America/New_York")).toEqual(all);
    expect(zoneOptions("tokyo", "UTC")).toEqual(["Asia/Tokyo"]);
  });

  it("know a zone from a name that isn't one", () => {
    expect(isTimeZone("America/New_York")).toBe(true);
    expect(isTimeZone("UTC")).toBe(true);
    for (const not of ["", "Mars/Olympus", undefined, null, 5]) expect(isTimeZone(not)).toBe(false);
  });
});
