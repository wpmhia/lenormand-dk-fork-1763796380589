import { describe, expect, it, beforeEach } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { routeQuestion, resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import { buildEditorialBrief } from "@/lib/editorial/brief";
import { enhanceReadingWithEditorial } from "@/lib/editorial/service";
import { resetEditorialCache } from "@/lib/editorial/cache";
import { resetEditorialMetrics } from "@/lib/editorial/metrics";
import { validateEditorialResponse } from "@/lib/editorial/validation";

/**
 * The release-critical question: relationship context, communication, emotional closeness, future
 * development and the visit as temporal context. It must never be classified as an unrecognised
 * general question. The native reading and the optional AI-edited reading are both evaluated.
 */
const QUESTION =
  "How will communication and emotional closeness between Mahican and me develop over the coming weeks, particularly after her visit to Denmark?";

// Existing Grand Tableau fixture (the 36-card reference spread used by the interpretation tests).
const GRAND_TABLEAU_FIXTURE = [
  24, 6, 14, 31, 3, 18, 27, 21, 10, 29, 33, 5, 16, 11, 25, 2, 34, 19, 8, 22,
  15, 26, 13, 35, 30, 12, 17, 7, 32, 28, 20, 23, 9, 36, 4, 1,
];

process.env.EDITORIAL_AI_ENABLED = "true";
process.env.DEEPSEEK_API = "test-key";
process.env.DEEPSEEK_MODEL = "deepseek-flash";

const ENHANCED = JSON.stringify({
  answer:
    "Communication and emotional closeness between you and Mahican look set to open up over the coming weeks, with her visit to Denmark as relevant context rather than a fixed turning point.",
  reading:
    "The spread places communication and emotional closeness at the centre of the question. The stronger cards support a clearer exchange and warmer contact, while the heavier indications mark the moments where distance or uncertainty needs to be named rather than avoided. Read as a whole, the cards describe a developing connection rather than a guaranteed outcome, and they cannot establish another person's private thoughts.",
});

beforeEach(() => {
  resetEditorialCache();
  resetEditorialMetrics();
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

  it("builds a compact evidence-grounded brief for the Grand Tableau within the hard token cap", async () => {
    const native = await buildNativeReading({
      spreadId: "grand-tableau",
      question: QUESTION,
      cardIds: GRAND_TABLEAU_FIXTURE,
    });
    const brief = buildEditorialBrief(
      {
        question: QUESTION,
        spreadId: "grand-tableau",
        cardIds: GRAND_TABLEAU_FIXTURE,
        native: {
          answer: native.answer,
          reading: native.reading,
          direction: native.plan.direction,
          subjects: native.plan.analysis.subjects,
          intents: native.plan.analysis.intents,
          temporalContext: native.plan.analysis.temporalContext ?? null,
          timeframe: native.plan.analysis.timeframe ?? null,
        },
      },
      800,
    );
    expect(brief.withinBudget).toBe(true);
    expect(brief.inputTokens).toBeLessThanOrEqual(850);
    expect(brief.user).toContain(QUESTION);
    expect(brief.user).toContain("temporalContext=her visit to Denmark");
    expect(brief.user).toContain("NATIVE ANSWER");
    expect(brief.user).toContain("NATIVE READING");
  });

  it("compares native and AI-enhanced readings and falls back to native on provider or validation failure", async () => {
    const native = await buildNativeReading({
      spreadId: "grand-tableau",
      question: QUESTION,
      cardIds: GRAND_TABLEAU_FIXTURE,
    });
    const input = {
      question: QUESTION,
      spreadId: "grand-tableau" as const,
      cardIds: GRAND_TABLEAU_FIXTURE,
      native: {
        answer: native.answer,
        reading: native.reading,
        direction: native.plan.direction,
        subjects: native.plan.analysis.subjects,
        intents: native.plan.analysis.intents,
        temporalContext: native.plan.analysis.temporalContext ?? null,
        timeframe: native.plan.analysis.timeframe ?? null,
      },
    };

    const enhanced = await enhanceReadingWithEditorial(input, {
      fetchImpl: async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: ENHANCED } }], usage: { prompt_tokens: 712, completion_tokens: 154 } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    });
    expect(enhanced.enhanced).toBe(true);
    expect(enhanced.fallback).toBe(false);
    expect(enhanced.reading.answer).toMatch(/communication/i);
    expect(enhanced.reading.answer).toMatch(/closeness/i);
    expect(enhanced.reading.answer).toMatch(/coming weeks/i);
    expect(enhanced.reading.answer).toMatch(/visit to Denmark/i);
    expect(enhanced.reading.answer).not.toBe(native.answer);

    const brief = buildEditorialBrief(input, 800);
    expect(validateEditorialResponse(enhanced.reading, brief).ok).toBe(true);

    resetEditorialCache();
    const fallback = await enhanceReadingWithEditorial(input, {
      fetchImpl: async () => {
        throw new Error("provider unavailable");
      },
    });
    expect(fallback.enhanced).toBe(false);
    expect(fallback.fallback).toBe(true);
    expect(fallback.reading).toEqual({ answer: native.answer, reading: native.reading });
  });
});
