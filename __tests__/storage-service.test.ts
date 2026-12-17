import { afterEach, describe, expect, it, vi } from "vitest";
import { storageService } from "@/lib/iblai/storage-service";
import { cn } from "@/lib/utils";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("storageService", () => {
  it("keeps the SDK's session in localStorage", async () => {
    const store: Record<string, string> = {};
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => void (store[k] = v),
      removeItem: (k: string) => void delete store[k],
    });
    await storageService.setItem("dm_token", "abc");
    expect(await storageService.getItem("dm_token")).toBe("abc");
    await storageService.removeItem("dm_token");
    expect(await storageService.getItem("dm_token")).toBeNull();
  });
});

describe("cn", () => {
  it("merges class names, the later Tailwind class winning", () => {
    const hidden = false;
    expect(cn("p-2", hidden && "hidden", "p-4")).toBe("p-4");
  });
});
