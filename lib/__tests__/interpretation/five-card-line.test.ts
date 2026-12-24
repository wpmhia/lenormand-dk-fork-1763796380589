import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { buildInterpretationPlan } from "@/lib/interpretation/engine";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { buildRelationGraph } from "@/lib/interpretation/relation-graph";

const REPORTED = {
  spreadId: "sentence-5" as const,
  question: "Will my relationship improve?",
  cardIds: [31, 25, 29, 7, 2],
  understanding: {
    normalizedQuestion: "Will my relationship improve?",
    subject: "love" as const,
    intent: "yes-no" as const,
    source: "ai" as const,
  },
};

describe("five-card line: whole-sequence reading", () => {
  it("selects all four adjacent transitions and preserves the whole line", async () => {
    const reading = await buildNativeReading(REPORTED);
    const transitions =
      reading.sections
        .find((section) => section.id === "movement")
        ?.keys.filter((key) => key.startsWith("line.transition.")) ?? [];
    expect(transitions).toHaveLength(4);
    expect(reading.plan.combinations).toHaveLength(4);
    expect(reading.plan.synthesis?.focus).toBe("Will my relationship improve?");
  });

  it("carries explicit positional scope on every selected combination", () => {
    const { plan } = buildInterpretationPlan(REPORTED);
    for (const combination of plan.combinations) {
      expect(combination.positions.length, combination.key).toBeGreaterThan(0);
      expect(combination.meaning.length, combination.key).toBeGreaterThan(20);
      expect(combination.provenance.length, combination.key).toBeGreaterThan(10);
    }
  });

  it("keeps all adjacent pair meanings without a polarity verdict", async () => {
    const facts = buildSpreadFacts("sentence-5", REPORTED.cardIds);
    const rel = buildRelationGraph(facts);
    expect(rel.edges).toHaveLength(4);
    expect(rel.edges.every((edge) => edge.meaning.length > 20)).toBe(true);
    const { plan } = buildInterpretationPlan(REPORTED);
    expect(plan.synthesis?.summary).toContain("Sun");
    expect(plan.synthesis?.summary).toContain("Ring");
    expect(plan.synthesis?.summary).not.toMatch(/^Yes|^No/);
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
});
