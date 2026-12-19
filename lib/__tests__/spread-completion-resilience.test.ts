import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { reportCompletion } from "@/lib/spread-completion";

const root = resolve(__dirname, "../..");

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    peek: (key: string) => map.get(key) ?? null,
  };
}

describe("spread completion reporting resilience", () => {
  it("retries transient throttling responses (429) before recording success", async () => {
    const storage = memoryStorage();
    const statuses = [429, 200];
    let attempts = 0;

    await reportCompletion("completion-retry-429", {
      storage,
      sleep: async () => {},
      fetchImpl: async () => {
        const status = statuses[attempts] ?? 200;
        attempts += 1;
        return new Response("{}", { status });
      },
    });

    expect(attempts).toBe(2);
    expect(storage.peek("spread_counted:completion-retry-429")).toBe("1");
  });

  it("retries request timeouts (408) and still does not retry client validation errors", async () => {
    const timeoutStorage = memoryStorage();
    let timeoutAttempts = 0;
    await reportCompletion("completion-retry-408", {
      storage: timeoutStorage,
      sleep: async () => {},
      fetchImpl: async () => {
        timeoutAttempts += 1;
        return new Response("{}", { status: timeoutAttempts === 1 ? 408 : 200 });
      },
    });
    expect(timeoutAttempts).toBe(2);
    expect(timeoutStorage.peek("spread_counted:completion-retry-408")).toBe("1");

    const badStorage = memoryStorage();
    let badAttempts = 0;
    await reportCompletion("completion-bad-request", {
      storage: badStorage,
      sleep: async () => {},
      fetchImpl: async () => {
        badAttempts += 1;
        return new Response("{}", { status: 400 });
      },
    });
    expect(badAttempts).toBe(1);
    expect(badStorage.peek("spread_counted:completion-bad-request")).toBeNull();
  });

  it("the client still sends only the opaque completion id", async () => {
    const bodies: string[] = [];
    const storage = memoryStorage();
    await reportCompletion("completion-private-id", {
      storage,
      sleep: async () => {},
      fetchImpl: async (_url: unknown, init?: { body?: string }) => {
        bodies.push(init?.body ?? "");
        return new Response("{}", { status: 200 });
      },
    });
    expect(bodies.map((body) => JSON.parse(body))).toEqual([{ id: "completion-private-id" }]);
  });
});

describe("editorial route limits apply even when the editorial layer is disabled", () => {
  it("rejects oversized request bodies on the disabled path", async () => {
    const envBackup = {
      EDITORIAL_AI_ENABLED: process.env.EDITORIAL_AI_ENABLED,
      LENORMAND_NATIVE_ONLY: process.env.LENORMAND_NATIVE_ONLY,
      EDITORIAL_AI_KILL_SWITCH: process.env.EDITORIAL_AI_KILL_SWITCH,
      DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY,
    };
    const restore = () => {
      for (const [key, value] of Object.entries(envBackup)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    };
    process.env.EDITORIAL_AI_ENABLED = "false";
    process.env.LENORMAND_NATIVE_ONLY = "true";
    process.env.EDITORIAL_AI_KILL_SWITCH = "false";
    delete process.env.DEEPSEEK_API_KEY;

    try {
      const { POST } = await import("@/app/api/readings/editorial/route");
      const oversized = JSON.stringify({
        question: "x".repeat(100_000),
        native: { answer: "Native answer.", reading: "Native reading." },
      });
      const response = await POST(
        new Request("https://lenormand.dk/api/readings/editorial", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": `editorial-body-limit-${Date.now()}`,
          },
          body: oversized,
        }),
      );
      expect(response.status).toBe(413);
      expect((await response.json()).error).toMatch(/too large/i);
    } finally {
      restore();
    }
  });

  it("returns the native fallback for a valid request while disabled", async () => {
    const { POST } = await import("@/app/api/readings/editorial/route");
    const response = await POST(
      new Request("https://lenormand.dk/api/readings/editorial", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": `editorial-disabled-${Date.now()}`,
        },
        body: JSON.stringify({
          question: "Will this move forward?",
          spreadId: "sentence-3",
          cardIds: [1, 2, 3],
          native: { answer: "Native answer.", reading: "Native reading." },
        }),
      }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.enhanced).toBe(false);
    expect(body.source).toBe("native");
    expect(body.reading).toEqual({
      answer: "Native answer.",
      reading: "Native reading.",
    });
  });
});

describe("regression guards for supporting reliability fixes", () => {
  it("physical card input assigns contiguous positions from accepted cards", () => {
    const source = readFileSync(
      resolve(root, "components/reading/PhysicalCardInput.tsx"),
      "utf8",
    );
    expect(source).toContain("position: cards.length");
    expect(source).not.toContain("position: i");
  });

  it("flashcards remove a card from known when it is marked learning", () => {
    const source = readFileSync(resolve(root, "app/learn/flashcards/page.tsx"), "utf8");
    const start = source.indexOf("const markLearning");
    const end = source.indexOf("// Previous card", start);
    expect(source.slice(start, end)).toContain("setKnownCards((prev) => prev.filter(");
  });

  it("only cleans up timers/intervals on unmount and malformed progress is rejected", () => {
    const counter = readFileSync(resolve(root, "components/ReadingCounter.tsx"), "utf8");
    expect(counter).toMatch(/observer\.disconnect\(\);[\s\S]*clearInterval\(timer\)/);

    const actions = readFileSync(resolve(root, "components/reading/ReadingActions.tsx"), "utf8");
    expect(actions).toMatch(/useEffect\(\(\) => \(\) => \{[\s\S]*clearTimeout\(timer\.current\)/);

    const install = readFileSync(resolve(root, "hooks/useInstallPrompt.tsx"), "utf8");
    const cooldown = install.slice(install.indexOf("function isOnCooldown"), install.indexOf("export function InstallPromptProvider"));
    expect(cooldown).toContain("try {");
    expect(cooldown).toContain("catch {");

    const progress = readFileSync(resolve(root, "components/LearningProgressTracker.tsx"), "utf8");
    expect(progress).toContain("typeof (value as { completed?: unknown }).completed === \"boolean\"");
  });

  it("admin counter authentication uses constant-time comparison with equal byte length", () => {
    const source = readFileSync(
      resolve(root, "app/api/readings/count/set/route.ts"),
      "utf8",
    );
    expect(source).toContain("timingSafeEqual");
    expect(source).toContain("providedBuffer.length === expectedBuffer.length");
  });
});
