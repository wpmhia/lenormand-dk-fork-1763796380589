import { describe, expect, it } from "vitest";
import { buildAiContext, buildContextualCombinationMeanings } from "@/lib/interpretation/ai-context";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";

describe("ReadingViewer combination source", () => {
  it("uses the same authoritative pair meanings exported by Copy for AI", async () => {
    const question = "How should I react today after the car ride?";
    const cardIds = [14, 18, 27, 13, 6];
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question,
      cardIds,
      understanding: { normalizedQuestion: question, subject: "communication", intent: "behavioral-guidance", source: "ai" },
    });
    const exported = buildAiContext({
      spreadId: "sentence-5",
      question,
      cardIds,
      nativeReading: { answer: reading.answer, reading: reading.reading },
      analysis: reading.plan.analysis,
      plan: reading.plan,
    });
    const viewerMeanings = buildContextualCombinationMeanings({
      spreadId: "sentence-5",
      cardIds,
      question,
      analysis: reading.plan.analysis,
      plan: reading.plan,
    });
    expect(viewerMeanings).toEqual(exported.combinationMeanings);
    expect(viewerMeanings.every((item) => item.meaning.trim().length > 20)).toBe(true);
    expect(viewerMeanings.every((item) => item.cards.includes("→"))).toBe(true);
    expect(viewerMeanings[0]!.meaning).toBe(KNOWLEDGE_BANK["pair.14.18"]);
    expect(viewerMeanings[0]!.provenance).toContain("original-contextual");
  });

  it("keeps card order in the pair labels while using the canonical authored note", () => {
    const forward = buildContextualCombinationMeanings({ spreadId: "sentence-3", cardIds: [14, 18, 27] });
    const reverse = buildContextualCombinationMeanings({ spreadId: "sentence-3", cardIds: [18, 14, 27] });
    const forwardEdge = forward.find((item) => item.positions === "1-2")!;
    const reverseEdge = reverse.find((item) => item.positions === "1-2")!;
    expect(forwardEdge.cards).toBe("Fox → Dog");
    expect(reverseEdge.cards).toBe("Dog → Fox");
    expect(forwardEdge.meaning).toBe(KNOWLEDGE_BANK["pair.14.18"]);
    expect(reverseEdge.meaning).toBe(KNOWLEDGE_BANK["pair.14.18"]);
  });
});
