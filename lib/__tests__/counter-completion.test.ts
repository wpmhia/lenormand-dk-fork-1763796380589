import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { reportCompletion } from "@/lib/spread-completion";
import { formatReadingCount } from "@/lib/counter";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const uuid = (n: number) => `0000${String(n).padStart(4, "0")}-aaaa-bbbb-cccc-000000000000`;

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    peek: (k: string) => map.get(k) ?? null,
  };
}

const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
const noSleep = () => Promise.resolve();

describe("completed spreads are reported once without leaking reading content", () => {
  it("sends only the random id; question, cards and spread contents never travel", async () => {
    const bodies: string[] = [];
    const s = memoryStorage();
    await reportCompletion(uuid(8), {
      fetchImpl: (async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ""));
        return ok();
      }) as unknown as typeof fetch,
      storage: s,
      sleep: noSleep,
    });
    expect(bodies.map((b) => JSON.parse(b))).toEqual([{ id: uuid(8) }]);
    expect(JSON.stringify(bodies)).not.toMatch(/question|cards|spread/i);
  });

  it("marks success only after the server confirms it, and stops after the attempt limit", async () => {
    const s = memoryStorage();
    const calls: number[] = [];
    await reportCompletion(uuid(9), {
      fetchImpl: async () => {
        calls.push(1);
        return calls.length === 1 ? new Response("boom", { status: 503 }) : ok();
      },
      storage: s,
      sleep: noSleep,
    });
    expect(calls.length).toBe(2);
    expect(s.peek(`spread_counted:${uuid(9)}`)).toBe("1");

    const failing = memoryStorage();
    let attempts = 0;
    await reportCompletion(uuid(10), {
      fetchImpl: async () => {
        attempts += 1;
        return new Response("down", { status: 503 });
      },
      storage: failing,
      sleep: noSleep,
      maxAttempts: 3,
    });
    expect(attempts).toBe(3);
    expect(failing.peek(`spread_counted:${uuid(10)}`)).toBeNull();
  });

  it("does not retry client errors; network failures are retried and left unmarked", async () => {
    const s = memoryStorage();
    let clientErrors = 0;
    await reportCompletion(uuid(11), {
      fetchImpl: async () => {
        clientErrors += 1;
        return new Response("bad", { status: 400 });
      },
      storage: s,
      sleep: noSleep,
    });
    expect(clientErrors).toBe(1);
    expect(s.peek(`spread_counted:${uuid(11)}`)).toBeNull();

    const offline = memoryStorage();
    let networkErrors = 0;
    await reportCompletion(uuid(12), {
      fetchImpl: async () => {
        networkErrors += 1;
        throw new Error("offline");
      },
      storage: offline,
      sleep: noSleep,
      maxAttempts: 2,
    });
    expect(networkErrors).toBe(2);
    expect(offline.peek(`spread_counted:${uuid(12)}`)).toBeNull();
  });

  it("deduplicates simultaneous and later reports for the same completion id", async () => {
    const s = memoryStorage();
    let attempts = 0;
    const fetchImpl = (async () => {
      attempts += 1;
      return ok();
    }) as unknown as typeof fetch;

    await Promise.all([
      reportCompletion(uuid(13), { fetchImpl, storage: s, sleep: noSleep }),
      reportCompletion(uuid(13), { fetchImpl, storage: s, sleep: noSleep }),
    ]);
    await reportCompletion(uuid(13), { fetchImpl, storage: s, sleep: noSleep });
    expect(attempts).toBe(1);
  });

  it("sends Umami reading_completed exactly once with only spreadId and cardCount", async () => {
    const track = vi.fn();
    vi.stubGlobal("window", { umami: { track } });
    try {
      const s = memoryStorage();
      let attempts = 0;
      const fetchImpl = (async () => {
        attempts += 1;
        return attempts === 1 ? new Response("down", { status: 503 }) : ok();
      }) as unknown as typeof fetch;
      const analytics = { spreadId: "sentence-3", cardCount: 3 };

      await reportCompletion(uuid(14), { fetchImpl, storage: s, sleep: noSleep, analytics });
      await reportCompletion(uuid(14), { fetchImpl, storage: s, sleep: noSleep, analytics });

      expect(attempts).toBe(2);
      expect(track).toHaveBeenCalledTimes(1);
      expect(track).toHaveBeenCalledWith("reading_completed", {
        spreadId: "sentence-3",
        cardCount: 3,
      });
      expect(JSON.stringify(track.mock.calls)).not.toMatch(/question|cards:|reading: /i);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not fire Umami or retry analytics when the browser already confirmed the id", async () => {
    const track = vi.fn();
    vi.stubGlobal("window", { umami: { track } });
    try {
      const s = memoryStorage();
      s.setItem(`spread_counted:${uuid(15)}`, "1");
      let attempts = 0;
      await reportCompletion(uuid(15), {
        fetchImpl: async () => {
          attempts += 1;
          return ok();
        },
        storage: s,
        sleep: noSleep,
        analytics: { spreadId: "single-card", cardCount: 1 },
      });
      expect(attempts).toBe(0);
      expect(track).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("completion source wiring covers native, physical and daily cards only once", () => {
  it("native and physical results report after the reading exists, with coarse analytics only", () => {
    const display = read("components/NativeReadingDisplay.tsx");
    expect(display).toContain("void reportCompletion(completionId, {");
    expect(display).toContain("analytics: { spreadId, cardCount: drawnCards.length }");
    expect(display).toMatch(/if \(!reading \|\| !completionId \|\| completionReported\) return;/);
    expect(display.match(/reportCompletion\(/g) ?? []).toHaveLength(1);

    const page = read("app/read/new/page.tsx");
    expect(page).toContain("const completionId = useMemo");
    expect(page).toContain("completionId={completionId}");
    expect(page).toContain("handlePhysicalSubmit");
    expect(page).toContain("handleVirtualDraw");

    const shared = read("app/read/shared/[encoded]/SharedReadingClient.tsx");
    expect(shared).toContain("countCompletion={false}");
    expect(shared).toContain("completionId={null}");
  });

  it("shared/reopened readings never trigger reading_completed", () => {
    const classic = read("components/ClassicAnalysisPanel.tsx");
    expect(classic).not.toContain('trackEvent("reading_completed"');
    expect(classic).toContain("if (!countCompletion || !completionId) return;");
    expect(classic).toContain("void reportCompletion(completionId, {");
  });

  it("daily cards report a newly drawn card once and never on cached reopens", () => {
    const daily = read("components/DailyCardModal.tsx");
    expect(daily).toContain('void reportCompletion(completionId, {');
    expect(daily).toContain('analytics: { spreadId: "daily-card", cardCount: 1 }');
    expect(daily).toContain("completionIdRef.current = createCompletionId();");
    expect(daily).toContain("completionReportedRef.current = true;");
    expect(daily).not.toContain("trackEvent(");
    const cachedBranch = daily.slice(
      daily.indexOf("const cached = getDailyCardCache()"),
      daily.indexOf('setViewState("draw")'),
    );
    expect(cachedBranch).not.toContain("createCompletionId");
  });

  it("keeps tests isolated from production Redis writes", () => {
    const config = read("playwright.config.ts");
    expect(config).toContain('UPSTASH_REDIS_REST_URL: ""');
    expect(config).toContain('UPSTASH_REDIS_REST_TOKEN: ""');
    expect(read("lib/counter.ts")).toContain('process.env.NODE_ENV !== "development"');
  });
});

describe("count formatting", () => {
  it("formats thousands and millions", () => {
    expect(formatReadingCount(142700)).toBe("142.7k");
    expect(formatReadingCount(2190234)).toBe("2.2M");
    expect(formatReadingCount(999)).toBe("999");
  });
});
