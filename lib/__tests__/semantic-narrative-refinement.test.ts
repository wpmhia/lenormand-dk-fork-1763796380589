import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { classifyTriple, isAdverseCard } from "@/lib/interpretation/engine-relations";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { RESULTS_NARRATIVE_SYSTEM_PROMPT } from "@/lib/interpretation/results-narrative";
import type { QuestionUnderstandingHint } from "@/lib/interpretation/question-understanding";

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

describe("narrative rewrite prompt preserves meaning without local interpretation", () => {
  it("instructs DeepSeek to edit only fluency, warmth and readability and return plain text", () => {
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/fluency, warmth and readability/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/without changing the meaning, conclusion, uncertainty/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/personal names/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/Do not interpret the cards/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/independent conclusion/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/plain text only/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/No JSON/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).not.toMatch(/two or three sentences/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).not.toMatch(/warm, elegant, discreet and emotionally engaging/i);
  });

  it("keeps the native engine answer unchanged when the rewrite is unavailable", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Could my relationship improve?",
      cardIds: [1, 3, 5],
      understanding: POSSIBILITY_HINT,
    });
    expect(reading.answer).toMatch(/open|possible/i);
    expect(reading.answer).not.toMatch(/^no\b/i);
  });
});
