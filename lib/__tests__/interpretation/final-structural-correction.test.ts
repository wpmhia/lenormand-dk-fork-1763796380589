import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseQuestionUnderstandingContent,
  parseQuestionUnderstandingResponse,
  QUESTION_UNDERSTANDING_PROMPT_VERSION,
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  type QuestionUnderstandingHint,
} from "@/lib/interpretation/question-understanding";
import {
  normalizeQuestionWithDeepSeek,
  readQuestionUnderstandingConfig,
  resetQuestionUnderstandingCache,
} from "@/lib/question-understanding-service";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { buildCopyForAiContext } from "@/lib/copy-for-ai";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { validProviderContract } from "../helpers/provider-contract";

const SEDUCE_CARDS = [20, 14, 3, 22, 27, 10, 9, 33, 8];
const SEDUCE_QUESTION = "How can I seduce Alex tonight?";

const BANNED_PHRASES = [
  /Respond with caution/i,
  /resolving theme rather than forcing the strained one/i,
  /constructive note is steadied rather than left as a passing chance/i,
  /The question centres on/i,
  /read with that in mind/i,
  /different directions are read together rather than treated as a single verdict/i,
];

const SEDUCE_UNDERSTANDING: QuestionUnderstandingHint = {
  normalizedQuestion: SEDUCE_QUESTION,
  semanticTarget: "action",
  propositionText: "how the querent can seduce Alex tonight",
  propositionKind: "action",
  actionPhrase: "seduce",
  actionStance: "descriptive",
  subject: "attraction",
  subjects: ["attraction"],
  intent: "behavioral-guidance",
  intents: ["behavioral-guidance", "advice"],
  requestedAnswerType: "guidance",
  temporalOrientation: "future",
  timeframe: "tonight",
  semanticRoles: {
    actor: "the querent",
    recipient: "Alex",
    action: "seduce",
    purpose: "create attraction and intimacy",
    temporalContext: null,
    outcome: "romantic or sexual seduction",
  },
  entities: [{ text: "Alex", type: "person" }],
  negation: false,
  conditional: false,
  assumption: null,
  uncertain: false,
};

function understanding(base: Partial<QuestionUnderstandingHint> & { question: string }): QuestionUnderstandingHint {
  const roles = base.semanticRoles ?? null;
  const guidance = base.requestedAnswerType === "guidance" || base.requestedAnswerType === "communication-guidance";
  const directiveQuestion = /^(?:should\b|do you think\b|is it (?:wise|better)\b|would it be\b)/i.test(base.question);
  return {
    normalizedQuestion: base.question,
    semanticTarget: base.semanticTarget ?? "situation",
    propositionText: base.propositionText ?? base.question,
    propositionKind: base.propositionKind ?? (guidance ? "action" : "state"),
    subject: base.subject ?? "general",
    subjects: base.subjects ?? [base.subject ?? "general"],
    intent: base.intent ?? "general",
    intents: base.intents ?? [base.intent ?? "general"],
    requestedAnswerType: base.requestedAnswerType ?? "general",
    temporalOrientation: base.temporalOrientation ?? "present",
    semanticRoles: roles,
    actionPhrase: base.actionPhrase !== undefined ? base.actionPhrase : guidance ? roles?.action ?? null : null,
    actionStance: base.actionStance !== undefined ? base.actionStance : guidance && roles?.action ? (directiveQuestion ? "directive" : "descriptive") : "none",
    negationScope: base.negation ? "main" : "none",
    uncertain: false,
    negation: false,
    conditional: false,
    assumption: base.assumption ?? null,
    ...base,
  };
}

describe("DeepSeek semantic contract owns semantic roles", () => {
  it("documents and validates semantic roles in the single understanding contract", () => {
    expect(QUESTION_UNDERSTANDING_PROMPT_VERSION).not.toBe("lenormand.question-understanding.v10");
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/semanticRoles/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/actor/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/recipient/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/purpose/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/outcome/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/querent/i);

    const content = validProviderContract({
      normalizedQuestion: SEDUCE_QUESTION,
      semanticTarget: "action",
      propositionText: "how the querent can seduce Alex tonight",
      propositionKind: "action",
      subject: "attraction",
      subjects: ["attraction"],
      intent: "behavioral-guidance",
      intents: ["behavioral-guidance", "advice"],
      requestedAnswerType: "guidance",
      temporalOrientation: "future",
      timeframe: "tonight",
      semanticRoles: SEDUCE_UNDERSTANDING.semanticRoles,
      semanticConfidence: 0.94,
      entities: [{ text: "Alex", type: "person" }],
      isProposition: false,
      propositionDesirability: "neutral",
      propositionConcepts: [],
      actionPhrase: "seduce",
      actionStance: "descriptive",
    });
    const parsed = parseQuestionUnderstandingContent(JSON.stringify(content));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.semanticRoles).toEqual(SEDUCE_UNDERSTANDING.semanticRoles);

    const malformed = parseQuestionUnderstandingContent(JSON.stringify({
      ...content,
      semanticRoles: "not-an-object",
    }));
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) expect(malformed.issues).toContain("invalid-semanticRoles");

    const missingRequired = parseQuestionUnderstandingContent(JSON.stringify({
      normalizedQuestion: "How can I seduce Alex tonight?",
    }));
    expect(missingRequired.ok).toBe(false);
    if (!missingRequired.ok) {
      expect(missingRequired.issues).toEqual(expect.arrayContaining([
        "missing-semanticTarget", "missing-isProposition", "missing-actionPhrase",
      ]));
    }
  });

  it("propagates semantic roles through the DeepSeek service result and cache key", async () => {
    resetQuestionUnderstandingCache();
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    let calls = 0;
    const result = await normalizeQuestionWithDeepSeek(
      { question: SEDUCE_QUESTION },
      {
        config,
        fetchImpl: async () => {
          calls += 1;
          return new Response(
            JSON.stringify({
              choices: [{
                message: {
                  content: JSON.stringify(validProviderContract({
                    normalizedQuestion: SEDUCE_QUESTION,
                    semanticTarget: "action",
                    propositionText: "how the querent can seduce Alex tonight",
                    propositionKind: "action",
                    subject: "attraction",
                    subjects: ["attraction"],
                    intent: "behavioral-guidance",
                    intents: ["behavioral-guidance", "advice"],
                    requestedAnswerType: "guidance",
                    temporalOrientation: "future",
                    timeframe: "tonight",
                    semanticRoles: SEDUCE_UNDERSTANDING.semanticRoles,
                    semanticConfidence: 0.94,
                    entities: [{ text: "Alex", type: "person" }],
                    isProposition: false,
                    propositionDesirability: "neutral",
                    propositionConcepts: [],
                    actionPhrase: "seduce",
                    actionStance: "descriptive",
                  })),
                },
              }],
              usage: { prompt_tokens: 300, completion_tokens: 110 },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        },
      },
    );
    expect(calls).toBe(1);
    expect(result.semanticRoles).toEqual(SEDUCE_UNDERSTANDING.semanticRoles);
    expect(result.requestedAnswerType).toBe("guidance");
  });
});

describe("mandatory regression: seduction guidance from the Petit Tableau", () => {
  it("answers how the querent can approach Alex, from the actual combinations", async () => {
    const reading = await buildNativeReading({
      spreadId: "comprehensive",
      question: SEDUCE_QUESTION,
      cardIds: SEDUCE_CARDS,
      understanding: SEDUCE_UNDERSTANDING,
    });
    const { answer, reading: prose, plan, facts } = reading;
    const full = `${answer}\n${prose}`;

    expect(plan.analysis.subject).toBe("attraction");
    expect(plan.analysis.semanticRoles).toEqual(SEDUCE_UNDERSTANDING.semanticRoles);
    expect(plan.analysis.semanticRoles?.actor).toMatch(/querent|you/i);
    expect(plan.analysis.semanticRoles?.recipient).toBe("Alex");
    expect(plan.analysis.semanticRoles?.action).toBe("seduce");
    expect(plan.analysis.semanticRoles?.purpose).toMatch(/attraction|intimacy/i);
    expect(plan.analysis.timeframe).toBe("tonight");
    expect(plan.analysis.requestedAnswerType).toBe("guidance");
    expect(plan.answerShape?.mode).toBe("guidance");
    expect(plan.guidance?.communication).toBe(false);
    expect(plan.guidance?.action).toBe("seduce");
    expect(plan.guidance?.recipient).toBe("Alex");

    expect(answer).toMatch(/seduce Alex tonight/i);
    expect(answer).toMatch(/Letter at the centre/i);
    expect(answer).toMatch(/Ship/);
    expect(answer).toMatch(/Bouquet/);
    expect(answer).toMatch(/Key/);
    expect(answer).toMatch(/Scythe/);
    expect(answer).toMatch(/Coffin/);
    expect(answer).toMatch(/flirt|anticipat|admired|appreciation/i);
    expect(answer).toMatch(/abrupt|pause|develop naturally/i);
    expect(answer).not.toMatch(/Alex (?:intends|wants|plans|will do|feels)/i);
    expect(answer).not.toMatch(/keep communication/i);
    expect(answer).not.toMatch(/Respond with caution/i);
    expect(full).not.toMatch(/\b(?:cheat\w*|infidelity|unfaithful|affair)\b/i);
    expect(full).not.toMatch(/will definitely|guaranteed to|is guaranteed/i);
    expect(answer.split(/(?<=[.!?])\s+/).filter(Boolean).length).toBeLessThanOrEqual(6);

    for (const name of ["Garden", "Fox", "Ship", "Paths", "Letter", "Scythe", "Bouquet", "Key", "Coffin"]) {
      expect(prose).toContain(name);
    }
    expect(prose).not.toMatch(/The question centres on/i);
    expect(prose).not.toMatch(/read with that in mind/i);
    expect(prose).not.toMatch(/different directions are read together rather than treated as a single verdict/i);
    for (const pattern of BANNED_PHRASES) expect(full).not.toMatch(pattern);

    // Geometry remains the documented 3x3 Petit Tableau.
    expect(facts.layout).toBe("grid");
    expect(facts.triples).toHaveLength(8);
    expect(facts.centre?.name).toBe("Letter");
    expect(plan.gridLines?.length).toBeGreaterThanOrEqual(4);
    expect(plan.synthesis?.evidence.length).toBeGreaterThan(0);
    expect(plan.synthesis?.evidence.every((item) => item.cards.length > 0 && item.positions.length > 0)).toBe(true);
  });

  it("preserves the same reading across languages through the normalized contract and exports parity", async () => {
    const languages = [
      "How can I seduce Alex tonight?",
      "Hoe kan ik Alex vanavond verleiden?",
      "Wie kann ich Alex heute Abend verführen?",
      "Hvordan kan jeg forføre Alex i aften?",
      "Comment puis-je séduire Alex ce soir ?",
      "¿Cómo puedo seducir a Alex esta noche?",
      "Bu gece Alex'i nasıl baştan çıkarabilirim?",
    ];
    const readings = await Promise.all(
      languages.map((question) =>
        buildNativeReading({
          spreadId: "comprehensive",
          question,
          cardIds: SEDUCE_CARDS,
          understanding: SEDUCE_UNDERSTANDING,
        }),
      ),
    );
    const first = readings[0]!;
    for (const item of readings) {
      expect(item.answer).toBe(first.answer);
      expect(item.reading).toBe(first.reading);
    }

    const exported = buildCopyForAiContext(
      "comprehensive",
      SEDUCE_QUESTION,
      SEDUCE_CARDS.map((id, position) => ({ id, position })),
      "both",
      {
        nativeReading: { answer: first.answer, reading: first.reading },
        analysis: first.plan.analysis as never,
        plan: first.plan,
      },
    );
    expect(exported).toContain(first.answer);
    expect(exported).toContain(first.reading);
    expect(exported).toContain(SEDUCE_QUESTION);
    expect(exported).toContain("Semantic roles:");
    expect(exported).toMatch(/actor=(?:the querent|you)/i);
    expect(exported).toContain("recipient=Alex");
    expect(exported).toContain("action=seduce");
    expect(exported).toMatch(/purpose=create attraction and intimacy/i);
    expect(exported).toMatch(/outcome=romantic or sexual seduction/i);
    expect(exported).toContain("Position 1: Garden");
    expect(exported).toContain("Position 5: Letter");
    expect(exported).toContain("## Interpretation plan (actual native plan)");
    expect(exported).toContain("Synthesis (");
  });
});

describe("role, answer-type and combination invariants across the corpus", () => {
  it("preserves actor, recipient, requested answer type and concrete guidance", async () => {
    const cases = [
      {
        question: "What should I say to Alex after the meeting?",
        spreadId: "sentence-3" as const,
        cardIds: [14, 18, 27],
        roles: { actor: "the querent", recipient: "Alex", action: "say", purpose: "clarify the outcome", temporalContext: "the meeting", outcome: "clear message" },
        expectedMode: "guidance",
        expectedReq: "communication-guidance",
        subject: "communication",
        intent: "communication-guidance",
      },
      {
        question: "Will I get the job?",
        spreadId: "sentence-3" as const,
        cardIds: [21, 33, 31],
        roles: { actor: "the querent", recipient: null, action: "get the job", purpose: null, temporalContext: null, outcome: "job offer" },
        expectedMode: "yes-no",
        expectedReq: "yes-no",
        subject: "career",
        intent: "yes-no",
      },
      {
        question: "What will Alex say to me tomorrow?",
        spreadId: "sentence-3" as const,
        cardIds: [2, 31, 33],
        roles: { actor: "Alex", recipient: "the querent", action: "say", purpose: null, temporalContext: null, outcome: "reply" },
        expectedMode: "prediction",
        expectedReq: "prediction",
        subject: "communication",
        intent: "prediction",
      },
      {
        question: "Why hasn't Alex replied to my message?",
        spreadId: "sentence-3" as const,
        cardIds: [27, 6, 21],
        roles: { actor: "Alex", recipient: "the querent", action: "reply", purpose: null, temporalContext: null, outcome: "reply" },
        expectedMode: "explanation",
        expectedReq: "explanation",
        subject: "communication",
        intent: "explanation",
      },
      {
        question: "Should I stay or leave?",
        spreadId: "sentence-3" as const,
        cardIds: [24, 21, 33],
        roles: { actor: "the querent", recipient: null, action: "decide", purpose: null, temporalContext: null, outcome: "decision" },
        expectedMode: "decision",
        expectedReq: "decision",
        subject: "decisions",
        intent: "decision",
      },
      {
        question: "How does Alex feel about me?",
        spreadId: "sentence-3" as const,
        cardIds: [24, 18, 25],
        roles: { actor: "Alex", recipient: "the querent", action: "feel", purpose: null, temporalContext: null, outcome: "feelings" },
        expectedMode: "description",
        expectedReq: "interpretation",
        subject: "love",
        intent: "emotional",
        semanticTarget: "person",
      },
      {
        question: "When will the money arrive?",
        spreadId: "sentence-3" as const,
        cardIds: [34, 15, 27],
        roles: { actor: null, recipient: "the querent", action: "arrive", purpose: null, temporalContext: null, outcome: "money" },
        expectedMode: "timing",
        expectedReq: "timing",
        subject: "money",
        intent: "timing",
      },
    ];
    for (const item of cases) {
      const reading = await buildNativeReading({
        spreadId: item.spreadId,
        question: item.question,
        cardIds: item.cardIds,
        understanding: understanding({
          question: item.question,
          subject: item.subject as never,
          subjects: [item.subject as never],
          intent: item.intent as never,
          intents: [item.intent as never],
          requestedAnswerType: item.expectedReq as never,
          semanticRoles: item.roles,
          semanticTarget: (item as { semanticTarget?: string }).semanticTarget as never,
        }),
      });
      const full = `${reading.answer}\n${reading.reading}`;
      expect(reading.plan.analysis.semanticRoles, item.question).toEqual(item.roles);
      expect(reading.plan.answerShape?.mode, item.question).toBe(item.expectedMode);
      expect(reading.plan.analysis.requestedAnswerType, item.question).toBe(item.expectedReq);
      expect(reading.answer.length, item.question).toBeGreaterThan(25);
      expect(full, item.question).not.toMatch(/undefined|null|NaN|\[object|\{[^}]+\}/);
      for (const pattern of BANNED_PHRASES) expect(full, item.question).not.toMatch(pattern);
      if (item.roles.recipient) {
        expect(reading.plan.guidance?.recipient ?? reading.plan.analysis.semanticRoles?.recipient).toBe(item.roles.recipient);
      }
    }
  });

  it("keeps requested answer type and roles independent of the drawn cards", async () => {
    const question = "How can I seduce Alex tonight?";
    const first = await buildNativeReading({
      spreadId: "sentence-3",
      question,
      cardIds: [2, 31, 33],
      understanding: SEDUCE_UNDERSTANDING,
    });
    const second = await buildNativeReading({
      spreadId: "sentence-3",
      question,
      cardIds: [21, 23, 36],
      understanding: SEDUCE_UNDERSTANDING,
    });
    expect(first.plan.analysis.semanticRoles).toEqual(second.plan.analysis.semanticRoles);
    expect(first.plan.analysis.requestedAnswerType).toBe(second.plan.analysis.requestedAnswerType);
    expect(first.plan.answerShape?.mode).toBe(second.plan.answerShape?.mode);
    expect(first.answer).not.toBe(second.answer);
    expect(first.answer).toMatch(/Alex/);
    expect(second.answer).toMatch(/Alex/);
  });
});

describe("representative end-to-end corpus", () => {
  it("keeps domains, question types and spread formats coherent and Copy-for-AI aligned", async () => {
    const grandCards = Array.from({ length: 36 }, (_, index) => index + 1);
    const cases: {
      name: string;
      spreadId: "sentence-3" | "sentence-5" | "comprehensive" | "grand-tableau";
      cards: number[];
      question: string;
      subject: string;
      intent: string;
      requestedAnswerType: string;
      roles: NonNullable<QuestionUnderstandingHint["semanticRoles"]>;
      temporalOrientation?: QuestionUnderstandingHint["temporalOrientation"];
      assertion: RegExp;
      prohibited?: RegExp[];
    }[] = [
      {
        name: "attraction guidance",
        spreadId: "sentence-3",
        cards: [27, 9, 33],
        question: "How can I flirt with Alex tonight?",
        subject: "attraction",
        intent: "behavioral-guidance",
        requestedAnswerType: "guidance",
        temporalOrientation: "future",
        roles: { actor: "the querent", recipient: "Alex", action: "flirt", purpose: "build attraction", temporalContext: null, outcome: "fun connection" },
        assertion: /Alex|flirt|Letter|Bouquet/i,
      },
      {
        name: "marriage yes-no",
        spreadId: "sentence-3",
        cards: [25, 21, 33],
        question: "Will our marriage survive this difficult period?",
        subject: "marriage",
        intent: "yes-no",
        requestedAnswerType: "yes-no",
        temporalOrientation: "future",
        roles: { actor: "the marriage", recipient: null, action: "survive", purpose: "endure difficulty", temporalContext: null, outcome: "survival" },
        assertion: /commitment|relationship|yes|no|difficulty/i,
        prohibited: [/will definitely|guaranteed/i],
      },
      {
        name: "communication guidance",
        spreadId: "sentence-5",
        cards: [27, 6, 21, 12, 33],
        question: "How should I reply to Alex's message?",
        subject: "communication",
        intent: "communication-guidance",
        requestedAnswerType: "communication-guidance",
        temporalOrientation: "present",
        roles: { actor: "the querent", recipient: "Alex", action: "reply", purpose: "respond clearly", temporalContext: null, outcome: "clear reply" },
        assertion: /reply|Alex|message|keep/i,
      },
      {
        name: "career outcome guidance",
        spreadId: "sentence-3",
        cards: [14, 16, 35],
        question: "How can I improve my chances at work?",
        subject: "career",
        intent: "behavioral-guidance",
        requestedAnswerType: "guidance",
        temporalOrientation: "present",
        roles: { actor: "the querent", recipient: null, action: "improve work chances", purpose: "advance career", temporalContext: null, outcome: "better work position" },
        assertion: /work|career|approach|lead/i,
      },
      {
        name: "money question",
        spreadId: "sentence-3",
        cards: [34, 23, 2],
        question: "Why do my savings keep shrinking?",
        subject: "money",
        intent: "explanation",
        requestedAnswerType: "explanation",
        temporalOrientation: "past",
        roles: { actor: "the savings", recipient: "the querent", action: "shrink", purpose: null, temporalContext: null, outcome: "financial loss" },
        assertion: /money|savings|expense|leak|erosion/i,
      },
      {
        name: "family current",
        spreadId: "comprehensive",
        cards: [4, 13, 30, 15, 8, 17, 24, 31, 25],
        question: "How are things at home right now?",
        subject: "family",
        intent: "current",
        requestedAnswerType: "interpretation",
        temporalOrientation: "present",
        roles: { actor: null, recipient: null, action: null, purpose: null, temporalContext: null, outcome: "home situation" },
        assertion: /home|family|house|routine/i,
      },
      {
        name: "travel future",
        spreadId: "sentence-3",
        cards: [3, 1, 22],
        question: "How will the journey unfold?",
        subject: "travel",
        intent: "prediction",
        requestedAnswerType: "prediction",
        temporalOrientation: "future",
        roles: { actor: "the journey", recipient: "the querent", action: "unfold", purpose: null, temporalContext: null, outcome: "journey" },
        assertion: /journey|travel|movement|distance/i,
      },
      {
        name: "retrospective event",
        spreadId: "sentence-3",
        cards: [27, 1, 12],
        question: "What did that conversation mean?",
        subject: "communication",
        intent: "event-interpretation",
        requestedAnswerType: "interpretation",
        temporalOrientation: "past",
        roles: { actor: null, recipient: null, action: "interpret", purpose: null, temporalContext: "the conversation", outcome: "meaning of the conversation" },
        assertion: /symbolic|conversation|message/i,
      },
      {
        name: "negated question",
        spreadId: "sentence-3",
        cards: [27, 6, 21],
        question: "Will he not contact me again?",
        subject: "communication",
        intent: "yes-no",
        requestedAnswerType: "yes-no",
        temporalOrientation: "future",
        roles: { actor: "he", recipient: "the querent", action: "contact", purpose: null, temporalContext: null, outcome: "contact" },
        assertion: /conversation|contact|message|not/i,
        prohibited: [/he will not contact/i],
      },
      {
        name: "conditional question",
        spreadId: "sentence-3",
        cards: [2, 31, 33],
        question: "Should I take the job if they offer it?",
        subject: "career",
        intent: "decision",
        requestedAnswerType: "decision",
        temporalOrientation: "future",
        roles: { actor: "the querent", recipient: null, action: "take the job", purpose: "accept an offer", temporalContext: null, outcome: "new job" },
        assertion: /work|decision|job|option/i,
        prohibited: [/they will offer/i],
      },
      {
        name: "comparative question",
        spreadId: "sentence-5",
        cards: [17, 4, 22, 15, 25],
        question: "Which is better, moving house or staying?",
        subject: "housing",
        intent: "comparative",
        requestedAnswerType: "comparison",
        temporalOrientation: "future",
        roles: { actor: "the querent", recipient: null, action: "choose between moving and staying", purpose: "best housing choice", temporalContext: null, outcome: "housing choice" },
        assertion: /housing|move|stay|option/i,
      },
      {
        name: "Grand Tableau",
        spreadId: "grand-tableau",
        cards: grandCards,
        question: "What is the overall outlook for my finances?",
        subject: "money",
        intent: "current",
        requestedAnswerType: "interpretation",
        temporalOrientation: "present",
        roles: { actor: null, recipient: "the querent", action: null, purpose: null, temporalContext: null, outcome: "financial outlook" },
        assertion: /money|financial|resources|flow/i,
      },
    ];

    for (const item of cases) {
      const reading = await buildNativeReading({
        spreadId: item.spreadId,
        question: item.question,
        cardIds: item.cards,
        understanding: understanding({
          question: item.question,
          subject: item.subject as never,
          subjects: [item.subject as never],
          intent: item.intent as never,
          intents: [item.intent as never],
          requestedAnswerType: item.requestedAnswerType as never,
          temporalOrientation: item.temporalOrientation,
          semanticRoles: item.roles,
        }),
      });
      const full = `${reading.answer}\n${reading.reading}`;
      expect(reading.plan.analysis.semanticRoles, item.name).toEqual(item.roles);
      expect(reading.plan.answerShape?.mode, item.name).toBeTruthy();
      expect(reading.answer, item.name).toMatch(item.assertion);
      for (const pattern of item.prohibited ?? []) expect(full, item.name).not.toMatch(pattern);
      for (const pattern of BANNED_PHRASES) expect(full, item.name).not.toMatch(pattern);
      expect(full, item.name).not.toMatch(/undefined|null|NaN|\[object/);
      expect(reading.plan.synthesis?.evidence.every((evidence) => evidence.cards.length > 0), item.name).toBe(true);
      expect(readingsHaveValidGeometry(reading.facts, reading.plan.synthesis?.evidence.flatMap((e) => e.positions) ?? []), item.name).toBe(true);

      const exportText = buildCopyForAiContext(
        item.spreadId,
        item.question,
        item.cards.map((id, position) => ({ id, position })),
        "both",
        {
          nativeReading: { answer: reading.answer, reading: reading.reading },
          analysis: reading.plan.analysis as never,
          plan: reading.plan,
        },
      );
      expect(exportText, item.name).toContain(reading.answer);
      expect(exportText, item.name).toContain(reading.reading);
      expect(exportText, item.name).toContain(item.question);
      expect(exportText, item.name).toMatch(/Semantic roles:/);
    }
  });
});

function readingsHaveValidGeometry(facts: ReturnType<typeof buildSpreadFacts>, positions: number[]): boolean {
  const max = facts.cardCount;
  return positions.every((position) => Number.isInteger(position) && position >= 1 && position <= max);
}

describe("temporal relation preservation in guidance", () => {
  it("keeps before, during and after distinct and never treats a conditional as a time", async () => {
    const cards = [14, 18, 27];
    const cases = [
      { label: "before", question: "What should I do before the meeting with Alex?", timeframe: "before the meeting", context: "before the meeting", expect: /before the meeting/i, forbid: /after the meeting|during the meeting/i },
      { label: "after", question: "How should I react after the meeting with Alex?", timeframe: "after the meeting", context: "after the meeting", expect: /after the meeting/i, forbid: /before the meeting|during the meeting/i },
      { label: "during", question: "What should I say during the meeting with Alex?", timeframe: "during the meeting", context: "during the meeting", expect: /during the meeting/i, forbid: /before the meeting|after the meeting/i },
    ];
    for (const item of cases) {
      const reading = await buildNativeReading({
        spreadId: "sentence-3",
        question: item.question,
        cardIds: cards,
        understanding: understanding({
          question: item.question,
          subject: "communication",
          subjects: ["communication"],
          intent: "communication-guidance",
          intents: ["communication-guidance"],
          requestedAnswerType: "communication-guidance",
          temporalOrientation: "future",
          timeframe: item.timeframe,
          temporalContext: item.context,
          semanticRoles: {
            actor: "the querent",
            recipient: "Alex",
            action: "respond",
            purpose: "communicate clearly",
            temporalContext: item.context,
            outcome: "clear communication",
          },
        }),
      });
      expect(reading.plan.analysis.timeframe, item.label).toBe(item.timeframe);
      expect(reading.answer, item.label).toMatch(item.expect);
      expect(reading.answer, item.label).not.toMatch(item.forbid);
    }

    const conditional = await buildNativeReading({
      spreadId: "sentence-3",
      question: "Should I take the job if they offer it?",
      cardIds: [2, 31, 33],
      understanding: understanding({
        question: "Should I take the job if they offer it?",
        subject: "career",
        subjects: ["career"],
        intent: "advice",
        intents: ["advice"],
        requestedAnswerType: "guidance",
        temporalOrientation: "future",
        timeframe: null,
        temporalContext: "job offer",
        conditional: true,
        semanticRoles: {
          actor: "the querent",
          recipient: null,
          action: "take the job",
          purpose: "decide whether to accept the job",
          temporalContext: "if they offer it",
          outcome: "accept the job if offered",
        },
      }),
    });
    expect(conditional.answer).not.toMatch(/around if they offer it|after if they offer it/i);
    expect(conditional.answer).toMatch(/Because the question depends on something else happening first/i);
  });
});

describe("production reliability and tolerant semantic contract", () => {
  it("accepts null propositionDesirability when no proposition is asked", () => {
    const nonProposition = parseQuestionUnderstandingContent(
      JSON.stringify(validProviderContract({
        normalizedQuestion: "What happens next?",
        subject: null,
        subjects: [],
        intent: "prediction",
        intents: ["prediction"],
        requestedAnswerType: "prediction",
        temporalOrientation: "future",
        temporalAspect: "unspecified",
        modality: "prediction",
        isProposition: false,
        propositionDesirability: null,
        propositionConcepts: [],
        actionPhrase: null,
        actionStance: "none",
        temporalContext: null,
        timeframe: "next",
      })),
    );
    expect(nonProposition.ok).toBe(true);
    if (nonProposition.ok) expect(nonProposition.value.propositionDesirability).toBe("neutral");

    const missingPropositionDesirability = parseQuestionUnderstandingContent(
      JSON.stringify(validProviderContract({ isProposition: true, propositionDesirability: null })),
    );
    expect(missingPropositionDesirability.ok).toBe(false);
    if (!missingPropositionDesirability.ok) {
      expect(missingPropositionDesirability.issues).toContain("invalid-propositionDesirability");
    }
  });

  it("rejects incomplete provider contracts instead of repairing missing semantics locally", async () => {
    resetQuestionUnderstandingCache();
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    const minimal = await normalizeQuestionWithDeepSeek(
      { question: "Will it work out?" },
      {
        config,
        fetchImpl: async () => new Response(JSON.stringify({
          choices: [{
            message: {
              content: JSON.stringify({
                normalizedQuestion: "Will it work out?",
                requestedAnswerType: "not-a-valid-enum",
                subject: "astrology",
                subjects: ["astrology"],
                semanticRoles: { actor: null, recipient: null, action: null, purpose: null, outcome: null },
              }),
            },
            finish_reason: "stop",
          }],
          usage: { prompt_tokens: 500, completion_tokens: 60 },
        }), { status: 200, headers: { "Content-Type": "application/json" } }),
      },
    );
    expect(minimal.source).toBe("native-neutral");
    expect(minimal.fallback).toBe(true);
    expect(minimal.reason).toBe("validation-failed");
    expect(minimal.issues).toEqual(expect.arrayContaining([
      "missing-semanticTarget", "missing-isProposition", "invalid-requestedAnswerType", "invalid-subject",
    ]));

    resetQuestionUnderstandingCache();
    const missingRoles = await normalizeQuestionWithDeepSeek(
      { question: "How can I approach this?" },
      {
        config,
        fetchImpl: async () => new Response(JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ normalizedQuestion: "How can I approach this?" }) }, finish_reason: "stop" }],
          usage: { prompt_tokens: 500, completion_tokens: 30 },
        }), { status: 200, headers: { "Content-Type": "application/json" } }),
      },
    );
    expect(missingRoles.source).toBe("native-neutral");
    expect(missingRoles.reason).toBe("validation-failed");
    expect(missingRoles.issues).toContain("missing-semanticRoles");
  });

  it("canonicalises scalar arrays from the provider while still rejecting unknown intent values", async () => {
    resetQuestionUnderstandingCache();
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    const result = await normalizeQuestionWithDeepSeek(
      { question: "Give me a reading." },
      {
        config,
        fetchImpl: async () => new Response(JSON.stringify({
          choices: [{
            message: {
              content: JSON.stringify(validProviderContract({
                normalizedQuestion: "Give me a reading.",
                semanticTarget: "situation",
                subject: ["general"],
                subjects: ["general"],
                intent: ["prediction"],
                intents: ["prediction", "conditional", "interpretation"],
                requestedAnswerType: "advice",
                semanticRoles: { actor: null, recipient: "the querent", action: "give a reading", purpose: null, outcome: null, temporalContext: null },
                isProposition: false,
                propositionDesirability: "desirable",
                propositionConcepts: [],
                actionPhrase: "give a reading",
                actionStance: "none",
                temporalOrientation: "unspecified",
                temporalContext: null,
                timeframe: null,
                unresolvedAmbiguities: ["a missing referent"],
                missingInformation: [],
                semanticConfidence: 0.55,
                uncertain: false,
                entities: [],
              })),
            },
            finish_reason: "stop",
          }],
          usage: { prompt_tokens: 500, completion_tokens: 100 },
        }), { status: 200, headers: { "Content-Type": "application/json" } }),
      },
    );
    expect(result.source).toBe("ai");
    expect(result.subject).toBeNull();
    expect(result.intent).toBe("prediction");
    expect(result.intents).toEqual(["prediction", "explanation"]);
    expect(result.requestedAnswerType).toBe("guidance");
    expect(result.actionStance).toBe("descriptive");
    expect(result.uncertain).toBe(true);

    resetQuestionUnderstandingCache();
    const invalid = await normalizeQuestionWithDeepSeek(
      { question: "Give me a reading." },
      {
        config,
        fetchImpl: async () => new Response(JSON.stringify({
          choices: [{
            message: {
              content: JSON.stringify(validProviderContract({
                normalizedQuestion: "Give me a reading.",
                intent: "not-an-intent",
                intents: ["not-an-intent"],
              })),
            },
            finish_reason: "stop",
          }],
          usage: { prompt_tokens: 500, completion_tokens: 100 },
        }), { status: 200, headers: { "Content-Type": "application/json" } }),
      },
    );
    expect(invalid.source).toBe("native-neutral");
    expect(invalid.reason).toBe("validation-failed");
    expect(invalid.issues).toContain("invalid-intent");
  });

  it("keeps provider failures and native interpretation failures on distinct retry paths", () => {
    const hook = readFileSync(resolve(__dirname, "../../../hooks/useNativeReading.ts"), "utf8");
    expect(hook).toContain("errorStage");
    expect(hook).toContain("understandingRetryToken");
    expect(hook).toContain("readingRetryToken");
    expect(hook).toContain('setErrorStage("question-understanding")');
    expect(hook).toContain('setErrorStage("native-interpretation")');
    expect(hook).toContain("NATIVE_READING_ERROR_MESSAGE");
    expect(hook).toMatch(/catch[\s\S]*setError\(NATIVE_READING_ERROR_MESSAGE\)/);
    expect(hook).not.toMatch(/setError\(\s*shouldUnderstand\s*\?\s*QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE/);
  });
});
