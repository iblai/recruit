import { afterEach, describe, expect, it, vi } from "vitest";
import { retryThrottled, throttleWaitMs, throttledWait } from "@/lib/iblai/throttle";

afterEach(() => vi.useRealTimers());

describe("throttleWaitMs", () => {
  it("takes Retry-After first", () => {
    expect(throttleWaitMs("3", "Expected available in 7 seconds.")).toBe(3000);
  });

  it("reads DRF's wording when there is no usable header", () => {
    expect(throttleWaitMs(null, "Request was throttled. Expected available in 2 seconds.")).toBe(
      2000,
    );
    expect(throttleWaitMs("soon", "Expected available in 1 second.")).toBe(1000);
  });

  it("waits a second when nothing names a wait, and never more than ten", () => {
    expect(throttleWaitMs(undefined, "")).toBe(1000);
    expect(throttleWaitMs("120", "")).toBe(10_000);
  });
});

describe("retryThrottled", () => {
  it("answers at once when nothing is throttled", async () => {
    const send = vi.fn<() => Promise<string>>().mockResolvedValue("ok");
    await expect(retryThrottled(send, () => undefined)).resolves.toBe("ok");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sends again after the named wait, then twice it, and gives up after two retries", async () => {
    vi.useFakeTimers();
    const send = vi.fn<() => Promise<number>>().mockResolvedValue(429);
    const done = retryThrottled(send, (r) => (r === 429 ? 1000 : undefined));
    await vi.advanceTimersByTimeAsync(999);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2000);
    await expect(done).resolves.toBe(429);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("stops retrying once the platform answers", async () => {
    vi.useFakeTimers();
    const send = vi
      .fn<() => Promise<number>>()
      .mockResolvedValueOnce(429)
      .mockResolvedValueOnce(200);
    const done = retryThrottled(send, (r) => (r === 429 ? 10 : undefined));
    await vi.advanceTimersByTimeAsync(10);
    await expect(done).resolves.toBe(200);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("throttledWait", () => {
  it("reads a 429's Retry-After and passes anything else", () => {
    expect(
      throttledWait(new Response(null, { status: 429, headers: { "Retry-After": "2" } })),
    ).toBe(2000);
    expect(throttledWait(new Response(null, { status: 429 }))).toBe(1000);
    expect(throttledWait(new Response(null, { status: 200 }))).toBeUndefined();
  });
});
