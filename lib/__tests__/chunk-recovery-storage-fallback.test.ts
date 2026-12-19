import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("chunk recovery cooldown without storage", () => {
  it("reloads once and then holds the cooldown even when sessionStorage throws", async () => {
    vi.resetModules();
    const { reloadForChunkError } = await import("@/lib/chunk-recovery");
    let replaced = 0;
    vi.stubGlobal("window", {
      location: {
        href: "https://lenormand.dk/read/new",
        replace: () => {
          replaced += 1;
        },
        reload: () => {
          replaced += 1;
        },
      },
      sessionStorage: {
        getItem: () => {
          throw new Error("storage blocked");
        },
        setItem: () => {
          throw new Error("storage blocked");
        },
      },
      history: { replaceState: () => {} },
    });

    expect(reloadForChunkError()).toBe(true);
    expect(reloadForChunkError()).toBe(false);
    expect(replaced).toBe(1);
    expect(reloadForChunkError({ force: true })).toBe(true);
    expect(replaced).toBe(2);
  });
});
