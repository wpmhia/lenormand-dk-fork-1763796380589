import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import {
  questionNeedsNormalization,
  detectQuestionLanguage,
  createNeutralQuestionUnderstanding,
  type QuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";
import { normalizeQuestionWithDeepSeek, resetQuestionUnderstandingCache } from "@/lib/editorial/question-understanding";
import { resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import { readEditorialConfig } from "@/lib/editorial/config";
import { buildEditorialBrief } from "@/lib/editorial/brief";
import { resetEditorialMetrics, getEditorialMetrics } from "@/lib/editorial/metrics";
import { requestQuestionUnderstanding } from "@/lib/question-understanding-client";

const NON_ENGLISH = [
  { language: "nld", question: "Worden we gelukkig in Nederland?" },
  { language: "spa", question: "¿Seremos felices en los Países Bajos?" },
  { language: "fra", question: "Serons-nous heureux aux Pays-Bas ?" },
  { language: "deu", question: "Werden wir in den Niederlanden glücklich sein?" },
  { language: "non-latin", question: "私たちはオランダで幸せになれますか？" },
];

const CARDS = [36, 32, 26, 6, 21];
const NORMALIZED = "Will we be happy in the Netherlands?";

const ENABLED_CONFIG = readEditorialConfig({
  EDITORIAL_AI_ENABLED: "true",
  DEEPSEEK_API: "test-key",
  DEEPSEEK_MODEL: "deepseek-flash",
  EDITORIAL_AI_INPUT_USD_PER_MILLION: "0.05",
  EDITORIAL_AI_OUTPUT_USD_PER_MILLION: "0.2",
});

function completion(content: string, usage = { prompt_tokens: 220, completion_tokens: 58 }) {
  return new Response(
    JSON.stringify({ choices: [{ message: { content } }], usage }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

const VALID_NORMALIZATION = JSON.stringify({
  language: "nl",
  isEnglish: false,
  normalizedQuestion: NORMALIZED,
  subject: "development",
  subjects: ["development", "love"],
  intent: "yes-no",
  intents: ["yes-no", "future"],
  uncertain: false,
});

beforeEach(() => {
  resetQuestionUnderstandingCache();
  resetEditorialMetrics();
});

describe("language-agnostic normalization gate", () => {
  it("detects several non-English questions and routes them to DeepSeek understanding", () => {
    for (const item of NON_ENGLISH) {
      expect(detectQuestionLanguage(item.question)).toBe(item.language);
      expect(questionNeedsNormalization(item.question), item.question).toBe(true);
    }
    expect(questionNeedsNormalization("Will my relationship improve?")).toBe(false);
    expect(questionNeedsNormalization("What does the coming week hold for me?")).toBe(false);
    expect(detectQuestionLanguage("Will we be happy in the Netherlands?")).toBe("eng");
  });

  it("keeps English questions on the native NLP.js pipeline when rules are uncertain", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "What does the coming week hold for me?",
      cardIds: CARDS,
    });
    expect(reading.plan.analysis.understood).toBe(true);
    expect(reading.plan.analysis.intents.length).toBeGreaterThan(0);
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

  it("catches a non-English question even when it shares an English keyword", () => {
    const question = "Blijft mijn partner bij mij?";
    expect(questionNeedsNormalization(question)).toBe(true);
  });

  it("uses no language-specific keyword dictionaries or Dutch NLP code", () => {
    const files = [
      "lib/interpretation/question-router.ts",
      "lib/interpretation/question-understanding.ts",
      "lib/editorial/question-understanding.ts",
      "lib/question-understanding-client.ts",
      "hooks/useNativeReading.ts",
      "hooks/useEditorialReading.ts",
    ];
    for (const file of files) {
      const source = readFileSync(resolve(__dirname, "../..", file), "utf8");
      expect(source, file).not.toMatch(/translateDutch|isLikelyDutch|DUTCH_MARKER|Nederland|Dutch (?:keyword|dictionary|lexicon)/i);
    }
  });
});

describe("neutral native fallback for non-English questions", () => {
  it("does not invent a subject when DeepSeek understanding is unavailable", async () => {
    for (const item of NON_ENGLISH) {
      const reading = await buildNativeReading({
        spreadId: "sentence-5",
        question: item.question,
        cardIds: CARDS,
      });
      expect(reading.plan.analysis.subject, item.question).toBeNull();
      expect(reading.plan.analysis.subjects, item.question).toEqual([]);
      expect(reading.plan.analysis.intent, item.question).toBeNull();
      expect(reading.plan.analysis.understood, item.question).toBe(false);
      expect(reading.answer).toMatch(/rephras|does not name|general picture/i);
      expect(reading.answer).not.toMatch(/communication|conversation/i);
      expect(reading.reading).toMatch(/Cross|Book|Mountain|Moon|Clouds/);
    }
  });

  it("keeps the original question verbatim in the neutral fallback", () => {
    const question = NON_ENGLISH[0]!.question;
    const neutral = createNeutralQuestionUnderstanding(question, "provider-failure");
    expect(neutral.originalQuestion).toBe(question);
    expect(neutral.normalizedQuestion).toBe(question);
    expect(neutral.uncertain).toBe(true);
    expect(neutral.subject).toBeNull();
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
    expect(body.max_tokens).toBeLessThanOrEqual(160);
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
    expect(getEditorialMetrics().cacheHits).toBeGreaterThanOrEqual(1);
  });

  it("uses a neutral fallback for disabled, malformed or invalid provider responses", async () => {
    const disabled = await normalizeQuestionWithDeepSeek(
      { question: NON_ENGLISH[0]!.question },
      {
        config: readEditorialConfig({}),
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

    const invalidCategories = JSON.stringify({
      language: "nl",
      isEnglish: false,
      normalizedQuestion: NORMALIZED,
      subject: "astrology",
      subjects: ["astrology"],
      intent: "yes-no",
      intents: ["yes-no"],
      uncertain: false,
    });
    const rejected = await normalizeQuestionWithDeepSeek(
      { question: NON_ENGLISH[0]!.question },
      { config: ENABLED_CONFIG, fetchImpl: async () => completion(invalidCategories) },
    );
    expect(rejected.source).toBe("native-neutral");
    expect(rejected.uncertain).toBe(true);
    expect(rejected.issues).toContain("invalid-subject");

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

  it("keeps the original question verbatim and adds the normalized English question to the editorial brief", async () => {
    const question = NON_ENGLISH[0]!.question;
    const brief = buildEditorialBrief(
      {
        question,
        spreadId: "sentence-5",
        cardIds: CARDS,
        native: {
          answer: "The answer leans no for now.",
          reading: "Cross opens the line, Book holds the centre, and Mountain closes it.",
        },
        understanding: {
          normalizedQuestion: NORMALIZED,
          subject: "development",
          subjects: ["development", "love"],
          intent: "yes-no",
          intents: ["yes-no", "future"],
          uncertain: false,
        },
      },
      800,
    );
    expect(brief.user).toContain(`QUESTION (verbatim): ${question}`);
    expect(brief.user).toContain(`NORMALIZED ENGLISH QUESTION: ${NORMALIZED}`);
    expect(brief.user).toContain("subject=development");
    expect(brief.user).toContain("intent=yes-no");
    expect(brief.question).toBe(question);
    expect(brief.normalizedQuestion).toBe(NORMALIZED);
  });
});

describe("browser understanding client preserves the original question", () => {
  it("posts the exact question and falls back neutrally on network failure", async () => {
    const question = NON_ENGLISH[0]!.question;
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { question: string };
      expect(body.question).toBe(question);
      return new Response(JSON.stringify({
        source: "ai",
        originalQuestion: question,
        normalizedQuestion: NORMALIZED,
        language: "nl",
        isEnglish: false,
        subject: "development",
        subjects: ["development"],
        intent: "yes-no",
        intents: ["yes-no"],
        temporalContext: null,
        timeframe: null,
        uncertain: false,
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

    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("offline");
    }));
    const fallback = await requestQuestionUnderstanding(question);
    expect(fallback.source).toBe("native-neutral");
    expect(fallback.uncertain).toBe(true);
    expect(fallback.subject).toBeNull();
    expect(fallback.normalizedQuestion).toBe(question);
    vi.unstubAllGlobals();
  });
});
