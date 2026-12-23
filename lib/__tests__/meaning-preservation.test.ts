import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  parseQuestionUnderstandingContent,
  QUESTION_UNDERSTANDING_PROMPT_VERSION,
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  type QuestionUnderstandingHint,
} from "@/lib/interpretation/question-understanding";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { contextualMeaning, meaningDomain } from "@/lib/interpretation/knowledge/context";
import { isAdverseCard } from "@/lib/interpretation/engine-relations";
import { buildCopyForAiContext } from "@/lib/copy-for-ai";
import { validProviderContract } from "./helpers/provider-contract";

const CARDS = [33, 16, 34, 19, 18];
const QUESTION = "Wat windt Mahican op?";

const CORRECT: QuestionUnderstandingHint = {
  normalizedQuestion: "What turns Mahican on?",
  language: "nld",
  isEnglish: false,
  semanticTarget: "state",
  subject: "attraction",
  subjects: ["attraction"],
  intent: "explanation",
  intents: ["explanation", "current", "emotional"],
  requestedAnswerType: "general",
  temporalOrientation: "present",
  semanticConfidence: 0.85,
  uncertain: false,
  negation: false,
  conditional: false,
  entities: [{ text: "Mahican", type: "person" }],
  propositionConcepts: ["sexual attraction", "arousal", "desire"],
};

describe("simple semantic contract and fixed traditional base", () => {
  it("keeps the DeepSeek contract general and small without downstream correction fields", () => {
    expect(QUESTION_UNDERSTANDING_PROMPT_VERSION).toBe("lenormand.question-understanding.v25");
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/Preserve meaning,names,polarity,modality,conditions,time/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).not.toMatch(/sourceGloss/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT.split(/\s+/).length).toBeLessThan(160);
    const schemaSource = readFileSync(resolve(process.cwd(), "lib/interpretation/question-understanding.ts"), "utf8");
    expect(schemaSource).not.toMatch(/meaningTokens|tokensShareMeaning|normalization-meaning-shift/);
    // Non-English questions are accepted without a second deterministic gloss layer: DeepSeek
    // is the single authority for question understanding.
    const parsed = parseQuestionUnderstandingContent(JSON.stringify(validProviderContract({
      language: "nld",
      isEnglish: false,
      normalizedQuestion: "What turns Mahican on?",
      subject: "attraction",
      subjects: ["attraction"],
      intent: "explanation",
      intents: ["explanation"],
      semanticTarget: "state",
      propositionText: "what turns Mahican on",
      propositionKind: "state",
      requestedAnswerType: "general",
      temporalOrientation: "present",
      isProposition: false,
      propositionDesirability: "neutral",
      propositionConcepts: ["attraction", "arousal"],
      semanticConfidence: 0.85,
    })));
    expect(parsed.ok).toBe(true);
  });

  it("keeps traditional card polarity fixed in every domain", () => {
    expect(CARD_PROFILES[19]!.polarity).toBe("mixed");
    expect(CARD_PROFILES[19]!.effects).toContain("obstruction");
    expect(CARD_PROFILES[19]!.effects).toContain("stabilisation");
    expect(isAdverseCard(CARD_PROFILES[19]!, ["attraction"])).toBe(true);
    expect(isAdverseCard(CARD_PROFILES[19]!, ["career"])).toBe(true);
  });

  it("uses contextual meanings without rewriting traditional polarity", () => {
    expect(meaningDomain("attraction")).toBe("attraction");
    expect(contextualMeaning(33, "attraction").noun).toMatch(/opened|reached|touched/i);
    expect(contextualMeaning(16, "attraction").noun).toMatch(/fantasy|imagination/i);
    expect(contextualMeaning(34, "attraction").noun).toMatch(/pleasure|abundance|spontaneity/i);
    expect(contextualMeaning(19, "attraction").noun).toMatch(/autonomy|personal space|boundaries/i);
    expect(contextualMeaning(18, "attraction").noun).toMatch(/trust|familiarity|intimacy/i);
    // Profile is unchanged by asking for a contextual meaning.
    expect(CARD_PROFILES[34]!.polarity).toBe("supportive");
    expect(CARD_PROFILES[19]!.polarity).toBe("mixed");
  });
});

describe("NLG realises the actual plan and only the drawn cards", () => {
  it("includes only themes present in the drawn cards and states the plan direction", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: QUESTION,
      cardIds: CARDS,
      understanding: CORRECT,
    });
    expect(reading.plan.analysis.subject).toBe("attraction");
    expect(reading.plan.direction).toBe("mixed");
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/What turns Mahican on/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/opened, reached or touched/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/fantasy, imagination/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/pleasure, abundance and spontaneity/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/autonomy, personal space/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/familiar trust/i);
    expect(`${reading.answer}\n${reading.reading}`).toMatch(/carries both constructive and obstructive evidence/i);
    // No unconditional thematic synthesis beyond the actual card meanings.
    expect(`${reading.answer}\n${reading.reading}`).not.toMatch(/fantasy, freedom, autonomy and trusted familiarity/i);
    expect(reading.reading).not.toMatch(/fantasy, freedom, autonomy and trusted familiarity/i);
  });

  it("produces different answers for different attraction card combinations", async () => {
    const other = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Is he attracted to me?",
      cardIds: [24, 12, 9],
      understanding: {
        ...CORRECT,
        normalizedQuestion: "Is he attracted to me?",
        intent: "yes-no",
        intents: ["yes-no", "current"],
        propositionConcepts: ["attraction"],
      },
    });
    const first = await buildNativeReading({
      spreadId: "sentence-5",
      question: QUESTION,
      cardIds: CARDS,
      understanding: CORRECT,
    });
    expect(other.answer).not.toBe(first.answer);
    expect(other.answer).not.toMatch(/free-flowing pleasure|being opened, reached/i);
    expect(first.answer).not.toMatch(/compliments|admiration/i);
  });

  it("keeps native answer, extended reading, contextual meanings and Copy for AI aligned", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: QUESTION,
      cardIds: CARDS,
      understanding: CORRECT,
    });
    const copy = buildCopyForAiContext(
      "sentence-5",
      QUESTION,
      CARDS.map((id, position) => ({ id, position })),
      "both",
      {
        nativeReading: { answer: reading.answer, reading: reading.reading },
        analysis: reading.plan.analysis as never,
        plan: reading.plan,
      },
    );
    expect(copy).toContain(reading.answer);
    expect(copy).toContain(reading.reading);
    expect(copy).toContain("Card meanings (traditional and effective contextual)");
    expect(copy).toContain("fixed traditional base");
    expect(copy).toContain("Effective contextual [attraction and intimacy]");
    expect(copy).toContain("fixed traditional card profile; contextual meaning does not change polarity or effects");
    expect(copy).toContain("effective polarity mixed");
    expect(copy).toContain("Direction: mixed");
  });
});
