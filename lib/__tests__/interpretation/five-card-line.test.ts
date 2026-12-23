import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { buildInterpretationPlan } from "@/lib/interpretation/engine";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { buildRelationGraph } from "@/lib/interpretation/relation-graph";
import { aggregateEvidence } from "@/lib/interpretation/engine";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";

const REPORTED = {
  spreadId: "sentence-5" as const,
  question: "Will my relationship improve?",
  cardIds: [31, 25, 29, 7, 2],
};

describe("five-card line: whole-sequence interpretation", () => {
  it("selects all four adjacent transitions and the whole-line shape", async () => {
    const reading = await buildNativeReading(REPORTED);
    const transitions =
      reading.sections
        .find((section) => section.id === "movement")
        ?.keys.filter((key) => key.startsWith("line.transition.")) ?? [];
    expect(transitions).toHaveLength(4);
    expect(reading.plan.combinations.length + reading.plan.supporting.length).toBeGreaterThanOrEqual(4);
    const shape = reading.plan.combinations.find((combination) => combination.key.startsWith("shape."));
    expect(shape?.positions).toEqual([1, 2, 3, 4, 5]);
  });

  it("carries explicit positional scope on every selected combination", () => {
    const { plan } = buildInterpretationPlan(REPORTED);
    for (const combination of [
      plan.dominant,
      ...plan.combinations,
      ...plan.supporting,
      ...plan.contradicting,
    ].filter((item): item is NonNullable<typeof item> => item !== null)) {
      expect(combination.positions.length, combination.key).toBeGreaterThan(0);
      expect(combination.evidence.positions, combination.key).toEqual(combination.positions);
      expect(combination.evidence.description, combination.key).toBeTruthy();
    }
  });

  it("derives direction from the aggregated storyline rather than one winning relation", async () => {
    const facts = buildSpreadFacts("sentence-5", REPORTED.cardIds);
    const rel = buildRelationGraph(facts, ["love"]);
    const aggregation = aggregateEvidence(rel);
    expect(aggregation.direction).toBe("mixed");
    expect(aggregation.clusters.length).toBeGreaterThan(1);
    expect(aggregation.clusters.some((cluster) => cluster.direction === "favourable")).toBe(true);
    expect(aggregation.clusters.some((cluster) => cluster.direction === "unfavourable")).toBe(true);
    const { plan } = buildInterpretationPlan(REPORTED);
    expect(plan.direction).toBe("mixed");
  });

  it("builds line transitions for each adjacent pair in three- and five-card lines", async () => {
    const five = await buildNativeReading(REPORTED);
    const fiveKeys = five.sections.find((section) => section.id === "movement")?.keys ?? [];
    expect(fiveKeys.filter((key) => key.startsWith("line.transition."))).toHaveLength(4);

    const three = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Will this work out?",
      cardIds: [21, 23, 36],
    });
    const threeKeys = three.sections.find((section) => section.id === "movement")?.keys ?? [];
    expect(threeKeys.filter((key) => key.startsWith("line.transition."))).toHaveLength(2);
  });

  it("covers all sixteen whole-line shape keys in the knowledge bank", () => {
    for (const open of ["favourable", "mixed", "unfavourable", "unclear"]) {
      for (const close of ["favourable", "mixed", "unfavourable", "unclear"]) {
        expect(KNOWLEDGE_BANK[`shape.${open}.${close}`], `shape.${open}.${close}`).toBeTruthy();
      }
    }
  });
});
