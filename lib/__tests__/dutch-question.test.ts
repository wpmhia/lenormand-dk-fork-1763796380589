import { describe, expect, it } from "vitest";
import {
  isLikelyDutchQuestion,
  resolveQuestionAnalysis,
  routeQuestion,
  translateDutchQuestion,
} from "@/lib/interpretation/question-router";
import { buildNativeReading } from "@/lib/interpretation/narrative";

describe("Dutch question handling and English-NLU guard", () => {
  const question = "Worden we gelukkig in Nederland?";

  it("detects Dutch and translates enough for reliable keyword routing", () => {
    expect(isLikelyDutchQuestion(question)).toBe(true);
    expect(isLikelyDutchQuestion("Will we be happy in the Netherlands?")).toBe(false);
    expect(translateDutchQuestion(question).toLowerCase()).toContain("happy");
    expect(translateDutchQuestion(question).toLowerCase()).toContain("will we");
  });

  it("does not misclassify the Dutch question as communication", () => {
    const analysis = routeQuestion(question);
    expect(analysis.subject).not.toBe("communication");
    expect(analysis.subjects).not.toContain("communication");
    expect(analysis.subject).toBe("development");
    expect(analysis.intent).toBe("yes-no");
    expect(analysis.understood).toBe(true);

    // Even a high-confidence English classifier guess must not override a Dutch question.
    const withNlu = resolveQuestionAnalysis(question, {}, {
      subject: {
        intent: "communication",
        score: 0.99,
        classifications: [{ intent: "communication", score: 0.99 }],
        firstMention: { communication: 1 },
      },
      intent: {
        intent: "emotional",
        score: 0.99,
        classifications: [{ intent: "emotional", score: 0.99 }],
        firstMention: { emotional: 1 },
      },
      personNames: [],
    });
    expect(withNlu.subject).toBe("development");
    expect(withNlu.subjects).not.toContain("communication");
    expect(withNlu.intent).toBe("yes-no");
  });

  it("produces a native 5-card reading for cards 36, 32, 26, 6, 21 without communication framing", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question,
      cardIds: [36, 32, 26, 6, 21],
    });
    expect(reading.plan.analysis.subject).toBe("development");
    expect(reading.plan.analysis.subjects).not.toContain("communication");
    expect(reading.answer).not.toMatch(/conversation|communication/i);
    expect(reading.answer.toLowerCase()).toMatch(/answer leans|yes|no|outcome/);
  });
});
