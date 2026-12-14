import { describe, expect, it } from "vitest";
import {
  CREDITS_EVENT,
  REPEAT_WINDOW_MS,
  billingOn,
  bodyOf,
  currentPlanKey,
  dispatchCreditsExhausted,
  isCreditsRefusal,
  repeatGate,
} from "@/lib/iblai/credits";

const TABLE = { pricing_table_id: "prctbl_x", publishable_key: "pk_x", client_reference_id: "c" };

/** The events `run` dispatches on a target of its own. */
function caught(run: (target: EventTarget) => void) {
  const target = new EventTarget();
  const details: unknown[] = [];
  target.addEventListener(CREDITS_EVENT, (e) => details.push((e as CustomEvent).detail));
  run(target);
  return details;
}

describe("bodyOf", () => {
  it("is the body the data layer spread into its handler's argument", () => {
    const body = { error: "Out of credits", pricing_table: TABLE };
    expect(bodyOf({ ...body })).toEqual(body);
  });

  it("is the body of the `{ status, body, message }` the data layer hands from its client", () => {
    expect(bodyOf({ status: 402, body: { error: "Out" }, message: "Payment Required" })).toEqual({
      error: "Out",
    });
    expect(bodyOf({ status: 402, body: '{"error":"Out"}', message: "x" })).toEqual({
      error: "Out",
    });
  });

  it("is empty when there is no body to read", () => {
    expect(bodyOf({ status: 402, body: undefined, message: "Payment Required" })).toEqual({});
    expect(bodyOf({ status: 402, body: "<html>402</html>", message: "x" })).toEqual({});
    expect(bodyOf({ status: 402, body: "[1]", message: "x" })).toEqual({});
    expect(bodyOf(undefined)).toEqual({});
    expect(bodyOf("402")).toEqual({});
    expect(bodyOf([1, 2])).toEqual({});
  });
});

describe("isCreditsRefusal", () => {
  it("is true for the platform's credits refusal, with or without a pricing table", () => {
    expect(isCreditsRefusal({ error: "Out of credits" })).toBe(true);
    expect(isCreditsRefusal({ error: "Out", pricing_table: TABLE })).toBe(true);
    expect(isCreditsRefusal({})).toBe(true);
  });

  it("is false for an item paywall's 402 (FR-C07)", () => {
    expect(isCreditsRefusal({ has_access: false })).toBe(false);
    expect(isCreditsRefusal({ item_type: "mentor", error: "Pay" })).toBe(false);
    expect(isCreditsRefusal({ pricing: { amount: 5 } })).toBe(false);
  });
});

describe("dispatchCreditsExhausted", () => {
  it("dispatches the refusal's sentence, message and pricing table as one event", () => {
    const details = caught((target) =>
      dispatchCreditsExhausted({ error: "Out", message: "m", pricing_table: TABLE }, target),
    );
    expect(details).toEqual([
      { type: "credits.exhausted", error: "Out", message: "m", pricing_table: TABLE },
    ]);
  });

  it("names the platform's `detail` when the body has no `error`, and drops fields of the wrong kind", () => {
    const details = caught((target) => {
      dispatchCreditsExhausted({ detail: "Payment required." }, target);
      dispatchCreditsExhausted({ error: 5, message: {}, pricing_table: "x" }, target);
    });
    expect(details).toEqual([
      { type: "credits.exhausted", error: "Payment required." },
      { type: "credits.exhausted" },
    ]);
  });

  it("reads a refusal with no body as one with nothing to say", () => {
    const details = caught((target) => {
      dispatchCreditsExhausted(undefined, target);
      dispatchCreditsExhausted("<html>402</html>", target);
    });
    expect(details).toEqual([{ type: "credits.exhausted" }, { type: "credits.exhausted" }]);
  });

  it("hands on no item paywall's 402 (FR-C07)", () => {
    const details = caught((target) => {
      dispatchCreditsExhausted({ has_access: false }, target);
      dispatchCreditsExhausted({ item_type: "mentor", error: "Pay" }, target);
    });
    expect(details).toEqual([]);
  });

  it("does nothing without a document (the journeys load it in Node)", () => {
    expect(() => dispatchCreditsExhausted({ error: "Out" })).not.toThrow();
  });
});

describe("repeatGate", () => {
  it("lets one refusal through and drops another within the window of the last let through", () => {
    const pass = repeatGate(REPEAT_WINDOW_MS);
    expect(REPEAT_WINDOW_MS).toBe(1000);
    expect(pass(10_000)).toBe(true);
    expect(pass(10_400)).toBe(false);
    expect(pass(10_999)).toBe(false);
    expect(pass(11_000)).toBe(true);
    expect(pass(11_500)).toBe(false);
    expect(pass(12_100)).toBe(true);
  });

  it("lets the first refusal of a page through at any time", () => {
    expect(repeatGate(1000)(0)).toBe(true);
  });
});

describe("currentPlanKey", () => {
  it("is the platform's plan", () => {
    expect(
      currentPlanKey({ plan_key: "premium", free_trial: false, platform_key: "acme" }, "main"),
    ).toBe("premium");
  });

  it("is none while the platform is on the main platform's free trial", () => {
    expect(
      currentPlanKey({ plan_key: "free", free_trial: true, platform_key: "main" }, "main"),
    ).toBe(null);
  });

  it("is the plan of a platform on a trial of its own, as the SDK's credit badge reads it", () => {
    expect(
      currentPlanKey({ plan_key: "free", free_trial: true, platform_key: "acme" }, "main"),
    ).toBe("free");
  });

  it("is none when the answer names no plan, or there is no answer", () => {
    expect(
      currentPlanKey({ plan_key: null, free_trial: false, platform_key: "acme" }, "main"),
    ).toBe(null);
    expect(currentPlanKey({ plan_key: "", free_trial: false, platform_key: "acme" }, "main")).toBe(
      null,
    );
    expect(currentPlanKey(undefined, "main")).toBe(null);
  });
});

describe("billingOn", () => {
  it("is on for a platform with a paywall, and for the community platform", () => {
    expect(billingOn({ key: "acme", show_paywall: true }, true)).toBe(true);
    expect(billingOn({ key: "main", show_paywall: false }, true)).toBe(true);
  });

  it("is off for a platform without a paywall, when Stripe is off, or with no platform", () => {
    expect(billingOn({ key: "acme", show_paywall: false }, true)).toBe(false);
    expect(billingOn({ key: "acme" }, true)).toBe(false);
    expect(billingOn({ key: "acme", show_paywall: true }, false)).toBe(false);
    expect(billingOn(null, true)).toBe(false);
    expect(billingOn(undefined, true)).toBe(false);
  });
});
