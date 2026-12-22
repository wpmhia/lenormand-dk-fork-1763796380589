import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  createNeutralQuestionUnderstanding,
  parseQuestionUnderstandingContent,
  parseQuestionUnderstandingResponse,
  QUESTION_UNDERSTANDING_PROMPT_VERSION,
} from "@/lib/interpretation/question-understanding";
import {
  getQuestionUnderstandingMetrics,
  normalizeQuestionWithDeepSeek,
  readQuestionUnderstandingConfig,
  resetQuestionUnderstandingCache,
  resetQuestionUnderstandingMetrics,
} from "@/lib/question-understanding-service";
import { QuestionUnderstandingUnavailableError, requestQuestionUnderstanding, resetQuestionUnderstandingClientCache } from "@/lib/question-understanding-client";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { validProviderContract } from "./helpers/provider-contract";

const root = resolve(__dirname, "../..");
const CARD_NAMES = [
  "Rider", "Clover", "Ship", "House", "Tree", "Clouds", "Snake", "Coffin", "Bouquet",
  "Scythe", "Whip", "Birds", "Child", "Fox", "Bear", "Stars", "Stork", "Dog",
  "Tower", "Garden", "Mountain", "Crossroads", "Mice", "Heart", "Ring", "Book",
  "Letter", "Man", "Woman", "Lily", "Sun", "Moon", "Key", "Fish", "Anchor", "Cross",
];

const providerResponse = (content: unknown) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) } }],
      usage: { prompt_tokens: 380, completion_tokens: 140 },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

beforeEach(() => {
  resetQuestionUnderstandingCache();
  resetQuestionUnderstandingMetrics();
  resetQuestionUnderstandingClientCache();
});

describe("single shared question-understanding contract", () => {
  it("enables automatically with an API key and disables only via the kill switch", () => {
    expect(readQuestionUnderstandingConfig({}).enabled).toBe(false);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "key" }).enabled).toBe(true);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "key", QUESTION_UNDERSTANDING_KILL_SWITCH: "true" }).enabled).toBe(false);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "key", DEEPSEEK_QUESTION_KILL_SWITCH: "true" }).enabled).toBe(false);
    // Legacy editorial flags and native-only switches are no longer part of the contract.
    const config = readQuestionUnderstandingConfig({
      DEEPSEEK_API_KEY: "key",
      EDITORIAL_AI_ENABLED: "false",
      LENORMAND_NATIVE_ONLY: "true",
    });
    expect(config.enabled).toBe(true);
  });

  it("keeps one general-purpose schema without relationship-specific nuance flags", () => {
    const neutral = createNeutralQuestionUnderstanding("Question?", "test");
    const keys = Object.keys(neutral);
    for (const forbidden of [
      "fidelityConcern", "fidelityPresent", "fidelityFuture", "recurrence", "fearFramed",
      "trustConcern", "trustRestoration", "survival", "presentLove", "reportedPast",
      "suspicionOnly", "thirdPartyIntentions", "nuances", "questionParts",
    ]) {
      expect(keys, forbidden).not.toContain(forbidden);
    }
    for (const general of ["semanticTarget", "negation", "conditional", "stakes", "alternatives", "entities"]) {
      expect(keys, general).toContain(general);
    }
  });

  it("validates structured fields and rejects explicit invalid or contradictory contract values", () => {
    const valid = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      language: "nl",
      isEnglish: false,
      normalizedQuestion: "Should I wait before deciding?",
      semanticTarget: "action",
      propositionText: "the querent should wait before deciding",
      propositionKind: "action",
      subject: "decisions",
      subjects: ["decisions"],
      intent: "decision",
      intents: ["decision", "conditions"],
      requestedAnswerType: "decision",
      temporalOrientation: "future",
      timeframe: "next month",
      conditional: true,
      modality: "conditional",
      actionPhrase: "wait before deciding",
      actionStance: "directive",
      entities: [{ text: "Nova", type: "person" }],
    })));
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.conditional).toBe(true);
      expect(valid.value.semanticTarget).toBe("action");
      expect(valid.value.timeframe).toBe("next month");
      expect(valid.value.entities).toEqual([{ text: "Nova", type: "person" }]);
      expect(valid.value.actionPhrase).toBe("wait before deciding");
    }

    const invalid = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      negation: "yes",
      conditional: "maybe",
      stakes: "emotional",
      alternatives: "a or b",
      entities: {},
    })));
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.issues).toEqual(expect.arrayContaining([
        "invalid-negation", "invalid-conditional", "invalid-stakes", "invalid-alternatives", "invalid-entities",
      ]));
    }

    const contradiction = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      negation: false,
      negationScope: "main",
      conditional: false,
      modality: "conditional",
    })));
    expect(contradiction.ok).toBe(false);
    if (!contradiction.ok) {
      expect(contradiction.issues).toEqual(expect.arrayContaining([
        "negation-scope-contradiction", "modality-conditional-contradiction",
      ]));
    }
  });

  it("uses the same validation path for browser responses", () => {
    const raw = {
      ...validProviderContract({
        normalizedQuestion: "Should I wait?",
        subject: "decisions",
        subjects: ["decisions"],
        intent: "decision",
        intents: ["decision", "conditions"],
        conditional: true,
        modality: "conditional",
        alternatives: ["wait", "act now"],
        entities: [{ text: "Nova", type: "person" }],
      }),
      source: "ai",
      cached: false,
      fallback: false,
    };
    const parsed = parseQuestionUnderstandingResponse("Question?", raw);
    expect(parsed?.conditional).toBe(true);
    expect(parsed?.alternatives).toEqual(["wait", "act now"]);
    expect(parsed?.entities).toEqual([{ text: "Nova", type: "person" }]);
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
            semanticTarget: "action",
            propositionText: "the querent should wait before deciding",
            propositionKind: "action",
            subject: "decisions",
            subjects: ["decisions"],
            intent: "decision",
            intents: ["decision", "conditions"],
            requestedAnswerType: "decision",
            temporalOrientation: "future",
            temporalContext: null,
            timeframe: null,
            conditional: true,
            modality: "conditional",
            actionPhrase: "wait before deciding",
            actionStance: "directive",
            propositionConcepts: ["waiting", "decision"],
          }));
        },
      },
    );
    expect(calls).toBe(1);
    expect(result.source).toBe("ai");
    expect(result.conditional).toBe(true);
    expect(getQuestionUnderstandingMetrics().requests).toBe(1);
    expect(getQuestionUnderstandingMetrics().inputTokens).toBe(380);

    const request = body as unknown as {
      model: string;
      max_tokens: number;
      thinking: { type: string };
      messages: { role: string; content: string }[];
    };
    expect(request.model).toBe("deepseek-flash");
    // Complex 29-field responses measured 384-417 tokens; the default must leave headroom.
    expect(request.max_tokens).toBeGreaterThanOrEqual(600);
    expect(request.max_tokens).toBeLessThanOrEqual(1000);
    expect(request.thinking).toEqual({ type: "disabled" });
    expect(request.messages).toHaveLength(2);
    expect(request.messages[1]!.content).toBe(
      "ORIGINAL QUESTION (verbatim; may be any language):\nShould I wait before deciding?",
    );
    for (const cardName of CARD_NAMES) {
      expect(request.messages[0]!.content + request.messages[1]!.content).not.toMatch(
        new RegExp(`\\b${cardName}\\b`),
      );
    }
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
            semanticTarget: "situation",
            subject: "love",
            subjects: ["love"],
            intent: "obstacles",
            intents: ["obstacles"],
            requestedAnswerType: "guidance",
            temporalOrientation: "present",
            isProposition: false,
            propositionDesirability: "neutral",
            propositionConcepts: [],
            actionPhrase: null,
            actionStance: "none",
          }));
        },
      },
    );
    expect(userContent).toContain("What stands in the way?");
    expect(userContent).toContain("Will my relationship improve?");
    expect(userContent).not.toMatch(/cardIds|spreadId|nativeReading/);
  });

  it("empty questions never call the provider and daily-card/blank readings stay local", async () => {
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

    const blank = await buildNativeReading({ spreadId: "sentence-3", question: "", cardIds: [24, 21, 33] });
    expect(blank.plan.analysis.understandingSource).toBe("native-predefined");
    expect(blank.plan.analysis.understood).toBe(false);

    const daily = await buildNativeReading({
      spreadId: "daily-card",
      question: "What does today hold for me?",
      cardIds: [9],
    });
    expect(daily.plan.analysis.understandingSource).toBe("native-predefined");
    expect(daily.answer.length).toBeGreaterThan(30);
    expect(daily.reading).toContain("Bouquet");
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
            subjects: ["love"],
            intent: "obstacles",
            intents: ["obstacles"],
            requestedAnswerType: "guidance",
            temporalOrientation: "present",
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

  it("the only primary prompt and schema are shared, and no editorial rewrite module remains", () => {
    const schemaSource = readFileSync(resolve(root, "lib/interpretation/question-understanding.ts"), "utf8");
    const serviceSource = readFileSync(resolve(root, "lib/question-understanding-service.ts"), "utf8");
    expect(schemaSource).toContain("QUESTION_UNDERSTANDING_PROMPT_VERSION");
    expect(serviceSource).toContain("QUESTION_UNDERSTANDING_SYSTEM_PROMPT");
    expect(serviceSource).toContain("parseQuestionUnderstandingContent");
    expect(QUESTION_UNDERSTANDING_PROMPT_VERSION).toBe("lenormand.question-understanding.v19");
    expect(schemaSource).not.toMatch(/\bfidelityConcern\b|\brecurrence\b|\btrustRestoration\b/);
    expect(serviceSource).not.toMatch(/enhanceReadingWithEditorial|buildEditorialBrief|validateEditorialResponse/);
  });
});

describe("question-understanding reliability", () => {
  const validJson = JSON.stringify(validProviderContract({
    normalizedQuestion: "Will my communication improve?",
    semanticTarget: "state",
    propositionText: "my communication will improve",
    propositionKind: "state",
    subject: "communication",
    subjects: ["communication"],
    intent: "yes-no",
    intents: ["yes-no", "future"],
    requestedAnswerType: "yes-no",
    temporalOrientation: "future",
    timeframe: "soon",
    propositionConcepts: ["communication", "improvement"],
  }));

  it("uses a measured output budget and keeps provider timeout below the route limit", () => {
    const defaults = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    expect(defaults.maxOutputTokens).toBe(700);
    expect(defaults.timeoutMs).toBe(12_000);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key", QUESTION_UNDERSTANDING_MAX_OUTPUT_TOKENS: "9999" }).maxOutputTokens).toBe(1000);
    expect(readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key", QUESTION_UNDERSTANDING_TIMEOUT_MS: "99999" }).timeoutMs).toBe(18_000);
  });

  it("rejects a truncated provider response explicitly and records status, finish reason and failure category", async () => {
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    const result = await normalizeQuestionWithDeepSeek(
      { question: "Will my communication improve?" },
      {
        config,
        fetchImpl: async () =>
          new Response(JSON.stringify({
            choices: [{ message: { content: validJson.slice(0, 180) }, finish_reason: "length" }],
            usage: { prompt_tokens: 1582, completion_tokens: 700, total_tokens: 2282 },
          }), { status: 200, headers: { "Content-Type": "application/json" } }),
      },
    );
    expect(result.source).toBe("native-neutral");
    expect(result.reason).toBe("provider-truncated-response");
    expect(result.issues).toEqual(expect.arrayContaining(["provider-truncated-response", "finish-reason-length"]));
    const metric = getQuestionUnderstandingMetrics().last;
    expect(metric?.providerStatus).toBe(200);
    expect(metric?.finishReason).toBe("length");
    expect(metric?.failureCategory).toBe("output-truncated");
    expect(metric?.validationFailed).toBe(true);
    expect(metric?.providerFailed).toBe(true);
    expect(getQuestionUnderstandingMetrics().failureCategories).toMatchObject({ "output-truncated": 1 });
  });

  it("records provider status codes and failure categories without storing question content", async () => {
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    const unavailable = await normalizeQuestionWithDeepSeek(
      { question: "Private question about Nova?" },
      {
        config,
        fetchImpl: async () => new Response("upstream unavailable", { status: 503 }),
      },
    );
    expect(unavailable.source).toBe("native-neutral");
    expect(getQuestionUnderstandingMetrics().last?.providerStatus).toBe(503);
    expect(getQuestionUnderstandingMetrics().last?.failureCategory).toBe("provider-unavailable");

    const unauthorized = await normalizeQuestionWithDeepSeek(
      { question: "Private question about Nova?" },
      {
        config,
        fetchImpl: async () => new Response("unauthorized", { status: 401 }),
      },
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
            choices: [{ message: { content: JSON.stringify({ subject: "astrology" }) }, finish_reason: "stop" }],
            usage: { prompt_tokens: 500, completion_tokens: 80 },
          }), { status: 200, headers: { "Content-Type": "application/json" } }),
      },
    );
    expect(schemaFailure.source).toBe("native-neutral");
    expect(schemaFailure.reason).toBe("validation-failed");
    expect(getQuestionUnderstandingMetrics().last?.providerStatus).toBe(200);
    expect(getQuestionUnderstandingMetrics().last?.failureCategory).toBe("schema-validation");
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
    expect(hookSource).not.toContain("We couldn't understand your question right now");
    const routeSource = readFileSync(resolve(root, "app/api/readings/question-understanding/route.ts"), "utf8");
    expect(routeSource).toContain("QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE");
  });

  it("caches valid client understanding by question so card or spread changes reuse it without another request", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({
        ...validProviderContract({
          normalizedQuestion: "Will my communication improve?",
          subject: "communication",
          subjects: ["communication"],
          intent: "yes-no",
          intents: ["yes-no"],
          propositionConcepts: ["communication", "improvement"],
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
