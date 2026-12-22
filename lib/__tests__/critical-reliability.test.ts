import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

const store = new Map<string, string>();
vi.stubGlobal("window", {});
vi.stubGlobal("localStorage", {
  getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
  setItem: (key: string, value: string) => void store.set(key, String(value)),
  removeItem: (key: string) => void store.delete(key),
});

import { getReadings } from "@/lib/reading-storage";
import { reportCompletion } from "@/lib/spread-completion";
import { readQuestionUnderstandingConfig } from "@/lib/question-understanding-service";

beforeEach(() => store.clear());

describe("critical client reliability fixes", () => {
  it("salvages usable saved readings and drops entries that would crash the history page", async () => {
    store.set(
      "lenormand_readings",
      JSON.stringify([
        null,
        { id: "missing-timestamp", cards: [] },
        { id: "bad-timestamp", timestamp: "not-a-date", cards: [] },
        {
          id: "legacy-record",
          timestamp: 100,
          question: 42,
          spreadType: null,
          cards: [
            null,
            { id: 99, name: "Invalid id", position: "Card 1" },
            { id: 24, name: "Heart", position: "Card 2" },
          ],
        },
      ]),
    );
    const readings = await getReadings();
    expect(readings).toHaveLength(1);
    expect(readings[0]).toMatchObject({
      id: "legacy-record",
      timestamp: 100,
      question: "",
      spreadType: "",
      cards: [{ id: 24, name: "Heart", position: "Card 2" }],
    });
  });

  it("still reports a completion when sessionStorage is blocked", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    await expect(
      reportCompletion("blocked-storage-id", {
        storage: {
          getItem: () => {
            throw new Error("storage blocked");
          },
          setItem: () => {
            throw new Error("storage blocked");
          },
        },
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).resolves.toBeUndefined();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("bounds the completed-count request body and rejects oversized input", async () => {
    const { POST } = await import("@/app/api/readings/completed/route");
    const response = await POST(
      new Request("https://lenormand.dk/api/readings/completed", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.99" },
        body: JSON.stringify({ id: "x".repeat(2000) }),
      }),
    );
    expect(response.status).toBe(413);
  });

  it("does not let an empty DEEPSEEK_API_KEY shadow a valid legacy DEEPSEEK_API key", () => {
    const config = readQuestionUnderstandingConfig({
      DEEPSEEK_API_KEY: "",
      DEEPSEEK_API: "legacy-key",
    });
    expect(config.hasApiKey).toBe(true);
    expect(config.enabled).toBe(true);
    expect(config.apiKey).toBe("legacy-key");
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "   ", DEEPSEEK_API: "legacy-key" }).apiKey).toBe("legacy-key");
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "primary-key", DEEPSEEK_API: "legacy-key" }).apiKey).toBe("primary-key");
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "", DEEPSEEK_API: "" }).enabled).toBe(false);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "key", QUESTION_UNDERSTANDING_KILL_SWITCH: "false" }).enabled).toBe(true);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "key", DEEPSEEK_QUESTION_KILL_SWITCH: "true" }).enabled).toBe(false);
  });

  it("treats empty numeric env overrides as defaults instead of clamping to the minimum", () => {
    const config = readQuestionUnderstandingConfig({
      DEEPSEEK_API_KEY: "test-key",
      QUESTION_UNDERSTANDING_MAX_OUTPUT_TOKENS: "",
      QUESTION_UNDERSTANDING_TIMEOUT_MS: "   ",
    });
    expect(config.maxOutputTokens).toBe(700);
    expect(config.timeoutMs).toBe(12_000);
  });

  it("keeps user-facing JS strings free of literal HTML entities", () => {
    expect(read("app/error.tsx")).toContain("Let's try again or start fresh.");
    expect(read("app/error.tsx")).not.toContain("Let&apos;s");
    expect(read("app/not-found.tsx")).toContain("Let's get you back on track.");
    expect(read("app/not-found.tsx")).not.toContain("Let&apos;s");
    expect(read("app/learn/case-studies/page.tsx")).not.toMatch(/question: "[^"]*&apos;/);
  });

  it("does not let global flashcard shortcuts hijack focused controls", () => {
    const source = read("app/learn/flashcards/page.tsx");
    expect(source).toContain('target?.closest(');
    expect(source).toContain('[role="button"]');
  });

  it("keeps the reading counter in sync after its initial count-up animation", () => {
    const source = read("components/ReadingCounter.tsx");
    expect(source).toContain("if (hasAnimated.current) {\n      setDisplayCount(count);");
    expect(source).toContain("data?.available !== false && validCount(data?.count)");
  });

  it("caps learning progress at 100% and ignores supplemental module flags", () => {
    const source = read("components/LearningProgressTracker.tsx");
    expect(source).toContain("MODULES.filter((moduleId) => progress[moduleId]?.completed).length");
    expect(source).toContain("Math.min(100,");
  });

  it("formats unavailable counter values as zero rather than NaN", async () => {
    const { formatReadingCount } = await import("@/lib/counter");
    expect(formatReadingCount(Number.NaN)).toBe("0");
    expect(formatReadingCount(-1)).toBe("0");
    expect(formatReadingCount(12900)).toBe("12.9k");
  });

  it("removes clipboard fallback elements in a finally block", () => {
    const source = read("lib/clipboard.ts");
    expect(source).toContain("finally {");
    expect(source).toContain("textarea?.remove();");
  });
});
