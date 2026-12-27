import { describe, expect, it } from "vitest";
import {
  ANSWER_MAX_OUTPUT_TOKENS,
  INTERPRETATION_PROMPT_VERSION,
  buildFollowUpSystemPrompt,
  buildInterpretationPrompt,
  parseInterpretationOutput,
} from "@/lib/interpretation/prompt";

const GT_CARDS = [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36];

describe("hybrid Answer prompt", () => {
  it("sends the unchanged question, drawn card order and English-only answer instructions", () => {
    const question = "Zal mijn relatie verbeteren?";
    const prompt = buildInterpretationPrompt({
      spreadId: "sentence-3",
      question,
      cardIds: [24, 21, 33],
    });
    expect(prompt.userPrompt).toContain(`Question: ${question}`);
    expect(prompt.userPrompt).toContain("Cards in drawn order (left to right): 1 Heart | 2 Mountain | 3 Key");
    expect(prompt.userPrompt).not.toContain("Cards present (unordered)");
    expect(prompt.userPrompt).not.toContain("Heart, Key, Mountain");
    expect(prompt.userPrompt).toContain("Answer in English");
    expect(prompt.promptVersion).toBe(INTERPRETATION_PROMPT_VERSION);
    expect(prompt.maxOutputTokens).toBe(ANSWER_MAX_OUTPUT_TOKENS);
    expect(prompt.systemPrompt).toContain(
      "State the strongest symbolic tendency directly. When the question presents alternatives, identify which alternative is better supported by the actual spread. Explain the decisive evidence concisely. Preserve uncertainty only where the cards genuinely warrant it. Do not force certainty, invent outcomes or conclude with generic conditional advice.",
    );
    expect(prompt.systemPrompt).toContain("valid card relationships, significators and houses");
    expect(prompt.systemPrompt).not.toContain("Do not state or imply card positions");
    expect(prompt.systemPrompt).toContain("Do not write a Reading");
    expect(prompt.systemPrompt).toContain(
      "Never use en dashes or em dashes. Use natural punctuation such as commas, colons, parentheses or full stops instead.",
    );
  });

  it("sends compact Grand Tableau rows, columns, significators and house convention", () => {
    const prompt = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question: "Should I stay or go?",
      cardIds: GT_CARDS,
    });
    expect(prompt.userPrompt).toContain("Grid: 4x9");
    expect(prompt.userPrompt).toContain("Cards in drawn order:");
    expect(prompt.userPrompt).toMatch(/Row 1: 1 Snake \|/);
    expect(prompt.userPrompt).toContain(
      "Grid: 4x9 (row-major, rows top to bottom, columns left to right).",
    );
    expect(prompt.userPrompt).not.toContain("Column 1:");
    expect(prompt.userPrompt).toContain(
      "Grand Tableau houses: House P is the domain of card P's core meaning; the card at position P occupies house P.",
    );
    expect(prompt.userPrompt).toContain("Significators present: Woman at position 11 (anima), Man at position 35 (animus)");
    expect(prompt.userPrompt).not.toContain("Cards present (unordered)");
    expect(prompt.userPrompt).not.toContain("Conflict at work");
    expect(prompt.systemPrompt).not.toContain("Do not state or imply card positions");
    expect(prompt.systemPrompt).toContain("You may use the supplied spread geometry");
  });


  it("shares the contextual principles and sends only drawn card meanings plus spread geometry", () => {
    const prompt = buildInterpretationPrompt({
      spreadId: "sentence-3",
      question: "Is my partner deliberately testing me?",
      cardIds: [24, 21, 33],
    });
    expect(prompt.systemPrompt).toContain(
      "Do not infer deliberate intentions, deception, manipulation or private activities simply because the question suggests them.",
    );
    expect(buildFollowUpSystemPrompt()).toContain(
      "The question establishes the subject and context, not the truth of its assumptions.",
    );
    expect(prompt.userPrompt).toContain("1 Heart:");
    expect(prompt.userPrompt).toContain("Centre: 2 Mountain");
    expect(prompt.userPrompt).toContain("Adjacent pairs: 1-2, 2-3");
    expect(prompt.userPrompt).not.toContain("36 Cross:");
    expect(prompt.userPrompt).not.toContain("Cross: ");

    const reframed = buildInterpretationPrompt({
      spreadId: "sentence-3",
      question: "Are we drifting apart?",
      cardIds: [24, 21, 33],
    });
    expect(reframed.userPrompt.replace(/^Question:.*$/m, "Question: <Q>")).toBe(
      prompt.userPrompt.replace(/^Question:.*$/m, "Question: <Q>"),
    );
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

  it("handles the real-world Dutch question with positional evidence allowed", () => {
    const question = "Zal meer relationele rust Mahican weer verliefd op me maken?";
    const prompt = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question,
      cardIds: GT_CARDS,
    });
    expect(prompt.userPrompt).toContain(`Question: ${question}`);
    expect(prompt.systemPrompt).toContain("valid card relationships, significators and houses");
    expect(prompt.systemPrompt).toContain("Answer the actual question directly");
    expect(prompt.systemPrompt).not.toContain("Do not state or imply card positions");
    expect(prompt.systemPrompt).not.toContain("all four rows");
    expect(prompt.systemPrompt).not.toContain("Reading: <");
  });

  it("produces different interpretation prompts for different Grand Tableau arrangements", () => {
    const question = "Should I stay or go?";
    const first = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question,
      cardIds: GT_CARDS,
    });
    const reversed = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question,
      cardIds: [...GT_CARDS].reverse(),
    });
    expect(first.userPrompt).not.toBe(reversed.userPrompt);
    expect(first.userPrompt).toContain("Row 1: 1 Snake");
    expect(reversed.userPrompt).toContain("Row 1: 1 Cross");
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
    expect(female.userPrompt).toContain("Significators present: Woman at position 2 (anima)");
    expect(female.userPrompt).toContain("Cards in drawn order (left to right): 1 Heart | 2 Woman | 3 Mountain | 4 Key | 5 Stars");
    expect(female.userPrompt).not.toContain("Cards present (unordered)");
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
    expect(prompt.userPrompt).toContain("Cards in drawn order (left to right): 1 Heart");
  });

  it("reuses compact grid geometry, houses and drawn order for Grand Tableau follow-ups", () => {
    const prompt = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question: "What about next month?",
      originalQuestion: "Should I stay or go?",
      cardIds: GT_CARDS,
    });
    expect(prompt.userPrompt).toContain(
      "Grid: 4x9 (row-major, rows top to bottom, columns left to right).",
    );
    expect(prompt.userPrompt).toMatch(/Row 1: 1 Snake \(/);
    expect(prompt.userPrompt).not.toContain("Column 1:");
    expect(prompt.userPrompt).toContain(
      "Grand Tableau houses: House P is the domain of card P's core meaning; the card at position P occupies house P.",
    );
    expect(prompt.userPrompt).toContain("Significators: Woman at position 11 (anima), Man at position 35 (animus)");
    expect(prompt.userPrompt).not.toContain("Cards in position:");
  });
});
