import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KEPT_MS, keptRead } from "@/lib/iblai/kept";

// Each test ten minutes after the last, so no answer outlives its test.
let minute = Date.now();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime((minute += 10 * KEPT_MS));
});
afterEach(() => vi.useRealTimers());

describe("keptRead (constitution II, 3.1.0)", () => {
  it("shares an answer for a minute from when it was asked for, then reads again", async () => {
    const read = vi.fn<() => Promise<string>>(async () => "first");
    expect(await keptRead("a", read)).toBe("first");
    vi.setSystemTime(Date.now() + KEPT_MS - 1);
    expect(await keptRead("a", read)).toBe("first");
    expect(read).toHaveBeenCalledOnce();
    read.mockResolvedValueOnce("second");
    vi.setSystemTime(Date.now() + 1);
    expect(await keptRead("a", read)).toBe("second");
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("shares a read under way", async () => {
    let finish!: (answer: string) => void;
    const read = vi.fn<() => Promise<string>>(
      () => new Promise<string>((resolve) => (finish = resolve)),
    );
    const both = Promise.all([keptRead("b", read), keptRead("b", read)]);
    finish("once");
    expect(await both).toEqual(["once", "once"]);
    expect(read).toHaveBeenCalledOnce();
  });

  it("keeps no failure: the next caller reads again", async () => {
    const read = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("HTTP 429"))
      .mockResolvedValueOnce("ok");
    await expect(keptRead("c", read)).rejects.toThrow("HTTP 429");
    expect(await keptRead("c", read)).toBe("ok");
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("lets a late failure drop only its own read", async () => {
    let fail!: (error: Error) => void;
    const first = keptRead("d", () => new Promise<string>((_, reject) => (fail = reject)));
    vi.setSystemTime(Date.now() + KEPT_MS);
    expect(await keptRead("d", async () => "newer")).toBe("newer");
    fail(new Error("late"));
    await expect(first).rejects.toThrow("late");
    expect(await keptRead("d", async () => "never")).toBe("newer");
  });

  it("keeps 500 answers at most, dropping the oldest", async () => {
    for (let i = 0; i <= 500; i++) await keptRead(`e${i}`, async () => i);
    const read = vi.fn<() => Promise<number>>(async () => -1);
    expect(await keptRead("e500", read)).toBe(500);
    expect(await keptRead("e0", read)).toBe(-1);
    expect(read).toHaveBeenCalledOnce();
  });
});
