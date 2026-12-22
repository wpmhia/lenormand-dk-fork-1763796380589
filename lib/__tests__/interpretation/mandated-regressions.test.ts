import { describe, expect, it } from "vitest";
import { buildNativeReading, buildFollowUpReading } from "@/lib/interpretation/narrative";
import type { SpreadId } from "@/lib/spread-definitions";
import { classifyPairRelation, classifyTriple, RELATION_DIRECTION } from "@/lib/interpretation/engine-relations";
import { parseQuestionUnderstandingContent, QUESTION_UNDERSTANDING_SYSTEM_PROMPT, type QuestionUnderstandingHint } from "@/lib/interpretation/question-understanding";
import { buildCopyForAiContext } from "@/lib/copy-for-ai";
import { resolveQuestionAnalysis, routeQuestion } from "@/lib/interpretation/question-router";
import { interpretPairContext } from "@/lib/interpretation/contextual";
import { normalizeLanguageCode } from "@/lib/interpretation/language-codes";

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
  semanticRoles: {
    actor: "the querent",
    recipient: "her",
    action: "send something",
    purpose: null,
    temporalContext: "after I misbehaved",
    outcome: "send her something",
  },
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
    expect(reading.answer).toMatch(/^Yes\b/i);
    expect(reading.answer).toMatch(/send/i);
    expect(reading.answer).toMatch(/her/i);
    expect(reading.answer).toMatch(/after I misbehaved/i);
    expect(reading.answer).toMatch(/Snake/i);
    expect(reading.answer).toMatch(/complication|detour/i);
    expect(reading.answer).toMatch(/Bouquet|conciliatory gesture|inviting approach/i);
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
      negation: false,
      conditional: false,
      semanticTarget: "action",
      isProposition: false,
      propositionDesirability: "neutral",
      propositionConcepts: [],
      actionPhrase: "send a message",
      actionStance: "directive",
      semanticRoles: null,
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
  semanticRoles: {
    actor: "Mahican",
    recipient: "you",
    action: "think",
    purpose: null,
    temporalContext: null,
    outcome: null,
  },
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

    const localRoute = routeQuestion(CASE_C_QUESTION);
    expect(localRoute.intent).toBe("emotional");
    expect(routeQuestion("What are his intentions?").intent).toBe("intentions");
  });

  it("answers personal perception concisely and interprets the person card symbolically without hypothetical identities", async () => {
    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: CASE_C_QUESTION,
      cardIds: CASE_C_CARDS,
      understanding: CASE_C_UNDERSTANDING,
    });
    const answer = reading.answer;
    const text = `${answer}\n${reading.reading}`;
    expect(answer).toMatch(/Mahican/i);
    expect(answer).toMatch(/warmth|interest/i);
    expect(answer).toMatch(/reservation|friction|uncertainty/i);
    expect(answer).toMatch(/comes across/i);
    expect(answer).not.toMatch(/if Man represents|if it represents you|another man|other woman|the queried man/i);
    expect(answer.length).toBeLessThan(700);
    expect(answer.split(/(?<=[.!?])\s+/).filter(Boolean).length).toBeLessThanOrEqual(4);
    for (const name of ["House", "Garden", "Man", "Key", "Clover", "Paths", "Whip", "Clouds", "Bear"]) {
      expect(reading.reading, `reading should cover ${name}`).toContain(name);
    }
    expect(text).not.toMatch(/Man \(Man\)|Woman \(Woman\)/);
    expect(text).not.toMatch(/rephras|question refers to something it does not name|does not name a subject/i);
    expect(reading.reading).toMatch(/person card;.*symbolically without fixing an identity/i);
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
        semanticRoles: {
          actor: "the man you asked about",
          recipient: "you",
          action: "think",
          purpose: null,
          temporalContext: null,
          outcome: null,
        },
      },
    });
    expect(reading.reading).toMatch(/Man sits at position 3 as the man you asked about/i);
    expect(reading.answer).toMatch(/the man you asked about comes across as/i);
    expect(reading.answer).not.toMatch(/if Man represents/i);
  });

  it("interprets person-card combinations with their actual themes and distinct position evidence", async () => {
    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: CASE_C_QUESTION,
      cardIds: CASE_C_CARDS,
      understanding: CASE_C_UNDERSTANDING,
    });    const allCombinations = [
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

const CASE_D_QUESTION = "Why has Mahican not seen my message?";
const CASE_D_DUTCH = "Waarom heeft Mahican mijn bericht niet gezien?";
const CASE_D_CARDS = [25, 10, 15, 32, 30];
const CASE_D_UNDERSTANDING: QuestionUnderstandingHint = {
  normalizedQuestion: CASE_D_QUESTION,
  subject: "communication",
  subjects: ["communication"],
  intent: "explanation",
  intents: ["explanation", "retrospective"],
  requestedAnswerType: "explanation",
  temporalOrientation: "past",
  entities: [{ text: "Mahican", type: "person" }],
  negation: true,
  conditional: false,
  assumption: null,
};

describe("mandated regression: interrupted communication explanation", () => {
  it("answers the symbolic reason, integrates the constructive closing and avoids unrelated relationship outcomes", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_D_QUESTION,
      cardIds: CASE_D_CARDS,
      understanding: CASE_D_UNDERSTANDING,
    });
    const answer = reading.answer;
    const text = `${answer}\n${reading.reading}`;
    expect(answer).toMatch(/message|contact/i);
    expect(answer).toMatch(/Scythe|cut off|interrupted/i);
    expect(answer).toMatch(/boundary/i);
    expect(answer).toMatch(/Moon.*Lily|Lily/i);
    expect(answer).toMatch(/calm|composure/i);
    expect(answer).toMatch(/soften|not.*final|rather than making it final/i);
    expect(answer).toMatch(/symbolic/i);
    expect(answer).not.toMatch(/\b(?:rejection|separation|infidelity|unfaithful|affair|breakup|break-up|divorce|cheating)\b/i);
    expect(text).not.toMatch(/question is framed around something not happening|That pattern is the thread/i);
    expect(answer.split(/(?<=[.!?])\s+/).filter(Boolean).length).toBeLessThanOrEqual(6);
    for (const name of ["Ring", "Scythe", "Bear", "Moon", "Lily"]) expect(text).toContain(name);
    expect(reading.plan.analysis.negation).toBe(true);
    expect(reading.plan.analysis.temporalOrientation).toBe("past");
  });

  it("keeps English output and matching interpretation for the original Dutch question", async () => {
    const english = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_D_QUESTION,
      cardIds: CASE_D_CARDS,
      understanding: CASE_D_UNDERSTANDING,
    });
    const dutch = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_D_DUTCH,
      cardIds: CASE_D_CARDS,
      understanding: CASE_D_UNDERSTANDING,
    });
    expect(dutch.answer).toBe(english.answer);
    expect(dutch.reading).toBe(english.reading);
    expect(`${dutch.answer}\n${dutch.reading}`).not.toMatch(/\b(?:waarom|heeft|bericht|niet|gezien)\b/i);
  });

  it("keeps the local fallback coherent for the same explanation question", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_D_QUESTION,
      cardIds: CASE_D_CARDS,
    });
    expect(reading.answer).toMatch(/Scythe|interrupted|cut/i);
    expect(reading.answer).toMatch(/Moon|Lily|calm/i);
    expect(reading.answer).not.toMatch(/\b(?:rejection|separation|infidelity|unfaithful|affair|breakup|divorce)\b/i);
    expect(reading.answer).not.toMatch(/That pattern is the thread|framed around something not happening/i);
  });

  it("exports the same displayed explanation to Copy for AI", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_D_QUESTION,
      cardIds: CASE_D_CARDS,
      understanding: CASE_D_UNDERSTANDING,
    });
    const exported = buildCopyForAiContext(
      "sentence-5",
      CASE_D_QUESTION,
      CASE_D_CARDS.map((id, index) => ({ id, position: index + 1 })),
      "both",
      {
        nativeReading: { answer: reading.answer, reading: reading.reading },
        analysis: reading.plan.analysis as never,
        plan: reading.plan,
      },
    );
    expect(exported).toContain(reading.answer);
    expect(exported).toContain(reading.reading);
    expect(exported).toContain("Why has Mahican not seen my message?");
  });
});

describe("all four regression cases accept their original Dutch questions", () => {
  const cases = [
    { name: "A", dutch: "Wat doet Mahican nu, en wat zal ze vanavond nog doen?", english: CASE_A_QUESTION, cards: CASE_A_CARDS, spreadId: "sentence-5" as const, understanding: CASE_A_UNDERSTANDING },
    { name: "B", dutch: "Zal ik haar nog iets sturen nadat ik me heb misdragen? Ze heeft me nog niet laten weten dat ze weer thuis is.", english: CASE_B_QUESTION, cards: CASE_B_CARDS, spreadId: "sentence-5" as const, understanding: CASE_B_UNDERSTANDING },
    { name: "C", dutch: "Wat denkt Mahican nu van mij?", english: CASE_C_QUESTION, cards: CASE_C_CARDS, spreadId: "comprehensive" as const, understanding: CASE_C_UNDERSTANDING },
    { name: "D", dutch: CASE_D_DUTCH, english: CASE_D_QUESTION, cards: CASE_D_CARDS, spreadId: "sentence-5" as const, understanding: CASE_D_UNDERSTANDING },
  ];
  for (const item of cases) {
    it(`Case ${item.name}: Dutch input with validated English context produces the same coherent English reading`, async () => {
      const english = await buildNativeReading({
        spreadId: item.spreadId,
        question: item.english,
        cardIds: item.cards,
        understanding: item.understanding,
      });
      const dutch = await buildNativeReading({
        spreadId: item.spreadId,
        question: item.dutch,
        cardIds: item.cards,
        understanding: item.understanding,
      });
      expect(dutch.answer).toBe(english.answer);
      expect(dutch.reading).toBe(english.reading);
      expect(dutch.answer.length).toBeGreaterThan(40);
      expect(`${dutch.answer}\n${dutch.reading}`).not.toMatch(/\b(?:wat|doet|vanavond|waarom|heeft|bericht|niet|gezien|sturen|thuis)\b/i);
    });
  }
});

const CASE_E_QUESTION =
  "How will Mahican present herself and communicate tomorrow morning?";
const CASE_E_DUTCH =
  "Hoe zal Mahican zich morgenochtend opstellen en communiceren?";
const CASE_E_CARDS = [13, 33, 9, 16, 12];
const CASE_E_UNDERSTANDING: QuestionUnderstandingHint = {
  normalizedQuestion: CASE_E_QUESTION,
  subject: "communication",
  subjects: ["communication"],
  intent: "prediction",
  intents: ["prediction", "future"],
  requestedAnswerType: "prediction",
  temporalOrientation: "future",
  timeframe: "tomorrow morning",
  entities: [{ text: "Mahican", type: "person" }],
  negation: false,
  conditional: false,
  assumption: null,
  semanticRoles: {
    actor: "Mahican",
    recipient: null,
    action: "present herself and communicate",
    purpose: null,
    temporalContext: null,
    outcome: null,
  },
};

describe("mandated regression: prediction of presentation and communication", () => {
  it("treats Stars–Birds as hopeful communication, not an automatic blockage", () => {
    expect(classifyPairRelation(16, 12, ["communication"])).toBe("opportunity-firming");
    expect(classifyPairRelation(16, 12, ["communication"])).not.toBe("resolution-blocked");
    expect(RELATION_DIRECTION[classifyPairRelation(16, 12, ["communication"])]).toBe("favourable");
    expect(classifyPairRelation(16, 12)).not.toBe("resolution-blocked");
    const pair = interpretPairContext(16, 12, "opportunity-firming", "communication");
    expect(pair.text).toMatch(/hopeful|lively/i);
    expect(pair.text).toMatch(/communication|conversation/i);
    expect(pair.text).toMatch(/nervous|nerves/i);
    expect(pair.text).not.toMatch(/blocked|out of reach/i);
  });

  it("keeps Bouquet–Stars–Birds constructive instead of interrupted renewal", () => {
    const contextual = classifyTriple([9, 16, 12], ["communication"]);
    expect(contextual.relation).toBe("triple-confirms");
    expect(contextual.direction).toBe("favourable");
    expect(classifyTriple([9, 16, 12]).relation).not.toBe("triple-interrupted-renewal");
    expect(classifyTriple([9, 16, 12]).direction).not.toBe("unfavourable");
  });

  it("answers the prediction directly from the plan for the original five cards in tomorrow morning", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_E_QUESTION,
      cardIds: CASE_E_CARDS,
      understanding: CASE_E_UNDERSTANDING,
    });
    const answer = reading.answer;
    expect(reading.plan.analysis.requestedAnswerType).toBe("prediction");
    expect(reading.plan.analysis.temporalOrientation).toBe("future");
    expect(reading.plan.direction).toBe("favourable");
    expect(answer).toMatch(/^Tomorrow morning/i);
    expect(answer).toMatch(/Mahican/);
    expect(answer).toMatch(/open|constructive/i);
    expect(answer).toMatch(/communicat/i);
    for (const name of ["Child", "Key", "Bouquet", "Stars", "Birds"]) {
      expect(`${answer}\n${reading.reading}`, name).toContain(name);
    }
    expect(answer).not.toMatch(/explanation is not guaranteed|present dynamic|blocked|interrupted/i);
    expect(answer.split(/(?<=[.!?])\s+/).filter(Boolean).length).toBeLessThanOrEqual(5);
    expect(reading.reading).not.toMatch(/no later card supplies a clear counterweight|resolution-blocked/i);
    expect(reading.reading).toMatch(/constructive weight|constructive combinations|supportive/i);
  });

  it("keeps the constructive majority when one mixed note is present", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_E_QUESTION,
      cardIds: [9, 16, 12, 11, 31],
      understanding: CASE_E_UNDERSTANDING,
    });
    expect(reading.plan.analysis.requestedAnswerType).toBe("prediction");
    expect(reading.plan.direction).not.toBe("unfavourable");
    expect(reading.plan.direction).not.toBe("mixed");
    expect(reading.answer).toMatch(/constructive|open/i);
    expect(reading.answer).toMatch(/more weight|moving forward/i);
    expect(reading.answer).not.toMatch(/explanation is not guaranteed|present dynamic|only a partial counterweight/i);
  });

  it("renders the original Dutch question with English output", async () => {
    const dutch = await buildNativeReading({
      spreadId: "sentence-5",
      question: CASE_E_DUTCH,
      cardIds: CASE_E_CARDS,
      understanding: CASE_E_UNDERSTANDING,
    });
    expect(dutch.answer).toMatch(/^Tomorrow morning/i);
    expect(`${dutch.answer}\n${dutch.reading}`).not.toMatch(/\b(?:Hoe|morgenochtend|opstellen|communiceren)\b/);
  });
});

describe("mandated regression: follow-up context and reference resolution", () => {
  it("resolves follow-up subject, person and time from the previous reading context instead of falling back to neutral", () => {
    const original: QuestionUnderstandingHint = {
      normalizedQuestion: "What does Mahican think of me now?",
      subject: "love",
      subjects: ["love"],
      intent: "emotional",
      intents: ["emotional", "current"],
      temporalOrientation: "present",
      entities: [{ text: "Mahican", type: "person" }],
      uncertain: false,
    };
    const resolved = resolveQuestionAnalysis("What will she do tomorrow morning?", {
      originalQuestion: original.normalizedQuestion,
      originalUnderstanding: original,
      understanding: {
        normalizedQuestion: "What will she do tomorrow morning?",
        subject: null,
        subjects: [],
        intent: null,
        intents: [],
        uncertain: true,
        entities: [],
      },
    });
    expect(resolved.subject).toBe("love");
    expect(resolved.subjects).toContain("love");
    expect(resolved.understood).toBe(true);
    expect(resolved.understandingSource).not.toBe("native-neutral");
    expect(resolved.ambiguous).toBe(false);
    expect(resolved.entities?.some((entity) => entity.text === "Mahican" && entity.type === "person")).toBe(true);
    expect(resolved.timeframe).toBe("tomorrow morning");
  });

  it("answers a pronoun follow-up using the previous named person and future horizon", async () => {
    const reading = await buildFollowUpReading({
      spreadId: "sentence-5",
      question: "What will she do tomorrow morning?",
      originalQuestion: "What does Mahican think of me now?",
      originalUnderstanding: {
        normalizedQuestion: "What does Mahican think of me now?",
        subject: "love",
        subjects: ["love"],
        intent: "emotional",
        intents: ["emotional", "current"],
        temporalOrientation: "present",
        entities: [{ text: "Mahican", type: "person" }],
        uncertain: false,
      },
      cardIds: [4, 20, 28, 33, 2],
      understanding: {
        normalizedQuestion: "What will she do tomorrow morning?",
        subject: null,
        subjects: [],
        intent: "prediction",
        intents: ["prediction", "future"],
        requestedAnswerType: "prediction",
        temporalOrientation: "future",
        timeframe: "tomorrow morning",
        uncertain: false,
        entities: [],
      },
    });
    expect(reading.plan.analysis.understood).toBe(true);
    expect(reading.plan.analysis.subject).toBe("love");
    expect(reading.plan.analysis.requestedAnswerType).toBe("prediction");
    expect(reading.answer).toMatch(/same cards/i);
    expect(reading.answer).toMatch(/Tomorrow morning/);
    expect(reading.answer).toMatch(/Mahican/);
    expect(reading.answer).not.toMatch(/rephras|native-neutral/i);
  });

  it("instructs the understanding service to resolve follow-up references from prior context", () => {
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/ORIGINAL QUESTION CONTEXT/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/resolve personal references and demonstratives/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/do not answer the original question/i);
  });
});

describe("mandated regression: remaining morning defects", () => {
  it("filters a hypothetical third-person remark from established events", () => {
    const question = "What if he says after the meeting that he is busy? Should I wait?";
    const analysis = resolveQuestionAnalysis(question, {
      understanding: {
        normalizedQuestion: question,
        subject: "love",
        subjects: ["love"],
        intent: "behavioral-guidance",
        intents: ["behavioral-guidance", "conditions"],
        requestedAnswerType: "guidance",
        temporalOrientation: "future",
        temporalContext: "if he says after the meeting that he is busy",
        referencedEvents: ["if he says he is busy", "he said he was busy"],
        conditional: true,
        uncertain: false,
      },
    });
    expect(analysis.conditional).toBe(true);
    expect(analysis.temporalContext).toBeNull();
    expect(analysis.referencedEvents).toEqual([]);
    expect(routeQuestion("What if he calls after the meeting?").temporalContext).toBeNull();
  });

  it("keeps the provider's causal yes/no analysis instead of overriding its intent locally", async () => {
    const question = "Will she stay because she is angry?";
    const hint: QuestionUnderstandingHint = {
      normalizedQuestion: question,
      subject: "love",
      subjects: ["love"],
      intent: "explanation",
      intents: ["explanation"],
      requestedAnswerType: "explanation",
      temporalOrientation: "future",
      uncertain: false,
    };
    const analysis = resolveQuestionAnalysis(question, { understanding: hint });
    expect(analysis.intent).toBe("explanation");
    expect(analysis.requestedAnswerType).toBe("explanation");
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question,
      cardIds: [2, 31, 33],
      understanding: hint,
    });
    expect(reading.plan.analysis.requestedAnswerType).toBe("explanation");
    expect(reading.answer).not.toMatch(/^(?:Yes|No|The answer is mixed)/i);
  });

  it("keeps a general provider classification instead of recovering subject and intent from local rules", () => {
    const parsed = parseQuestionUnderstandingContent(
      JSON.stringify({
        language: "Dutch",
        isEnglish: false,
        normalizedQuestion: "How will Mahican behave and communicate tomorrow morning?",
        subject: "general",
        subjects: ["general"],
        intent: "general",
        intents: ["general"],
        requestedAnswerType: "general",
        temporalOrientation: "future",
        timeframe: "tomorrow morning",
        uncertain: false,
        semanticTarget: "situation",
        isProposition: false,
        propositionDesirability: "neutral",
        propositionConcepts: [],
        actionPhrase: null,
        actionStance: "none",
        semanticRoles: null,
        semanticConfidence: 0.5,
        negation: false,
        conditional: false,
      }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const resolved = resolveQuestionAnalysis("Hoe zal Mahican zich morgenochtend opstellen en communiceren?", {
      understanding: {
        normalizedQuestion: parsed.value.normalizedQuestion,
        subject: null,
        subjects: [],
        intent: null,
        intents: [],
        language: "Dutch",
        uncertain: false,
      },
    });
    expect(resolved.understood).toBe(false);
    expect(resolved.subject).toBeNull();
    expect(resolved.intent).toBeNull();
    expect(resolved.detectedLanguage).toBe("nld");
    expect(resolved.understandingSource).toBe("understanding-service");
  });

  it("normalises provider language names and codes so Dutch is not reported as Somali", () => {
    expect(normalizeLanguageCode("Dutch")).toBe("nld");
    expect(normalizeLanguageCode("nl")).toBe("nld");
    expect(normalizeLanguageCode("nld")).toBe("nld");
    expect(normalizeLanguageCode("Somali")).toBe("som");
    const analysis = resolveQuestionAnalysis("Wat gaat Mahican doen?", {
      understanding: {
        normalizedQuestion: "What will Mahican do?",
        subject: "communication",
        subjects: ["communication"],
        intent: "future",
        intents: ["future"],
        requestedAnswerType: "prediction",
        temporalOrientation: "future",
        language: "Dutch",
        uncertain: false,
      },
    });
    expect(analysis.detectedLanguage).toBe("nld");
  });
});
