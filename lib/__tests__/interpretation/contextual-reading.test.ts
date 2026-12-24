import { describe, expect, it } from "vitest";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { KNOWLEDGE_BANK, KNOWLEDGE_PROVENANCE } from "@/lib/interpretation/knowledge/bank";
import { resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import { TOPIC_CARDS } from "@/lib/interpretation/card-subjects";
import type { QuestionSubject } from "@/lib/interpretation/schema";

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

describe("knowledge provenance and topic cards", () => {
  it("gives every card a source-compared meaning while pair and house notes are clearly original-contextual", () => {
    for (let id = 1; id <= 36; id += 1) {
      expect(CARD_PROFILES[id]!.sourceIds.length).toBeGreaterThan(0);
      expect(KNOWLEDGE_BANK[`card.${id}`]).toBeTruthy();
      expect(KNOWLEDGE_PROVENANCE.card(CARD_PROFILES[id]!.sourceIds)).toContain("expert review pending");
    }
    expect(KNOWLEDGE_PROVENANCE.pair).toContain("original-contextual");
    expect(KNOWLEDGE_PROVENANCE.pair).toContain("no historical source claim");
    expect(KNOWLEDGE_PROVENANCE.house).toContain("original-contextual");
  });

  it("identifies explicit traditional topic cards without relevance scores", () => {
    expect(TOPIC_CARDS.marriage).toEqual(expect.arrayContaining([25, 24]));
    expect(TOPIC_CARDS.love).toContain(24);
    expect(TOPIC_CARDS.housing).toContain(4);
    expect(TOPIC_CARDS.money).toContain(34);
    expect(TOPIC_CARDS.friendship).toContain(18);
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

  it("preserves draw order for reversed card sequences", async () => {
    const forward = await reading("Will my relationship improve?", [24, 21, 33]);
    const reversed = await reading("Will my relationship improve?", [33, 21, 24]);
    expect(forward.plan.combinations.map((item) => item.cardIds)).not.toEqual(
      reversed.plan.combinations.map((item) => item.cardIds),
    );
    expect(forward.reading).not.toBe(reversed.reading);
  });

  it("keeps a follow-up on the same cards", async () => {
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
