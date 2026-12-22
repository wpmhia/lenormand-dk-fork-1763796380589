import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import type { QuestionUnderstanding } from "@/lib/interpretation/question-understanding";
import {
  normalizeQuestionWithDeepSeek,
  readQuestionUnderstandingConfig,
  resetQuestionUnderstandingCache,
  resetQuestionUnderstandingMetrics,
  getQuestionUnderstandingMetrics,
} from "@/lib/question-understanding-service";
import { resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import { QuestionUnderstandingUnavailableError, requestQuestionUnderstanding, resetQuestionUnderstandingClientCache } from "@/lib/question-understanding-client";
import { normalizeLanguageCode } from "@/lib/interpretation/language-codes";
import { validProviderContract } from "./helpers/provider-contract";

const NON_ENGLISH = [
  { language: "nld", question: "Worden we gelukkig in Nederland?" },
  { language: "spa", question: "¿Seremos felices en los Países Bajos?" },
  { language: "fra", question: "Serons-nous heureux aux Pays-Bas ?" },
  { language: "deu", question: "Werden wir in den Niederlanden glücklich sein?" },
  { language: "non-latin", question: "私たちはオランダで幸せになれますか？" },
];

const CARDS = [36, 32, 26, 6, 21];
const NORMALIZED = "Will we be happy in the Netherlands?";

const ENABLED_CONFIG = readQuestionUnderstandingConfig({
  NODE_ENV: "test",
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_MODEL: "deepseek-flash",
});

function completion(content: string, usage = { prompt_tokens: 220, completion_tokens: 58 }) {
  return new Response(
    JSON.stringify({ choices: [{ message: { content } }], usage }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

const VALID_NORMALIZATION = JSON.stringify(validProviderContract({
  language: "nl",
  isEnglish: false,
  normalizedQuestion: NORMALIZED,
  semanticTarget: "state",
  propositionText: NORMALIZED,
  propositionKind: "state",
  subject: "development",
  subjects: ["development", "love"],
  intent: "yes-no",
  intents: ["yes-no", "future"],
  requestedAnswerType: "yes-no",
  temporalOrientation: "future",
}));

beforeEach(() => {
  resetQuestionUnderstandingCache();
  resetQuestionUnderstandingMetrics();
  resetQuestionUnderstandingClientCache();
});

describe("provider language normalisation and native boundaries", () => {
  it("normalises provider language names so Dutch cannot be reported as Somali", () => {
    expect(normalizeLanguageCode("Dutch")).toBe("nld");
    expect(normalizeLanguageCode("nl")).toBe("nld");
    expect(normalizeLanguageCode("nld")).toBe("nld");
    expect(normalizeLanguageCode("Somali")).toBe("som");
    const resolved = resolveQuestionAnalysis("Wat gaat Mahican doen?", {
      understanding: {
        normalizedQuestion: "What will Mahican do?",
        subject: "communication",
        subjects: ["communication"],
        intent: "future",
        intents: ["future"],
        requestedAnswerType: "prediction",
        temporalOrientation: "future",
        language: "Dutch",
        uncertain: false,
      },
    });
    expect(resolved.detectedLanguage).toBe("nld");
  });

  it("does not use local language detection or NLP.js when a question lacks understanding", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "What does the coming week hold for me?",
      cardIds: CARDS,
    });
    expect(reading.plan.analysis.detectedLanguage).toBe("und");
    expect(reading.plan.analysis.normalizedLanguage).toBeNull();
    const narrative = readFileSync(resolve(__dirname, "../..", "lib/interpretation/narrative.ts"), "utf8");
    expect(narrative).not.toMatch(/nlu\/engine|classifyQuestion|isReliablyNonEnglishQuestion|createNeutralQuestionUnderstanding/);
  });

  it("normalises primary subject/intent from understanding lists when the hint leaves them null", () => {
    const resolved = resolveQuestionAnalysis("Question in another language", {
      understanding: {
        normalizedQuestion: "Will my relationship improve?",
        subject: null,
        subjects: ["love"],
        intent: null,
        intents: ["yes-no"],
        uncertain: false,
      },
    });
    expect(resolved.subject).toBe("love");
    expect(resolved.subjects[0]).toBe("love");
    expect(resolved.intent).toBe("yes-no");
    expect(resolved.intents[0]).toBe("yes-no");
    expect(resolved.understood).toBe(true);
  });

  it("uses no language-specific keyword dictionaries or Dutch NLP code", () => {
    const files = [
      "lib/interpretation/question-router.ts",
      "lib/interpretation/question-understanding.ts",
      "lib/question-understanding-service.ts",
      "lib/question-understanding-client.ts",
      "hooks/useNativeReading.ts",
    ];
    for (const file of files) {
      const source = readFileSync(resolve(__dirname, "../..", file), "utf8");
      expect(source, file).not.toMatch(/translateDutch|isLikelyDutch|DUTCH_MARKER|Nederland|Dutch (?:keyword|dictionary|lexicon)/i);
    }
  });

  it("blank questions stay native without any understanding call", async () => {
    const blank = await buildNativeReading({ spreadId: "sentence-3", question: "", cardIds: [24, 21, 33] });
    expect(blank.answer.length).toBeGreaterThan(20);
    expect(blank.plan.analysis.understandingSource).toBe("native-predefined");
    const daily = await buildNativeReading({ spreadId: "daily-card", question: "What does today hold for me?", cardIds: [9] });
    expect(daily.answer.length).toBeGreaterThan(20);
  });
});

describe("DeepSeek multilingual question understanding", () => {
  it("sends the original question verbatim and returns English semantic categories", async () => {
    const question = NON_ENGLISH[0]!.question;
    const requests: { body: Record<string, unknown> }[] = [];
    const result = await normalizeQuestionWithDeepSeek(
      { question },
      {
        config: ENABLED_CONFIG,
        fetchImpl: async (_url, init) => {
          requests.push({ body: JSON.parse(String(init?.body)) as Record<string, unknown> });
          return completion(VALID_NORMALIZATION);
        },
      },
    );
    expect(requests).toHaveLength(1);
    const body = requests[0]!.body as {
      model: string;
      max_tokens: number;
      thinking?: { type?: string };
      messages: { role: string; content: string }[];
    };
    expect(body.model).toBe("deepseek-flash");
    expect(body.thinking).toEqual({ type: "disabled" });
    expect(body.max_tokens).toBeGreaterThanOrEqual(600);
    expect(body.max_tokens).toBeLessThanOrEqual(1000);
    expect(body.messages[1]!.content).toContain(question);
    expect(body.messages[1]!.content).toContain(`ORIGINAL QUESTION (verbatim; may be any language):\n${question}`);
    expect(result.source).toBe("ai");
    expect(result.originalQuestion).toBe(question);
    expect(result.normalizedQuestion).toBe(NORMALIZED);
    expect(result.language).toBe("nl");
    expect(result.isEnglish).toBe(false);
    expect(result.subject).toBe("development");
    expect(result.intents).toEqual(["yes-no", "future"]);
    expect(result.uncertain).toBe(false);
    expect(result.meta?.inputTokens).toBe(220);
  });

  it("caches identical questions and makes only one provider call", async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      return completion(VALID_NORMALIZATION);
    };
    const first = await normalizeQuestionWithDeepSeek({ question: NON_ENGLISH[0]!.question }, { config: ENABLED_CONFIG, fetchImpl });
    const second = await normalizeQuestionWithDeepSeek({ question: NON_ENGLISH[0]!.question }, { config: ENABLED_CONFIG, fetchImpl });
    expect(calls).toBe(1);
    expect(second.cached).toBe(true);
    expect(second.normalizedQuestion).toBe(first.normalizedQuestion);
    expect(getQuestionUnderstandingMetrics().cacheHits).toBeGreaterThanOrEqual(1);
  });

  it("uses a neutral fallback for disabled, malformed or invalid provider responses", async () => {
    const disabled = await normalizeQuestionWithDeepSeek(
      { question: NON_ENGLISH[0]!.question },
      {
        config: readQuestionUnderstandingConfig({}),
        fetchImpl: async () => {
          throw new Error("should not be called");
        },
      },
    );
    expect(disabled.source).toBe("native-neutral");
    expect(disabled.fallback).toBe(true);
    expect(disabled.uncertain).toBe(true);
    expect(disabled.subject).toBeNull();
    expect(disabled.normalizedQuestion).toBe(NON_ENGLISH[0]!.question);

    const invalidCategories = JSON.stringify(validProviderContract({
      language: "nl",
      isEnglish: false,
      normalizedQuestion: NORMALIZED,
      subject: "astrology",
      subjects: ["astrology"],
      intent: "yes-no",
      intents: ["yes-no"],
      uncertain: false,
    }));
    const rejected = await normalizeQuestionWithDeepSeek(
      { question: NON_ENGLISH[0]!.question },
      { config: ENABLED_CONFIG, fetchImpl: async () => completion(invalidCategories) },
    );
    expect(rejected.source).toBe("native-neutral");
    expect(rejected.fallback).toBe(true);
    expect(rejected.reason).toBe("validation-failed");
    expect(rejected.issues).toContain("invalid-subject");

    resetQuestionUnderstandingCache();
    const broken = await normalizeQuestionWithDeepSeek(
      { question: NON_ENGLISH[0]!.question },
      { config: ENABLED_CONFIG, fetchImpl: async () => completion("not json") },
    );
    expect(broken.source).toBe("native-neutral");
    expect(broken.fallback).toBe(true);
  });

  it("uses DeepSeek-normalised categories before native interpretation while keeping the original question", async () => {
    const question = NON_ENGLISH[0]!.question;
    const understanding = await normalizeQuestionWithDeepSeek(
      { question },
      { config: ENABLED_CONFIG, fetchImpl: async () => completion(VALID_NORMALIZATION) },
    );
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question,
      cardIds: CARDS,
      understanding,
    });
    expect(reading.plan.analysis.subject).toBe("development");
    expect(reading.plan.analysis.subjects).toContain("development");
    expect(reading.plan.analysis.intent).toBe("yes-no");
    expect(reading.plan.analysis.understood).toBe(true);
    expect(reading.answer).not.toMatch(/communication|conversation/i);
    expect(reading.answer).toMatch(/^(?:yes|no)\b|answer|outcome/i);
    expect(reading.reading).toContain("Cross");
    expect(reading.reading).toContain("Mountain");
  });

});

describe("browser understanding client preserves the original question", () => {
  it("posts the exact question and surfaces failures instead of a neutral fallback", async () => {
    const question = NON_ENGLISH[0]!.question;
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { question: string };
      expect(body.question).toBe(question);
      return new Response(JSON.stringify({
        ...validProviderContract({
          language: "nl",
          isEnglish: false,
          normalizedQuestion: NORMALIZED,
          subject: "development",
          subjects: ["development"],
          intent: "yes-no",
          intents: ["yes-no"],
        }),
        source: "ai",
        originalQuestion: question,
        cached: false,
        fallback: false,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result: QuestionUnderstanding = await requestQuestionUnderstanding(question);
    expect(fetchMock).toHaveBeenCalledWith("/api/readings/question-understanding", expect.objectContaining({ method: "POST" }));
    expect(result.source).toBe("ai");
    expect(result.originalQuestion).toBe(question);
    expect(result.normalizedQuestion).toBe(NORMALIZED);

    resetQuestionUnderstandingClientCache();
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("offline");
    }));
    await expect(requestQuestionUnderstanding(question)).rejects.toBeInstanceOf(QuestionUnderstandingUnavailableError);
    resetQuestionUnderstandingClientCache();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ source: "native-neutral" }), { status: 200 })));
    await expect(requestQuestionUnderstanding(question)).rejects.toBeInstanceOf(QuestionUnderstandingUnavailableError);
    vi.unstubAllGlobals();
  });
});
