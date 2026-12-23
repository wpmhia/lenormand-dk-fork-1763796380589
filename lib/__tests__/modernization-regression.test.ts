import { describe, expect, it, beforeEach } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { routeQuestion, resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import {
  normalizeQuestionWithDeepSeek,
  readQuestionUnderstandingConfig,
  resetQuestionUnderstandingCache,
  resetQuestionUnderstandingMetrics,
} from "@/lib/question-understanding-service";
import { validProviderContract } from "./helpers/provider-contract";

/**
 * The release-critical question: relationship context, communication, emotional closeness, future
 * development and the visit as temporal context. It must never be classified as an unrecognised
 * general question. The final answer is always produced by the native engine and NLG; DeepSeek
 * only supplies structured question context.
 */
const QUESTION =
  "How will communication and emotional closeness between Nova and me develop over the coming weeks, particularly after her visit to Denmark?";

const GRAND_TABLEAU_FIXTURE = [
  24, 6, 14, 31, 3, 18, 27, 21, 10, 29, 33, 5, 16, 11, 25, 2, 34, 19, 8, 22,
  15, 26, 13, 35, 30, 12, 17, 7, 32, 28, 20, 23, 9, 36, 4, 1,
];

const ENABLED = readQuestionUnderstandingConfig({
  NODE_ENV: "test",
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_MODEL: "deepseek-flash",
});

const UNDERSTANDING_CONTENT = JSON.stringify(validProviderContract({
  language: "en",
  isEnglish: true,
  normalizedQuestion: QUESTION,
  semanticTarget: "situation",
  propositionText: QUESTION,
  propositionKind: "event",
  subject: "love",
  subjects: ["love", "communication"],
  intent: "prediction",
  intents: ["prediction", "future"],
  requestedAnswerType: "prediction",
  temporalOrientation: "future",
  temporalAspect: "transition",
  temporalContext: "her visit to Denmark",
  timeframe: "over the coming weeks",
  referencedEvents: ["her visit to Denmark"],
  implicitSubjects: ["communication"],
  semanticConfidence: 0.93,
  modality: "prediction",
  isProposition: false,
  propositionDesirability: "neutral",
  propositionConcepts: [],
  actionPhrase: null,
  actionStance: "none",
  entities: [{ text: "Nova", type: "person" }, { text: "Denmark", type: "place" }],
}));

beforeEach(() => {
  resetQuestionUnderstandingCache();
  resetQuestionUnderstandingMetrics();
});

describe("mandatory regression: communication and emotional closeness after the Denmark visit", () => {
  it("recognises the relationship context, communication, emotional closeness, future development and visit context", () => {
    const analysis = routeQuestion(QUESTION);
    expect(analysis.subject).toBe("love");
    expect(analysis.subjects).toContain("love");
    expect(analysis.subjects).toContain("communication");
    expect(analysis.subjects).not.toContain("travel");
    expect(analysis.understood).toBe(true);
    expect(analysis.ambiguous).toBe(false);
    expect(analysis.intent).toBe("prediction");
    expect(analysis.intents).toContain("future");
    expect(analysis.temporalContext).toMatch(/visit to Denmark/i);
    expect(analysis.timeframe).toMatch(/coming weeks/i);

    const resolved = resolveQuestionAnalysis(QUESTION);
    expect(resolved.understood).toBe(true);
    expect(resolved.subject).toBe("love");
    expect(resolved.subjects).toContain("communication");
  });

  it("answers the actual question in the native Grand Tableau reading with no unrecognised-question fallback", async () => {
    const reading = await buildNativeReading({
      spreadId: "grand-tableau",
      question: QUESTION,
      cardIds: GRAND_TABLEAU_FIXTURE,
      significatorPreference: "both",
    });

    expect(reading.plan.analysis.understood).toBe(true);
    expect(reading.plan.analysis.subject).toBe("love");
    expect(reading.plan.analysis.subjects).toContain("communication");
    expect(reading.plan.analysis.temporalContext).toMatch(/visit to Denmark/i);
    expect(reading.plan.analysis.timeframe).toMatch(/coming weeks/i);
    expect(reading.answer).toMatch(/communication/i);
    expect(reading.answer).toMatch(/closeness/i);
    expect(reading.answer).toMatch(/coming weeks/i);
    expect(reading.answer).toMatch(/visit to Denmark/i);
    expect(reading.answer).not.toMatch(/rephras/i);
    expect(`${reading.answer}\n${reading.reading}`).not.toMatch(/the difficulty holds its place|without relief/i);
    expect(reading.reading).toMatch(/Denmark/i);
  });

  it("passes DeepSeek context directly into the native engine and produces the final reading natively", async () => {
    let providerBody = "";
    const understanding = await normalizeQuestionWithDeepSeek(
      { question: QUESTION },
      {
        config: ENABLED,
        fetchImpl: async (_url, init) => {
          providerBody = String(init?.body ?? "");
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: UNDERSTANDING_CONTENT } }],
              usage: { prompt_tokens: 300, completion_tokens: 90 },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        },
      },
    );
    expect(understanding.source).toBe("ai");
    expect(understanding.normalizedQuestion).toBe(QUESTION);
    expect(understanding.meta?.providerCalled).toBe(true);
    // The provider receives only the question and structured-output instructions, never cards,
    // a spread, reading text or a request to interpret.
    expect(providerBody).toContain(QUESTION);
    expect(providerBody).not.toContain("cardIds");
    expect(providerBody).not.toContain("spreadId");
    expect(providerBody).not.toContain("Grand Tableau");
    expect(providerBody).not.toContain("Heart");

    const reading = await buildNativeReading({
      spreadId: "grand-tableau",
      question: QUESTION,
      cardIds: GRAND_TABLEAU_FIXTURE,
      understanding,
    });
    expect(reading.plan.analysis.subject).toBe("love");
    expect(reading.plan.analysis.subjects).toEqual(["love", "communication"]);
    expect(reading.plan.analysis.temporalContext).toBe("her visit to Denmark");
    expect(reading.plan.analysis.timeframe).toBe("over the coming weeks");
    expect(reading.plan.analysis.normalizedQuestion).toContain("Nova");
    expect(reading.plan.analysis.temporalContext).toBe("her visit to Denmark");
    expect(reading.answer).toMatch(/communication/i);
    expect(reading.answer).toMatch(/closeness/i);
    expect(reading.answer).toMatch(/coming weeks/i);
    expect(reading.answer).toMatch(/visit to Denmark/i);
  });

  it("falls back neutrally when the provider fails and makes no second editorial call", async () => {
    const understanding = await normalizeQuestionWithDeepSeek(
      { question: QUESTION },
      {
        config: ENABLED,
        fetchImpl: async () => {
          throw new Error("provider unavailable");
        },
      },
    );
    expect(understanding.source).toBe("native-neutral");
    expect(understanding.fallback).toBe(true);
    expect(understanding.subject).toBeNull();
    expect(understanding.meta?.providerCalled).toBe(true);
  });
});
