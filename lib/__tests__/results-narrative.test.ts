import { describe, expect, it, vi } from "vitest";
import { buildNativeReading, applyResultsNarrative } from "@/lib/interpretation/narrative";
import {
  buildResultsNarrativeBrief,
  generateResultsNarrative,
} from "@/lib/results-narrative-service";
import {
  parseResultsNarrativeContent,
  validateResultsNarrative,
} from "@/lib/interpretation/results-narrative";
import { requestResultsNarrative } from "@/lib/results-narrative-client";
import { readQuestionUnderstandingConfig } from "@/lib/question-understanding-service";
import { buildAiContext, aiContextToMarkdown } from "@/lib/interpretation/ai-context";

const QUESTION = "How should I communicate with Alex?";
const CARDS = [27, 6, 21];
const UNDERSTANDING = {
  source: "ai" as const,
  normalizedQuestion: QUESTION,
  subject: "communication" as const,
  subjects: ["communication" as const],
  intent: "communication-guidance" as const,
  intents: ["communication-guidance" as const],
  requestedAnswerType: "communication-guidance" as const,
  temporalOrientation: "present" as const,
  semanticRoles: {
    actor: "the querent",
    recipient: "Alex",
    action: "communicate",
    purpose: "clarify the situation",
    temporalContext: null,
    outcome: "clear communication",
  },
  uncertain: false,
  negation: false,
  conditional: false,
  assumption: null,
};

const VALID_NARRATIVE = {
  answer: "Keep the next message short and clear, and give Alex room to answer without pressure.",
};

function providerResponse(content: string, finishReason = "stop") {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content }, finish_reason: finishReason }],
      usage: { prompt_tokens: 410, completion_tokens: 120 },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

async function nativeReading(question = QUESTION) {
  return buildNativeReading({
    spreadId: "sentence-3",
    question,
    cardIds: CARDS,
    understanding: UNDERSTANDING,
  });
}

describe("results narrative contract and validation", () => {
  it("parses one structured answer/reading response and rejects malformed or contradictory content", () => {
    const parsed = parseResultsNarrativeContent(JSON.stringify(VALID_NARRATIVE), { drawnCardIds: CARDS });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value).toEqual(VALID_NARRATIVE);

    expect(parseResultsNarrativeContent("not json").ok).toBe(false);
    expect(parseResultsNarrativeContent(JSON.stringify({ reading: "Only a reading." })).ok).toBe(false);
    expect(parseResultsNarrativeContent(JSON.stringify({ answer: "" })).ok).toBe(false);

    const invented = parseResultsNarrativeContent(
      JSON.stringify({
        answer: "The Tower stands behind this message and Letter clarifies it.",
      }),
      { drawnCardIds: CARDS },
    );
    expect(invented.ok).toBe(false);
    if (!invented.ok) expect(invented.issues).toContain("invented-card-reference");

    // Narrative validation no longer rejects prose for fragile terminology/style checks.
    const styled = validateResultsNarrative({
      answer: "The dominant evidence points to a clear answer.",
    });
    expect(styled.ok).toBe(true);

    const certainty = validateResultsNarrative({
      answer: "This is guaranteed to work out and will definitely resolve in your favour.",
    });
    expect(certainty.ok).toBe(false);
    if (!certainty.ok) expect(certainty.issues).toContain("unsupported-certainty");

    const contradiction = validateResultsNarrative(
      { answer: "Yes — the cards show a clearly positive outcome and everything is open and easy now." },
      { direction: "unfavourable", support: "contradicted", drawnCardIds: CARDS },
    );
    expect(contradiction.ok).toBe(false);
    if (!contradiction.ok) expect(contradiction.issues).toEqual(expect.arrayContaining(["contradicts-plan-support", "contradicts-plan-direction"]));

    const deceptive = validateResultsNarrative(
      { answer: "Your partner is cheating on you and being unfaithful." },
      { assumption: "deception-suspected", drawnCardIds: CARDS },
    );
    expect(deceptive.ok).toBe(false);
    if (!deceptive.ok) expect(deceptive.issues).toEqual(expect.arrayContaining(["unsupported-factual-claim"]));
  });
});

describe("results narrative brief and DeepSeek Flash service", () => {
  it("builds a brief from the authoritative plan, card meanings and combination meanings", async () => {
    const native = await nativeReading();
    const brief = buildResultsNarrativeBrief({
      spreadId: "sentence-3",
      question: QUESTION,
      cardIds: CARDS,
      analysis: native.plan.analysis,
      plan: native.plan,
    });
    expect(brief.question.normalized).toBe(QUESTION);
    expect(brief.question.requestedAnswerType).toBe("communication-guidance");
    expect(brief.question.semanticRoles?.actor).toBe("the querent");
    expect(brief.question.semanticRoles?.recipient).toBe("Alex");
    expect(brief.cards.map((card) => card.name)).toEqual(["Letter", "Clouds", "Mountain"]);
    expect(brief.cards.every((card) => Object.keys(card).sort().join(",") === "name,position")).toBe(true);
    expect(JSON.stringify(brief)).not.toContain("traditionalMeaning");
    expect(JSON.stringify(brief)).not.toContain("selectedCombinations");
    expect(brief.interpretation.synthesis?.summary).toBe(native.plan.synthesis?.summary);
    expect(brief.interpretation.direction).toBe(native.plan.direction);
    expect(brief.interpretation.proposition?.support).toBe(native.plan.proposition.support);
  });

  it("makes one DeepSeek Flash answer call and returns only the validated short Answer", async () => {
    const native = await nativeReading();
    let calls = 0;
    let requestBody: any = null;
    const result = await generateResultsNarrative(
      {
        spreadId: "sentence-3",
        question: QUESTION,
        cardIds: CARDS,
        analysis: native.plan.analysis,
        plan: native.plan,
      },
      {
        config: readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key", DEEPSEEK_MODEL: "deepseek-flash" }),
        fetchImpl: async (_url, init) => {
          calls += 1;
          requestBody = JSON.parse(String(init?.body));
          return providerResponse(JSON.stringify(VALID_NARRATIVE));
        },
      },
    );
    expect(calls).toBe(1);
    expect(result.source).toBe("ai");
    expect(result.fallback).toBe(false);
    expect(result.answer).toBe(VALID_NARRATIVE.answer);
    expect("reading" in result).toBe(false);
    expect(requestBody.model).toBe("deepseek-flash");
    expect(requestBody.max_tokens).toBeLessThanOrEqual(400);
    expect(requestBody.messages).toHaveLength(2);
    expect(requestBody.messages[0].content).toMatch(/short answer/i);
    expect(requestBody.messages[0].content).toMatch(/never reinterpret|never.*reinterpret/i);
    expect(requestBody.messages[1].content).toContain("AUTHORITATIVE BRIEF");
    expect(requestBody.messages[1].content).toContain(QUESTION);
    expect(requestBody.messages[1].content).toContain("Letter");
    expect(requestBody.messages[1].content).toContain(native.plan.synthesis?.summary ?? "");
    expect(requestBody.messages[1].content).not.toContain("native-answer");
    expect(requestBody.messages[1].content).not.toContain("traditionalMeaning");
    expect(requestBody.messages[1].content).not.toContain("selectedCombinations");
  });

  it("falls back cleanly on provider failure, truncation or invalid narrative output", async () => {
    const native = await nativeReading();
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    const input = {
      spreadId: "sentence-3" as const,
      question: QUESTION,
      cardIds: CARDS,
      analysis: native.plan.analysis,
      plan: native.plan,
    };

    const failed = await generateResultsNarrative(input, {
      config,
      fetchImpl: async () => {
        throw new Error("unavailable");
      },
    });
    expect(failed.source).toBe("native-fallback");
    expect(failed.fallback).toBe(true);
    expect(failed.reason).toBe("provider-failure");

    const truncated = await generateResultsNarrative(input, {
      config,
      fetchImpl: async () => providerResponse('{"answer":"short"', "length"),
    });
    expect(truncated.source).toBe("native-fallback");
    expect(truncated.reason).toBe("provider-truncated-response");

    const malformed = await generateResultsNarrative(input, {
      config,
      fetchImpl: async () => providerResponse("not json"),
    });
    expect(malformed.source).toBe("native-fallback");
    expect(malformed.reason).toBe("validation-failed");

    const contradictory = await generateResultsNarrative(input, {
      config,
      fetchImpl: async () => providerResponse(JSON.stringify({
        answer: "This is guaranteed to resolve everything. It will definitely work out.",
      })),
    });
    expect(contradictory.source).toBe("native-fallback");
    expect(contradictory.issues).toContain("unsupported-certainty");

    let called = 0;
    const disabled = await generateResultsNarrative(input, {
      config: readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key", QUESTION_UNDERSTANDING_KILL_SWITCH: "true" }),
      fetchImpl: async () => {
        called += 1;
        return providerResponse(JSON.stringify(VALID_NARRATIVE));
      },
    });
    expect(called).toBe(0);
    expect(disabled.source).toBe("native-fallback");
    expect(disabled.reason).toBe("kill-switch");
  });
});

describe("client fallback, plan preservation and Copy for AI consistency", () => {
  it("returns null on invalid narrative responses so the caller keeps the native reading", async () => {
    const native = await nativeReading();
    const input = {
      spreadId: "sentence-3" as const,
      question: QUESTION,
      cardIds: CARDS,
      plan: native.plan,
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    await expect(requestResultsNarrative(input)).resolves.toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ answer: "" }), { status: 200 })));
    await expect(requestResultsNarrative(input)).resolves.toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(VALID_NARRATIVE), { status: 200 })));
    const valid = await requestResultsNarrative(input);
    expect(valid).toEqual(VALID_NARRATIVE);
    vi.unstubAllGlobals();
  });

  it("replaces only the short Answer and leaves the native explanation, plan and facts untouched", async () => {
    const native = await nativeReading();
    const applied = applyResultsNarrative(native, VALID_NARRATIVE);
    expect(applied.answer).toBe(VALID_NARRATIVE.answer);
    expect(applied.reading).toBe(native.reading);
    expect(applied.sections).toBe(native.sections);
    expect(applied.narrativeSource).toBe("ai");
    expect(applied.answerSource).toBe("ai");
    expect(applied.explanationSource).toBe("native-deterministic");
    expect(applied.plan).toBe(native.plan);
    expect(applied.facts).toBe(native.facts);
    expect(applied.technical).toContain(
      "Short Answer formulated by DeepSeek Flash; extended explanation generated by the native deterministic engine.",
    );
    expect(applied.wordCount).toBeGreaterThan(20);

    const context = buildAiContext({
      spreadId: "sentence-3",
      question: QUESTION,
      cardIds: CARDS,
      analysis: native.plan.analysis,
      plan: native.plan,
      nativeReading: { answer: applied.answer, reading: applied.reading },
      narrativeSource: applied.narrativeSource,
      answerSource: applied.answerSource,
      explanationSource: applied.explanationSource,
    });
    const markdown = aiContextToMarkdown(context);
    expect(markdown).toContain("Question understanding:");
    expect(markdown).toContain("Card interpretation and interpretation plan: native deterministic Lenormand engine.");
    expect(markdown).toContain("Short Answer source: DeepSeek Flash answer formulation from the authoritative native plan.");
    expect(markdown).toContain("Extended explanation source: native deterministic Lenormand engine (never generated by DeepSeek).");
    expect(markdown).not.toContain("with DeepSeek Flash narrative");
    expect(markdown).toContain(applied.answer);
    expect(markdown).toContain(applied.reading);
    expect(context.plan).toBe(native.plan);
  });

  it("keeps the extended explanation identical whether Answer formulation succeeds or fails", async () => {
    const native = await nativeReading();
    const withAnswer = applyResultsNarrative(native, {
      answer: "DeepSeek formulated this short Answer faithfully from the native conclusion.",
    });
    const failedAnswer = {
      ...native,
      answerSource: "native" as const,
      explanationSource: "native-deterministic" as const,
      narrativeSource: "native" as const,
      narrativeFallbackReason: "provider-failure",
    };
    expect(withAnswer.reading).toBe(native.reading);
    expect(failedAnswer.reading).toBe(native.reading);
    expect(withAnswer.reading).toBe(failedAnswer.reading);
    expect(withAnswer.sections).toBe(native.sections);
    expect(withAnswer.plan).toBe(native.plan);
    expect(withAnswer.facts).toBe(native.facts);
    expect(withAnswer.explanationSource).toBe("native-deterministic");
    expect(withAnswer.answer).toBe(
      "DeepSeek formulated this short Answer faithfully from the native conclusion.",
    );
    expect(withAnswer.reading).not.toContain("DeepSeek formulated");
  });

  it("ignores any provider attempt to supply an alternative reading or alter the plan", async () => {
    const native = await nativeReading();
    const result = await generateResultsNarrative(
      {
        spreadId: "sentence-3",
        question: QUESTION,
        cardIds: CARDS,
        analysis: native.plan.analysis,
        plan: native.plan,
      },
      {
        config: readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" }),
        fetchImpl: async () =>
          providerResponse(
            JSON.stringify({
              answer: "A short Answer that keeps the native conclusion, nuance and uncertainty intact.",
              reading: "AI-rewritten extended explanation that must never be displayed.",
              plan: { direction: "unfavourable", conclusion: "changed by model" },
            }),
          ),
      },
    );
    expect(result.source).toBe("ai");
    expect(result.answer).toContain("keeps the native conclusion");
    expect("reading" in result).toBe(false);
    const applied = applyResultsNarrative(native, { answer: result.answer! });
    expect(applied.reading).toBe(native.reading);
    expect(applied.reading).not.toContain("AI-rewritten extended explanation");
    expect(applied.plan).toBe(native.plan);
    expect(applied.plan.direction).toBe(native.plan.direction);
  });
});
