import { describe, expect, it } from "vitest";
import { buildAiContext, buildContextualCombinationMeanings } from "@/lib/interpretation/ai-context";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { interpretPairContext } from "@/lib/interpretation/contextual";
import { classifyPairRelation } from "@/lib/interpretation/engine-relations";
import { meaningDomain } from "@/lib/interpretation/knowledge/context";

describe("ReadingViewer contextual combination source", () => {
  it("uses the same authoritative combination meanings exported by Copy for AI", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How should I react today after the car ride?",
      cardIds: [14, 18, 27, 13, 6],
      understanding: {
        normalizedQuestion: "How should I react today after the car ride?",
        subject: "communication",
        subjects: ["communication"],
        intent: "behavioral-guidance",
        intents: ["behavioral-guidance"],
        requestedAnswerType: "guidance",
        temporalOrientation: "mixed",
        timeframe: "today",
        temporalContext: "the car ride",
        semanticRoles: {
          actor: "the querent",
          recipient: null,
          action: "react",
          purpose: null,
          temporalContext: "after the car ride",
          outcome: null,
        },
        uncertain: false,
      },
    });
    const exported = buildAiContext({
      spreadId: "sentence-5",
      question: "How should I react today after the car ride?",
      cardIds: [14, 18, 27, 13, 6],
      nativeReading: { answer: reading.answer, reading: reading.reading },
      analysis: reading.plan.analysis as never,
      plan: reading.plan,
    });
    const viewerMeanings = buildContextualCombinationMeanings({
      spreadId: "sentence-5",
      cardIds: [14, 18, 27, 13, 6],
      question: "How should I react today after the car ride?",
      analysis: reading.plan.analysis,
      plan: reading.plan,
    });
    expect(viewerMeanings).toEqual(exported.combinationMeanings);
    expect(viewerMeanings.every((item) => item.contextualDomain === "communication")).toBe(true);
    expect(viewerMeanings.every((item) => item.meaning.trim().length > 20)).toBe(true);
    expect(viewerMeanings.every((item) => item.cards.includes("→"))).toBe(true);
    expect(viewerMeanings.some((item) => /No source-reviewed pair meaning/i.test(item.meaning))).toBe(false);
  });

  it("preserves directed semantics rather than swapping A → B into B → A", () => {
    const forward = buildContextualCombinationMeanings({
      spreadId: "sentence-3",
      cardIds: [14, 18, 27],
      question: "How should I communicate?",
      analysis: { subject: "communication", subjects: ["communication"] },
    });
    const reverse = buildContextualCombinationMeanings({
      spreadId: "sentence-3",
      cardIds: [18, 14, 27],
      question: "How should I communicate?",
      analysis: { subject: "communication", subjects: ["communication"] },
    });
    const forwardEdge = forward.find((item) => item.positions === "1-2")!;
    const reverseEdge = reverse.find((item) => item.positions === "1-2")!;
    expect(forwardEdge.cards).toBe("Fox → Dog");
    expect(reverseEdge.cards).toBe("Dog → Fox");
    expect(forwardEdge.meaning).toBe(
      interpretPairContext(14, 18, classifyPairRelation(14, 18, ["communication"]), meaningDomain("communication"), 0).text,
    );
    expect(reverseEdge.meaning).toBe(
      interpretPairContext(18, 14, classifyPairRelation(18, 14, ["communication"]), meaningDomain("communication"), 0).text,
    );
    expect(forwardEdge.meaning).not.toBe(reverseEdge.meaning);
  });
});
