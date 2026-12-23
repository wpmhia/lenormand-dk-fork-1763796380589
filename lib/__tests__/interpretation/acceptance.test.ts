import { describe, expect, it } from "vitest";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import type { SpreadId } from "@/lib/spread-definitions";

interface RepresentativeCase {
  name: string;
  question: string;
  spreadId: SpreadId;
  cardIds: number[];
  originalQuestion?: string;
}

/** A small representative slice of the former acceptance corpus. */
const CASES: RepresentativeCase[] = [
  {
    name: "relationship improvement",
    question: "Will my relationship improve?",
    spreadId: "sentence-3",
    cardIds: [24, 21, 33],
  },
  {
    name: "deception suspicion",
    question: "Is my partner cheating on me?",
    spreadId: "sentence-3",
    cardIds: [24, 18, 25],
  },
  {
    name: "job application",
    question: "Will I get the job?",
    spreadId: "sentence-3",
    cardIds: [2, 31, 33],
  },
  {
    name: "housing decision",
    question: "Should I move house?",
    spreadId: "sentence-3",
    cardIds: [2, 31, 33],
  },
  {
    name: "petit tableau connection",
    question: "What does this connection need from me now?",
    spreadId: "comprehensive",
    cardIds: [4, 22, 17, 8, 33, 2, 25, 31, 35],
  },
  {
    name: "follow-up on the same cards",
    question: "What stands in the way of the improvement?",
    spreadId: "sentence-5",
    cardIds: [24, 21, 33, 2, 25],
    originalQuestion: "Will my relationship improve?",
  },
];

async function buildCase(item: RepresentativeCase) {
  const input = {
    spreadId: item.spreadId,
    question: item.question,
    cardIds: [...item.cardIds],
  };
  return item.originalQuestion
    ? buildFollowUpReading({ ...input, originalQuestion: item.originalQuestion })
    : buildNativeReading(input);
}

describe("representative complete readings", () => {
  for (const item of CASES) {
    it(`builds a complete, traceable reading: ${item.name}`, async () => {
      const reading = await buildCase(item);
      expect(reading.missing).toEqual([]);
      expect(reading.plan.spreadId).toBe(item.spreadId);
      expect(reading.facts.cards.map((card) => card.cardId)).toEqual(item.cardIds);
      expect(typeof reading.answer).toBe("string");
      expect(typeof reading.reading).toBe("string");
      expect(reading.answer.trim()).not.toBe("");
      expect(reading.reading.trim()).not.toBe("");
      expect(reading.sections.length).toBeGreaterThan(0);
      expect(reading.plan.coverage.selected).toBeGreaterThan(0);

      const cardsByPosition = new Map(reading.facts.cards.map((card) => [card.position, card.cardId]));
      const allCombinations = [
        reading.plan.dominant,
        ...reading.plan.combinations,
        ...reading.plan.supporting,
        ...reading.plan.contradicting,
        ...reading.plan.secondary,
      ].filter((combination): combination is NonNullable<typeof combination> => combination !== null);

      for (const combination of allCombinations) {
        expect(combination.positions.length, combination.key).toBeGreaterThan(0);
        expect(combination.cardIds.length, combination.key).toBe(combination.positions.length);
        combination.positions.forEach((position, index) => {
          expect(cardsByPosition.get(position), `${combination.key} position ${position}`).toBe(
            combination.cardIds[index],
          );
        });
        expect(combination.evidence.positions, combination.key).toEqual(combination.positions);
        expect(combination.evidence.cards, combination.key).toEqual(combination.cardIds);
      }

      const repeat = await buildCase(item);
      expect(repeat.answer).toBe(reading.answer);
      expect(repeat.reading).toBe(reading.reading);
    });
  }
});
