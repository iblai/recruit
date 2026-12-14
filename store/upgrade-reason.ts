/**
 * Why the SDK's shared upgrade flag is up (spec 002, FR-C10): recruit's own house gate opens
 * "Upgrade for free"; anything else, a refusal through the SDK, opens "Choose Your Plan".
 */
import { createSlice, type Dispatch, type PayloadAction } from "@reduxjs/toolkit";
import { setOpenPricingModal } from "@iblai/iblai-js/web-utils";

export type UpgradeReason = "house" | null;

const upgradeReasonSlice = createSlice({
  name: "upgradeReason",
  initialState: null as UpgradeReason,
  reducers: {
    setUpgradeReason: (_state, action: PayloadAction<UpgradeReason>) => action.payload,
  },
});

export const { setUpgradeReason } = upgradeReasonSlice.actions;
export const upgradeReasonReducer = upgradeReasonSlice.reducer;

/** Recruit's house gate (trial footer rows, sample writes, the setup card): "Upgrade for free". */
export function openHouseUpgrade(dispatch: Dispatch) {
  dispatch(setUpgradeReason("house"));
  dispatch(setOpenPricingModal(true));
}
