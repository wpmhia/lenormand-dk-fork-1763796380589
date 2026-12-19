import { describe, expect, it } from "vitest";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import type { SpreadId } from "@/lib/spread-definitions";
import { classifyPairRelation, classifyTriple, RELATION_DIRECTION } from "@/lib/interpretation/engine-relations";
import { parseQuestionUnderstandingContent, QUESTION_UNDERSTANDING_SYSTEM_PROMPT, type QuestionUnderstandingHint } from "@/lib/interpretation/question-understanding";
import { buildCopyForAiContext } from "@/lib/copy-for-ai";

/**
 * Mandated regressions: the two reference spreads must be interpreted as wholes, and a
 * question-routing failure must never truncate the general reading.
 */

const FIVE: { spreadId: SpreadId; cardIds: number[]; label: string } = {
  spreadId: "sentence-5",
  cardIds: [31, 25, 29, 7, 2],
  label: "Sun, Ring, Woman, Snake, Clover",
};

const PETIT: { spreadId: SpreadId; cardIds: number[]; label: string } = {
  spreadId: "comprehensive",
  cardIds: [6, 29, 16, 2, 5, 28, 27, 34, 11],
  label: "Clouds|Woman|Stars / Clover|Tree|Man / Letter|Fish|Whip",
};

const CARD_NAMES_FIVE = ["Sun", "Ring", "Woman", "Snake", "Clover"];
const CARD_NAMES_PETIT = ["Clouds", "Woman", "Stars", "Clover", "Tree", "Man", "Letter", "Fish", "Whip"];

const MODES: { mode: string; question: string; original?: string }[] = [
  { mode: "no question", question: "" },
  { mode: "general question", question: "What do I need to know right now?" },
  { mode: "relationship question", question: "Will my relationship improve?" },
  { mode: "unrecognised question", question: "How is the weather on Mars?" },
  { mode: "follow-up question", question: "What stands in the way?", original: "Will my relationship improve?" },
];

function withCase(spread: typeof FIVE, mode: (typeof MODES)[number]) {
  const input = {
    spreadId: spread.spreadId,
    question: mode.question,
    cardIds: [...spread.cardIds],
    originalQuestion: mode.original,
  };
  return mode.mode === "follow-up question"
    ? buildFollowUpReading({ ...input, originalQuestion: mode.original! })
    : buildNativeReading(input);
}

describe("mandated regression: five-card sentence", () => {
  for (const mode of MODES) {
    it(`${mode.mode}: every card contributes and Clover is never a difficult closing card`, async () => {
      const reading = await withCase(FIVE, mode);
      expect(reading.missing).toEqual([]);
      for (const name of CARD_NAMES_FIVE) {
        expect(reading.reading, `${mode.mode}: ${name} must be interpreted`).toContain(name);
      }
      expect(reading.reading).not.toMatch(/closer.*difficulty|closing.*difficulty/i);
      expect(reading.reading).not.toMatch(/momentum thins, and what closes the line/i);
      expect(reading.reading.length).toBeGreaterThan(200);
      expect(reading.plan.direction === "unclear" && mode.mode === "unrecognised question").toBe(false);
    });
  }

  it("the shape narrative is scoped to the whole line", async () => {
    const reading = await buildNativeReading({ spreadId: FIVE.spreadId, question: "Will my relationship improve?", cardIds: [...FIVE.cardIds] });
    const shape = reading.plan.combinations.find((c) => c.key.startsWith("shape."));
    expect(shape?.positions).toEqual([1, 2, 3, 4, 5]);
    expect(shape?.evidence.description).toMatch(/whole/i);
  });

  it("the concluding Clover reads as an opportunity beside the complication", async () => {
    const reading = await buildNativeReading({ spreadId: FIVE.spreadId, question: "Will my relationship improve?", cardIds: [...FIVE.cardIds] });
    expect(reading.reading).toMatch(/Clover[^.]*opportunity/i);
    expect(reading.reading).toMatch(/Snake[^.]*(complication|winding)/i);
  });
});

describe("mandated regression: petit tableau", () => {
  for (const mode of MODES) {
    it(`${mode.mode}: the whole Tableau is interpreted`, async () => {
      const reading = await withCase(PETIT, mode);
      expect(reading.missing).toEqual([]);
      for (const name of CARD_NAMES_PETIT) {
        expect(reading.reading, `${mode.mode}: ${name} must be interpreted`).toContain(name);
      }
      expect(reading.reading.length).toBeGreaterThan(400);
    });
  }

  it("addresses the central Tree, uncertainty and hope, opportunity, communication, resources and tension", async () => {
    const reading = await buildNativeReading({ spreadId: PETIT.spreadId, question: "Will my relationship improve?", cardIds: [...PETIT.cardIds] });
    const text = reading.reading;
    expect(text).toMatch(/Tree/i);
    expect(text).toMatch(/Clouds/i);
    expect(text).toMatch(/Stars/i);
    expect(text).toMatch(/Clover/i);
    expect(text).toMatch(/Letter/i);
    expect(text).toMatch(/Fish/i);
    expect(text).toMatch(/Whip/i);
    expect(text).toMatch(/Woman|Man/i);
  });

  it("is never reduced to a single pair", async () => {
    const reading = await buildNativeReading({ spreadId: PETIT.spreadId, question: "Will my relationship improve?", cardIds: [...PETIT.cardIds] });
    const paragraphs = reading.reading.split(/\n\n/).filter(Boolean);
    expect(paragraphs.length).toBeGreaterThanOrEqual(4);
    const lineKeys = reading.sections.find((section) => section.id === "movement")?.keys ?? [];
    expect(lineKeys.filter((key) => key.startsWith("grid.line.")).length).toBeGreaterThanOrEqual(4);
  });

  it("renders the same card coverage for a recognised and an unrecognised question", async () => {
    const recognised = await buildNativeReading({ spreadId: PETIT.spreadId, question: "Will my relationship improve?", cardIds: [...PETIT.cardIds] });
    const unrecognised = await buildNativeReading({ spreadId: PETIT.spreadId, question: "How is the weather on Mars?", cardIds: [...PETIT.cardIds] });
    const strip = (text: string) => text.replace(/\s+/g, " ").trim();
    for (const name of CARD_NAMES_PETIT) {
      expect(strip(unrecognised.reading)).toContain(name);
      expect(strip(recognised.reading)).toContain(name);
    }
    expect(unrecognised.plan.analysis.understood).toBe(false);
    expect(unrecognised.answer).toMatch(/rephras/i);
    expect(recognised.plan.analysis.understood).toBe(true);
  });
});

const CASE_A_QUESTION = "What is Mahican doing now, and what will she still do tonight?";
const CASE_A_CARDS = [25, 30, 19, 4, 18];
const CASE_A_UNDERSTANDING: QuestionUnderstandingHint = {
  normalizedQuestion: CASE_A_QUESTION,
  subject: "family",
  subjects: ["family"],
  intent: "current",
  intents: ["current", "future"],
  requestedAnswerType: "interpretation",
  temporalOrientation: "mixed",
  timeframe: "tonight",
  entities: [{ text: "Mahican", type: "person" }],
  negation: false,
  conditional: false,
  assumption: null,
};

const CASE_B_QUESTION =
  "Should I still send her something after I misbehaved? She has not yet let me know that she is home again.";
const CASE_B_CARDS = [12, 9, 7, 30, 32];
const CASE_B_UNDERSTANDING: QuestionUnderstandingHint = {
  normalizedQuestion: CASE_B_QUESTION,
  subject: "communication",
  subjects: ["communication"],
  intent: "communication-guidance",
  intents: ["communication-guidance"],
  requestedAnswerType: "communication-guidance",
  temporalOrientation: "mixed",
  temporalContext: "I misbehaved",
  referencedEvents: ["I misbehaved"],
  negation: false,
  conditional: false,
  assumption: null,
};

describe("mandated regression: current and future situation", () => {
  it("answers both temporal parts, keeps closing mitigation and avoids unsupported claims", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_A_QUESTION,
      cardIds: CASE_A_CARDS,
      understanding: CASE_A_UNDERSTANDING,
    });
    const text = `${reading.answer}\n${reading.reading}`;
    expect(reading.plan.analysis.temporalOrientation).toBe("mixed");
    expect(reading.plan.direction).not.toBe("unfavourable");
    expect(reading.answer).toMatch(/now/i);
    expect(reading.answer).toMatch(/tonight/i);
    expect(reading.answer).toMatch(/routine/i);
    expect(reading.answer).toMatch(/calm|maturity/i);
    expect(reading.answer).toMatch(/privacy/i);
    expect(reading.answer).toMatch(/familiar surroundings|home/i);
    expect(reading.answer).toMatch(/companionship|loyalty/i);
    expect(reading.answer).toMatch(/House/);
    expect(reading.answer).toMatch(/Dog/);
    expect(reading.answer).toMatch(/symbolic|not a factual report/i);
    expect(text).not.toMatch(/explanation is not guaranteed|guarantee an explanation|prove wrongdoing/i);
    expect(text).not.toMatch(/taking action/i);
    expect(text).not.toMatch(/no later card supplies a clear counterweight/i);
    expect(reading.reading).toMatch(/House.*Dog.*counterweight|House.*Dog.*mitigated/i);
    for (const name of ["Ring", "Lily", "Tower", "House", "Dog"]) expect(text).toContain(name);
  });

  it("keeps the same temporal synthesis in the local fallback", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_A_QUESTION,
      cardIds: CASE_A_CARDS,
    });
    expect(reading.answer).toMatch(/now/i);
    expect(reading.answer).toMatch(/tonight/i);
    expect(reading.answer).not.toMatch(/taking action|explanation/i);
    expect(reading.plan.direction).not.toBe("unfavourable");
  });
});

describe("mandated regression: communication decision", () => {
  it("answers initiating contact directly and gives conditional apology guidance", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_B_QUESTION,
      cardIds: CASE_B_CARDS,
      understanding: CASE_B_UNDERSTANDING,
    });
    const text = `${reading.answer}\n${reading.reading}`;
    expect(reading.plan.analysis.negation).toBe(false);
    expect(reading.answer).toMatch(/yes.*(?:send|reach out)|(?:send|reach out).*with care/i);
    expect(reading.answer).toMatch(/nervous conversation/i);
    expect(reading.answer).toMatch(/conciliatory gesture/i);
    expect(reading.answer).toMatch(/complication|detour/i);
    expect(reading.answer).toMatch(/calm|maturity/i);
    expect(reading.answer).toMatch(/mood|feeling/i);
    expect(reading.answer).toMatch(/if you have not yet apologised/i);
    expect(reading.answer).toMatch(/if you already have/i);
    expect(reading.answer).not.toMatch(/about I misbehaved|around I misbehaved/i);
    expect(text).not.toMatch(/guarantee an explanation|prove wrongdoing|no later card supplies a clear counterweight/i);
    expect(reading.reading).not.toMatch(/Birds leaves/i);
    expect(reading.reading).not.toMatch(/The uncertainty is answered/);
    expect(reading.reading).not.toMatch(/Snake[^.]*(?:other woman|another person|lover)/i);
    for (const name of ["Birds", "Bouquet", "Snake", "Lily", "Moon"]) expect(text).toContain(name);
  });

  it("keeps adjacent favourable relations from forcing Snake–Lily–Moon unfavourable", () => {
    expect(classifyPairRelation(7, 30)).toBe("clarity-after-doubt");
    expect(classifyPairRelation(30, 32)).toBe("opportunity-firming");
    expect(RELATION_DIRECTION[classifyPairRelation(7, 30)]).toBe("favourable");
    expect(RELATION_DIRECTION[classifyPairRelation(30, 32)]).toBe("favourable");
    const triple = classifyTriple([7, 30, 32]);
    expect(triple.direction).not.toBe("unfavourable");
    expect(triple.relation).toBe("triple-adverse-mitigated");
  });

  it("ignores a negative background statement when the main ask is not negated", () => {
    const analysis = {
      ...CASE_B_UNDERSTANDING,
      negation: true,
    };
    expect(parseQuestionUnderstandingContent(JSON.stringify({
      language: "en",
      isEnglish: true,
      normalizedQuestion: CASE_B_QUESTION,
      subject: "communication",
      subjects: ["communication"],
      intent: "communication-guidance",
      intents: ["communication-guidance"],
      requestedAnswerType: "communication-guidance",
      temporalOrientation: "mixed",
      temporalContext: "I misbehaved",
      timeframe: null,
      referencedEvents: ["I misbehaved"],
      implicitSubjects: [],
      embeddedAssumptions: [],
      unresolvedAmbiguities: [],
      missingInformation: [],
      semanticConfidence: 0.9,
      uncertain: false,
      conditional: false,
      stakes: null,
      alternatives: [],
      entities: [],
      assumption: null,
    })).ok).toBe(true);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/negative statement in background context/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/initiating contact, replying, apologising, waiting, or requesting information/i);
    return buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_B_QUESTION,
      cardIds: CASE_B_CARDS,
      understanding: analysis,
    }).then((reading) => {
      expect(reading.plan.analysis.negation).toBe(false);
      expect(reading.answer).not.toMatch(/framed negatively|framed around something not happening/i);
    });
  });

  it("keeps the displayed reading and Copy for AI export on the same interpretation", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_B_QUESTION,
      cardIds: CASE_B_CARDS,
      understanding: CASE_B_UNDERSTANDING,
    });
    const exported = buildCopyForAiContext(
      "sentence-5",
      CASE_B_QUESTION,
      CASE_B_CARDS.map((id, index) => ({ id, position: index + 1 })),
      "both",
      {
        nativeReading: { answer: reading.answer, reading: reading.reading },
        analysis: reading.plan.analysis as never,
        plan: reading.plan,
      },
    );
    expect(exported).toContain(reading.answer);
    expect(exported).toContain(reading.reading);
    expect(exported).toContain("communication-guidance");
    expect(exported).not.toContain("No reviewed combination text is catalogued");
  });
});

const CASE_C_QUESTION = "What does Mahican think of me now?";
const CASE_C_CARDS = [4, 20, 28, 33, 2, 22, 11, 6, 15];
const CASE_C_UNDERSTANDING: QuestionUnderstandingHint = {
  normalizedQuestion: CASE_C_QUESTION,
  subject: "love",
  subjects: ["love"],
  intent: "emotional",
  intents: ["emotional", "current"],
  requestedAnswerType: "interpretation",
  temporalOrientation: "present",
  unresolvedAmbiguities: ["the relationship type between Mahican and the querier is not specified"],
  entities: [{ text: "Mahican", type: "person" }],
  negation: false,
  conditional: false,
  assumption: null,
};

describe("mandated regression: personal perception in a nine-card Petit Tableau", () => {
  it("recognises personal perception, keeps an unnamed relationship type out of ambiguity and preserves idiomatic normalisation", async () => {
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/idiomatic standard English/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/personal perception/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/unspecified relationship type or role.*not an ambiguous person reference/i);

    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: CASE_C_QUESTION,
      cardIds: CASE_C_CARDS,
      understanding: CASE_C_UNDERSTANDING,
    });
    expect(reading.plan.analysis.subject).toBe("love");
    expect(reading.plan.analysis.intent).toBe("emotional");
    expect(reading.plan.analysis.ambiguous).toBe(false);
    expect(reading.plan.analysis.uncertain).toBe(false);
    expect(reading.plan.analysis.unresolvedAmbiguities).toEqual([]);

    const intentionsLabel = await buildNativeReading({
      spreadId: "comprehensive",
      question: CASE_C_QUESTION,
      cardIds: CASE_C_CARDS,
      understanding: { ...CASE_C_UNDERSTANDING, intent: "intentions", intents: ["intentions", "current"] },
    });
    expect(intentionsLabel.plan.analysis.intent).toBe("emotional");
    expect(intentionsLabel.plan.analysis.intents).not.toContain("intentions");
    expect(intentionsLabel.answer).not.toMatch(/private intentions as fact/i);
  });

  it("synthesises the whole tableau into a direct symbolic answer with conditional person-card roles", async () => {
    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: CASE_C_QUESTION,
      cardIds: CASE_C_CARDS,
      understanding: CASE_C_UNDERSTANDING,
    });
    const answer = reading.answer;
    const text = `${answer}\n${reading.reading}`;
    expect(answer).toMatch(/if Man represents Mahican/i);
    expect(answer).toMatch(/if it represents you/i);
    expect(answer).toMatch(/warmth|interest/i);
    expect(answer).toMatch(/friction|uncertainty/i);
    expect(answer).toMatch(/protective|strength/i);
    expect(answer).toMatch(/symbolic|not a confirmed|private thoughts/i);
    for (const name of ["House", "Garden", "Man", "Key", "Clover", "Paths", "Whip", "Clouds", "Bear"]) {
      expect(answer, `answer should synthesise ${name}`).toContain(name);
      expect(reading.reading, `reading should cover ${name}`).toContain(name);
    }
    expect(text).not.toMatch(/Man \(Man\)|Woman \(Woman\)/);
    expect(text).not.toMatch(/rephras|question refers to something it does not name|does not name a subject/i);
    expect(reading.reading).toMatch(/read the person card conditionally/i);
  });

  it("resolves a person-card role when the question explicitly supports it", async () => {
    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: "What does he think of me now?",
      cardIds: CASE_C_CARDS,
      understanding: {
        ...CASE_C_UNDERSTANDING,
        normalizedQuestion: "What does he think of me now?",
        entities: [],
      },
    });
    expect(reading.reading).toMatch(/Man sits at position 3 and stands for the man you asked about/i);
    expect(reading.answer).toMatch(/the man you asked about comes across as/i);
    expect(reading.answer).not.toMatch(/if Man represents/i);
  });

  it("interprets person-card combinations with their actual themes and distinct position evidence", async () => {
    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: CASE_C_QUESTION,
      cardIds: CASE_C_CARDS,
      understanding: CASE_C_UNDERSTANDING,
    });
    const allCombinations = [
      ...reading.plan.combinations,
      ...reading.plan.supporting,
      ...reading.plan.contradicting,
      ...reading.plan.secondary,
    ];
    const keys = allCombinations.map((item) => item.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const item of allCombinations) {
      if (item.relation.startsWith("triple.")) {
        expect(item.key).toContain(item.positions.join("-"));
      }
      if (item.relationType === "adjacent-pair") {
        expect(item.key).toContain(item.positions.join("-"));
      }
    }
    expect(reading.plan.dominant?.key).toBeTruthy();
    expect(reading.plan.conclusion.evidence.every((item) => item.positions.length > 0 && item.cards.length > 0)).toBe(true);

    const personPair = buildCopyForAiContext(
      "comprehensive",
      CASE_C_QUESTION,
      CASE_C_CARDS.map((id, index) => ({ id, position: index + 1 })),
      "both",
      {
        nativeReading: { answer: reading.answer, reading: reading.reading },
        analysis: reading.plan.analysis as never,
        plan: reading.plan,
      },
    );
    expect(personPair).toContain(reading.answer);
    expect(personPair).toContain(reading.reading);
    expect(personPair).toMatch(/Garden.*Man|Man.*Garden/);
    expect(personPair).toMatch(/home life|social life/);
    expect(personPair).not.toContain("No reviewed combination text is catalogued");
  });
});


