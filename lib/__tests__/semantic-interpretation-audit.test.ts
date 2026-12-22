import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { routeQuestion, resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import type { QuestionUnderstanding } from "@/lib/interpretation/question-understanding";
import { buildCopyForAiContext } from "@/lib/copy-for-ai";
import { interpretPairContext, interpretTripleContext } from "@/lib/interpretation/contextual";
import { classifyPairRelation, classifyTriple } from "@/lib/interpretation/engine-relations";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { buildRelationGraph } from "@/lib/interpretation/relation-graph";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import {
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  normalizeQuestionWithDeepSeek,
  parseQuestionNormalization,
  readQuestionUnderstandingConfig,
  resetQuestionUnderstandingCache,
} from "@/lib/question-understanding-service";
import { validProviderContract } from "./helpers/provider-contract";

const CARDS = [14, 18, 27, 13, 6];
const DUTCH_QUESTION = "Hoe moet ik me vandaag reageren na de autorit?";
const NORMALIZED = "How should I react today after the car ride?";

const BANNED = [
  /the second card changes the emphasis/i,
  /the line holds an opening and a real obstacle together/i,
  /the spread keeps both currents in view/i,
  /read as a general picture rather than forced/i,
  /focal participant and a contextual theme/i,
  /changes the emphasis rather than simply repeating/i,
];

const ENABLED = readQuestionUnderstandingConfig({
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_MODEL: "deepseek-flash",
});

function understanding(overrides: Partial<QuestionUnderstanding> = {}): QuestionUnderstanding {
  return {
    source: "ai",
    originalQuestion: DUTCH_QUESTION,
    normalizedQuestion: NORMALIZED,
    language: "nl",
    isEnglish: false,
    subject: "communication",
    subjects: ["communication"],
    intent: "behavioral-guidance",
    intents: ["behavioral-guidance", "retrospective"],
    temporalContext: "the car ride",
    timeframe: "today",
    requestedAnswerType: "guidance",
    temporalOrientation: "mixed",
    referencedEvents: ["the car ride"],
    implicitSubjects: ["communication"],
    embeddedAssumptions: [],
    unresolvedAmbiguities: [],
    missingInformation: [],
    semanticConfidence: 0.92,
    uncertain: false,
    negation: false,
    conditional: false,
    stakes: null,
    alternatives: [],
    entities: [],
    assumption: null,
    semanticRoles: {
      actor: "the querent",
      recipient: null,
      action: "react",
      purpose: null,
      temporalContext: "after the car ride",
      outcome: null,
    },
    cached: false,
    fallback: false,
    ...overrides,
  };
}

function cardNamesIn(text: string): string[] {
  return Object.values(CARD_PROFILES)
    .filter((profile) => new RegExp(`\\b${profile.name}\\b`).test(text))
    .map((profile) => profile.name);
}

describe("semantic regression: behavioural guidance after an event", () => {
  it("recognises the normalized question as behavioural guidance, not a general reading", () => {
    const analysis = routeQuestion(NORMALIZED);
    expect(analysis.subject).toBe("communication");
    expect(analysis.intent).toBe("behavioral-guidance");
    expect(analysis.intents).toContain("retrospective");
    expect(analysis.requestedAnswerType).toBe("guidance");
    expect(analysis.temporalOrientation).toBe("mixed");
    expect(analysis.temporalContext).toBe("the car ride");
    expect(analysis.timeframe).toBe("today");
    expect(analysis.referencedEvents).toEqual(["the car ride"]);
    expect(analysis.implicitSubjects).toContain("communication");
    expect(analysis.understood).toBe(true);
    expect(analysis.uncertain).toBe(false);
  });

  it("produces practical, evidence-grounded guidance rather than card definitions", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: DUTCH_QUESTION,
      cardIds: CARDS,
      understanding: understanding(),
    });
    const answer = reading.answer;
    const full = `${answer}\n${reading.reading}`;

    expect(answer).toMatch(/react today after the car ride/i);
    expect(answer).toMatch(/Letter at the centre/i);
    expect(answer).toMatch(/message|communication/i);
    expect(answer).toMatch(/avoid forcing|take a measured approach|lead with/i);
    expect(answer).not.toMatch(/Respond with caution/i);
    expect(answer.split(/(?<=[.!?])\s+/).filter(Boolean).length).toBeLessThanOrEqual(6);
    expect(reading.reading).toMatch(/Fox and Dog.*caution.*loyalty/i);
    expect(reading.reading).toMatch(/Letter and Child.*simple.*uncomplicated/i);
    expect(reading.reading).toMatch(/Clouds.*premature conclusions|unclear message/i);
    expect(answer).not.toMatch(/does not name|rephras|general picture/i);
    expect(answer).not.toMatch(/\b(?:cheat\w*|affair|infidelity|unfaithful|hidden|lover)\b/i);
    expect(answer).not.toMatch(/what happened during|you were wrong|she did/i);
    expect(answer).not.toMatch(/\b(?:she|her|he|him|partner|wife|husband)\b/i);
    expect(answer).not.toMatch(/will definitely|guarantees that|is guaranteed/i);
    const sentences = full
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => sentence.trim())
      .filter((sentence) => sentence.length > 40);
    expect(sentences.length).toBeGreaterThan(4);
    expect(new Set(sentences).size).toBe(sentences.length);
    for (const pattern of BANNED) expect(full).not.toMatch(pattern);
    expect(reading.reading).toMatch(/symbolic guidance.*not a factual account/i);
    for (const id of CARDS) expect(full).toContain(CARD_PROFILES[id]!.name);
    expect(reading.plan.analysis.requestedAnswerType).toBe("guidance");
    expect(reading.plan.analysis.temporalOrientation).toBe("mixed");
    expect(reading.plan.analysis.implicitSubjects).toContain("communication");
    expect(reading.plan.combinations.some((c) => c.relation === "modification" && c.positions.join("-") === "1-2")).toBe(true);
  });

  it("resolves Fox+Dog, Dog+Letter, Letter+Child and Child+Clouds contextually without blanket labels", async () => {
    expect(classifyPairRelation(14, 18)).not.toBe("contradiction");
    expect(classifyPairRelation(18, 27)).not.toBe("person-context");
    expect(classifyPairRelation(27, 13)).not.toBe("person-context");
    expect(classifyPairRelation(13, 6)).not.toBe("person-context");

    const foxDog = interpretPairContext(14, 18, classifyPairRelation(14, 18), "communication");
    expect(foxDog.text).toMatch(/caution/i);
    expect(foxDog.text).toMatch(/loyalty/i);
    expect(foxDog.text).not.toMatch(/contradiction|disagree|pull in different directions/i);
    expect(interpretPairContext(18, 14, classifyPairRelation(18, 14), "communication").text).not.toBe(foxDog.text);
    expect(interpretPairContext(14, 18, classifyPairRelation(14, 18), "career").text).not.toBe(foxDog.text);

    expect(interpretPairContext(18, 27, classifyPairRelation(18, 27), "communication").text).toMatch(/friendly.*respectful/i);
    expect(interpretPairContext(27, 13, classifyPairRelation(27, 13), "communication").text).toMatch(/simple.*brief.*uncomplicated/i);
    expect(interpretPairContext(13, 6, classifyPairRelation(13, 6), "communication").text).toMatch(/uncertainty.*premature conclusions/i);
  });

  it("uses the same authoritative evidence in the native reading and Copy for AI export", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: DUTCH_QUESTION,
      cardIds: CARDS,
      understanding: understanding(),
    });
    const exported = buildCopyForAiContext(
      "sentence-5",
      DUTCH_QUESTION,
      CARDS.map((id, position) => ({ id, position })),
      "both",
      {
        nativeReading: { answer: reading.answer, reading: reading.reading },
        analysis: reading.plan.analysis as never,
        plan: reading.plan,
      },
    );
    expect(exported).toContain("lenormand.ai-context.v3");
    expect(exported).toContain("Normalized question (nld): How should I react today after the car ride?");
    expect(exported).toContain("Requested answer type: guidance");
    expect(exported).toContain("Temporal orientation: mixed");
    expect(exported).toContain("Referenced events: the car ride");
    expect(exported).toContain("Implicit subjects: communication");
    expect(exported).toContain("Semantic roles: actor=the querent");
    expect(exported).toContain("temporal context=after the car ride");
    expect(exported).toContain("Fox → Dog");
    expect(exported).toContain("simple, brief and uncomplicated communication");
    expect(exported).toMatch(/Fox: The Fox works and watches[^\n]*caution/i);
    expect(exported).not.toContain("No reviewed meaning is catalogued");
    expect(exported).toContain(reading.answer);
    expect(exported).toMatch(/behavioural or communication guidance/i);
  });
});

describe("structured multilingual semantic understanding", () => {
  it("teaches and parses the full structured semantic representation", () => {
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/requestedAnswerType/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/temporalOrientation/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/semanticConfidence/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/imperfect grammar/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/implicit subjects/i);

    const parsed = parseQuestionNormalization(JSON.stringify(validProviderContract({
      language: "nl",
      isEnglish: false,
      normalizedQuestion: NORMALIZED,
      semanticTarget: "action",
      propositionText: "how the querent should react today after the car ride",
      propositionKind: "action",
      actionPhrase: "react",
      actionStance: "descriptive",
      subject: "communication",
      subjects: ["communication"],
      intent: "behavioral-guidance",
      intents: ["behavioral-guidance", "retrospective"],
      requestedAnswerType: "guidance",
      temporalOrientation: "mixed",
      temporalContext: "the car ride",
      timeframe: "today",
      referencedEvents: ["the car ride"],
      implicitSubjects: ["communication"],
      semanticConfidence: 0.9,
      negationScope: "none",
      modality: "recommendation",
      isProposition: false,
      propositionDesirability: "neutral",
      propositionConcepts: [],
    })));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.requestedAnswerType).toBe("guidance");
    expect(parsed.value.temporalOrientation).toBe("mixed");
    expect(parsed.value.temporalContext).toBe("the car ride");
    expect(parsed.value.timeframe).toBe("today");
    expect(parsed.value.referencedEvents).toEqual(["the car ride"]);
    expect(parsed.value.implicitSubjects).toEqual(["communication"]);
    expect(parsed.value.semanticConfidence).toBe(0.9);
  });

  it("rejects malformed contract values instead of silently repairing the meaning", async () => {
    const bad = parseQuestionNormalization(JSON.stringify(validProviderContract({
      language: "nl",
      normalizedQuestion: NORMALIZED,
      requestedAnswerType: "not-a-type",
      semanticConfidence: 3,
    })));
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.issues).toEqual(expect.arrayContaining([
        "invalid-requestedAnswerType", "invalid-semanticConfidence",
      ]));
    }

    resetQuestionUnderstandingCache();
    const content = JSON.stringify(validProviderContract({
      language: "nl",
      isEnglish: false,
      normalizedQuestion: NORMALIZED,
      semanticTarget: "action",
      propositionText: "how the querent should react today after the car ride",
      propositionKind: "action",
      actionPhrase: "react",
      actionStance: "descriptive",
      subject: "communication",
      subjects: ["communication"],
      intent: "behavioral-guidance",
      intents: ["behavioral-guidance", "retrospective"],
      requestedAnswerType: "guidance",
      temporalOrientation: "mixed",
      temporalContext: "the car ride",
      timeframe: "today",
      referencedEvents: ["the car ride"],
      implicitSubjects: ["communication"],
      semanticConfidence: 0.91,
      modality: "recommendation",
      isProposition: false,
      propositionDesirability: "neutral",
      propositionConcepts: [],
    }));
    const result = await normalizeQuestionWithDeepSeek(
      { question: DUTCH_QUESTION },
      {
        config: ENABLED,
        fetchImpl: async () =>
          new Response(JSON.stringify({
            choices: [{ message: { content } }],
            usage: { prompt_tokens: 260, completion_tokens: 90 },
          }), { status: 200, headers: { "Content-Type": "application/json" } }),
      },
    );
    expect(result.source).toBe("ai");
    expect(result.normalizedQuestion).toBe(NORMALIZED);
    expect(result.intent).toBe("behavioral-guidance");
    expect(result.requestedAnswerType).toBe("guidance");
    expect(result.temporalOrientation).toBe("mixed");
    expect(result.temporalContext).toBe("the car ride");
    expect(result.referencedEvents).toEqual(["the car ride"]);
  });

  it("runs the multilingual benchmark across languages through the same semantic contract", async () => {
    const benchmark = [
      { language: "English", question: NORMALIZED },
      { language: "Dutch", question: DUTCH_QUESTION },
      { language: "Danish", question: "Hvordan skal jeg reagere i dag efter køreturen?" },
      { language: "German", question: "Wie soll ich heute nach der Autofahrt reagieren?" },
      { language: "French", question: "Comment dois-je réagir aujourd'hui après le trajet en voiture ?" },
      { language: "Spanish", question: "¿Cómo debería reaccionar hoy después del viaje en coche?" },
      { language: "Turkish", question: "Bugün araba yolculuğundan sonra nasıl tepki vermeliyim?" },
    ];
    for (const item of benchmark) {
      const semantic = routeQuestion(NORMALIZED);
      expect(semantic.intent, item.language).toBe("behavioral-guidance");
      const reading = await buildNativeReading({
        spreadId: "sentence-5",
        question: item.question,
        cardIds: CARDS,
        understanding: understanding({ originalQuestion: item.question }),
      });
      expect(reading.answer, item.language).toMatch(/react today after the car ride/i);
      expect(reading.answer, item.language).toMatch(/Letter at the centre/i);
      expect(reading.answer, item.language).toMatch(/avoid forcing|take a measured approach|lead with/i);
      expect(reading.answer, item.language).not.toMatch(/rephras|general picture|Respond with caution/i);
      expect(reading.plan.analysis.normalizedQuestion, item.language).toBe(NORMALIZED);
      expect(reading.plan.analysis.normalizedLanguage, item.language).toBe("eng");
    }
  });

  it("keeps the production code free of language-specific dictionaries or hardcoded regression answers", () => {
    const productionFiles = [
      "lib/interpretation/question-router.ts",
      "lib/interpretation/question-parts.ts",
      "lib/interpretation/question-understanding.ts",
      "lib/question-understanding-service.ts",
      "lib/question-understanding-client.ts",
      "lib/interpretation/contextual-narrative.ts",
      "lib/interpretation/contextual.ts",
    ];
    for (const file of productionFiles) {
      const source = readFileSync(resolve(__dirname, "../..", file), "utf8");
      expect(source, file).not.toMatch(/autorit|reageren|hoe moet|køretur|Autofahrt|trajet en voiture|viaje en coche|araba yolculu/iu);
      expect(source, file).not.toMatch(/Respond with caution, friendliness and restraint/);
    }
  });
});

describe("intent, cards and spread invariants", () => {
  it("changes the interpretation when only the question intent changes", async () => {
    const guidance = await buildNativeReading({
      spreadId: "sentence-5",
      question: NORMALIZED,
      cardIds: CARDS,
    });
    const relationship = await buildNativeReading({
      spreadId: "sentence-5",
      question: "What are the relationship dynamics between us?",
      cardIds: CARDS,
    });
    const retrospective = await buildNativeReading({
      spreadId: "sentence-5",
      question: "What did that argument mean?",
      cardIds: CARDS,
    });
    expect(guidance.plan.analysis.intent).toBe("behavioral-guidance");
    expect(relationship.plan.analysis.intent).toBe("relationship-dynamics");
    expect(retrospective.plan.analysis.intent).toBe("event-interpretation");
    expect(guidance.facts.cards.map((card) => [card.position, card.cardId])).toEqual(
      relationship.facts.cards.map((card) => [card.position, card.cardId]),
    );
    expect(guidance.facts.triples).toEqual(retrospective.facts.triples);
    expect(new Set([guidance.answer, relationship.answer, retrospective.answer]).size).toBe(3);
    expect(guidance.answer).toMatch(/approach|lead|avoid|react|respond/i);
    expect(relationship.answer).toMatch(/dynamics/i);
    expect(retrospective.answer).toMatch(/symbolically|symbolic/i);
    expect(retrospective.answer).toMatch(/not a factual record/i);
  });

  it("changes the interpretation when only the cards change", async () => {
    const first = await buildNativeReading({
      spreadId: "sentence-5",
      question: NORMALIZED,
      cardIds: CARDS,
    });
    const otherCards = [24, 21, 33, 2, 25];
    const second = await buildNativeReading({
      spreadId: "sentence-5",
      question: NORMALIZED,
      cardIds: otherCards,
    });
    expect(first.answer).not.toBe(second.answer);
    expect(first.reading).toMatch(/Fox and Dog/i);
    expect(first.answer).toMatch(/Letter|message|Child|Clouds/i);
    expect(second.answer).not.toMatch(/Fox and Dog/i);
    const drawn = new Set(otherCards.map((id) => CARD_PROFILES[id]!.name));
    for (const name of cardNamesIn(`${second.answer}\n${second.reading}`)) {
      expect(drawn.has(name), name).toBe(true);
    }
  });

  it("adapts every supported spread without mechanical filler or invented geometry", async () => {
    const cases = [
      { spreadId: "single-card" as const, cardIds: [27] },
      { spreadId: "sentence-3" as const, cardIds: [14, 18, 27] },
      { spreadId: "sentence-5" as const, cardIds: CARDS },
      { spreadId: "comprehensive" as const, cardIds: [14, 18, 27, 13, 6, 21, 24, 33, 2] },
      { spreadId: "grand-tableau" as const, cardIds: Array.from({ length: 36 }, (_, index) => CARDS[index % CARDS.length]!) },
    ];
    // Grand Tableau requires 36 unique card ids; use deck order for the structural check.
    cases[4] = { spreadId: "grand-tableau" as const, cardIds: Array.from({ length: 36 }, (_, index) => index + 1) };
    for (const item of cases) {
      const reading = await buildNativeReading({
        spreadId: item.spreadId,
        question: NORMALIZED,
        cardIds: item.cardIds,
      });
      const text = `${reading.answer}\n${reading.reading}`;
      expect(reading.missing, item.spreadId).toEqual([]);
      expect(reading.answer.length, item.spreadId).toBeGreaterThan(30);
      for (const pattern of BANNED) expect(text, item.spreadId).not.toMatch(pattern);
      const drawn = new Set(item.cardIds.map((id) => CARD_PROFILES[id]!.name));
      for (const name of cardNamesIn(text)) {
        expect(drawn.has(name), `${item.spreadId}: ${name}`).toBe(true);
      }
      if (item.spreadId === "sentence-5") {
        expect(reading.sections.find((section) => section.id === "movement")?.keys.filter((key) => key.startsWith("line.transition."))).toHaveLength(4);
        expect(text).toMatch(/Fox and Dog/i);
        expect(text).toMatch(/Letter and Child/i);
        expect(text).toMatch(/Clouds/i);
      }
    }
  });

  it("keeps compound, assumption and retrospective questions from leaking assertions as facts", async () => {
    const assumption = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Is she hiding an affair after the car ride?",
      cardIds: CARDS,
    });
    expect(assumption.plan.analysis.assumption).toBe("deception-suspected");
    expect(assumption.answer).not.toMatch(/is having an affair|is cheating|has cheated|is hiding something/i);
    expect(assumption.answer).toMatch(/cannot establish|not treated as fact|concern/i);

    const compound = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How should I react after the car ride, and should I ask her to explain?",
      cardIds: CARDS,
    });
    expect(compound.plan.analysis.intent).toBe("behavioral-guidance");
    expect(compound.answer).toMatch(/respond|contact|ask/i);
    expect(compound.answer).toMatch(/guarantee|not guaranteed|cannot establish/i);
  });
});
