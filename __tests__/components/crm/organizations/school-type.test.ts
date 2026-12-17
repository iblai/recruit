import { describe, expect, it } from "vitest";
import {
  ADDRESS_KEYS,
  SCHOOL_TYPES,
  locationLabel,
  schoolTypeLabel,
  withAddressLine,
} from "@/components/crm/organizations/school-type";
import messages from "@/messages/en.json";

const label = (type: (typeof SCHOOL_TYPES)[number]) => messages.schools.types[type];

describe("a school's type (FR-040)", () => {
  it("is one of the seven the platform stores, each worded in the catalog", () => {
    expect(SCHOOL_TYPES).toEqual([
      "high_school",
      "community_college",
      "university",
      "community_organization",
      "agency",
      "employer",
      "other",
    ]);
    expect(Object.keys(messages.schools.types)).toEqual([...SCHOOL_TYPES]);
  });

  it("reads `metadata.school_type` in words, a value recruit doesn’t know as stored, none as empty", () => {
    expect(schoolTypeLabel({ school_type: "high_school" }, label)).toBe("High school");
    expect(schoolTypeLabel({ school_type: "community_organization" }, label)).toBe(
      "Community organization",
    );
    expect(schoolTypeLabel({ school_type: " charter " }, label)).toBe("charter");
    expect(schoolTypeLabel({ school_type: 3 }, label)).toBe("");
    expect(schoolTypeLabel({}, label)).toBe("");
    expect(schoolTypeLabel(undefined, label)).toBe("");
    expect(schoolTypeLabel(null, label)).toBe("");
  });
});

describe("a school's address", () => {
  it("keeps five lines, in the order they show", () => {
    expect(ADDRESS_KEYS).toEqual(["street", "city", "state", "postal_code", "country"]);
  });

  it("shows City, State on a row, else the country, else nothing", () => {
    expect(locationLabel({ city: "Austin", state: "TX", country: "United States" })).toBe(
      "Austin, TX",
    );
    expect(locationLabel({ city: " Austin " })).toBe("Austin");
    expect(locationLabel({ state: "TX" })).toBe("TX");
    expect(locationLabel({ city: " ", country: "Canada" })).toBe("Canada");
    // Another client may store a line that is not text.
    expect(locationLabel(JSON.parse('{ "city": 5, "country": "Canada" }'))).toBe("Canada");
    expect(locationLabel({ street: "1 Main St" })).toBe("");
    expect(locationLabel(undefined)).toBe("");
    expect(locationLabel(null)).toBe("");
  });

  it("sets one line trimmed, removes a cleared one, and leaves the rest as stored", () => {
    const address = { street: "1 Main St", city: "Austin", zip: "78701" };
    expect(withAddressLine(address, "city", " Dallas ")).toEqual({
      street: "1 Main St",
      city: "Dallas",
      zip: "78701",
    });
    expect(withAddressLine(address, "street", "  ")).toEqual({ city: "Austin", zip: "78701" });
    expect(address).toEqual({ street: "1 Main St", city: "Austin", zip: "78701" });
    expect(withAddressLine(undefined, "country", "Peru")).toEqual({ country: "Peru" });
    expect(withAddressLine(null, "country", "")).toEqual({});
  });
});
