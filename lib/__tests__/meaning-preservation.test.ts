import { describe, expect, it } from "vitest";
import {
  parseQuestionUnderstandingContent,
  QUESTION_UNDERSTANDING_PROMPT_VERSION,
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  type QuestionUnderstandingHint,
} from "@/lib/interpretation/question-understanding";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { cardProfileForSubjects, contextualMeaning, meaningDomain } from "@/lib/interpretation/knowledge/context";
import { isAdverseCard } from "@/lib/interpretation/engine-relations";

const CARDS = [33, 16, 34, 19, 18];
const QUESTION = "Wat windt Mahican op?";

const CORRECT: QuestionUnderstandingHint = {
  normalizedQuestion: "What turns Mahican on?",
  sourceGloss: "sexually arouse or excite",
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

describe("meaning preservation from question understanding to the native reading", () => {
  it("requires idiom-, grammar- and register-aware normalisation with a source gloss", () => {
    expect(QUESTION_UNDERSTANDING_PROMPT_VERSION).toBe("lenormand.question-understanding.v9");
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/separable verbs/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/direct object/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/never sanitize/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/sourceGloss/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/subject attraction/i);
  });

  it("accepts a faithful source gloss and rejects a normalisation that drifts to a different meaning", () => {
    const faithful = parseQuestionUnderstandingContent(JSON.stringify({
      language: "nld",
      isEnglish: false,
      normalizedQuestion: "What turns Mahican on?",
      sourceGloss: "sexually arouse or excite",
      subject: "attraction",
      subjects: ["attraction"],
      intent: "explanation",
      intents: ["explanation", "current"],
      semanticTarget: "state",
      propositionConcepts: ["sexual attraction", "arousal", "desire"],
      entities: [{ text: "Mahican", type: "person" }],
      semanticConfidence: 0.85,
      uncertain: false,
    }));
    expect(faithful.ok).toBe(true);

    const drifted = parseQuestionUnderstandingContent(JSON.stringify({
      language: "nld",
      isEnglish: false,
      normalizedQuestion: "What is Mahican up to?",
      sourceGloss: "sexually arouse or excite",
      subject: null,
      subjects: [],
      intent: "intentions",
      intents: ["intentions"],
      semanticTarget: "action",
      propositionConcepts: ["intentions", "activity"],
      entities: [{ text: "Mahican", type: "person" }],
      semanticConfidence: 0.85,
      uncertain: false,
    }));
    expect(drifted.ok).toBe(false);
    if (!drifted.ok) expect(drifted.issues).toContain("normalization-meaning-shift");
  });

  it("maps attraction to its own contextual domain and treats Tower as autonomy rather than obstruction", () => {
    expect(meaningDomain("attraction")).toBe("attraction");
    expect(contextualMeaning(33, "attraction").noun).toMatch(/opened|reached|touched/i);
    expect(contextualMeaning(16, "attraction").noun).toMatch(/fantasy|imagination/i);
    expect(contextualMeaning(34, "attraction").noun).toMatch(/pleasure|abundance|spontaneity/i);
    expect(contextualMeaning(19, "attraction").noun).toMatch(/autonomy|personal space|boundaries/i);
    expect(contextualMeaning(18, "attraction").noun).toMatch(/trust|familiarity|intimacy/i);

    const attractionTower = cardProfileForSubjects(19, ["attraction"])!;
    expect(attractionTower.polarity).toBe("supportive");
    expect(isAdverseCard(CARD_PROFILES[19]!, ["attraction"])).toBe(false);
    expect(isAdverseCard(CARD_PROFILES[19]!, ["career"])).toBe(true);
  });

  it("answers the reported question concretely from the cards instead of the mistranslation", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: QUESTION,
      cardIds: CARDS,
      understanding: CORRECT,
    });
    expect(reading.plan.analysis.subject).toBe("attraction");
    expect(reading.plan.analysis.normalizedQuestion).toBe("What turns Mahican on?");
    expect(reading.plan.direction).toBe("favourable");
    expect(reading.answer).toMatch(/What turns Mahican on/i);
    expect(reading.answer).toMatch(/opened, reached or touched/i);
    expect(reading.answer).toMatch(/fantasy, imagination/i);
    expect(reading.answer).toMatch(/pleasure, abundance and spontaneity/i);
    expect(reading.answer).toMatch(/autonomy, personal space/i);
    expect(reading.answer).toMatch(/familiar trust/i);
    expect(reading.answer).toMatch(/specific sexual preference/i);
    expect(reading.answer).not.toMatch(/source of the difficulty|emotional distance|give-and-take/i);
    expect(reading.reading).toMatch(/attraction context/i);
    expect(reading.reading).toMatch(/Taken as a whole/i);
    expect(reading.reading).not.toMatch(/institution|hierarchy|employment/i);
  });
});
