import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  createNeutralQuestionUnderstanding,
  parseQuestionUnderstandingContent,
  parseQuestionUnderstandingResponse,
  QUESTION_UNDERSTANDING_PROMPT_VERSION,
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  validateQuestionUnderstandingRecord,
} from "@/lib/interpretation/question-understanding";
import {
  estimateCostUsd,
  getQuestionUnderstandingMetrics,
  isDeepSeekPeakTime,
  normalizeQuestionWithDeepSeek,
  readQuestionUnderstandingConfig,
  resetQuestionUnderstandingCache,
  resetQuestionUnderstandingMetrics,
} from "@/lib/question-understanding-service";
import { QuestionUnderstandingUnavailableError, requestQuestionUnderstanding, resetQuestionUnderstandingClientCache } from "@/lib/question-understanding-client";
import { validProviderContract } from "./helpers/provider-contract";

const root = resolve(__dirname, "../..");

const providerResponse = (
  content: unknown,
  usage: Record<string, number> = { prompt_tokens: 380, completion_tokens: 40 },
) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) }, finish_reason: "stop" }],
      usage,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

beforeEach(() => {
  resetQuestionUnderstandingCache();
  resetQuestionUnderstandingMetrics();
  resetQuestionUnderstandingClientCache();
});

describe("minimal minimal question-understanding contract", () => {
  it("enables automatically with an API key and disables only via the kill switch", () => {
    expect(readQuestionUnderstandingConfig({}).enabled).toBe(false);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "key" }).enabled).toBe(true);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "key", QUESTION_UNDERSTANDING_KILL_SWITCH: "true" }).enabled).toBe(false);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "key", DEEPSEEK_QUESTION_KILL_SWITCH: "true" }).enabled).toBe(false);
    const config = readQuestionUnderstandingConfig({
      DEEPSEEK_API_KEY: "key",
      EDITORIAL_AI_ENABLED: "false",
      LENORMAND_NATIVE_ONLY: "true",
    });
    expect(config.enabled).toBe(true);
    expect(config.model).toBe("deepseek-flash");
    expect(config.maxOutputTokens).toBe(300);
    expect(config.thinking).toBe("disabled");
  });

  it("uses only normalizedQuestion as mandatory and defaults optional fields locally", () => {
    const neutral = createNeutralQuestionUnderstanding("Question?", "test");
    expect(Object.keys(neutral)).toEqual(expect.arrayContaining(["normalizedQuestion", "subject", "intent"]));
    const minimal = parseQuestionUnderstandingContent(JSON.stringify({
      normalizedQuestion: "Will my relationship improve?",
      subject: "love",
      intent: "yes-no",
    }));
    expect(minimal.ok).toBe(true);
    if (minimal.ok) {
      expect(minimal.value).toEqual({
        normalizedQuestion: "Will my relationship improve?",
        subject: "love",
        intent: "yes-no",
      });
    }
    const omitted = parseQuestionUnderstandingContent(JSON.stringify({
      normalizedQuestion: "Give me a reading.",
    }));
    expect(omitted.ok).toBe(true);
    if (omitted.ok) {
      expect(omitted.value).toEqual({
        normalizedQuestion: "Give me a reading.",
        subject: null,
        intent: null,
      });
    }
    expect(validateQuestionUnderstandingRecord({})).toEqual(["missing-normalizedQuestion"]);
  });

  it("accepts optional semantic roles, negation, modality, conditions, timing and alternatives only when relevant", () => {
    const parsed = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      normalizedQuestion: "Should I wait before deciding?",
      subject: "decisions",
      intent: "decision",
      semanticTarget: "action",
      semanticRoles: {
        actor: "the querent",
        recipient: "Nova",
        action: "wait",
        temporalContext: "before deciding",
        outcome: "a considered choice",
      },
      negation: false,
      conditional: true,
      modality: "conditional",
      temporalOrientation: "future",
      timeframe: "next week",
      alternatives: ["wait", "decide now"],
      propositionDesirability: "desirable",
      assumption: "success-assumed",
      stakes: "legal",
    })));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.conditional).toBe(true);
      expect(parsed.value.semanticRoles).toMatchObject({ actor: "the querent", recipient: "Nova", action: "wait" });
      expect(parsed.value.modality).toBe("conditional");
      expect(parsed.value.timeframe).toBe("next week");
      expect(parsed.value.alternatives).toEqual(["wait", "decide now"]);
      expect(parsed.value).not.toHaveProperty("negation");
      expect(parsed.value).not.toHaveProperty("subjects");
      expect(parsed.value).not.toHaveProperty("intents");
      expect(parsed.value).not.toHaveProperty("requestedAnswerType");
      expect(parsed.value).not.toHaveProperty("propositionConcepts");
    }
  });

  it("rejects invalid optional enums and malformed required values", () => {
    const invalid = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      negation: "yes",
      conditional: "maybe",
      stakes: "emotional",
      alternatives: "wait or act",
      modality: "maybe",
      semanticRoles: { actor: 42 },
    })));
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.issues).toEqual(expect.arrayContaining([
        "invalid-negation", "invalid-conditional", "invalid-stakes", "invalid-alternatives",
        "invalid-modality", "invalid-semanticRoles-actor",
      ]));
    }
    const unknown = parseQuestionUnderstandingContent(JSON.stringify({
      normalizedQuestion: "Will this work?",
      subject: "astrology",
      intent: "yes-no",
    }));
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.issues).toContain("invalid-subject");
  });

  it("ignores removed noisy fields instead of exposing them downstream", () => {
    const parsed = parseQuestionUnderstandingContent(JSON.stringify({
      ...validProviderContract({ normalizedQuestion: "Will my relationship improve?" }),
      language: "nl",
      isEnglish: false,
      propositionText: "the relationship will improve",
      propositionKind: "state",
      propositionConcepts: ["relationship"],
      entities: [{ text: "Nova", type: "person" }],
      requestedAnswerType: "yes-no",
      semanticConfidence: 0.8,
      uncertain: false,
    }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      for (const removed of ["language", "isEnglish", "propositionText", "propositionKind", "propositionConcepts", "entities", "requestedAnswerType", "semanticConfidence", "uncertain"]) {
        expect(parsed.value).not.toHaveProperty(removed);
      }
    }
  });

  it("uses the same minimal validation path for browser responses", () => {
    const raw = {
      ...validProviderContract({
        normalizedQuestion: "Should I wait?",
        subject: "decisions",
        intent: "decision",
        conditional: true,
        modality: "conditional",
        alternatives: ["wait", "act now"],
      }),
      source: "ai",
      cached: false,
      fallback: false,
    };
    const parsed = parseQuestionUnderstandingResponse("Question?", raw);
    expect(parsed?.conditional).toBe(true);
    expect(parsed?.alternatives).toEqual(["wait", "act now"]);
    expect(parseQuestionUnderstandingResponse("Question?", { source: "ai", normalizedQuestion: "" })).toBeNull();
  });
});

describe("one lightweight question-understanding call", () => {
  it("sends only the question in a single compact call and parses the context", async () => {
    let calls = 0;
    let body: Record<string, unknown> | null = null;
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    const result = await normalizeQuestionWithDeepSeek(
      { question: "Should I wait before deciding?" },
      {
        config,
        fetchImpl: async (input, init) => {
          calls += 1;
          body = JSON.parse(String(init?.body)) as Record<string, unknown>;
          expect(String(input)).toBe("https://api.deepseek.com/chat/completions");
          return providerResponse(validProviderContract({
            normalizedQuestion: "Should I wait before deciding?",
            subject: "decisions",
            intent: "decision",
            semanticTarget: "action",
            conditional: true,
            modality: "conditional",
            semanticRoles: { actor: "the querent", action: "wait before deciding" },
          }), { prompt_tokens: 380, completion_tokens: 40 });
        },
      },
    );
    expect(calls).toBe(1);
    expect(result.source).toBe("ai");
    expect(result.conditional).toBe(true);
    expect(result.normalizedQuestion).toBe("Should I wait before deciding?");
    expect(getQuestionUnderstandingMetrics().requests).toBe(1);
    expect(getQuestionUnderstandingMetrics().inputTokens).toBe(380);

    const request = body as unknown as {
      model: string;
      max_tokens: number;
      thinking: { type: string };
      messages: { role: string; content: string }[];
    };
    expect(request.model).toBe("deepseek-flash");
    expect(request.max_tokens).toBe(300);
    expect(request.thinking).toEqual({ type: "disabled" });
    expect(request.messages).toHaveLength(2);
    expect(request.messages[1]!.content).toBe("QUESTION:\nShould I wait before deciding?");
    expect(request.messages[0]!.content).toBe(QUESTION_UNDERSTANDING_SYSTEM_PROMPT);
  });

  it("supports follow-up context without resending cards or a reading", async () => {
    let userContent = "";
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    await normalizeQuestionWithDeepSeek(
      { question: "What stands in the way?", originalQuestion: "Will my relationship improve?" },
      {
        config,
        fetchImpl: async (_url, init) => {
          const parsed = JSON.parse(String(init?.body)) as { messages: { content: string }[] };
          userContent = parsed.messages[1]!.content;
          return providerResponse(validProviderContract({
            normalizedQuestion: "What stands in the way of my relationship improving?",
            subject: "love",
            intent: "obstacles",
            modality: "factual",
          }));
        },
      },
    );
    expect(userContent).toContain("What stands in the way?");
    expect(userContent).toContain("Will my relationship improve?");
    expect(userContent).not.toMatch(/cardIds|spreadId|nativeReading/);
  });

  it("empty questions never call the provider", async () => {
    let calls = 0;
    const empty = await normalizeQuestionWithDeepSeek(
      { question: "   " },
      {
        config: readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" }),
        fetchImpl: async () => {
          calls += 1;
          return providerResponse({});
        },
      },
    );
    expect(calls).toBe(0);
    expect(empty.source).toBe("native-neutral");
    expect(empty.reason).toBe("empty-question");
    expect(empty.normalizedQuestion).toBe("");
  });
});

describe("browser client", () => {
  it("posts only the question (plus optional follow-up context) and surfaces failures", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { question: string; originalQuestion?: string };
      expect(body.question).toBe("What stands in the way?");
      expect(body.originalQuestion).toBe("Will my relationship improve?");
      expect(body).not.toHaveProperty("cardIds");
      return new Response(
        JSON.stringify({
          ...validProviderContract({
            normalizedQuestion: "What stands in the way of my relationship improving?",
            subject: "love",
            intent: "obstacles",
            modality: "factual",
          }),
          source: "ai",
          cached: false,
          fallback: false,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await requestQuestionUnderstanding(
      "What stands in the way?",
      undefined,
      "Will my relationship improve?",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/readings/question-understanding",
      expect.objectContaining({ method: "POST" }),
    );
    expect(result.source).toBe("ai");
    expect(result.subject).toBe("love");

    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    await expect(requestQuestionUnderstanding("Question?")).rejects.toBeInstanceOf(QuestionUnderstandingUnavailableError);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      source: "native-neutral",
      fallback: true,
      degraded: true,
      retryable: true,
      error: "Question understanding is temporarily unavailable. Please try again.",
      failureKind: "provider",
      reason: "provider-unavailable",
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    await expect(requestQuestionUnderstanding("Question?")).rejects.toMatchObject({
      reason: "provider-unavailable",
      status: 200,
    });
    vi.unstubAllGlobals();
  });

  it("keeps one short language-independent prompt and no editorial rewrite module", () => {
    const schemaSource = readFileSync(resolve(root, "lib/interpretation/question-understanding.ts"), "utf8");
    const serviceSource = readFileSync(resolve(root, "lib/question-understanding-service.ts"), "utf8");
    expect(QUESTION_UNDERSTANDING_PROMPT_VERSION).toBe("lenormand.question-understanding.v25");
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT.length).toBeLessThan(1800);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT.split(/\s+/).length).toBeLessThan(160);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).not.toMatch(/Mahican|Dutch|English grammar|known-name dictionary|Regression example/i);
    expect(schemaSource).not.toMatch(/\bfidelityConcern\b|\brecurrence\b|\btrustRestoration\b|propositionConcepts/);
    expect(serviceSource).not.toMatch(/enhanceReadingWithEditorial|buildEditorialBrief|validateEditorialResponse/);
  });
});

describe("question-understanding reliability and cost accounting", () => {
  it("uses the compact output budget and records cached-input provider usage at peak/off-peak prices", async () => {
    const defaults = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    expect(defaults.maxOutputTokens).toBe(300);
    expect(defaults.timeoutMs).toBe(12_000);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key", QUESTION_UNDERSTANDING_MAX_OUTPUT_TOKENS: "9999" }).maxOutputTokens).toBe(600);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key", QUESTION_UNDERSTANDING_TIMEOUT_MS: "99999" }).timeoutMs).toBe(18_000);

    const peak = new Date("2026-12-23T07:00:00Z");
    const offPeak = new Date("2026-12-23T12:00:00Z");
    const usage = { cachedInputTokens: 300, uncachedInputTokens: 20, outputTokens: 50 };
    const peakCost = estimateCostUsd(usage, defaults.pricing, peak);
    const offPeakCost = estimateCostUsd(usage, defaults.pricing, offPeak);
    expect(isDeepSeekPeakTime(peak)).toBe(true);
    expect(isDeepSeekPeakTime(offPeak)).toBe(false);
    expect(isDeepSeekPeakTime(new Date("2026-12-26T07:00:00Z"))).toBe(false);
    expect(peakCost).toBeCloseTo((300 * 0.006 + 20 * 0.3 + 50 * 1.2) / 1_000_000, 12);
    expect(offPeakCost).toBeCloseTo(peakCost / 2, 12);

    const result = await normalizeQuestionWithDeepSeek(
      { question: "Will my communication improve?" },
      {
        config: readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" }),
        now: () => peak.getTime(),
        fetchImpl: async () => new Response(JSON.stringify({
          choices: [{ message: { content: JSON.stringify(validProviderContract({
            normalizedQuestion: "Will my communication improve?",
            subject: "communication",
            intent: "yes-no",
            modality: "prediction",
            temporalOrientation: "future",
          })) }, finish_reason: "stop" }],
          usage: {
            prompt_tokens: 320,
            completion_tokens: 50,
            prompt_cache_hit_tokens: 300,
            prompt_cache_miss_tokens: 20,
          },
        }), { status: 200, headers: { "Content-Type": "application/json" } }),
      },
    );
    expect(result.source).toBe("ai");
    const metric = getQuestionUnderstandingMetrics().last!;
    expect(metric.cachedInputTokens).toBe(300);
    expect(metric.uncachedInputTokens).toBe(20);
    expect(metric.estimatedCostUsd).toBeCloseTo(peakCost, 12);
    expect(metric.peakPeriod).toBe(true);
  });

  it("rejects a truncated provider response explicitly and records cost", async () => {
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    const result = await normalizeQuestionWithDeepSeek(
      { question: "Will my communication improve?" },
      {
        config,
        fetchImpl: async () =>
          new Response(JSON.stringify({
            choices: [{ message: { content: "{\"normalizedQuestion\":\"Will", }, finish_reason: "length" }],
            usage: { prompt_tokens: 320, completion_tokens: 300, total_tokens: 620 },
          }), { status: 200, headers: { "Content-Type": "application/json" } }),
      },
    );
    expect(result.source).toBe("native-neutral");
    expect(result.reason).toBe("provider-truncated-response");
    const metric = getQuestionUnderstandingMetrics().last;
    expect(metric?.providerStatus).toBe(200);
    expect(metric?.finishReason).toBe("length");
    expect(metric?.failureCategory).toBe("output-truncated");
    expect(metric?.validationFailed).toBe(true);
    expect(metric?.providerFailed).toBe(true);
    expect(metric?.estimatedCostUsd).toBeGreaterThan(0);
  });

  it("records provider status codes, costs and failure categories without storing question content", async () => {
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    const unavailable = await normalizeQuestionWithDeepSeek(
      { question: "Private question about Nova?" },
      { config, fetchImpl: async () => new Response("upstream unavailable", { status: 503 }) },
    );
    expect(unavailable.source).toBe("native-neutral");
    expect(getQuestionUnderstandingMetrics().last?.providerStatus).toBe(503);
    expect(getQuestionUnderstandingMetrics().last?.failureCategory).toBe("provider-unavailable");
    expect(getQuestionUnderstandingMetrics().last?.estimatedCostUsd).toBeGreaterThan(0);

    const unauthorized = await normalizeQuestionWithDeepSeek(
      { question: "Private question about Nova?" },
      { config, fetchImpl: async () => new Response("unauthorized", { status: 401 }) },
    );
    expect(unauthorized.source).toBe("native-neutral");
    expect(getQuestionUnderstandingMetrics().last?.providerStatus).toBe(401);
    expect(getQuestionUnderstandingMetrics().last?.failureCategory).toBe("provider-auth");

    const schemaFailure = await normalizeQuestionWithDeepSeek(
      { question: "Private question about Nova?" },
      {
        config,
        fetchImpl: async () =>
          new Response(JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ normalizedQuestion: "Q", subject: "astrology", intent: "yes-no" }) }, finish_reason: "stop" }],
            usage: { prompt_tokens: 320, completion_tokens: 30 },
          }), { status: 200, headers: { "Content-Type": "application/json" } }),
      },
    );
    expect(schemaFailure.source).toBe("native-neutral");
    expect(schemaFailure.reason).toBe("validation-failed");
    expect(getQuestionUnderstandingMetrics().last?.providerStatus).toBe(200);
    expect(getQuestionUnderstandingMetrics().last?.failureCategory).toBe("schema-validation");
    expect(getQuestionUnderstandingMetrics().last?.estimatedCostUsd).toBeGreaterThan(0);
  });

  it("keeps the provider timeout active while reading the response body", async () => {
    const base = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    const config = { ...base, timeoutMs: 20 };
    const result = await normalizeQuestionWithDeepSeek(
      { question: "Will my communication improve?" },
      {
        config,
        fetchImpl: async (_url, init) => {
          const signal = init?.signal as AbortSignal;
          return {
            ok: true,
            status: 200,
            text: () =>
              new Promise<string>((_resolve, reject) => {
                signal.addEventListener("abort", () => {
                  reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
                });
              }),
          } as unknown as Response;
        },
      },
    );
    expect(result.source).toBe("native-neutral");
    expect(result.reason).toBe("timeout");
    const metric = getQuestionUnderstandingMetrics().last;
    expect(metric?.providerStatus).toBe(200);
    expect(metric?.failureCategory).toBe("timeout");
    expect(metric?.providerFailed).toBe(true);
  });

  it("reuses understanding by question across card/spread changes and uses the neutral retry message", () => {
    const hookSource = readFileSync(resolve(root, "hooks/useNativeReading.ts"), "utf8");
    expect(hookSource).toContain("const questionKey = question.trim();");
    expect(hookSource).not.toContain("questionKey = `${selectedSpreadId}");
    expect(hookSource).toContain("QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE");
    const routeSource = readFileSync(resolve(root, "app/api/readings/question-understanding/route.ts"), "utf8");
    expect(routeSource).toContain("QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE");
  });

  it("caches valid client understanding by question so card or spread changes reuse it without another request", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({
        ...validProviderContract({
          normalizedQuestion: "Will my communication improve?",
          subject: "communication",
          intent: "yes-no",
          modality: "prediction",
        }),
        source: "ai",
        cached: false,
        fallback: false,
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const first = await requestQuestionUnderstanding("Will my communication improve?");
    const second = await requestQuestionUnderstanding("Will my communication improve?");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.normalizedQuestion).toBe("Will my communication improve?");
    vi.unstubAllGlobals();
  });
});
