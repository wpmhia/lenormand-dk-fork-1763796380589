import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { SPREAD_GEOMETRY } from "@/lib/grid-relations";
import type { SpreadId } from "@/lib/spread-definitions";

/** Large-scale property sweeps over randomly generated valid spreads. */

const SPREAD_CASES: { spreadId: SpreadId; count: number }[] = [
  { spreadId: "single-card", count: 1 },
  { spreadId: "daily-card", count: 1 },
  { spreadId: "sentence-3", count: 3 },
  { spreadId: "sentence-5", count: 5 },
  { spreadId: "comprehensive", count: 9 },
  { spreadId: "grand-tableau", count: 36 },
];

function shuffledDeck(): number[] {
  const deck = Array.from({ length: 36 }, (_, i) => i + 1);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

const QUESTIONS = [
  "Will my relationship improve?",
  "Should I change jobs?",
  "What is happening with my money?",
  "Does she love me?",
  "What does the future hold for my family?",
  "How is the weather on Mars?",
];

describe("property: random valid spreads", () => {
  it("produces a valid, complete plan for every random spread", async () => {
    for (const { spreadId, count } of SPREAD_CASES) {
      await fc.assert(
        fc.asyncProperty(fc.nat(4), async (seed) => {
          const deck = shuffledDeck();
          const cardIds = deck.slice(0, count);
          const question = QUESTIONS[(seed + count) % QUESTIONS.length];
          const reading = await buildNativeReading({ spreadId, question, cardIds });
          expect(reading.plan.spreadId).toBe(spreadId);
          expect(reading.plan.coverage.selected).toBeGreaterThan(0);
          expect(reading.answer.length).toBeGreaterThan(20);
          expect(reading.missing).toEqual([]);
          expect(["favourable", "mixed", "unfavourable", "unclear"]).toContain(reading.plan.direction);
        }),
        { numRuns: 6 },
      );
    }
  }, 120_000);

  it("keeps every selected combination traceable to actual drawn cards and valid positions", () => {
    for (const { spreadId, count } of SPREAD_CASES) {
      const geometry = SPREAD_GEOMETRY[count as keyof typeof SPREAD_GEOMETRY];
      const deck = shuffledDeck().slice(0, count);
      const facts = buildSpreadFacts(spreadId, deck);
      expect(facts.cards).toHaveLength(count);
      for (const pair of facts.pairs) {
        expect(pair.positionA).toBeLessThan(pair.positionB);
        if (geometry.kind === "grid") {
          expect(pair.positionB - pair.positionA).toBeLessThan(geometry.columns + 2);
        }
      }
      if ((geometry as { houses?: boolean }).houses) {
        expect(facts.houses).toHaveLength(36);
      } else {
        expect(facts.houses).toHaveLength(0);
      }
    }
  });

  it("never treats numbered order as a timeline across row boundaries in grids", () => {
    const facts = buildSpreadFacts("comprehensive", shuffledDeck().slice(0, 9));
    for (const pair of facts.pairs) {
      const rowA = Math.ceil(pair.positionA / 3);
      const rowB = Math.ceil(pair.positionB / 3);
      expect(Math.abs(rowA - rowB)).toBeLessThanOrEqual(1);
    }
  });
});
