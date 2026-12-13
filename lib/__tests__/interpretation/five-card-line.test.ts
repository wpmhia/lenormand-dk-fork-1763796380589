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

  it("selects and interprets all four adjacent combinations", async () => {
    const reading = await buildNativeReading(REPORTED);
    const readingText = reading.reading;
    expect(readingText).toMatch(/agreement succeeds|commitment honoured/i);
    expect(readingText).toMatch(/bound by agreement/i);
    expect(readingText).toMatch(/winding path/i);
    expect(readingText).toMatch(/twist/i);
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
    // The closing card is the Clover: an opportunity, not a difficulty. The line's shape
    // narrative must name it as the closing card and must not call it difficult.
    expect(reading.reading).toMatch(/Clover \(opportunity\)/);
    expect(reading.reading).not.toMatch(/Clover[^.]*difficulty/i);
    expect(reading.reading).not.toMatch(/closes the line carries difficulty/i);
  });

  it("uses triple patterns only for three-card lines", async () => {
    const five = await buildNativeReading(REPORTED);
    const fiveCoreKeys = five.sections.find((s) => s.id === "core")?.keys ?? [];
    expect(fiveCoreKeys.filter((k) => k.startsWith("pattern.")).length).toBe(0);
    expect(fiveCoreKeys.some((k) => k.startsWith("shape."))).toBe(true);

    const three = await buildNativeReading({ spreadId: "sentence-3", question: "Will this work out?", cardIds: [21, 23, 36] });
    const threeCoreKeys = three.sections.find((s) => s.id === "core")?.keys ?? [];
    expect(threeCoreKeys.some((k) => k.startsWith("pattern."))).toBe(true);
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

  it("reads a hard ending on a bright start as a fading line, with the prose scoped to the arc", async () => {
    const reading = await buildNativeReading({ spreadId: "sentence-5", question: "Will this work out?", cardIds: [2, 31, 33, 21, 8] });
    expect(reading.plan.direction).toBe("mixed");
    expect(reading.reading).toMatch(/lands hard|closes in harder territory|ends hard|does not honour/i);
  });

  it("covers all sixteen whole-line shape keys in the bank", () => {
    for (const open of ["favourable", "mixed", "unfavourable", "unclear"]) {
      for (const close of ["favourable", "mixed", "unfavourable", "unclear"]) {
        expect(KNOWLEDGE_BANK[`shape.${open}.${close}`], `shape.${open}.${close}`).toBeTruthy();
      }
    }
  });
});
