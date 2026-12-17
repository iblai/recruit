import { beforeEach, describe, expect, it, vi } from "vitest";

type Registry = typeof import("@/lib/iblai/work-in-progress");
let wip: Registry;

// Each test starts on a tab holding nothing.
beforeEach(async () => {
  vi.resetModules();
  wip = await import("@/lib/iblai/work-in-progress");
});

describe("work in progress (R12)", () => {
  it("is idle until a form holds edits or a request runs", () => {
    expect(wip.isBusy()).toBe(false);
    const release = wip.holdEdits();
    expect(wip.isBusy()).toBe(true);
    release();
    expect(wip.isBusy()).toBe(false);
    const end = wip.startRequest();
    expect(wip.isBusy()).toBe(true);
    end();
    expect(wip.isBusy()).toBe(false);
  });

  it("counts each holder; a release ends its own hold once, however often it is called", () => {
    const first = wip.holdEdits();
    const second = wip.startRequest();
    first();
    first();
    expect(wip.isBusy()).toBe(true);
    second();
    expect(wip.isBusy()).toBe(false);
  });

  it("counts a request while it runs, and a failed one still ends its count", async () => {
    let during = false;
    await expect(
      wip.whileRunning(async () => {
        during = wip.isBusy();
        throw new Error("refused");
      }),
    ).rejects.toThrow("refused");
    expect(during).toBe(true);
    expect(wip.isBusy()).toBe(false);
    await expect(wip.whileRunning(async () => 7)).resolves.toBe(7);
    expect(wip.isBusy()).toBe(false);
  });

  it("tells its listeners each time the last holder lets go, not before, until they stop listening", () => {
    const idle = vi.fn<() => void>();
    const stop = wip.onIdle(idle);
    const edits = wip.holdEdits();
    const request = wip.startRequest();
    edits();
    expect(idle).not.toHaveBeenCalled();
    request();
    expect(idle).toHaveBeenCalledTimes(1);
    // A second call of a spent release is no new idle moment.
    request();
    expect(idle).toHaveBeenCalledTimes(1);
    stop();
    wip.holdEdits()();
    expect(idle).toHaveBeenCalledTimes(1);
  });
});
