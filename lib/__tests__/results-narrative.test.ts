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
  reading:
    "Letter at the centre points to a written message, while Clouds and Mountain describe uncertainty and delay around the exchange. Keep the conversation direct and patient; let the picture clear before you commit to a firm plan.",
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
    expect(parseResultsNarrativeContent(JSON.stringify({ answer: "Only an answer." })).ok).toBe(false);
    expect(parseResultsNarrativeContent(JSON.stringify({ answer: "", reading: "" })).ok).toBe(false);

    const invented = parseResultsNarrativeContent(
      JSON.stringify({
        answer: "The Tower stands behind this message.",
        reading: "The Tower and Letter point to a clear boundary in the conversation.",
      }),
      { drawnCardIds: CARDS },
    );
    expect(invented.ok).toBe(false);
    if (!invented.ok) expect(invented.issues).toContain("invented-card-reference");

    // Narrative validation no longer rejects prose for fragile terminology/style checks.
    const styled = validateResultsNarrative({
      answer: "The dominant evidence points to a clear answer.",
      reading: "The supporting evidence and synthesis kind show the direction clearly.",
    });
    expect(styled.ok).toBe(true);

    const certainty = validateResultsNarrative({
      answer: "This is guaranteed to work out.",
      reading: "The spread confirms that everything will definitely resolve in your favour.",
    });
    expect(certainty.ok).toBe(false);
    if (!certainty.ok) expect(certainty.issues).toContain("unsupported-certainty");

    const contradiction = validateResultsNarrative(
      { answer: "Yes — the cards show a clearly positive outcome.", reading: "The relationship is completely open and easy now." },
      { direction: "unfavourable", support: "contradicted", drawnCardIds: CARDS },
    );
    expect(contradiction.ok).toBe(false);
    if (!contradiction.ok) expect(contradiction.issues).toEqual(expect.arrayContaining(["contradicts-plan-support", "contradicts-plan-direction"]));

    const deceptive = validateResultsNarrative(
      { answer: "Your partner is cheating on you.", reading: "The cards show that he is being unfaithful and keeping secrets from you." },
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
    }) as any;
    expect(brief.question.normalized).toBe(QUESTION);
    expect(brief.question.requestedAnswerType).toBe("communication-guidance");
    expect(brief.question.semanticRoles.actor).toBe("the querent");
    expect(brief.question.semanticRoles.recipient).toBe("Alex");
    expect(brief.cards.map((card: any) => card.name)).toEqual(["Letter", "Clouds", "Mountain"]);
    expect(brief.cards.every((card: any) => typeof card.contextualMeaning === "string" && card.contextualMeaning.length > 5)).toBe(true);
    expect(brief.selectedCombinations.length).toBeGreaterThan(0);
    expect(brief.selectedCombinations.every((item: any) => typeof item.meaning === "string" && item.cards.includes("→"))).toBe(true);
    expect(brief.interpretation.synthesis.summary).toBe(native.plan.synthesis?.summary);
    expect(brief.interpretation.direction).toBe(native.plan.direction);
  });

  it("makes one DeepSeek Flash narrative call and returns validated Answer and Reading", async () => {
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
    expect(result.reading).toBe(VALID_NARRATIVE.reading);
    expect(requestBody.model).toBe("deepseek-flash");
    expect(requestBody.messages).toHaveLength(2);
    expect(requestBody.messages[0].content).toMatch(/narrative writer/i);
    expect(requestBody.messages[1].content).toContain("INTERPRETATION BRIEF");
    expect(requestBody.messages[1].content).toContain(QUESTION);
    expect(requestBody.messages[1].content).toContain("Letter");
    expect(requestBody.messages[1].content).toContain(native.plan.synthesis?.summary ?? "");
    expect(requestBody.messages[1].content).not.toContain("native-answer");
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
        answer: "This is guaranteed to resolve everything.",
        reading: "The cards promise a guaranteed result without any uncertainty.",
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
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ answer: "", reading: "" }), { status: 200 })));
    await expect(requestResultsNarrative(input)).resolves.toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(VALID_NARRATIVE), { status: 200 })));
    const valid = await requestResultsNarrative(input);
    expect(valid).toEqual(VALID_NARRATIVE);
    vi.unstubAllGlobals();
  });

  it("applies narrative text without changing the authoritative plan and keeps Copy for AI aligned", async () => {
    const native = await nativeReading();
    const applied = applyResultsNarrative(native, VALID_NARRATIVE);
    expect(applied.answer).toBe(VALID_NARRATIVE.answer);
    expect(applied.reading).toBe(VALID_NARRATIVE.reading);
    expect(applied.narrativeSource).toBe("ai");
    expect(applied.plan).toBe(native.plan);
    expect(applied.facts).toBe(native.facts);
    expect(applied.technical).toContain("Narrative rendered by DeepSeek Flash.");
    expect(applied.wordCount).toBeGreaterThan(20);

    const context = buildAiContext({
      spreadId: "sentence-3",
      question: QUESTION,
      cardIds: CARDS,
      analysis: native.plan.analysis as never,
      plan: native.plan,
      nativeReading: { answer: applied.answer, reading: applied.reading },
      narrativeSource: applied.narrativeSource,
    });
    const markdown = aiContextToMarkdown(context);
    expect(markdown).toContain("authoritative native interpretation plan with DeepSeek Flash narrative");
    expect(markdown).toContain(applied.answer);
    expect(markdown).toContain(applied.reading);
    expect(markdown).toContain("## Combination meanings used by the engine");
    expect(context.plan).toBe(native.plan);
  });
});
