import { describe, expect, it } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import { subscriptionReducer } from "@iblai/iblai-js/web-utils";
import { openHouseUpgrade, setUpgradeReason, upgradeReasonReducer } from "@/store/upgrade-reason";

const store = () =>
  configureStore({
    reducer: { subscription: subscriptionReducer, upgradeReason: upgradeReasonReducer },
  });

describe("the upgrade reason (FR-C10)", () => {
  it("is none until recruit's house gate opens the upgrade", () => {
    expect(store().getState().upgradeReason).toBeNull();
  });

  it("opens the SDK's upgrade flag with the house reason", () => {
    const s = store();
    openHouseUpgrade(s.dispatch);
    expect(s.getState().upgradeReason).toBe("house");
    expect(s.getState().subscription.openPricingModal).toBe(true);
  });

  it("clears", () => {
    const s = store();
    openHouseUpgrade(s.dispatch);
    s.dispatch(setUpgradeReason(null));
    expect(s.getState().upgradeReason).toBeNull();
  });
});
