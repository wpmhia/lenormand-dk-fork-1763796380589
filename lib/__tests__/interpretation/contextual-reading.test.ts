import { describe, expect, it } from "vitest";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import { interpretPairContext } from "@/lib/interpretation/contextual";
import { CARD_CONTEXT, contextualMeaning, meaningDomain } from "@/lib/interpretation/knowledge/context";
import { resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import type { QuestionSubject } from "@/lib/interpretation/schema";

const DOMAINS: QuestionSubject[] = [
  "love", "marriage", "attraction", "communication", "family", "friendship", "career",
  "business", "money", "housing", "education", "travel", "development", "health", "decisions",
];

async function reading(
  question: string,
  cardIds: number[],
  spreadId: "sentence-3" | "sentence-5" | "single-card" | "comprehensive" | "grand-tableau" = "sentence-3",
  subject: QuestionSubject = "love",
  intent: "yes-no" | "current" | "future" | "advice" = "yes-no",
) {
  return buildNativeReading({
    spreadId,
    question,
    cardIds,
    understanding: { normalizedQuestion: question, subject, intent, source: "ai" },
  });
}

describe("contextual card meanings", () => {
  it("gives every card a structured meaning in every life domain", () => {
    for (let id = 1; id <= 36; id += 1) {
      expect(CARD_CONTEXT[id], `card ${id}`).toBeDefined();
      for (const subject of ["general", ...DOMAINS] as (QuestionSubject | "general")[]) {
        const meaning = contextualMeaning(id, subject === "general" ? "general" : meaningDomain(subject));
        expect(meaning.noun, `${id}/${subject} noun`).toBeTruthy();
        expect(meaning.clause, `${id}/${subject} clause`).toBeTruthy();
      }
    }
  });

  it("keeps traditional pair meaning stable across life domains while application changes", () => {
    const love = interpretPairContext(14, 19, "continuation", "relationships");
    const career = interpretPairContext(14, 19, "continuation", "career");
    expect(love.text).toBe(career.text);
    expect(love.text).toBe(interpretPairContext(14, 19, "continuation", "relationships").text);
    expect(love.provenance).not.toBe(career.provenance);
    expect(love.provenance).toContain("love and relationships");
    expect(career.provenance).toContain("work and career");
  });
});

describe("controlled readings: question, cards and spread change the result", () => {
  it("reads the same cards differently for love and career questions", async () => {
    const love = await reading("Will my relationship improve?", [14, 19, 16, 35, 31], "sentence-5", "love");
    const career = await reading("Will my career improve?", [14, 19, 16, 35, 31], "sentence-5", "career");
    expect(love.reading).not.toBe(career.reading);
    expect(love.answer).not.toBe(career.answer);
  });

  it("reads the same question differently when the cards change", async () => {
    const bright = await reading("Will my relationship improve?", [2, 31, 33]);
    const heavy = await reading("Will my relationship improve?", [21, 23, 36]);
    expect(bright.reading).not.toBe(heavy.reading);
    expect(bright.answer).not.toBe(heavy.answer);
    expect(bright.answer).toContain("Clover");
    expect(heavy.answer).toContain("Mountain");
  });

  it("reads reversed card sequences differently", async () => {
    const forward = await reading("Will my relationship improve?", [24, 21, 33]);
    const reversed = await reading("Will my relationship improve?", [33, 21, 24]);
    expect(forward.plan.combinations.map((item) => item.relation)).not.toEqual(
      reversed.plan.combinations.map((item) => item.relation),
    );
    expect(forward.reading).not.toBe(reversed.reading);
  });

  it("keeps a follow-up on the same cards and inherits context", async () => {
    const original = await reading("Will my relationship improve?", [24, 21, 33, 2, 25], "sentence-5");
    const followUp = await buildFollowUpReading({
      spreadId: "sentence-5",
      question: "What stands in the way?",
      originalQuestion: "Will my relationship improve?",
      cardIds: [24, 21, 33, 2, 25],
      understanding: {
        normalizedQuestion: "What stands in the way?",
        subject: "love",
        intent: "obstacles",
        source: "ai",
      },
    });
    expect(followUp.plan.analysis.subject).toBe("love");
    expect(followUp.facts.cards.map((card) => card.cardId)).toEqual(original.facts.cards.map((card) => card.cardId));
    expect(followUp.answer).not.toBe(original.answer);
  });
});

describe("authoritative analysis and manual correction", () => {
  it("uses one consistent analysis when a manual focus resolves an unknown question", async () => {
    const result = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How is the weather on Mars?",
      cardIds: [2, 31, 33],
      focus: { subject: "money", intent: "yes-no" },
    });
    expect(result.plan.analysis.subject).toBe("money");
    expect(result.plan.analysis.intent).toBe("yes-no");
    expect(result.plan.analysis.understood).toBe(true);
  });

  it("changes only the corrected dimension in a partial manual focus", () => {
    const base = resolveQuestionAnalysis("What should I do about my neighbour?");
    const corrected = resolveQuestionAnalysis("What should I do about my neighbour?", {
      focus: { subject: "housing" },
    });
    expect(corrected.subject).toBe("housing");
    expect(corrected.intent).toBe(base.intent);
  });
});
