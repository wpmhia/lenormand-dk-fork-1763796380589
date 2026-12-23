import { beforeEach, describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { validProviderContract } from "./helpers/provider-contract";
import {
  normalizeQuestionWithDeepSeek,
  readQuestionUnderstandingConfig,
  resetQuestionUnderstandingCache,
  resetQuestionUnderstandingMetrics,
} from "@/lib/question-understanding-service";
import {
  CANONICAL,
  CATEGORIES,
  FOLLOW_UP_ORIGINAL,
  LANGUAGES,
  QUESTIONS,
  REAL_WORLD_DUTCH,
} from "./fixtures/multilingual-semantic-fixtures";

const CARDS = [24, 21, 33];
const CONFIG = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key", DEEPSEEK_MODEL: "deepseek-flash" });

function productionLikeResponse(content: unknown) {
  return new Response(
    JSON.stringify({
      id: "chatcmpl-fixture",
      object: "chat.completion",
      model: "deepseek-flash",
      choices: [{ index: 0, message: { role: "assistant", content: JSON.stringify(content) }, finish_reason: "stop" }],
      usage: { prompt_tokens: 420, completion_tokens: 140, total_tokens: 560 },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

async function understandFixture(question: string, canonical: Record<string, unknown>, originalQuestion?: string) {
  const subjects = Array.isArray(canonical.subjects)
    ? canonical.subjects.filter((item) => item !== canonical.subject)
    : [];
  const response = validProviderContract({
    normalizedQuestion: canonical.normalizedQuestion ?? question,
    subject: canonical.subject ?? null,
    intent: canonical.intent ?? null,
    semanticTarget: "situation",
    ...(subjects.length ? { subjects } : {}),
    ...(canonical.conditional === true ? { conditional: true } : {}),
    ...(canonical.negation === true ? { negation: true } : {}),
    ...(canonical.temporalContext ? { temporalContext: canonical.temporalContext } : {}),
    ...(canonical.timeframe ? { timeframe: canonical.timeframe } : {}),
    ...(canonical.temporalOrientation ? { temporalOrientation: canonical.temporalOrientation } : {}),
    ...(Array.isArray(canonical.alternatives) && canonical.alternatives.length >= 2
      ? { alternatives: canonical.alternatives }
      : {}),
    ...(canonical.intent === "decision"
      ? { modality: canonical.conditional ? "conditional" : "decision" }
      : canonical.conditional
        ? { modality: "conditional" }
        : {}),
  });
  return normalizeQuestionWithDeepSeek(
    { question, originalQuestion },
    {
      config: CONFIG,
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { messages: { content: string }[] };
        expect(body.messages[1]!.content).toContain(question);
        expect(body.messages[1]!.content).not.toMatch(/cardIds|spreadId|nativeReading/);
        return productionLikeResponse(response);
      },
    },
  );
}

beforeEach(() => {
  resetQuestionUnderstandingCache();
  resetQuestionUnderstandingMetrics();
});

describe("multilingual semantic equivalence (10 languages × 15 categories)", () => {
  it("covers the required languages and categories", () => {
    expect([...LANGUAGES]).toEqual([
      "English", "Dutch", "Danish", "German", "French", "Spanish", "Turkish", "Arabic", "Chinese", "Japanese",
    ]);
    expect(CATEGORIES).toHaveLength(15);
    for (const category of CATEGORIES) {
      for (const language of LANGUAGES) {
        expect(QUESTIONS[category][language], `${category}/${language}`).toBeTruthy();
      }
    }
  });

  for (const category of CATEGORIES) {
    it(`${category}: equivalent production-like responses yield the same structured context and native reading`, async () => {
      let baselineReading: Awaited<ReturnType<typeof buildNativeReading>> | null = null;
      for (const language of LANGUAGES) {
        const question = QUESTIONS[category][language];
        const canonical = { ...CANONICAL[category], languageKey: language, lang: language === "English" ? "en" : "xx" };
        const understanding = await understandFixture(
          question,
          canonical,
          category === "follow-up" ? FOLLOW_UP_ORIGINAL[language] : undefined,
        );
        expect(understanding.source, `${category}/${language}`).toBe("ai");
        expect(understanding.originalQuestion).toBe(question);
        expect(understanding.normalizedQuestion).toBe(CANONICAL[category].normalizedQuestion);
        expect(understanding.subject).toBe(CANONICAL[category].subject ?? null);
        expect(understanding.intent).toBe(CANONICAL[category].intent ?? null);
        expect(Boolean(understanding.conditional)).toBe(CANONICAL[category].conditional);
        expect(understanding.alternatives ?? []).toEqual(CANONICAL[category].alternatives);

        const reading = await buildNativeReading({
          spreadId: "sentence-3",
          question,
          cardIds: CARDS,
          understanding,
        });
        expect(reading.plan.analysis.normalizedQuestion).toBe(CANONICAL[category].normalizedQuestion);
        const expectedPlanSubject = CANONICAL[category].subject ?? "general";
        expect(reading.plan.analysis.subject).toBe(expectedPlanSubject);
        expect(reading.plan.analysis.intent).toBe(CANONICAL[category].intent ?? null);
        expect(reading.missing).toEqual([]);
        expect(reading.answer.length).toBeGreaterThan(25);
        expect(reading.reading.length).toBeGreaterThan(120);
        if (!baselineReading) baselineReading = reading;
        else {
          expect(reading.answer, `${category}/${language} answer equivalence`).toBe(baselineReading.answer);
          expect(reading.reading, `${category}/${language} reading equivalence`).toBe(baselineReading.reading);
        }
      }
    });
  }

  it("handles anonymized real-world Dutch regression questions and preserves original text", async () => {
    for (const item of REAL_WORLD_DUTCH) {
      const understanding = await understandFixture(item.question, item.canonical, item.originalQuestion);
      expect(understanding.source).toBe("ai");
      expect(understanding.originalQuestion).toBe(item.question);
      expect(understanding.normalizedQuestion).toBe(item.canonical.normalizedQuestion);
      expect(understanding.normalizedQuestion).not.toMatch(/[àâçéèêëîïôûùüÿñ]/i);
      const reading = await buildNativeReading({
        spreadId: "sentence-5",
        question: item.question,
        cardIds: [27, 6, 21, 12, 31],
        understanding,
      });
      expect(reading.plan.analysis.originalQuestion).toBe(item.question);
      expect(reading.plan.analysis.normalizedQuestion).toBe(item.canonical.normalizedQuestion);
      expect(reading.answer.length).toBeGreaterThan(30);
      expect(`${reading.answer}\n${reading.reading}`).not.toMatch(/\b(?:het|een|van|wordt|verhuizen|bespreken)\b/i);
    }
  });

  it("provider rate limits, malformed responses and failure modes fall back without crashing", async () => {
    const question = "Worden we gelukkig in Nederland?";
    const failureModes: { name: string; fetchImpl: typeof fetch; reason: string }[] = [
      {
        name: "429",
        fetchImpl: (async () => new Response("{}", { status: 429 })) as unknown as typeof fetch,
        reason: "provider-rate-limit",
      },
      {
        name: "malformed",
        fetchImpl: (async () => new Response("<html>error</html>", { status: 200 })) as unknown as typeof fetch,
        reason: "provider-invalid-json",
      },
      {
        name: "invalid-schema",
        fetchImpl: (async () => productionLikeResponse({ normalizedQuestion: "", subject: "not-a-subject" })) as unknown as typeof fetch,
        reason: "validation-failed",
      },
      {
        name: "timeout",
        fetchImpl: (async () => {
          throw Object.assign(new Error("aborted"), { name: "AbortError" });
        }) as unknown as typeof fetch,
        reason: "timeout",
      },
    ];
    for (const mode of failureModes) {
      resetQuestionUnderstandingCache();
      const result = await normalizeQuestionWithDeepSeek({ question }, { config: CONFIG, fetchImpl: mode.fetchImpl });
      expect(result.source, mode.name).toBe("native-neutral");
      expect(result.fallback, mode.name).toBe(true);
      expect(result.subject, mode.name).toBeNull();
      expect(result.reason, mode.name).toBe(mode.reason);
      expect(result.originalQuestion, mode.name).toBe(question);
    }
  });
});
