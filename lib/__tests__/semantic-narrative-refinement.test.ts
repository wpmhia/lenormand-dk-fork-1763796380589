import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { classifyTriple, isAdverseCard } from "@/lib/interpretation/engine-relations";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { validateResultsNarrative, RESULTS_NARRATIVE_SYSTEM_PROMPT } from "@/lib/interpretation/results-narrative";
import {
  normalizeQuestionWithDeepSeek,
  readQuestionUnderstandingConfig,
  resetQuestionUnderstandingCache,
} from "@/lib/question-understanding-service";
import { validProviderContract } from "./helpers/provider-contract";
import type { QuestionUnderstandingHint } from "@/lib/interpretation/question-understanding";

const CONFIG = readQuestionUnderstandingConfig({
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_MODEL: "deepseek-flash",
});

const POSSIBILITY_HINT: QuestionUnderstandingHint = {
  normalizedQuestion: "Could my relationship improve?",
  originalQuestion: "Could my relationship improve?",
  subject: "love",
  subjects: ["love"],
  intent: "yes-no",
  intents: ["yes-no"],
  requestedAnswerType: "yes-no",
  semanticTarget: "state",
  propositionText: "the relationship could improve",
  propositionKind: "state",
  isProposition: true,
  propositionDesirability: "desirable",
  propositionConcepts: ["relationship", "improvement"],
  modality: "possibility",
  temporalOrientation: "future",
  temporalAspect: "transition",
  uncertain: false,
  negation: false,
  conditional: false,
  entities: [{ text: "Alex", type: "person" }],
  semanticRoles: null,
  semanticConfidence: 0.9,
};

function completion(content: string) {
  return new Response(
    JSON.stringify({ choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 100, completion_tokens: 50 } }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

describe("modality: possibility versus prediction", () => {
  it("does not turn an unsettled possibility question into a negative answer", async () => {
    const possibility = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Could my relationship improve?",
      cardIds: [1, 3, 5],
      understanding: POSSIBILITY_HINT,
    });
    expect(possibility.plan.answerShape?.modality).toBe("possibility");
    expect(possibility.plan.answerShape?.possibility).toBe(true);
    expect(possibility.plan.proposition.support).toBe("unclear");
    expect(possibility.answer).not.toMatch(/^no\b/i);
    expect(possibility.answer).not.toMatch(/will not|not possible|impossible/i);
    expect(possibility.answer).toMatch(/open|possible/i);

    const prediction = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will my relationship improve?",
      cardIds: [1, 3, 5],
      understanding: {
        ...POSSIBILITY_HINT,
        normalizedQuestion: "Will my relationship improve?",
        originalQuestion: "Will my relationship improve?",
        requestedAnswerType: "prediction",
        intent: "prediction",
        intents: ["prediction", "future"],
        modality: "prediction",
        propositionText: "the relationship will improve",
      },
    });
    expect(prediction.plan.answerShape?.modality).toBe("prediction");
    expect(prediction.plan.answerShape?.possibility).toBe(false);
    expect(prediction.plan.answerShape?.mode).toBe("prediction");
    expect(prediction.answer).not.toBe(possibility.answer);
  });

  it("keeps the same possibility semantics for equivalent English, Dutch and Danish questions", async () => {
    const variants = [
      { language: "English", question: "Could my relationship improve?" },
      { language: "Dutch", question: "Zou mijn relatie kunnen verbeteren?" },
      { language: "Danish", question: "Kunne mit forhold forbedre sig?" },
    ];
    const answers: string[] = [];
    for (const variant of variants) {
      const parsed = await buildNativeReading({
        spreadId: "sentence-3",
        question: variant.question,
        cardIds: [1, 3, 5],
        understanding: {
          ...POSSIBILITY_HINT,
          language: variant.language,
          isEnglish: variant.language === "English",
          originalQuestion: variant.question,
        },
      });
      expect(parsed.plan.analysis.modality, variant.language).toBe("possibility");
      expect(parsed.plan.answerShape?.mode, variant.language).toBe("yes-no");
      expect(parsed.answer, variant.language).not.toMatch(/^no\b/i);
      expect(parsed.answer, variant.language).toMatch(/^[A-Za-z].*\./s);
      answers.push(parsed.answer);
    }
    expect(new Set(answers).size).toBe(1);
  });
});

describe("obstruction and fragile renewal synthesis", () => {
  it("does not describe a supportive card as contributing to obstruction pressure", async () => {
    const ids = [6, 4, 1];
    expect(ids.map((id) => CARD_PROFILES[id]!.polarity)).toEqual(["challenging", "supportive", "neutral"]);
    expect(ids.map((id) => isAdverseCard(CARD_PROFILES[id]!))).toEqual([true, false, false]);
    expect(classifyTriple(ids).relation).toBe("triple-compounds");
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will this situation improve?",
      cardIds: ids,
      understanding: {
        normalizedQuestion: "Will this situation improve?",
        subject: "development",
        subjects: ["development"],
        requestedAnswerType: "yes-no",
        intent: "yes-no",
        intents: ["yes-no"],
        isProposition: false,
        propositionDesirability: "neutral",
        propositionConcepts: [],
        uncertain: false,
        negation: false,
        conditional: false,
      } as never,
    });
    const plan = reading.plan;
    expect(plan.synthesis?.kind).toBe("obstruction");
    expect(plan.synthesis?.summary).not.toMatch(/Clouds.*House|House.*Clouds/i);
    expect(plan.synthesis?.summary).toMatch(/Clouds/);
    expect(`${reading.answer}\n${reading.reading}`).toContain("House");
  });

  it("classifies unresolved adversity followed by genuine renewal as fragile renewal, not favourable resolution", async () => {
    const ids = [6, 8, 13];
    const semantics = classifyTriple(ids);
    expect(semantics.relation).toBe("triple-fragile-renewal");
    expect(semantics.direction).toBe("mixed");
    expect(semantics.renewalAt).toBe(2);
    expect(semantics.adverseAt).toEqual([0, 1]);
    expect(semantics.hasResolution).toBe(false);
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will the romance renew after this difficult chapter?",
      cardIds: ids,
      understanding: {
        normalizedQuestion: "Will the romance renew after this difficult chapter?",
        subject: "love",
        subjects: ["love"],
        intent: "yes-no",
        intents: ["yes-no", "future"],
        requestedAnswerType: "yes-no",
        semanticTarget: "relationship",
        propositionText: "the romance will renew",
        propositionKind: "event",
        isProposition: true,
        propositionDesirability: "desirable",
        propositionConcepts: ["romance", "renewal"],
        modality: "prediction",
        temporalOrientation: "future",
        uncertain: false,
        negation: false,
        conditional: false,
      } as never,
    });
    expect(reading.plan.direction).not.toBe("favourable");
    expect(reading.plan.synthesis?.kind).toBe("mixed");
    const text = `${reading.answer}\n${reading.reading}`;
    expect(text).toMatch(/Child|fragile|beginning|opening/i);
    expect(text).not.toMatch(/resolution is sustained|fully resolved/i);
  });
});

describe("targeted provider repair for incomplete proposition contracts", () => {
  it("repairs missing proposition concepts and vague desirability with one targeted provider call", async () => {
    resetQuestionUnderstandingCache();
    let calls = 0;
    const result = await normalizeQuestionWithDeepSeek(
      { question: "Will my relationship improve?" },
      {
        config: CONFIG,
        fetchImpl: async (_url, init) => {
          calls += 1;
          if (calls === 1) {
            return completion(JSON.stringify(validProviderContract({
              isProposition: true,
              propositionText: "the relationship will improve",
              propositionConcepts: [],
              propositionDesirability: "neutral",
            })));
          }
          const body = JSON.parse(String(init?.body ?? "{}"));
          expect(body.messages?.[0]?.content).toMatch(/repai/i);
          return completion(JSON.stringify({
            propositionConcepts: ["relationship", "improvement"],
            propositionDesirability: "desirable",
          }));
        },
      },
    );
    expect(calls).toBe(2);
    expect(result.source).toBe("ai");
    expect(result.propositionConcepts).toEqual(["relationship", "improvement"]);
    expect(result.propositionDesirability).toBe("desirable");
  });

  it("keeps the validated contract and does not loop when the single repair call fails", async () => {
    resetQuestionUnderstandingCache();
    let calls = 0;
    const result = await normalizeQuestionWithDeepSeek(
      { question: "Will my relationship improve?" },
      {
        config: CONFIG,
        fetchImpl: async () => {
          calls += 1;
          if (calls === 1) {
            return completion(JSON.stringify(validProviderContract({
              propositionConcepts: [],
              propositionDesirability: "neutral",
            })));
          }
          return completion("not json");
        },
      },
    );
    expect(calls).toBe(2);
    expect(result.source).toBe("ai");
    expect(result.fallback).toBe(false);
    expect(result.propositionConcepts).toEqual([]);
    expect(result.propositionDesirability).toBe("neutral");
  });
});

describe("narrative voice and contradiction validation", () => {
  const context = {
    support: "mixed" as const,
    direction: "mixed" as const,
    analysis: POSSIBILITY_HINT as never,
  };

  it("describes a warm, discreet, non-mechanical narrative voice and modality fidelity", () => {
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/warm, elegant, discreet and emotionally engaging/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/avoid repetitive paragraphs, mechanical card definitions/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/possibility question asks whether something can happen/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/never turn an unsettled or unclear possibility into a flat negative/i);
  });

  it("rejects certainty overreach on mixed or unclear propositions and possibility negatives", () => {
    const overreach = validateResultsNarrative(
      { answer: "It will definitely work out. The cards show a clear yes.", reading: "The spread is mixed, with an opening and a difficulty held together in the situation you asked about." },
      context,
    );
    expect(overreach.ok).toBe(false);
    if (!overreach.ok) {
      expect(overreach.issues).toEqual(
        expect.arrayContaining(["overstates-unsettled-proposition"]),
      );
    }
    const negativePossibility = validateResultsNarrative(
      { answer: "No, it cannot happen. The cards show resistance.", reading: "The spread shows an opening and a difficulty together, so the outcome remains open rather than settled." },
      { support: "unclear", direction: "unclear", analysis: POSSIBILITY_HINT as never },
    );
    expect(negativePossibility.ok).toBe(false);
    if (!negativePossibility.ok) expect(negativePossibility.issues).toContain("contradicts-possibility-modality");
  });

  it("rejects unsupported factual claims and reversed semantic roles", () => {
    const factual = validateResultsNarrative(
      { answer: "She is definitely lying to you. The cards show mistrust.", reading: "The spread describes guardedness and a need for open conversation without proving any private act." },
      { support: "unclear", direction: "unclear" },
    );
    expect(factual.ok).toBe(false);
    if (!factual.ok) expect(factual.issues).toContain("unsupported-factual-claim");

    const roles = validateResultsNarrative(
      { answer: "Alex told you the truth. The cards describe a careful conversation.", reading: "The spread describes a direct exchange and a measured approach to the question you asked." },
      {
        support: "mixed",
        direction: "mixed",
        analysis: {
          ...POSSIBILITY_HINT,
          modality: "recommendation",
          semanticRoles: { actor: "the querent", recipient: "Alex", action: "tell Alex", purpose: null, temporalContext: null, outcome: null },
        } as never,
      },
    );
    expect(roles.ok).toBe(false);
    if (!roles.ok) expect(roles.issues).toContain("role-contradiction");
  });
});
