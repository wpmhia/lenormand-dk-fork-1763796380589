import { describe, expect, it } from "vitest";
import {
  INTERPRETATION_BUDGETS,
  INTERPRETATION_PROMPT_VERSION,
  buildInterpretationPrompt,
  parseInterpretationOutput,
} from "@/lib/interpretation/prompt";

const GT_CARDS = [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36];

const GT_REGRESSION_KNOWN_POSITIONS = new Map([
  [5, 29], // Woman
  [13, 30], // Lily in the house of Child
  [17, 24], // Heart in the house of Stork
  [22, 33], // Key in the house of Paths
  [26, 2], // Clover
  [33, 36], // Cross in the house of Key
  [35, 35], // Anchor
]);
const gtRegressionUsed = new Set(GT_REGRESSION_KNOWN_POSITIONS.values());
const gtRegressionRemaining = Array.from({ length: 36 }, (_, i) => i + 1).filter(
  (id) => !gtRegressionUsed.has(id),
);
const GT_REGRESSION_CARDS = Array.from({ length: 36 }, (_, index) => {
  const position = index + 1;
  return GT_REGRESSION_KNOWN_POSITIONS.get(position) ?? gtRegressionRemaining.shift()!;
});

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
    expect(prompt.userPrompt).toContain("House 8 (definition: Coffin) — occupant: Ring");
    expect(prompt.userPrompt).toContain("House 11 (definition: Whip) — occupant: Woman");
    expect(prompt.userPrompt).toContain("House 35 (definition: Anchor) — occupant: Man");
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
      if (spreadId === "grand-tableau") {
        expect(prompt.userPrompt).toContain("concise Answer (about 80-120 words)");
        expect(prompt.userPrompt).toContain("comprehensive Reading (about 750-950 words)");
      } else {
        expect(prompt.userPrompt).toContain(`Length: about ${budget.words} words`);
      }
      expect(prompt.maxOutputTokens).toBe(budget.maxTokens);
    }
  });

  it("accepts only complete Answer + Reading output; no repair or fallback path", () => {
    expect(
      parseInterpretationOutput("Answer: Yes, but cautiously.\n\nReading: Heart meets Mountain, then Key."),
    ).toEqual({
      answer: "Yes, but cautiously.",
      reading: "Heart meets Mountain, then Key.",
    });
    expect(parseInterpretationOutput("Answer: only answer")).toBeNull();
    expect(parseInterpretationOutput("Reading: only reading")).toBeNull();
    expect(parseInterpretationOutput("Answer:\nReading: text")).toBeNull();
    expect(parseInterpretationOutput("Explanation: old label")).toBeNull();
    expect(parseInterpretationOutput("No labels at all")).toBeNull();
  });

  it("handles the real-world house inversion facts and Grand Tableau depth rules", () => {
    const question = "Zal meer relationele rust Mahican weer verliefd op me maken?";
    const prompt = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question,
      cardIds: GT_REGRESSION_CARDS,
    });
    expect(prompt.userPrompt).toContain(`Question: ${question}`);
    expect(prompt.userPrompt).toContain("House 33 (definition: Key) — occupant: Cross");
    expect(prompt.userPrompt).toContain("House 22 (definition: Paths) — occupant: Key");
    expect(prompt.userPrompt).toContain("House 17 (definition: Stork) — occupant: Heart");
    expect(prompt.userPrompt).toContain("House 13 (definition: Child) — occupant: Lily");
    expect(prompt.userPrompt).toContain("House 5 (definition: Tree) — occupant: Woman");
    expect(prompt.userPrompt).not.toContain("33 Cross in Key");
    expect(prompt.systemPrompt).toContain("definition label names the card that defines the house");
    expect(prompt.systemPrompt).toContain("evaluate the condition and the outcome separately");
    expect(prompt.systemPrompt).toContain("mixed or conditional conclusion");
    expect(prompt.systemPrompt).toContain("Every one of the 36 cards must be named and contribute meaningfully at least once");
    expect(prompt.systemPrompt).toContain("all four rows as connected narratives");
    expect(prompt.systemPrompt).toContain("all nine columns");
    expect(prompt.systemPrompt).toContain("Reading: <complete coherent card-based interpretation");
  });
});
