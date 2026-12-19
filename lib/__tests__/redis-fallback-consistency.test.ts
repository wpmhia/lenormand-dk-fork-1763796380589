import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const state = vi.hoisted(() => {
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
  process.env.DEFAULT_READING_COUNT = "12900";
  return {
    store: new Map<string, string>(),
    done: new Set<string>(),
    fail: false,
    seedWarnings: [] as string[],
  };
});

vi.mock("@upstash/redis", () => ({
  Redis: class {
    async get(key: string) {
      if (state.fail) throw new Error("redis unavailable");
      const value = state.store.get(key);
      if (value === undefined) return null;
      return Number.isInteger(Number(value)) ? Number(value) : value;
    }
    async set(key: string, value: string | number) {
      if (state.fail) throw new Error("redis unavailable");
      state.store.set(key, String(value));
      return "OK";
    }
    async incr(key: string) {
      if (state.fail) throw new Error("redis unavailable");
      const next = Number(state.store.get(key) || "0") + 1;
      state.store.set(key, String(next));
      return next;
    }
    async eval(_script: string, keys: string[], args: string[]) {
      if (state.fail) throw new Error("redis unavailable");
      const [totalKey, doneKey] = keys as [string, string];
      const [, , seedRaw] = args;
      let totalRaw = state.store.get(totalKey);
      if (totalRaw === undefined) {
        const seed = Number(seedRaw);
        totalRaw = String(Number.isFinite(seed) && seed > 0 ? seed : 0);
        state.store.set(totalKey, totalRaw);
        if (Number(totalRaw) > 0) state.seedWarnings.push(totalKey);
      }
      if (!state.done.has(doneKey)) {
        state.done.add(doneKey);
        state.store.set(doneKey, "1");
        const next = Number(totalRaw) + 1;
        state.store.set(totalKey, String(next));
        return next;
      }
      return Number(totalRaw);
    }
  },
}));

const { getReadingCount, markReadingCompleted, setReadingCount } = await import("@/lib/counter");
const counterSource = readFileSync(resolve(__dirname, "../../lib/counter.ts"), "utf8");

beforeEach(() => {
  state.store.clear();
  state.done.clear();
  state.fail = false;
  state.seedWarnings.length = 0;
});

describe("Redis counter fallback consistency", () => {
  it("counts the missing baseline when the completion marker already exists but the total key was reset", async () => {
    // The Lua script must seed `total` before using it in the already-counted return path.
    expect(counterSource).toContain("total = seed");
    expect(counterSource).toContain("return tonumber(total) or 0");
  });

  it("mirrors the authoritative Redis count into the in-memory fallback after setReadingCount", async () => {
    await setReadingCount(4321);
    expect(state.store.get("reading_count:total")).toBe("4321");

    state.fail = true;
    // Before the fix memoryCounter stayed at the historical baseline (12900).
    expect(await getReadingCount()).toBe(4321);
  });

  it("mirrors completed-spread increments into the in-memory fallback", async () => {
    await setReadingCount(200);
    const next = await markReadingCompleted("completion-regression-id");
    expect(next).toBe(201);

    state.fail = true;
    expect(await getReadingCount()).toBe(201);
  });

  it("keeps Redis reads authoritative when they succeed", async () => {
    await setReadingCount(300);
    state.store.set("reading_count:total", "512");
    expect(await getReadingCount()).toBe(512);
  });
});
