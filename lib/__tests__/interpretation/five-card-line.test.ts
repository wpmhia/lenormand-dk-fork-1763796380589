import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { buildInterpretationPlan } from "@/lib/interpretation/engine";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";

/**
 * Regression: the five-card line was narrated by its central triple's pattern ("the line
 * begins well and cools… closes with difficulty") while the closing card was Clover — bright.
 * The engine must interpret the entire sequence, select every adjacent combination, scope
 * every pattern to its positions, and never patch prose with a numeric direction shift.
 */

const REPORTED = { spreadId: "sentence-5" as const, question: "Will my relationship improve?", cardIds: [31, 25, 29, 7, 2] };

describe("five-card line: whole-sequence interpretation", () => {
  it("reads the reported spread from the whole line, never from the central triple alone", async () => {
    const reading = await buildNativeReading(REPORTED);
    expect(reading.reading).not.toMatch(/closes the line carries difficulty/i);
    expect(reading.reading).not.toMatch(/begins well and cools/i);
  });

  it("interprets all four adjacent combinations in context", async () => {
    const reading = await buildNativeReading(REPORTED);
    const readingText = reading.reading;
    for (const pair of ["Sun", "Ring", "Woman", "Snake", "Clover"]) {
      expect(readingText).toContain(pair);
    }
    const transitions = reading.sections.find((section) => section.id === "movement")?.keys.filter((key) => key.startsWith("line.transition.")) ?? [];
    expect(transitions.length).toBe(4);
    expect(readingText).toMatch(/commitment/i);
    expect(readingText).toMatch(/complication|winding desire/i);
    expect(readingText).toMatch(/opportunity/i);
    expect(reading.plan.combinations.length + reading.plan.supporting.length).toBeGreaterThanOrEqual(4);
  });

  it("carries explicit positional scope on every selected pattern", () => {
    const { plan } = buildInterpretationPlan(REPORTED);
    for (const combination of [plan.dominant, ...plan.combinations, ...plan.supporting, ...plan.contradicting].filter((c): c is NonNullable<typeof c> => c !== null)) {
      expect(combination.positions.length, combination.key).toBeGreaterThan(0);
      expect(combination.evidence.positions.length, combination.key).toBeGreaterThan(0);
      expect(combination.evidence.description, combination.key).toBeTruthy();
    }
    const shape = plan.combinations.find((c) => c.key.startsWith("shape."));
    expect(shape).toBeDefined();
    expect(shape!.positions).toEqual([1, 2, 3, 4, 5]);
    expect(shape!.evidence.description).toMatch(/whole/i);
  });

  it("keeps the shape prose consistent with the closing card", async () => {
    const reading = await buildNativeReading(REPORTED);
    expect(reading.plan.direction).toBe("mixed");
    // The closing card is the Clover: an opportunity, not a difficulty. The line's
    // synthesis must name it as the closing card and must not call it difficult.
    expect(reading.reading).toMatch(/Clover[^.]*opportunity/i);
    expect(reading.reading).not.toMatch(/Clover[^.]*difficulty/i);
    expect(reading.reading).not.toMatch(/closes the line carries difficulty/i);
  });

  it("builds line transitions for each adjacent pair rather than a single triple", async () => {
    const five = await buildNativeReading(REPORTED);
    const fiveMovementKeys = five.sections.find((s) => s.id === "movement")?.keys ?? [];
    expect(fiveMovementKeys.filter((k) => k.startsWith("line.transition."))).toHaveLength(4);

    const three = await buildNativeReading({ spreadId: "sentence-3", question: "Will this work out?", cardIds: [21, 23, 36] });
    const threeMovementKeys = three.sections.find((s) => s.id === "movement")?.keys ?? [];
    expect(threeMovementKeys.filter((k) => k.startsWith("line.transition."))).toHaveLength(2);
  });

  it("derives direction from the aggregated storyline, not a single winning relation", async () => {
    const engine = await import("@/lib/interpretation/engine");
    const { buildSpreadFacts } = await import("@/lib/interpretation/structured-facts");
    const { buildRelationGraph } = await import("@/lib/interpretation/relation-graph");
    const facts = buildSpreadFacts("sentence-5", REPORTED.cardIds);
    const relations = facts.pairs.map((pair) => engine.classifyPairRelation(pair.cardA, pair.cardB));
    expect(relations).toHaveLength(4);
    const rel = buildRelationGraph(facts, ["love"]);
    const aggregation = engine.aggregateEvidence(rel);
    expect(aggregation.direction).toBe("mixed");
    expect(aggregation.clusters.length).toBeGreaterThan(1);
    expect(aggregation.clusters.some((c) => c.direction === "favourable")).toBe(true);
    expect(aggregation.clusters.some((c) => c.direction === "unfavourable")).toBe(true);
    const { buildInterpretationPlan } = await import("@/lib/interpretation/engine");
    const { plan } = buildInterpretationPlan({ ...REPORTED });
    expect(plan.direction).toBe("mixed");
  });

  it("reads a hard ending on a bright start as a mixed line with the closing card stated honestly", async () => {
    const reading = await buildNativeReading({ spreadId: "sentence-5", question: "Will this work out?", cardIds: [2, 31, 33, 21, 8] });
    expect(reading.plan.direction).toBe("mixed");
    expect(reading.reading).toMatch(/Coffin[^.]*(ending|withdrawal|pause)/i);
    expect(reading.reading).toMatch(/Mountain[^.]*(obstacle|delay|blocked)/i);
    expect(reading.reading).not.toMatch(/Clover[^.]*difficulty/i);
  });

  it("covers all sixteen whole-line shape keys in the bank", () => {
    for (const open of ["favourable", "mixed", "unfavourable", "unclear"]) {
      for (const close of ["favourable", "mixed", "unfavourable", "unclear"]) {
        expect(KNOWLEDGE_BANK[`shape.${open}.${close}`], `shape.${open}.${close}`).toBeTruthy();
      }
    }
  });
});
