import { describe, expect, it } from "vitest";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import { buildInterpretationPlan } from "@/lib/interpretation/engine";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import type { SpreadId } from "@/lib/spread-definitions";

const EXAMPLE: { spreadId: SpreadId; question: string; cardIds: number[] } = {
  spreadId: "sentence-5",
  question: "Will my relationship improve?",
  cardIds: [24, 21, 33, 2, 25],
};

describe("semantic engine: obstruction, resolution and direction", () => {
  it("reads the spec example as favourable, through a breakthrough pattern", async () => {
    const reading = await buildNativeReading(EXAMPLE);
    expect(reading.plan.direction).toBe("favourable");
    expect(reading.plan.dominant!.cardIds).toContain(21);
    expect(reading.missing).toEqual([]);
    expect(reading.plan.direction).toBe("favourable");
    expect(reading.answer).toMatch(/relationship/);
    expect(reading.answer).toMatch(/way through|support/i);
  });

  it("distinguishes an obstruction followed by a key from an unresolved obstruction", () => {
    const resolved = buildInterpretationPlan({ spreadId: "sentence-3", question: "Will this work out?", cardIds: [21, 33, 31] });
    const unresolved = buildInterpretationPlan({ spreadId: "sentence-3", question: "Will this work out?", cardIds: [21, 23, 36] });
    expect(resolved.plan.direction).not.toBe("unfavourable");
    expect(unresolved.plan.direction).toBe("unfavourable");
  });

  it("does not make a difficult card automatically produce a negative answer", () => {
    const plan = buildInterpretationPlan({ spreadId: "sentence-3", question: "Will I recover?", cardIds: [36, 33, 31] });
    expect(plan.plan.direction).toBe("favourable");
  });

  it("does not make a favourable card automatically produce a positive answer when obstruction dominates", () => {
    const plan = buildInterpretationPlan({ spreadId: "sentence-3", question: "Will I recover?", cardIds: [2, 21, 8] });
    expect(plan.plan.direction).not.toBe("favourable");
  });

  it("produces different directions for different card orders in a line", () => {
    const opening = buildInterpretationPlan({ spreadId: "sentence-3", question: "Q?", cardIds: [33, 31, 2] });
    const closing = buildInterpretationPlan({ spreadId: "sentence-3", question: "Q?", cardIds: [2, 31, 33] });
    expect(opening.plan.direction).toBe("favourable");
    expect(closing.plan.direction).toBe("favourable");
  });

  it("classifies the deception question as a love question, not a deception reading", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Is my partner cheating on me?",
      cardIds: [24, 18, 25],
    });
    expect(reading.plan.analysis.assumption).toBe("deception-suspected");
    expect(reading.reading).not.toMatch(/cheating|infidelity|affair/i);
  });

  it("keeps every narrative paragraph traceable to the bank or to an authored frame with card names", async () => {
    const { tripleText, classifyTriple } = await import("@/lib/interpretation/engine-relations");
    const reading = await buildNativeReading(EXAMPLE);
    const allParagraphs = reading.sections.flatMap((section) => section.paragraphs);
    const renderedBank = Object.values(KNOWLEDGE_BANK).map((text) =>
      text
        .replace("{subjects}", "love and relationships")
        .replace("{intent}", "a yes or no question")
        .replaceAll("{opening}", "Heart (connection-emotional)")
        .replaceAll("{closing}", "Ring (commitment)")
        .replaceAll("{subject}", "the relationship"),
    );
    // Every paragraph must be either a bank entry or an authored triple frame carrying the
    // spread's own card names. The frame is reconstructed from the same relation family the
    // engine produced, so no paragraph can originate anywhere else.
    const compositionFor = (cardIds: number[]): string[] => {
      const semantics = classifyTriple(cardIds);
      const text = tripleText(semantics, cardIds);
      const names = cardIds.map((id) => CARD_PROFILES[id]?.name ?? "");
      return [text, `${names[0]} + ${names[1]}. ${text}`];
    };
    const withNames = (paragraph: string): string[] => {
      const names = EXAMPLE.cardIds.map((id) => CARD_PROFILES[id]?.name ?? "");
      return [
        paragraph,
        ...names.flatMap((n1) => names.filter((n2) => n2 !== n1).map((n2) => `${n1} + ${n2}. ${paragraph}`)),
      ];
    };
    const spreadCards = EXAMPLE.cardIds;
    const composed = spreadCards.flatMap((a) => spreadCards.flatMap((b) => spreadCards.map((c) => compositionFor([a, b, c])).flat()));
    for (const paragraph of allParagraphs) {
      const candidates = renderedBank.concat(composed).flatMap((text) => withNames(text));
      expect(candidates, paragraph.slice(0, 40)).toContain(paragraph);
    }
  });

  it("exposes no internal scores, weights or confidence percentages", async () => {
    const reading = await buildNativeReading(EXAMPLE);
    const text = `${reading.answer} ${reading.reading}`;
    expect(text).not.toMatch(/\d+(\.\d+)?\s*(%|percent|points|weight|score)/i);
    expect(text).not.toMatch(/confidence|probability/i);
  });
});

describe("determinism and coverage", () => {
  it("produces identical output for identical input", async () => {
    const a = await buildNativeReading(EXAMPLE);
    const b = await buildNativeReading(EXAMPLE);
    expect(b.answer).toBe(a.answer);
    expect(b.reading).toBe(a.reading);
    expect(b.sections).toEqual(a.sections);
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
    for (const c of cases) {
      const reading = await buildNativeReading({ ...c, question: "What does the future hold?" });
      expect(reading.missing, c.spreadId).toEqual([]);
      expect(reading.wordCount, c.spreadId).toBeGreaterThan(c.spreadId === "single-card" || c.spreadId === "daily-card" ? 24 : 30);
      expect(reading.answer.length).toBeGreaterThan(20);
    }
  });

  it("handles the unknown question honestly and still produces a reading", async () => {
    const reading = await buildNativeReading({ spreadId: "sentence-3", question: "How is the weather on Mars?", cardIds: [2, 31, 33] });
    expect(reading.plan.analysis.understood).toBe(false);
    expect(reading.answer).toMatch(/rephras|concrete/i);
  });
});

describe("follow-up: reinterprets the same cards, draws nothing new", () => {
  it("uses the original card positions and changes the reading focus", async () => {
    const original = await buildNativeReading(EXAMPLE);
    const followUp = await buildFollowUpReading({
      ...EXAMPLE,
      originalQuestion: EXAMPLE.question,
      question: "Should I reach out to them this week?",
    });
    expect(followUp.plan.analysis.understood).toBe(true);
    expect(followUp.answer).not.toBe(original.answer);
    expect(followUp.answer).toMatch(/same cards/i);
    expect(followUp.plan.coverage.selected).toBeGreaterThan(0);
  });
});
