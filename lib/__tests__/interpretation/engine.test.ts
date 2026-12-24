import { describe, expect, it } from "vitest";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import { buildInterpretationPlan } from "@/lib/interpretation/engine";
import { classifyPairRelation } from "@/lib/interpretation/engine-relations";
import type { SpreadId } from "@/lib/spread-definitions";

const EXAMPLE = {
  spreadId: "sentence-5" as const,
  question: "Will my relationship improve?",
  cardIds: [24, 21, 33, 2, 25],
  understanding: {
    normalizedQuestion: "Will my relationship improve?",
    subject: "love" as const,
    intent: "yes-no" as const,
    source: "ai" as const,
  },
};

describe("native engine: contextual relations and synthesis", () => {
  it("builds a card-specific reading from the drawn combinations", async () => {
    const reading = await buildNativeReading(EXAMPLE);
    expect(reading.plan.synthesis?.summary).toContain("Heart");
    expect(reading.plan.synthesis?.summary).toContain("Key");
    expect(reading.missing).toEqual([]);
  });

  it("does not derive a verdict from traditional card polarity", () => {
    expect(classifyPairRelation(11, 24, ["attraction"])).toBe("modification");
    expect(classifyPairRelation(35, 21, ["career"])).toBe("modification");
    const desire = buildInterpretationPlan({
      spreadId: "sentence-3",
      question: "How does he desire me?",
      cardIds: [11, 24, 33],
      understanding: { normalizedQuestion: "How does he desire me?", subject: "attraction", intent: "current", source: "ai" },
    });
    expect(desire.plan.direction).not.toBe("unfavourable");
    expect(desire.plan.synthesis?.summary).toMatch(/desire|affection|connection-emotional/);
  });

  it("keeps linked combinations rather than collapsing to one dominant card", () => {
    const reading = buildInterpretationPlan(EXAMPLE);
    expect(reading.plan.synthesis?.evidence.length).toBeGreaterThan(0);
    expect(reading.plan.combinations.length + reading.plan.supporting.length).toBeGreaterThanOrEqual(4);
    expect(reading.plan.synthesis?.summary).toContain("Heart");
  });

  it("produces deterministic readings and section structure", async () => {
    const a = await buildNativeReading(EXAMPLE);
    const b = await buildNativeReading(EXAMPLE);
    expect(b.answer).toBe(a.answer);
    expect(b.reading).toBe(a.reading);
    expect(b.sections).toEqual(a.sections);
    expect(a.sections.length).toBeGreaterThan(0);
  });

  it("works for every spread type with no missing knowledge keys", async () => {
    const cases: { spreadId: SpreadId; cardIds: number[] }[] = [
      { spreadId: "single-card", cardIds: [16] },
      { spreadId: "daily-card", cardIds: [9] },
      { spreadId: "sentence-3", cardIds: [22, 8, 33] },
      { spreadId: "sentence-5", cardIds: [24, 21, 33, 2, 25] },
      { spreadId: "comprehensive", cardIds: [24, 12, 21, 8, 33, 2, 25, 31, 34] },
      { spreadId: "grand-tableau", cardIds: [24, 6, 14, 31, 3, 18, 27, 21, 10, 29, 33, 5, 16, 11, 25, 2, 34, 19, 8, 22, 15, 26, 13, 35, 30, 12, 17, 7, 32, 28, 20, 23, 9, 36, 4, 1] },
    ];
    for (const item of cases) {
      const reading = await buildNativeReading({ ...item, question: "What does the future hold?" });
      expect(reading.missing, item.spreadId).toEqual([]);
      expect(reading.plan.spreadId, item.spreadId).toBe(item.spreadId);
      expect(reading.facts.cards.map((card) => card.cardId), item.spreadId).toEqual(item.cardIds);
      expect(reading.sections.length, item.spreadId).toBeGreaterThan(0);
    }
  });

  it("builds materially different, card-specific answers for the regression spreads", async () => {
    const question = "Will Mahican and I live together in the Netherlands as a family with the children?";
    const understanding = {
      normalizedQuestion: question,
      subject: "family" as const,
      intent: "prediction" as const,
      source: "ai" as const,
    };
    const first = await buildNativeReading({
      spreadId: "comprehensive",
      question,
      cardIds: [27, 29, 1, 8, 11, 2, 35, 4, 18],
      understanding,
    });
    const second = await buildNativeReading({
      spreadId: "comprehensive",
      question,
      cardIds: [10, 28, 3, 21, 30, 34, 26, 7, 1],
      understanding,
    });
    expect(first.answer).not.toBe(second.answer);
    expect(first.answer).toContain("Anchor");
    expect(first.answer).toContain("Whip");
    expect(second.answer).toContain("Ship");
    expect(second.answer).toContain("Snake");
    expect(first.answer).not.toContain("Ship");
    expect(second.answer).not.toContain("Anchor");
    for (const answer of [first.answer, second.answer]) {
      expect(answer).not.toMatch(/come across as|warm but cautious|emotional stance|focusSubject/i);
    }
  });

  it("handles an unrecognised question without inventing a subject", async () => {
    const reading = await buildNativeReading({ spreadId: "sentence-3", question: "How is the weather on Mars?", cardIds: [2, 31, 33] });
    expect(reading.plan.analysis.understood).toBe(false);
    expect(reading.plan.analysis.subject).toBeNull();
    expect(reading.missing).toEqual([]);
  });
});

describe("follow-up readings", () => {
  it("reinterprets the same cards without drawing new ones", async () => {
    const original = await buildNativeReading(EXAMPLE);
    const followUp = await buildFollowUpReading({
      ...EXAMPLE,
      originalQuestion: EXAMPLE.question,
      question: "Should I reach out to them this week?",
      understanding: {
        normalizedQuestion: "Should I reach out to them this week?",
        subject: "love" as const,
        intent: "advice" as const,
        source: "ai" as const,
      },
    });
    expect(followUp.facts.cards.map((card) => card.cardId)).toEqual(original.facts.cards.map((card) => card.cardId));
    expect(followUp.plan.analysis.understood).toBe(true);
    expect(followUp.answer).not.toBe(original.answer);
    expect(followUp.plan.coverage.selected).toBeGreaterThan(0);
  });
});
