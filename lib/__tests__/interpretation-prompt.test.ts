import { describe, expect, it } from "vitest";
import {
  INTERPRETATION_BUDGETS,
  INTERPRETATION_PROMPT_VERSION,
  buildInterpretationPrompt,
  parseInterpretationOutput,
} from "@/lib/interpretation/prompt";

const GT_CARDS = [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36];

describe("D prompt: facts only, one compact request", () => {
  it("sends the unchanged original question and cards in order", () => {
    const question = "Zal mijn relatie verbeteren?";
    const prompt = buildInterpretationPrompt({
      spreadId: "sentence-3",
      question,
      cardIds: [24, 21, 33],
    });
    expect(prompt.userPrompt).toContain(`Question: ${question}`);
    expect(prompt.userPrompt).toContain("Cards 1-3: Heart, Mountain, Key");
    expect(prompt.userPrompt).not.toMatch(/Normalized|Subject:|Intent:|polarity|favourable|unfavourable/i);
    expect(prompt.promptVersion).toBe(INTERPRETATION_PROMPT_VERSION);
    expect(prompt.systemPrompt).toContain("Answer in the language of the original question.");
  });

  it("includes exact Grand Tableau house assignments and significators, without pair narratives", () => {
    const prompt = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question: "Should I stay or go?",
      cardIds: GT_CARDS,
    });
    expect(prompt.userPrompt).toContain("Houses:");
    expect(prompt.userPrompt).toContain("8 Ring in Coffin");
    expect(prompt.userPrompt).toContain("11 Woman in Whip");
    expect(prompt.userPrompt).toContain("35 Man in Anchor");
    expect(prompt.userPrompt).toContain("Significators: Woman at 11; Man at 35");
    expect(prompt.userPrompt).not.toContain("Cards 1-36:");
    expect(prompt.userPrompt).not.toContain("Conflict at work");
    expect(prompt.userPrompt).not.toContain("pair.");
  });

  it("uses spread-dependent length budgets", () => {
    const counts = {
      "single-card": 1,
      "daily-card": 1,
      "sentence-3": 3,
      "sentence-5": 5,
      comprehensive: 9,
      "grand-tableau": 36,
    } as const;
    expect(INTERPRETATION_BUDGETS["single-card"].words).toBeLessThan(
      INTERPRETATION_BUDGETS["grand-tableau"].words,
    );
    for (const spreadId of Object.keys(counts) as (keyof typeof counts)[]) {
      const budget = INTERPRETATION_BUDGETS[spreadId];
      const prompt = buildInterpretationPrompt({
        spreadId,
        question: "Q?",
        cardIds: Array.from({ length: counts[spreadId] }, (_, i) => i + 1),
      });
      expect(prompt.userPrompt).toContain(`Length: about ${budget.words} words`);
      expect(prompt.maxOutputTokens).toBe(budget.maxTokens);
    }
  });

  it("accepts only complete Answer + Explanation output; no repair or fallback path", () => {
    expect(
      parseInterpretationOutput("Answer: Yes, but cautiously.\n\nExplanation: Heart meets Mountain, then Key."),
    ).toEqual({
      answer: "Yes, but cautiously.",
      reading: "Heart meets Mountain, then Key.",
    });
    expect(parseInterpretationOutput("Answer: only answer")).toBeNull();
    expect(parseInterpretationOutput("Explanation: only explanation")).toBeNull();
    expect(parseInterpretationOutput("Answer:\nExplanation: text")).toBeNull();
    expect(parseInterpretationOutput("No labels at all")).toBeNull();
  });
});
