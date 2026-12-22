import { describe, expect, it } from "vitest";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import { interpretPairContext } from "@/lib/interpretation/contextual";
import { classifyPairRelation } from "@/lib/interpretation/engine-relations";
import { validateResultsNarrative, parseResultsNarrativeContent } from "@/lib/interpretation/results-narrative";
import { buildAiContext, aiContextToMarkdown } from "@/lib/interpretation/ai-context";
import { attachAIInterpretation, addReading, getReadings } from "@/lib/reading-storage";
import { requestResultsNarrativeAttempt } from "@/lib/results-narrative-client";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { vi } from "vitest";

const CARDS = [18, 4, 34, 24, 30]; // Dog, House, Fish, Heart, Lily

const base = {
  subject: "attraction" as const,
  subjects: ["attraction" as const],
  requestedAnswerType: "guidance" as const,
  temporalOrientation: "present" as const,
  uncertain: false,
  negation: false,
  negationScope: "none" as const,
  conditional: false,
  assumption: null,
  isProposition: false,
  propositionConcepts: [] as string[],
  actionStance: null,
};

describe("semantic intent and action–outcome separation", () => {
  it("does not turn a favourable outcome into endorsement of pushing for intimacy", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Should I push for intimacy?",
      cardIds: CARDS,
      understanding: {
        ...base,
        normalizedQuestion: "Should I push for intimacy?",
        intent: "behavioral-guidance",
        intents: ["behavioral-guidance"],
        semanticTarget: "action",
        propositionKind: "action",
        propositionText: "the querent should push for intimacy",
        isProposition: true,
        propositionConcepts: ["intimacy"],
        actionPhrase: "push for intimacy",
        actionStance: "directive",
        semanticRoles: { actor: "the querent", recipient: null, action: "push for intimacy", purpose: null, temporalContext: null, outcome: "intimacy" },
      },
    });
    expect(reading.plan.direction).toBe("favourable");
    expect(reading.plan.actionOutcome).toMatchObject({
      proposedAction: "push for intimacy",
      desiredOutcome: "intimacy",
      actionSupport: "unclear",
      outcomeSupport: "supported",
      negated: false,
      directive: true,
    });
    expect(reading.plan.proposition.support).toBe("unclear");
    expect(reading.plan.guidance?.actionSupport).toBe("unclear");
    expect(reading.plan.guidance?.outcomeSupport).toBe("supported");
    expect(reading.answer).toMatch(/^No\b/i);
    expect(reading.answer).toMatch(/not by pushing for intimacy|do not support pushing/i);
    expect(reading.answer).not.toMatch(/^Yes\b/i);
    expect(reading.answer).not.toMatch(/To push for intimacy/i);
    const full = `${reading.answer}\n${reading.reading}`;
    expect(full).toMatch(/trust/i);
    expect(full).toMatch(/intimacy/i);
    expect(full).toMatch(/spontane|unhurried|calm/i);
  });

  it("answers a negated action question without mechanically inverting or endorsing the negated action", async () => {
    for (const normalizedQuestion of [
      "Should I not push for intimacy?",
      "Should I refrain from pushing for intimacy?",
    ]) {
      const reading = await buildNativeReading({
        spreadId: "sentence-5",
        question: normalizedQuestion,
        cardIds: CARDS,
        understanding: {
          ...base,
          normalizedQuestion,
          intent: "behavioral-guidance",
          intents: ["behavioral-guidance"],
          negation: true,
          negationScope: "main",
          semanticTarget: "action",
          propositionKind: "action",
          propositionText: "the querent should not push for intimacy",
          isProposition: true,
          propositionConcepts: ["intimacy"],
          actionPhrase: "push for intimacy",
          actionStance: "directive",
          semanticRoles: { actor: "the querent", recipient: null, action: "push for intimacy", purpose: null, temporalContext: null, outcome: "intimacy" },
        },
      });
      expect(reading.plan.analysis.negation, normalizedQuestion).toBe(true);
      expect(reading.plan.analysis.understandingSource, normalizedQuestion).toBe("understanding-service");
      expect(reading.plan.actionOutcome).toMatchObject({
        proposedAction: "push for intimacy",
        desiredOutcome: "intimacy",
        actionSupport: "unclear",
        outcomeSupport: "supported",
        negated: true,
        directive: true,
      });
      expect(reading.plan.proposition.support, normalizedQuestion).toBe("supported");
      expect(reading.plan.guidance?.negated, normalizedQuestion).toBe(true);
      expect(reading.answer, normalizedQuestion).toMatch(/^Yes\b/i);
      expect(reading.answer, normalizedQuestion).toMatch(/do not push for intimacy|refrain from forcing|not support forcing/i);
      expect(reading.answer, normalizedQuestion).toMatch(/develop naturally/i);
      expect(reading.answer, normalizedQuestion).not.toMatch(/To push for intimacy|you can push/i);
    }
  });

  it("endorses letting intimacy develop naturally when the cards support that conduct", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Should I let intimacy develop naturally?",
      cardIds: CARDS,
      understanding: {
        ...base,
        normalizedQuestion: "Should I let intimacy develop naturally?",
        intent: "behavioral-guidance",
        intents: ["behavioral-guidance"],
        semanticTarget: "action",
        propositionKind: "action",
        propositionText: "the querent should let intimacy develop naturally",
        isProposition: true,
        propositionConcepts: ["intimacy"],
        actionPhrase: "let intimacy develop naturally",
        actionStance: "directive",
        semanticRoles: { actor: "the querent", recipient: null, action: "let intimacy develop naturally", purpose: null, temporalContext: null, outcome: "intimacy" },
      },
    });
    expect(reading.plan.actionOutcome).toMatchObject({
      desiredOutcome: "intimacy",
      actionSupport: "supported",
      outcomeSupport: "supported",
      negated: false,
      directive: true,
    });
    expect(reading.plan.proposition.support).toBe("supported");
    expect(reading.answer).toMatch(/^Yes\b/i);
    expect(reading.answer).toMatch(/let intimacy develop naturally/i);
    expect(reading.answer).not.toMatch(/can work.*letting|To letting/i);
    expect(reading.answer).not.toMatch(/push/i);
  });

  it("keeps open manner guidance distinct from a yes/no evaluation of a specific action", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "How should I approach intimacy?",
      cardIds: CARDS,
      understanding: {
        ...base,
        normalizedQuestion: "How should I approach intimacy?",
        intent: "advice",
        intents: ["advice", "behavioral-guidance"],
        semanticTarget: "action",
        propositionKind: "action",
        propositionText: "how the querent should approach intimacy",
        isProposition: false,
        actionPhrase: "approach intimacy",
        actionStance: "descriptive",
        semanticRoles: { actor: "the querent", recipient: null, action: "approach intimacy", purpose: null, temporalContext: null, outcome: "intimacy" },
      },
    });
    expect(reading.plan.actionOutcome?.directive).toBe(false);
    expect(reading.plan.actionOutcome?.actionSupport).toBe("supported");
    expect(reading.answer).toMatch(/approach intimacy/i);
    expect(reading.answer).not.toMatch(/do not push|not by pushing/i);
    const full = `${reading.answer}\n${reading.reading}`;
    for (const theme of [/trust/i, /intimacy/i, /spontane|unhurried|calm/i, /affection/i]) {
      expect(full).toMatch(theme);
    }
  });

  it("keeps proposition polarity and negation separate from overall spread direction", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-5",
      question: "Should I not push for intimacy?",
      cardIds: CARDS,
      understanding: {
        ...base,
        normalizedQuestion: "Should I not push for intimacy?",
        intent: "behavioral-guidance",
        intents: ["behavioral-guidance"],
        negation: true,
        negationScope: "main",
        semanticTarget: "action",
        propositionKind: "action",
        propositionText: "the querent should not push for intimacy",
        isProposition: true,
        propositionDesirability: "neutral",
        propositionConcepts: ["intimacy"],
        actionPhrase: "push for intimacy",
        actionStance: "directive",
        semanticRoles: { actor: "the querent", recipient: null, action: "push for intimacy", purpose: null, temporalContext: null, outcome: "intimacy" },
      },
    });
    expect(reading.plan.direction).toBe("favourable");
    expect(reading.plan.proposition.polarity).toBe("negative");
    expect(reading.plan.proposition.desirability).toBe("neutral");
    expect(reading.plan.proposition.actionSupport).toBe("unclear");
    expect(reading.plan.proposition.outcomeSupport).toBe("supported");
  });
});

describe("question-understanding preservation and follow-up context", () => {
  it("does not downgrade validated DeepSeek understanding to native-neutral when uncertainty accompanies usable semantics", () => {
    const uncertain = resolveQuestionAnalysis("Give me a reading.", {
      understanding: {
        normalizedQuestion: "Give me a reading.",
        subject: null,
        subjects: [],
        intent: null,
        intents: [],
        requestedAnswerType: "general",
        uncertain: true,
        semanticRoles: {
          actor: null,
          recipient: "the querent",
          action: "give a reading",
          purpose: null,
          temporalContext: null,
          outcome: null,
        },
      },
    });
    expect(uncertain.understood).toBe(true);
    expect(uncertain.understandingSource).toBe("understanding-service");
    expect(uncertain.uncertain).toBe(true);
    expect(uncertain.semanticRoles?.action).toBe("give a reading");

    const signal = resolveQuestionAnalysis("Will it work out?", {
      understanding: {
        normalizedQuestion: "Will it work out?",
        subject: null,
        subjects: [],
        intent: "yes-no",
        intents: ["yes-no"],
        requestedAnswerType: "yes-no",
        uncertain: true,
      },
    });
    expect(signal.understood).toBe(true);
    expect(signal.understandingSource).toBe("understanding-service");
    expect(signal.intent).toBe("yes-no");
  });

  it("preserves an explicit empty entity list without extracting names from question text", () => {
    const analysis = resolveQuestionAnalysis("How should I reply to Alex's message?", {
      understanding: {
        normalizedQuestion: "How should I reply to Alex's message?",
        semanticTarget: "action",
        subject: "communication",
        subjects: ["communication"],
        intent: "communication-guidance",
        intents: ["communication-guidance"],
        entities: [],
        semanticRoles: {
          actor: "the querent",
          recipient: "Alex",
          action: "reply to Alex's message",
          purpose: null,
          temporalContext: null,
          outcome: null,
        },
        uncertain: false,
      },
    });
    expect(analysis.entities).toEqual([]);
    expect(analysis.semanticRoles?.recipient).toBe("Alex");
    expect(analysis.semanticRoles?.actor).toBe("the querent");
  });

  it("does not mechanically inherit previous roles, entities, subject, intent or action when the follow-up omits or nulls them", () => {
    const original = "How can I communicate with Alex?";
    const originalUnderstanding = {
      normalizedQuestion: original,
      semanticTarget: "action" as const,
      subject: "communication" as const,
      subjects: ["communication" as const],
      intent: "communication-guidance" as const,
      intents: ["communication-guidance" as const],
      requestedAnswerType: "communication-guidance" as const,
      entities: [{ text: "Alex", type: "person" as const }],
      semanticRoles: {
        actor: "the querent",
        recipient: "Alex",
        action: "communicate with Alex",
        purpose: null,
        temporalContext: null,
        outcome: null,
      },
      uncertain: false,
    };
    const followUp = resolveQuestionAnalysis("What about tomorrow?", {
      originalQuestion: original,
      originalUnderstanding,
      understanding: {
        normalizedQuestion: "What about tomorrow?",
        semanticTarget: "situation",
        subject: null,
        subjects: [],
        intent: null,
        intents: [],
        requestedAnswerType: null,
        actionPhrase: null,
        actionStance: "none",
        entities: [],
        semanticRoles: {
          actor: null,
          recipient: null,
          action: null,
          purpose: null,
          temporalContext: "tomorrow",
          outcome: null,
        },
        timeframe: "tomorrow",
        uncertain: false,
      },
    });
    expect(followUp.subject).toBeNull();
    expect(followUp.subjects).toEqual([]);
    expect(followUp.intent).toBeNull();
    expect(followUp.requestedAnswerType).toBeNull();
    expect(followUp.entities).toEqual([]);
    expect(followUp.semanticRoles?.actor).toBeNull();
    expect(followUp.semanticRoles?.recipient).toBeNull();
    expect(followUp.semanticRoles?.action).toBeNull();
    expect(followUp.actionPhrase).toBeNull();
    expect(followUp.timeframe).toBe("tomorrow");
    expect(followUp.understandingSource).toBe("understanding-service");

    const resolved = resolveQuestionAnalysis("What will she do tomorrow morning?", {
      originalQuestion: original,
      originalUnderstanding,
      understanding: {
        normalizedQuestion: "What will Alex do tomorrow morning?",
        semanticTarget: "action",
        subject: "communication",
        subjects: ["communication"],
        intent: "prediction",
        intents: ["prediction", "future"],
        requestedAnswerType: "prediction",
        entities: [{ text: "Alex", type: "person" }],
        semanticRoles: {
          actor: "Alex",
          recipient: null,
          action: "do",
          purpose: null,
          temporalContext: null,
          outcome: null,
        },
        timeframe: "tomorrow morning",
        uncertain: false,
        actionPhrase: null,
        actionStance: "none",
      },
    });
    expect(resolved.subject).toBe("communication");
    expect(resolved.intent).toBe("prediction");
    expect(resolved.entities?.some((entity) => entity.text === "Alex")).toBe(true);
    expect(resolved.semanticRoles?.actor).toBe("Alex");
    expect(resolved.semanticRoles?.action).toBe("do");
    expect(resolved.timeframe).toContain("tomorrow");
  });
});

describe("combination semantics and focal consistency", () => {
  it("does not invent an earlier promise for Scythe → Coffin", () => {
    const relation = classifyPairRelation(10, 8);
    expect(relation).toBe("closure-threat");
    const pair = interpretPairContext(10, 8, relation, "relationships");
    expect(pair.direction).toBe("unfavourable");
    expect(pair.text).not.toMatch(/promise/i);
    expect(pair.text).not.toMatch(/warmth/i);
    expect(pair.text).toMatch(/closure|cut across|interrupt/i);
  });

  it("treats Tower → Child as a tentative opening that does not fully resolve obstruction", () => {
    const relation = classifyPairRelation(19, 13);
    expect(relation).toBe("adverse-mitigated");
    const pair = interpretPairContext(19, 13, relation, "family");
    expect(pair.direction).toBe("mixed");
    expect(pair.text).toMatch(/tentative opening/i);
    expect(pair.text).toMatch(/does not fully resolve/i);
    expect(pair.text).not.toMatch(/resolves fully|full resolution|erased/i);
  });

  it("keeps the focal card position consistent with the spread geometry across supported layouts", async () => {
    const cases = [
      { spreadId: "sentence-3" as const, cards: [24, 21, 33], expected: 2 },
      { spreadId: "sentence-5" as const, cards: [27, 6, 21, 13, 5], expected: 3 },
      { spreadId: "comprehensive" as const, cards: [4, 23, 8, 18, 20, 9, 21, 13, 28], expected: 5 },
      { spreadId: "grand-tableau" as const, cards: Array.from({ length: 36 }, (_, i) => i + 1), expected: 14 },
    ];
    for (const item of cases) {
      const reading = await buildNativeReading({
        spreadId: item.spreadId,
        question: "What is happening now, and what will happen tonight?",
        cardIds: item.cards,
      });
      expect(reading.plan.focalCard.position, item.spreadId).toBe(item.expected);
      expect(reading.plan.focalCard.position, item.spreadId).toBe(reading.facts.centre?.position);
      expect(reading.plan.focalCard.cardId, item.spreadId).toBe(reading.facts.centre?.cardId);
      expect(reading.plan.primaryTheme.label, item.spreadId).toBe(reading.facts.centre?.name);
    }
  });
});

describe("narrative fidelity, validation and Copy for AI consistency", () => {
  it("accepts natural uncertainty wording and rejects real unsupported assertions", () => {
    const cautious = parseResultsNarrativeContent(
      JSON.stringify({
        answer: "The cards cannot say whether he is cheating, and no card guarantees that the relationship will improve.",
        reading: "The spread describes uncertainty and does not prove that your partner is being unfaithful. It suggests trust needs an honest conversation rather than a verdict.",
      }),
      { drawnCardIds: [27, 6, 21], assumption: "deception-suspected" },
    );
    expect(cautious.ok).toBe(true);

    const assertive = validateResultsNarrative(
      { answer: "Your partner is cheating on you.", reading: "The cards show that he is being unfaithful and hiding it from you." },
      { drawnCardIds: [27, 6, 21], assumption: "deception-suspected" },
    );
    expect(assertive.ok).toBe(false);
    if (!assertive.ok) expect(assertive.issues).toContain("unsupported-factual-claim");

    const guaranteed = validateResultsNarrative(
      { answer: "This is guaranteed to work out.", reading: "Everything will definitely resolve in your favour." },
      { drawnCardIds: [27, 6, 21] },
    );
    expect(guaranteed.ok).toBe(false);
    if (!guaranteed.ok) expect(guaranteed.issues).toContain("unsupported-certainty");
  });

  it("accepts a negated-action narrative that says not to push even when support is yes for refraining", () => {
    const negated = validateResultsNarrative(
      {
        answer: "No — you shouldn't push for intimacy. The cards favour letting closeness develop naturally.",
        reading: "The spread supports intimacy through trust, comfort and free-flowing pleasure rather than pressure.",
      },
      {
        drawnCardIds: [18, 4, 34, 24, 30],
        support: "supported",
        actionSupport: "unclear",
        actionNegated: true,
        directive: true,
      },
    );
    expect(negated.ok).toBe(true);
  });

  it("records narrative fallback reasons in Copy for AI without contradictory source claims", async () => {
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How should I communicate with Alex?",
      cardIds: [27, 6, 21],
      understanding: {
        ...base,
        subject: "communication",
        subjects: ["communication"],
        normalizedQuestion: "How should I communicate with Alex?",
        intent: "communication-guidance",
        intents: ["communication-guidance"],
        requestedAnswerType: "communication-guidance",
        semanticRoles: { actor: "the querent", recipient: "Alex", action: "communicate", purpose: null, temporalContext: null, outcome: null },
      },
    });
    const fallbackReading = {
      ...reading,
      narrativeSource: "native" as const,
      answerSource: "native" as const,
      explanationSource: "native-deterministic" as const,
      narrativeFallbackReason: "validation-failed",
    };
    const fallbackContext = buildAiContext({
      spreadId: "sentence-3",
      question: "How should I communicate with Alex?",
      cardIds: [27, 6, 21],
      analysis: fallbackReading.plan.analysis as never,
      plan: fallbackReading.plan,
      nativeReading: { answer: fallbackReading.answer, reading: fallbackReading.reading },
      narrativeSource: fallbackReading.narrativeSource,
      answerSource: fallbackReading.answerSource,
      explanationSource: fallbackReading.explanationSource,
      narrativeFallbackReason: fallbackReading.narrativeFallbackReason,
    });
    const fallbackMarkdown = aiContextToMarkdown(fallbackContext);
    expect(fallbackMarkdown).toContain("Short Answer source: native deterministic answer (DeepSeek answer formulation fallback: validation-failed).");
    expect(fallbackMarkdown).toContain("Extended explanation source: native deterministic Lenormand engine (never generated by DeepSeek).");
    expect(fallbackMarkdown).not.toContain("Short Answer source: DeepSeek Flash answer formulation");
    expect(fallbackMarkdown).toContain(fallbackReading.answer);
    expect(fallbackMarkdown).toContain(fallbackReading.reading);
    expect(fallbackMarkdown).toContain("DeepSeek Flash validated question understanding");
    expect(fallbackMarkdown).toContain("## Interpretation plan (actual native plan)");
    expect(fallbackMarkdown).toContain("Action/outcome separation:");

    const aiContext = buildAiContext({
      spreadId: "sentence-3",
      question: "How should I communicate with Alex?",
      cardIds: [27, 6, 21],
      analysis: fallbackReading.plan.analysis as never,
      plan: fallbackReading.plan,
      nativeReading: { answer: fallbackReading.answer, reading: fallbackReading.reading },
      narrativeSource: "ai",
      answerSource: "ai",
      explanationSource: "native-deterministic",
    });
    const aiMarkdown = aiContextToMarkdown(aiContext);
    expect(aiMarkdown).toContain("Short Answer source: DeepSeek Flash answer formulation from the authoritative native plan.");
    expect(aiMarkdown).toContain("Extended explanation source: native deterministic Lenormand engine (never generated by DeepSeek).");
    expect(aiMarkdown).not.toContain("Short Answer source: native deterministic answer");
  });

  it("persists the displayed narrative source and fallback reason to saved readings", async () => {
    const storage = new Map<string, string>();
    const globals = globalThis as unknown as { window?: unknown; localStorage?: unknown };
    const previousWindow = globals.window;
    const previousStorage = globals.localStorage;
    globals.window = {};
    globals.localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, String(value)),
      removeItem: (key: string) => storage.delete(key),
    };
    try {
      await addReading({
        id: "saved-ai",
        timestamp: 100,
        question: "Question",
        spreadType: "3-Card Sentence",
        cards: [{ id: 27, name: "Letter", position: "Card 1" }],
        hasAIInterpretation: false,
      });
      await expect(
        attachAIInterpretation("saved-ai", {
          preview: "preview",
          full: "## Answer\nHello\n\n## Reading\nWorld",
          readingSource: "native",
          narrativeFallbackReason: "validation-failed",
        }),
      ).resolves.toBe(true);
      const saved = await getReadings();
      expect(saved[0]?.readingSource).toBe("native");
      expect(saved[0]?.narrativeFallbackReason).toBe("validation-failed");
    } finally {
      globals.window = previousWindow;
      globals.localStorage = previousStorage;
    }
  });
});

describe("narrative generation reliability and fallback reasons", () => {
  it("attempts the narrative renderer for both new and shared question-based readings", () => {
    const hook = readFileSync(resolve(__dirname, "../../hooks/useNativeReading.ts"), "utf8");
    const shared = readFileSync(resolve(__dirname, "../../app/read/shared/[encoded]/SharedReadingClient.tsx"), "utf8");
    expect(hook).toContain("requestResultsNarrativeAttempt");
    expect(hook).toMatch(/if \(shouldUnderstand && !degradedMode\)[\s\S]*requestResultsNarrativeAttempt/);
    expect(shared).toContain("requestResultsNarrativeAttempt");
    expect(shared).toMatch(/if \(questionText && !traditional\)[\s\S]*requestResultsNarrativeAttempt/);
    expect(hook).toContain("finalizeReadingWithNarrative");
    expect(shared).toContain("finalizeReadingWithNarrative");
    const orchestration = readFileSync(resolve(__dirname, "../../lib/reading-orchestration.ts"), "utf8");
    expect(orchestration).toContain("narrativeFallbackReason");
  });

  it("surfaces safe fallback reasons from the endpoint and client validation", async () => {
    const native = await buildNativeReading({
      spreadId: "sentence-3",
      question: "How should I communicate with Alex?",
      cardIds: [27, 6, 21],
      understanding: {
        ...base,
        subject: "communication",
        subjects: ["communication"],
        normalizedQuestion: "How should I communicate with Alex?",
        intent: "communication-guidance",
        intents: ["communication-guidance"],
        requestedAnswerType: "communication-guidance",
        semanticRoles: { actor: "the querent", recipient: "Alex", action: "communicate", purpose: null, temporalContext: null, outcome: null },
      },
    });
    const input = { spreadId: "sentence-3" as const, question: "How should I communicate with Alex?", cardIds: [27, 6, 21], plan: native.plan };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "Narrative generation unavailable.", reason: "validation-failed" }), { status: 503 })));
    await expect(requestResultsNarrativeAttempt(input)).resolves.toEqual({ narrative: null, fallbackReason: "validation-failed" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ answer: "", reading: "" }), { status: 200 })));
    await expect(requestResultsNarrativeAttempt(input)).resolves.toEqual({ narrative: null, fallbackReason: "validation-failed" });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network down"); }));
    await expect(requestResultsNarrativeAttempt(input)).resolves.toEqual({ narrative: null, fallbackReason: "network-failure" });
    vi.unstubAllGlobals();
  });
});
