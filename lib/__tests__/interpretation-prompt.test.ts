import { describe, expect, it } from "vitest";
import {
  ANSWER_MAX_OUTPUT_TOKENS,
  INTERPRETATION_PROMPT_VERSION,
  buildInterpretationPrompt,
  parseInterpretationOutput,
} from "@/lib/interpretation/prompt";

const GT_CARDS = [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36];

describe("hybrid Answer prompt", () => {
  it("sends the unchanged question, unordered cards and English-only answer instructions", () => {
    const question = "Zal mijn relatie verbeteren?";
    const prompt = buildInterpretationPrompt({
      spreadId: "sentence-3",
      question,
      cardIds: [24, 21, 33],
    });
    expect(prompt.userPrompt).toContain(`Question: ${question}`);
    expect(prompt.userPrompt).toContain("Cards present (unordered): Heart, Key, Mountain");
    expect(prompt.userPrompt).toContain("Answer in English");
    expect(prompt.userPrompt).not.toMatch(/position order|Cards 1-|Houses:|Grid|Reading:/);
    expect(prompt.promptVersion).toBe(INTERPRETATION_PROMPT_VERSION);
    expect(prompt.maxOutputTokens).toBe(ANSWER_MAX_OUTPUT_TOKENS);
    expect(prompt.systemPrompt).toContain("Do not state or imply card positions");
    expect(prompt.systemPrompt).toContain("Do not write a Reading");
    expect(prompt.systemPrompt).toContain(
      "Never use en dashes or em dashes. Use natural punctuation such as commas, colons, parentheses or full stops instead.",
    );
  });

  it("does not send positions, houses, grid geometry or contextual pair narratives for Grand Tableau", () => {
    const prompt = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question: "Should I stay or go?",
      cardIds: GT_CARDS,
    });
    expect(prompt.userPrompt).toContain("Cards present (unordered):");
    expect(prompt.userPrompt).not.toContain("Houses:");
    expect(prompt.userPrompt).not.toContain("Grid 4x9");
    expect(prompt.userPrompt).not.toMatch(/Cards in position order|Woman at \d/);
    expect(prompt.userPrompt).not.toContain("Woman at");
    expect(prompt.userPrompt).toContain("Significators present: Woman, Man");
    expect(prompt.userPrompt).not.toContain("Conflict at work");
  });

  it("accepts one concise Answer and rejects model-generated Reading/Explanation output", () => {
    expect(parseInterpretationOutput("Answer: Yes, but cautiously.")).toBe("Yes, but cautiously.");
    expect(parseInterpretationOutput("Answer: First line.\nSecond line.")).toBe("First line.\nSecond line.");
    expect(parseInterpretationOutput("Answer:\n")).toBeNull();
    expect(parseInterpretationOutput("Reading: model text")).toBeNull();
    expect(
      parseInterpretationOutput("Answer: Yes.\n\nReading: model-generated reading"),
    ).toBeNull();
    expect(parseInterpretationOutput("Explanation: model text")).toBeNull();
    expect(parseInterpretationOutput("No labels")).toBeNull();
  });

  it("normalizes remaining en and em dashes without rejecting the Answer", () => {
    expect(parseInterpretationOutput("Answer: Choose 1\u201336 cards \u2014 carefully.")).toBe(
      "Choose 1-36 cards, carefully.",
    );
    expect(parseInterpretationOutput("Answer: A quiet week \u2013 then movement.")).toBe(
      "A quiet week, then movement.",
    );
    expect(parseInterpretationOutput("Answer: One\u2014two.")).toBe("One, two.");
    expect(parseInterpretationOutput("Answer: \u2014 Yes.")).toBe("Yes.");
  });

  it("handles the real-world Dutch question without supplying positional facts or reading instructions", () => {
    const question = "Zal meer relationele rust Mahican weer verliefd op me maken?";
    const prompt = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question,
      cardIds: GT_CARDS,
    });
    expect(prompt.userPrompt).toContain(`Question: ${question}`);
    expect(prompt.systemPrompt).toContain("Do not state or imply card positions");
    expect(prompt.systemPrompt).toContain("Answer the actual question directly");
    expect(prompt.systemPrompt).not.toContain("all four rows");
    expect(prompt.systemPrompt).not.toContain("Reading: <");
  });

  it("carries subject gender for pronouns only and keeps card facts and significators unchanged", () => {
    const question = "Hoe kijkt Mahican op dit moment naar ons huwelijk?";
    const base = {
      spreadId: "sentence-5" as const,
      question,
      cardIds: [24, 29, 21, 33, 16],
      significatorPreference: "woman" as const,
    };
    const female = buildInterpretationPrompt({ ...base, subjectGender: "female" });
    const male = buildInterpretationPrompt({ ...base, subjectGender: "male" });
    const unspecified = buildInterpretationPrompt(base);

    expect(female.userPrompt).toContain("Subject gender of the person asked about: female");
    expect(female.userPrompt).toContain("she/her");
    expect(female.userPrompt).toContain("never apply it to other people");
    expect(female.userPrompt).toContain("does not change card meanings, significators or the reading");
    expect(male.userPrompt).toContain("he/him");
    expect(unspecified.userPrompt).toContain("unspecified");
    expect(unspecified.userPrompt).toMatch(/do not guess/i);
    expect(female.userPrompt).toContain("Significators present: Woman");
    expect(female.userPrompt).toContain("Cards present (unordered): Heart, Key, Mountain, Stars, Woman");
    expect(female.userPrompt).not.toMatch(/position order|Houses:|Grid/);
  });

  it("carries subject gender into follow-up prompts too", () => {
    const prompt = buildInterpretationPrompt({
      spreadId: "sentence-3",
      question: "And what about next month?",
      originalQuestion: "Hoe kijkt Mahican op dit moment naar ons huwelijk?",
      cardIds: [24, 29, 21],
      subjectGender: "female",
    });
    expect(prompt.userPrompt).toContain("Subject gender of the person asked about: female");
    expect(prompt.userPrompt).toContain("she/her");
    expect(prompt.userPrompt).toContain("Current follow-up question: And what about next month?");
  });
});
