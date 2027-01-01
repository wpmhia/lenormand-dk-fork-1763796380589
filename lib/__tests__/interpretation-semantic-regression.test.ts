import { describe, expect, it } from "vitest";
import { buildCopyForAiContext, AI_CONTEXT_VERSION } from "@/lib/copy-for-ai";
import { buildSymbolicContext, INTERPRETATION_CONTEXT_VERSION } from "@/lib/interpretation/context";
import {
  INTERPRETATION_PROMPT_VERSION,
  answerLengthGuidance,
  buildInterpretationSystemPrompt,
  buildInterpretationPrompt,
} from "@/lib/interpretation/prompt";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";

const GT_CARDS = [
  22, 7, 32, 25, 13, 33, 34, 29, 1,
  35, 10, 36, 12, 3, 28, 4, 23, 20,
  11, 6, 17, 26, 30, 15, 21, 19, 5,
  18, 27, 2, 9, 16, 24, 8, 31, 14,
];

const NEUTRAL_QUESTION =
  "What do the cards show about the relationship and the family situation?";
const NEGATIVE_QUESTION =
  "Why is he acting so selfishly and meanly, and is he a bad parent who will end the marriage?";
const OPTIMISTIC_QUESTION =
  "Will he become kind and devoted again, repair the marriage and be a wonderful parent?";

describe("semantic regression: deterministic Grand Tableau geometry fixture", () => {
  const facts = buildSpreadFacts("grand-tableau", GT_CARDS);
  const context = buildSymbolicContext(facts);

  it("places the exact fixture cards at the audited positions", () => {
    expect(facts.cards[31]).toMatchObject({ position: 32, cardId: 16, name: "Stars" });
    expect(facts.cards[32]).toMatchObject({ position: 33, cardId: 24, name: "Heart" });
    expect(facts.cards[33]).toMatchObject({ position: 34, cardId: 8, name: "Coffin" });
    expect(facts.cards[34]).toMatchObject({ position: 35, cardId: 31, name: "Sun" });
    expect(facts.cards[24]).toMatchObject({ position: 25, cardId: 21, name: "Mountain" });
    expect(facts.cards[25]).toMatchObject({ position: 26, cardId: 19, name: "Tower" });
    expect(facts.cards[14]).toMatchObject({ position: 15, cardId: 28, name: "Man" });
    expect(facts.cards[7]).toMatchObject({ position: 8, cardId: 29, name: "Woman" });
  });

  it("treats the audited adjacency facts as authoritative", () => {
    const adjacent = (a: number, b: number) =>
      facts.pairs.some(
        (pair) =>
          (pair.positionA === a && pair.positionB === b) ||
          (pair.positionA === b && pair.positionB === a),
      );
    expect(adjacent(32, 33)).toBe(true);
    expect(adjacent(33, 34)).toBe(true);
    expect(adjacent(34, 35)).toBe(true);
    expect(adjacent(25, 34)).toBe(true);
    expect(adjacent(24, 33)).toBe(true);
    expect(adjacent(26, 15)).toBe(false);
    expect(facts.pairs).toHaveLength(107);
  });

  it("supplies editorial notes for every valid relationship, not only significators or the centre axis", () => {
    expect(context.combinations).toHaveLength(facts.pairs.length);
    const combination = (a: number, b: number) =>
      context.combinations.find(
        (entry) =>
          (entry.positionA === a && entry.positionB === b) ||
          (entry.positionA === b && entry.positionB === a),
      );

    expect(combination(32, 33)?.note).toContain("The heart's north star.");
    expect(combination(33, 34)?.note).toContain("The heart pauses.");
    expect(combination(33, 34)?.note).toContain("Affection rests or withdraws");
    expect(combination(34, 35)?.note).toContain("Light returns after the dark chapter.");
    expect(combination(25, 34)?.note).toContain("An ending blocked from completing.");
    expect(combination(24, 33)?.note).toContain("Strength of feeling.");
  });
});

describe("semantic regression: prompt grounding and framing invariance", () => {
  it("provides named adjacency, complete combination notes, distinct houses and version metadata", () => {
    const prompt = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question: NEUTRAL_QUESTION,
      cardIds: GT_CARDS,
    });
    expect(prompt.promptVersion).toBe(INTERPRETATION_PROMPT_VERSION);
    expect(prompt.contextVersion).toBe(INTERPRETATION_CONTEXT_VERSION);
    expect(INTERPRETATION_PROMPT_VERSION).not.toBe("lenormand.hybrid.v1");
    expect(AI_CONTEXT_VERSION).toBe(INTERPRETATION_CONTEXT_VERSION);
    expect(INTERPRETATION_CONTEXT_VERSION).not.toBe("lenormand.context.v6");

    expect(prompt.userPrompt).toContain("- Positions 32-33: 32 Stars adjacent to 33 Heart");
    expect(prompt.userPrompt).toContain(
      "- 32 Stars with 33 Heart: The heart's north star.",
    );
    expect(prompt.userPrompt).toContain(
      "- 33 Heart with 34 Coffin: The heart pauses. Affection rests or withdraws",
    );
    expect(prompt.userPrompt).toContain("House placements");
    expect(prompt.userPrompt).toContain("- House 26 (Book): Tower");
    expect(prompt.userPrompt).toContain("distinct from spatial adjacency");
    expect(prompt.userPrompt).not.toContain("15 Man adjacent to 26 Tower");
  });

  it("keeps all symbolic evidence identical across emotionally loaded and neutral formulations", () => {
    const prompts = [NEGATIVE_QUESTION, NEUTRAL_QUESTION, OPTIMISTIC_QUESTION].map((question) =>
      buildInterpretationPrompt({
        spreadId: "grand-tableau",
        question,
        cardIds: GT_CARDS,
      }).userPrompt,
    );
    const symbolicEvidence = prompts.map((prompt) =>
      prompt
        .replace(/^Question:.*$/m, "Question: <Q>")
        .replace(/^Answer in English\. Target length:.*$/m, "Answer guidance: <length>"),
    );
    expect(symbolicEvidence[1]).toBe(symbolicEvidence[0]);
    expect(symbolicEvidence[2]).toBe(symbolicEvidence[0]);
  });

  it("shares the consolidated interpretation principles across Answer, follow-up and Copy for AI", () => {
    const system = buildInterpretationSystemPrompt();
    for (const required of [
      "Derive conclusions from the complete relevant symbolic evidence",
      "integrate neighbouring cards that materially qualify an interpretation",
      "Do not convert temporary withdrawal, an obstacle or uncertainty into a definitive ending, reconciliation, separation or character verdict without sufficient supporting relationships",
      "Do not attribute motives or character traits to a person without relevant supporting relationships",
      "Treat emotionally loaded, accusatory or diagnostic qualifiers in the question as reported circumstances",
      "Never evaluate, compare with or correct previous readings unless those readings are supplied in the prompt",
      "do not force reconciliation, separation or artificial balance",
    ]) {
      expect(system).toContain(required);
    }
    const copied = buildCopyForAiContext(
      "grand-tableau",
      NEGATIVE_QUESTION,
      GT_CARDS.map((id, index) => ({ id, position: index + 1 })),
    );
    expect(copied).toContain("Interpretation rules for the external assistant");
    expect(copied).toContain("Derive conclusions from the complete relevant symbolic evidence");
    expect(copied).toContain("Never evaluate, compare with or correct previous readings");
  });
});

describe("semantic regression: answer length scales with spread and question complexity", () => {
  const smallContext = buildSymbolicContext(
    buildSpreadFacts("sentence-3", [24, 21, 33]),
  );
  const gtContext = buildSymbolicContext(
    buildSpreadFacts("grand-tableau", GT_CARDS),
  );

  it("keeps simple small spreads concise and expands complex Grand Tableau answers", () => {
    const small = answerLengthGuidance(smallContext, "Will my relationship improve?");
    const gtSimple = answerLengthGuidance(gtContext, NEUTRAL_QUESTION);
    const gtComplex = answerLengthGuidance(gtContext, NEGATIVE_QUESTION);

    expect(small.maxWords).toBeLessThanOrEqual(75);
    expect(gtSimple.minWords).toBeGreaterThanOrEqual(80);
    expect(gtComplex.minWords).toBeGreaterThan(gtSimple.minWords);
    expect(gtComplex.maxOutputTokens).toBeGreaterThan(gtSimple.maxOutputTokens);

    const prompt = buildInterpretationPrompt({
      spreadId: "grand-tableau",
      question: NEGATIVE_QUESTION,
      cardIds: GT_CARDS,
    });
    expect(prompt.maxOutputTokens).toBe(gtComplex.maxOutputTokens);
    expect(prompt.userPrompt).toContain(
      `Target length: about ${gtComplex.minWords}-${gtComplex.maxWords} words`,
    );
    expect(prompt.systemPrompt).not.toContain("about 40-75 words");
  });

  it("keeps follow-ups short for simple spreads and allows more room for complex Grand Tableau follow-ups", () => {
    const smallFollowUp = answerLengthGuidance(
      smallContext,
      "What about next month?",
      true,
    );
    const gtFollowUp = answerLengthGuidance(gtContext, NEGATIVE_QUESTION, true);
    expect(smallFollowUp.maxWords).toBeLessThanOrEqual(45);
    expect(gtFollowUp.maxWords).toBeGreaterThan(smallFollowUp.maxWords);
    expect(gtFollowUp.maxOutputTokens).toBeGreaterThan(smallFollowUp.maxOutputTokens);
  });
});
