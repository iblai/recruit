import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiErrorMessage, isTaken, toastApiError } from "@/lib/crm/errors";
import messages from "@/messages/en.json";

vi.mock("sonner", () => ({ toast: { error: vi.fn<(message: string) => void>() } }));

afterEach(() => vi.clearAllMocks());

describe("apiErrorMessage", () => {
  it("words a 403 as a permission error (err-13), else the platform's message, else the fallback", () => {
    expect(apiErrorMessage({ status: 403, detail: "You do not have permission." })).toBe(
      "You don’t have permission to do that",
    );
    expect(apiErrorMessage({ status: 400, detail: "name: Required." }, "Could not save")).toBe(
      "name: Required.",
    );
    expect(apiErrorMessage({ status: 500, detail: "" }, "Could not save")).toBe("Could not save");
    expect(apiErrorMessage({ status: "FETCH_ERROR", detail: messages.crm.network })).toBe(
      "Network error — check your connection.",
    );
  });

  it("says the connection failed whatever else the error carries (err-12)", () => {
    expect(apiErrorMessage({ status: "FETCH_ERROR", error: "TypeError: Failed to fetch" })).toBe(
      "Network error — check your connection.",
    );
  });
});

describe("toastApiError", () => {
  it("toasts the failure where the user acted", () => {
    toastApiError({ status: 403, detail: "" });
    toastApiError({ status: 409, detail: "" }, "Could not create this prospect");
    expect(vi.mocked(toast.error).mock.calls).toEqual([
      [messages.crm.forbidden],
      ["Could not create this prospect"],
    ]);
  });

  it("says nothing for a sample write: the upgrade dialog is open (FR-220)", () => {
    toastApiError({ status: "SAMPLE", detail: "" }, "Could not create this prospect");
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("isTaken", () => {
  const refusal = (data: unknown, status: number | string = 400) => ({ status, detail: "", data });

  it("reads the platform's 400 for a value another record holds, as a string or a list (tag-07)", () => {
    expect(
      isTaken(refusal({ name: "A Tag with this name already exists in this Platform." })),
    ).toBe(true);
    expect(
      isTaken(
        refusal({ unique_id: ["A Person with unique_id 'x' already exists on this Platform."] }),
        "unique_id",
      ),
    ).toBe(true);
  });

  it("is no other refusal of the field, another field's, or another status", () => {
    expect(isTaken(refusal({ name: "Name must not be blank." }))).toBe(false);
    expect(isTaken(refusal({ color: "A Tag with this name already exists." }))).toBe(false);
    expect(isTaken(refusal({ name: "already exists" }, 403))).toBe(false);
    expect(isTaken(refusal(undefined))).toBe(false);
    expect(isTaken(undefined)).toBe(false);
  });
});
