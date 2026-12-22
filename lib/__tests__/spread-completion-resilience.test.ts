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
      fetchImpl: (async (_url: unknown, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ""));
        return new Response("{}", { status: 200 });
      }) as unknown as typeof fetch,
    });
    expect(bodies.map((body) => JSON.parse(body))).toEqual([{ id: "completion-private-id" }]);
  });
});

describe("question-understanding route limits and disabled fallback", () => {
  it("rejects oversized request bodies", async () => {
    const { POST } = await import("@/app/api/readings/question-understanding/route");
    const response = await POST(
      new Request("https://lenormand.dk/api/readings/question-understanding", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": `understanding-body-limit-${Date.now()}`,
        },
        body: JSON.stringify({ question: "x".repeat(9_000) }),
      }),
    );
    expect(response.status).toBe(413);
  });

  it("returns an explicit degraded fallback while disabled without calling a provider", async () => {
    const previous = process.env.QUESTION_UNDERSTANDING_KILL_SWITCH;
    process.env.QUESTION_UNDERSTANDING_KILL_SWITCH = "true";
    try {
      const { POST } = await import("@/app/api/readings/question-understanding/route");
      const response = await POST(
        new Request("https://lenormand.dk/api/readings/question-understanding", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": `understanding-disabled-${Date.now()}`,
          },
          body: JSON.stringify({ question: "Will this move forward?" }),
        }),
      );
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.source).toBe("native-neutral");
      expect(body.fallback).toBe(true);
      expect(body.degraded).toBe(true);
      expect(body.failureKind).toBe("configuration");
      expect(body.reason).toBe("kill-switch");
      expect(body.error).toMatch(/temporarily unavailable|try again/i);
      expect(body.retryable).toBe(true);
      expect(JSON.stringify(body)).not.toContain("Will this move forward?");
    } finally {
      if (previous === undefined) delete process.env.QUESTION_UNDERSTANDING_KILL_SWITCH;
      else process.env.QUESTION_UNDERSTANDING_KILL_SWITCH = previous;
    }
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

  it("flashcards lower familiarity and flag a card as difficult when marked learning", () => {
    const source = readFileSync(resolve(root, "app/learn/flashcards/page.tsx"), "utf8");
    expect(source).toContain("scheduleFlashcardReview");
    expect(source).toContain('reviewCard("learning")');
    const scheduler = readFileSync(resolve(root, "lib/learn/flashcards.ts"), "utf8");
    expect(scheduler).toContain("difficult: true");
    expect(scheduler).toContain("nextReviewAt: now");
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
