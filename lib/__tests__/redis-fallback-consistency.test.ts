import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const state = vi.hoisted(() => {
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.example.test";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
  process.env.ADMIN_API_TOKEN = "test-admin-token";
  delete process.env.READING_COUNT_BASELINE;
  return {
    store: new Map<string, string>(),
    done: new Set<string>(),
    fail: false,
  };
});

vi.mock("@upstash/redis", () => ({
  Redis: class {
    async get(key: string) {
      if (state.fail) throw new Error("redis unavailable");
      const value = state.store.get(key);
      return value === undefined ? null : value;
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
    async eval(script: string, keys: string[], args: string[]) {
      if (state.fail) throw new Error("redis unavailable");

      if (script.includes("COUNTER_MISSING")) {
        const [totalKey, doneKey] = keys;
        const [, baselineRaw] = args.map(Number);
        const baseline = baselineRaw || 0;
        let currentRaw = state.store.get(totalKey);
        let current: number;

        if (currentRaw === undefined) {
          if (baseline <= 0) throw new Error("COUNTER_MISSING");
          current = baseline;
          state.store.set(totalKey, String(current));
        } else {
          current = Number(currentRaw);
          if (!Number.isInteger(current) || current < 0) throw new Error("COUNTER_INVALID");
          if (baseline > current) {
            current = baseline;
            state.store.set(totalKey, String(current));
          }
        }

        if (!state.done.has(doneKey)) {
          state.done.add(doneKey);
          state.store.set(doneKey, "1");
          current += 1;
          state.store.set(totalKey, String(current));
        }
        return current;
      }

      if (script.includes("requested < current")) {
        const [totalKey] = keys;
        const requested = Number(args[0]);
        const currentRaw = state.store.get(totalKey);
        const existing = currentRaw === undefined ? 0 : Number(currentRaw);

        if (!Number.isInteger(requested) || requested <= 0) {
          return [-1, existing, existing];
        }
        if (currentRaw === undefined) {
          state.store.set(totalKey, String(requested));
          return [1, requested, 0];
        }
        if (!Number.isInteger(existing) || existing < 0) return [-1, 0, 0];
        if (requested < existing) return [-2, existing, existing];
        if (requested > existing) {
          state.store.set(totalKey, String(requested));
          return [1, requested, existing];
        }
        return [0, existing, existing];
      }

      throw new Error("unexpected Lua script");
    }
  },
}));

vi.mock("@/lib/rate-limit", () => {
  class BodyTooLargeError extends Error {}
  return {
    rateLimit: async () => ({ success: true, limit: 60, remaining: 59, reset: Date.now() + 60_000 }),
    getClientIP: () => "test-ip",
    BodyTooLargeError,
    readBodyWithLimit: async (request: Request, maxBytes = 25_000) => {
      const text = await request.text();
      if (text.length > maxBytes) throw new BodyTooLargeError("Request body too large");
      return text;
    },
  };
});

const {
  getReadingCount,
  markReadingCompleted,
  setReadingCount,
  CounterUnavailableError,
  CounterDecreaseError,
} = await import("@/lib/counter");
const { GET: getCountRoute } = await import("@/app/api/readings/count/route");
const { POST: completeRoute } = await import("@/app/api/readings/completed/route");
const { POST: setCountRoute } = await import("@/app/api/readings/count/set/route");
const counterSource = readFileSync(resolve(__dirname, "../../lib/counter.ts"), "utf8");

const KEY = "reading_count:total";
const VERIFIED_PRODUCTION_TOTAL = 233995;
const uuid = (n: number) => `0000${String(n).padStart(4, "0")}-aaaa-bbbb-cccc-000000000000`;

beforeEach(() => {
  state.store.clear();
  state.done.clear();
  state.fail = false;
  delete process.env.READING_COUNT_BASELINE;
});

describe("authoritative Redis lifetime counter", () => {
  it("has no hardcoded fallback or process-local counter", () => {
    expect(counterSource).not.toContain("12900");
    expect(counterSource).not.toContain("DEFAULT_READING_COUNT");
    expect(counterSource).not.toContain("memoryCounter");
    expect(counterSource).toContain("READING_COUNT_BASELINE");
    expect(counterSource).toContain('process.env.NODE_ENV !== "development"');
  });

  it("reads the real persistent value and returns unavailable for missing, invalid or failed reads", async () => {
    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));
    expect(await getReadingCount()).toBe(VERIFIED_PRODUCTION_TOTAL);

    state.store.delete(KEY);
    expect(await getReadingCount()).toBeNull();

    state.store.set(KEY, "not-a-number");
    expect(await getReadingCount()).toBeNull();

    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));
    state.fail = true;
    expect(await getReadingCount()).toBeNull();
  });

  it("preserves the verified historical 233,995 total and only increments it once per id", async () => {
    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));

    await expect(markReadingCompleted(uuid(1))).resolves.toBe(VERIFIED_PRODUCTION_TOTAL + 1);
    await expect(markReadingCompleted(uuid(2))).resolves.toBe(VERIFIED_PRODUCTION_TOTAL + 2);

    const repeated = await markReadingCompleted(uuid(2));
    expect(repeated).toBe(VERIFIED_PRODUCTION_TOTAL + 2);
    expect(state.store.get(KEY)).toBe(String(VERIFIED_PRODUCTION_TOTAL + 2));
  });

  it("never bootstraps a missing key from a hardcoded default", async () => {
    await expect(markReadingCompleted(uuid(3))).rejects.toBeInstanceOf(CounterUnavailableError);
    expect(state.store.has(KEY)).toBe(false);
    expect(await getReadingCount()).toBeNull();
  });

  it("uses only an explicitly configured verified baseline to recover a missing key", async () => {
    process.env.READING_COUNT_BASELINE = String(VERIFIED_PRODUCTION_TOTAL);

    await expect(markReadingCompleted(uuid(4))).resolves.toBe(VERIFIED_PRODUCTION_TOTAL + 1);
    await expect(markReadingCompleted(uuid(4))).resolves.toBe(VERIFIED_PRODUCTION_TOTAL + 1);
    expect(state.store.get(KEY)).toBe(String(VERIFIED_PRODUCTION_TOTAL + 1));
  });

  it("a lower baseline can never lower an existing historical total", async () => {
    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));
    process.env.READING_COUNT_BASELINE = "12900";

    await expect(markReadingCompleted(uuid(5))).resolves.toBe(VERIFIED_PRODUCTION_TOTAL + 1);
    expect(state.store.get(KEY)).toBe(String(VERIFIED_PRODUCTION_TOTAL + 1));
  });

  it("counts concurrent distinct completions atomically and concurrent duplicates only once", async () => {
    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));

    const distinct = await Promise.all(
      Array.from({ length: 8 }, (_, index) => markReadingCompleted(uuid(100 + index))),
    );
    expect(new Set(distinct).size).toBe(8);
    expect(state.store.get(KEY)).toBe(String(VERIFIED_PRODUCTION_TOTAL + 8));

    const duplicates = await Promise.all([
      markReadingCompleted(uuid(200)),
      markReadingCompleted(uuid(200)),
      markReadingCompleted(uuid(200)),
    ]);
    expect(new Set(duplicates)).toEqual(new Set([VERIFIED_PRODUCTION_TOTAL + 9]));
    expect(state.store.get(KEY)).toBe(String(VERIFIED_PRODUCTION_TOTAL + 9));
  });

  it("fails closed on Redis outages instead of mutating or showing a local value", async () => {
    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));
    state.fail = true;

    expect(await getReadingCount()).toBeNull();
    await expect(markReadingCompleted(uuid(6))).rejects.toBeInstanceOf(CounterUnavailableError);
    await expect(setReadingCount(234000)).rejects.toBeInstanceOf(CounterUnavailableError);
  });

  it("preserves the total across a redeploy/module reload without resetting it", async () => {
    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));
    vi.resetModules();
    const freshCounter = await import("@/lib/counter");

    await expect(freshCounter.getReadingCount()).resolves.toBe(VERIFIED_PRODUCTION_TOTAL);
    await expect(freshCounter.markReadingCompleted(uuid(7))).resolves.toBe(
      VERIFIED_PRODUCTION_TOTAL + 1,
    );
    expect(state.store.get(KEY)).toBe(String(VERIFIED_PRODUCTION_TOTAL + 1));
  });
});

describe("monotonic administrative recovery", () => {
  it("rejects decreases and resets while allowing a verified increase", async () => {
    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));

    await expect(setReadingCount(12900)).rejects.toBeInstanceOf(CounterDecreaseError);
    await expect(setReadingCount(0)).rejects.toBeInstanceOf(CounterUnavailableError);
    expect(state.store.get(KEY)).toBe(String(VERIFIED_PRODUCTION_TOTAL));

    const equal = await setReadingCount(VERIFIED_PRODUCTION_TOTAL);
    expect(equal).toEqual({ changed: false, previous: VERIFIED_PRODUCTION_TOTAL, count: VERIFIED_PRODUCTION_TOTAL });

    const raised = await setReadingCount(234000);
    expect(raised).toEqual({ changed: true, previous: VERIFIED_PRODUCTION_TOTAL, count: 234000 });
    expect(state.store.get(KEY)).toBe("234000");
  });

  it("admin route refuses unauthenticated and decreasing writes", async () => {
    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));
    const request = (body: unknown, auth = true) =>
      new Request("https://lenormand.dk/api/readings/count/set", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(auth ? { Authorization: "Bearer test-admin-token" } : {}),
        },
        body: JSON.stringify(body),
      });

    expect((await setCountRoute(request({ count: 12900 }, false))).status).toBe(401);
    expect((await setCountRoute(request({ count: 12900 }))).status).toBe(409);
    expect((await setCountRoute(request({ count: 0 }))).status).toBe(400);
    expect(state.store.get(KEY)).toBe(String(VERIFIED_PRODUCTION_TOTAL));

    const raised = await setCountRoute(request({ count: 234000 }));
    expect(raised.status).toBe(200);
    expect(await raised.json()).toMatchObject({ success: true, changed: true, count: 234000 });
    expect(state.store.get(KEY)).toBe("234000");
  });
});

describe("counter API routes under production failure modes", () => {
  it("returns the verified value or 503/unavailable, never 0 or 12.9k", async () => {
    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));
    const ok = await getCountRoute();
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({
      available: true,
      count: VERIFIED_PRODUCTION_TOTAL,
      formatted: "234.0k",
    });

    state.store.delete(KEY);
    const missing = await getCountRoute();
    expect(missing.status).toBe(503);
    expect(await missing.json()).toEqual({ available: false, count: null, formatted: null });

    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));
    state.fail = true;
    const outage = await getCountRoute();
    expect(outage.status).toBe(503);
    expect(await outage.json()).toEqual({ available: false, count: null, formatted: null });
  });

  it("records completion POSTs once, including concurrent duplicates, and returns 503 on outage", async () => {
    state.store.set(KEY, String(VERIFIED_PRODUCTION_TOTAL));
    const post = (id: string) =>
      completeRoute(
        new Request("https://lenormand.dk/api/readings/completed", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        }),
      );

    const first = await post(uuid(300));
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ ok: true, count: VERIFIED_PRODUCTION_TOTAL + 1 });

    await Promise.all([post(uuid(301)), post(uuid(302)), post(uuid(302))]);
    expect(state.store.get(KEY)).toBe(String(VERIFIED_PRODUCTION_TOTAL + 3));

    state.fail = true;
    const failed = await post(uuid(303));
    expect(failed.status).toBe(503);
  });

  it("never records a completion when the persistent key is missing", async () => {
    const response = await completeRoute(
      new Request("https://lenormand.dk/api/readings/completed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: uuid(400) }),
      }),
    );
    expect(response.status).toBe(503);
    expect(state.store.has(KEY)).toBe(false);
  });
});
