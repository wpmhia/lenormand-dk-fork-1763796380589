import { beforeEach, describe, expect, it } from "vitest";
import {
  canonicalizeQuestionUnderstandingRecord,
  parseQuestionUnderstandingContent,
  parseQuestionUnderstandingResponse,
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  validateQuestionUnderstandingRecord,
} from "@/lib/interpretation/question-understanding";
import {
  normalizeQuestionWithDeepSeek,
  readQuestionUnderstandingConfig,
  resetQuestionUnderstandingCache,
} from "@/lib/question-understanding-service";
import { QUESTION_INTENTS, QUESTION_SUBJECTS } from "@/lib/interpretation/schema";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { validProviderContract } from "./helpers/provider-contract";

const CARDS = [27, 24, 33];
const CONFIG = readQuestionUnderstandingConfig({
  NODE_ENV: "test",
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_MODEL: "deepseek-flash",
});

beforeEach(() => resetQuestionUnderstandingCache());

describe("minimal question-understanding contract matrix", () => {
  it("round-trips the required normalizedQuestion and optional fields through server, browser validator and native reading", async () => {
    const cases = [
      { normalizedQuestion: "Will my relationship improve?", subject: "love", intent: "yes-no" },
      { normalizedQuestion: "Should I send a message to Alex?", subject: "communication", intent: "communication-guidance" },
      { normalizedQuestion: "When will I find work?", subject: "career", intent: "timing" },
      { normalizedQuestion: "What should I do next?", subject: null, intent: "advice" },
      { normalizedQuestion: "Give me a reading.", subject: null, intent: null },
      { normalizedQuestion: "Tell me what you see." },
    ];
    for (const item of cases) {
      resetQuestionUnderstandingCache();
      const understanding = await normalizeQuestionWithDeepSeek(
        { question: item.normalizedQuestion },
        {
          config: CONFIG,
          fetchImpl: async () => new Response(JSON.stringify({
            choices: [{ message: { content: JSON.stringify(item) }, finish_reason: "stop" }],
            usage: { prompt_tokens: 300, completion_tokens: 30 },
          }), { status: 200, headers: { "Content-Type": "application/json" } }),
        },
      );
      expect(understanding.source).toBe("ai");
      expect(understanding.fallback).toBe(false);
      expect(understanding.normalizedQuestion).toBe(item.normalizedQuestion);
      const browser = parseQuestionUnderstandingResponse(item.normalizedQuestion, understanding);
      expect(browser).not.toBeNull();
      const reading = await buildNativeReading({
        spreadId: "sentence-3",
        question: item.normalizedQuestion,
        cardIds: CARDS,
        understanding: browser!,
      });
      expect(reading.answer.length).toBeGreaterThan(20);
      expect(reading.plan.analysis.understood).toBe(Boolean(item.subject || item.intent));
    }
  });

  it("defaults an omitted normalizedQuestion to the original question locally", async () => {
    const question = "Will my relationship improve?";
    const understanding = await normalizeQuestionWithDeepSeek(
      { question },
      {
        config: CONFIG,
        fetchImpl: async () => new Response(JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ subject: "love", intent: "yes-no" }) }, finish_reason: "stop" }],
          usage: { prompt_tokens: 250, completion_tokens: 18 },
        }), { status: 200, headers: { "Content-Type": "application/json" } }),
      },
    );
    expect(understanding.source).toBe("ai");
    expect(understanding.normalizedQuestion).toBe(question);
    expect(understanding.subject).toBe("love");
    expect(understanding.intent).toBe("yes-no");
    const browser = parseQuestionUnderstandingResponse(question, understanding);
    expect(browser?.normalizedQuestion).toBe(question);
  });

  it("accepts every supported subject and intent key", () => {
    for (const subject of QUESTION_SUBJECTS.filter((item) => item !== "general")) {
      const parsed = parseQuestionUnderstandingContent(JSON.stringify({ normalizedQuestion: "Question?", subject, intent: "current" }));
      expect(parsed.ok, subject).toBe(true);
    }
    for (const intent of QUESTION_INTENTS.filter((item) => item !== "general")) {
      const parsed = parseQuestionUnderstandingContent(JSON.stringify({ normalizedQuestion: "Question?", subject: null, intent }));
      expect(parsed.ok, intent).toBe(true);
    }
  });

  it("canonicalises representation drift without deriving meaning from question text", () => {
    const canonical = canonicalizeQuestionUnderstandingRecord({
      normalizedQuestion: ["  Will my communication improve? "],
      subject: ["communication"],
      intent: ["communication-guidance"],
      subjects: ["communication", "love"],
      modality: "Recommendation",
    });
    expect(canonical.normalizedQuestion).toBe("Will my communication improve?");
    expect(canonical.subject).toBe("communication");
    expect(canonical.intent).toBe("communication-guidance");
    expect(canonical.modality).toBe("recommendation");
    const parsed = parseQuestionUnderstandingContent(JSON.stringify(canonical));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.normalizedQuestion).toBe("Will my communication improve?");
      expect(parsed.value.subjects).toEqual(["love"]);
    }
  });

  it("rejects unknown enum values, missing required fields and invalid optional types", () => {
    expect(validateQuestionUnderstandingRecord({ normalizedQuestion: "Q" })).toEqual([]);
    expect(validateQuestionUnderstandingRecord({ subject: "love", intent: "yes-no" })).toEqual([]);
    expect(validateQuestionUnderstandingRecord({})).toEqual(["missing-normalizedQuestion"]);
    const invalidSubject = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({ subject: "astrology" })));
    expect(invalidSubject.ok).toBe(false);
    if (!invalidSubject.ok) expect(invalidSubject.issues).toContain("invalid-subject");

    const invalidIntent = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({ intent: "astrology" })));
    expect(invalidIntent.ok).toBe(false);
    if (!invalidIntent.ok) expect(invalidIntent.issues).toContain("invalid-intent");

    const invalidOptional = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      modality: "not-a-modality",
      temporalOrientation: "sideways",
      propositionDesirability: "awful",
      assumption: "doomed",
    })));
    expect(invalidOptional.ok).toBe(false);
    if (!invalidOptional.ok) {
      expect(invalidOptional.issues).toEqual(expect.arrayContaining([
        "invalid-modality", "invalid-temporalOrientation", "invalid-propositionDesirability", "invalid-assumption",
      ]));
    }
  });

  it("keeps the prompt compact, language-independent and aligned with the minimal contract", () => {
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/normalizedQuestion/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/subject/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/intent/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/semanticRoles/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/negation/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/conditional/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/modality/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/alternatives/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).not.toMatch(/requestedAnswerType|propositionConcepts|propositionText|isProposition|semanticConfidence|missingInformation/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT.split(/\s+/).length).toBeLessThan(160);
  });
});
