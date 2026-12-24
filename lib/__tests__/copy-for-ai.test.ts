import { describe, expect, it } from "vitest";
import { buildCopyForAiContext } from "@/lib/copy-for-ai";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { getDefinition } from "@/lib/spread-definitions";
import { resolveQuestionAnalysis } from "@/lib/interpretation/question-router";

const drawn = (n: number, offset = 0) =>
  Array.from({ length: n }, (_, i) => ({ id: CARD_CATALOG[(i + offset) % 36].id, position: i }));

const LAYOUTS = [
  ["single-card", 1],
  ["sentence-3", 3],
  ["sentence-5", 5],
  ["comprehensive", 9],
  ["grand-tableau", 36],
] as const;

describe("Copy for AI: complete, self-contained, from the shared facts", () => {
  it.each(LAYOUTS)("%s: carries the question, the spread label and every card with its position", (spreadId, count) => {
    const text = buildCopyForAiContext(spreadId, "Will this work out?", drawn(count));
    expect(text).toContain("Will this work out?");
    expect(text).toContain(getDefinition(spreadId)!.label);
    for (let position = 1; position <= count; position++) {
      expect(text).toContain(`Position ${position}`);
    }
    expect(text).toContain("LENORMAND INTELLIGENCE");
  });

  it("carries the valid geometrical relationships for a grid, and no invalid ones", () => {
    const text = buildCopyForAiContext("comprehensive", "Q?", Array.from({ length: 9 }, (_, i) => ({ id: i + 1, position: i })));
    expect(text).toContain("Positions 4-5");
    expect(text).toContain("Positions 5-6");
    expect(text).not.toContain("Positions 3-4");
    expect(text).not.toContain("Positions 6-7");
  });

  it("carries house facts for the Grand Tableau", () => {
    const text = buildCopyForAiContext("grand-tableau", "Q?", Array.from({ length: 36 }, (_, i) => ({ id: i + 1, position: i })));
    expect(text).toContain("Houses (Grand Tableau)");
    expect(text).toContain("House 21 (obstacles and delay): Mountain");
  });

  it("states the question analysis the native engine computed", () => {
    const question = "Will my relationship improve?";
    const analysis = resolveQuestionAnalysis(question, {
      understanding: { normalizedQuestion: question, subject: "love", intent: "yes-no", source: "ai" },
    });
    const text = buildCopyForAiContext("sentence-5", question, drawn(5), "both", { analysis });
    expect(analysis.subject).toBe("love");
    expect(text).toContain("love and relationships");
    expect(text).toContain("a yes or no question");
  });

  it("does not infer question meaning locally when no authoritative analysis is attached", () => {
    const question = "Will my relationship improve?";
    const text = buildCopyForAiContext("sentence-5", question, drawn(5));
    expect(text).toContain("Question analysis unavailable");
    expect(text).not.toContain("love and relationships");
    expect(text).not.toContain("a yes or no question");
  });

  it("carries interpretation instructions and provenance labels, and invents no historical claims", () => {
    const loveCards = [24, 21, 33, 2, 25].map((id, position) => ({ id, position }));
    const text = buildCopyForAiContext("sentence-5", "Q?", loveCards);
    expect(text).toContain("Interpretation instructions");
    expect(text).toContain("do not adopt the question's assumptions as facts");
    expect(text).toContain("not a historical source claim");
  });

  it("sends nothing anywhere: the context is only built for the user to paste", () => {
    expect(buildCopyForAiContext.toString()).not.toMatch(/fetch\(|XMLHttpRequest/);
  });
});
