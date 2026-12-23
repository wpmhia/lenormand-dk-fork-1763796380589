import { afterEach, describe, expect, it, vi } from "vitest";
import { buildNativeReading, applyResultsNarrative } from "@/lib/interpretation/narrative";
import { generateResultsNarrative } from "@/lib/results-narrative-service";
import { RESULTS_NARRATIVE_SYSTEM_PROMPT } from "@/lib/interpretation/results-narrative";
import { requestResultsNarrative, requestResultsNarrativeAttempt } from "@/lib/results-narrative-client";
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

const REWRITTEN = "Keep your next message short and clear, and give Alex room to answer without pressure.";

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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("DeepSeek plain-text Answer rewrite", () => {
  it("sends only the completed native Answer and returns plain rewritten text", async () => {
    const native = await nativeReading();
    let calls = 0;
    let requestBody: any = null;
    const result = await generateResultsNarrative(
      { answer: native.answer },
      {
        config: readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key", DEEPSEEK_MODEL: "deepseek-flash" }),
        fetchImpl: async (_url, init) => {
          calls += 1;
          requestBody = JSON.parse(String(init?.body));
          return providerResponse(`  ${REWRITTEN}  `);
        },
      },
    );
    expect(calls).toBe(1);
    expect(result.source).toBe("ai");
    expect(result.fallback).toBe(false);
    expect(result.answer).toBe(REWRITTEN);
    expect("reading" in result).toBe(false);
    expect(requestBody.model).toBe("deepseek-flash");
    expect(requestBody.messages).toHaveLength(2);
    expect(requestBody.messages[1].content).toBe(native.answer);
    expect(JSON.stringify(requestBody)).not.toContain("How should I communicate");
    expect(JSON.stringify(requestBody)).not.toContain("interpretationPlan");
    expect(JSON.stringify(requestBody)).not.toContain("traditionalMeaning");
    expect(JSON.stringify(requestBody)).not.toContain("selectedCombinations");
    expect(requestBody.messages[0].content).toBe(RESULTS_NARRATIVE_SYSTEM_PROMPT);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/natural, warm and elegant English/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/Preserve its meaning, names, conclusion, uncertainty and factual boundaries/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/Do not add information or reinterpret it/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/plain text/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).not.toMatch(/JSON/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT.split(/\s+/).length).toBeLessThan(60);
  });

  it("falls back cleanly on provider failure, truncation, empty output or kill switch", async () => {
    const native = await nativeReading();
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    const input = { answer: native.answer };

    const missing = await generateResultsNarrative({ answer: "   " }, { config });
    expect(missing.source).toBe("native-fallback");
    expect(missing.reason).toBe("missing-answer");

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
      fetchImpl: async () => providerResponse("short", "length"),
    });
    expect(truncated.source).toBe("native-fallback");
    expect(truncated.reason).toBe("provider-truncated-response");

    const empty = await generateResultsNarrative(input, {
      config,
      fetchImpl: async () => providerResponse("   \n  "),
    });
    expect(empty.source).toBe("native-fallback");
    expect(empty.reason).toBe("empty-response");

    let called = 0;
    const disabled = await generateResultsNarrative(input, {
      config: readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key", QUESTION_UNDERSTANDING_KILL_SWITCH: "true" }),
      fetchImpl: async () => {
        called += 1;
        return providerResponse(REWRITTEN);
      },
    });
    expect(called).toBe(0);
    expect(disabled.source).toBe("native-fallback");
    expect(disabled.reason).toBe("kill-switch");
  });

  it("accepts plain text without JSON parsing or semantic revalidation", async () => {
    const native = await nativeReading();
    const plain = "Yes — the cards offer a clear, hopeful direction without any guarantee.";
    const result = await generateResultsNarrative(
      { answer: native.answer },
      {
        config: readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" }),
        fetchImpl: async () => providerResponse(plain),
      },
    );
    expect(result.source).toBe("ai");
    expect(result.answer).toBe(plain);
  });
});

describe("client rewrite contract", () => {
  it("posts the native Answer as plain text and returns the rewritten text", async () => {
    const native = await nativeReading();
    let sentBody = "";
    let sentContentType = "";
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      sentBody = String(init?.body);
      sentContentType = String((init?.headers as Record<string, string>)["Content-Type"]);
      return new Response(REWRITTEN, { status: 200, headers: { "Content-Type": "text/plain" } });
    }));
    await expect(requestResultsNarrative({ answer: native.answer })).resolves.toEqual({ answer: REWRITTEN });
    expect(sentBody).toBe(native.answer);
    expect(sentContentType).toBe("text/plain; charset=utf-8");
  });

  it("falls back on HTTP failure, empty text and network failures", async () => {
    const input = { answer: "Native fallback answer." };
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Rewrite unavailable.", { status: 503 })));
    await expect(requestResultsNarrativeAttempt(input)).resolves.toEqual({ narrative: null, fallbackReason: "http-503" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("  ", { status: 200 })));
    await expect(requestResultsNarrativeAttempt(input)).resolves.toEqual({ narrative: null, fallbackReason: "empty-response" });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    await expect(requestResultsNarrativeAttempt(input)).resolves.toEqual({ narrative: null, fallbackReason: "network-failure" });
  });
});

describe("applyResultsNarrative and Copy for AI source accuracy", () => {
  it("replaces only the displayed Answer and leaves your reading, plan and facts untouched", async () => {
    const native = await nativeReading();
    const applied = applyResultsNarrative(native, { answer: REWRITTEN });
    expect(applied.answer).toBe(REWRITTEN);
    expect(applied.reading).toBe(native.reading);
    expect(applied.sections).toBe(native.sections);
    expect(applied.narrativeSource).toBe("ai");
    expect(applied.answerSource).toBe("ai");
    expect(applied.explanationSource).toBe("native-deterministic");
    expect(applied.plan).toBe(native.plan);
    expect(applied.facts).toBe(native.facts);
    expect(applied.technical).toContain(
      "Short Answer rewritten by DeepSeek Flash; extended explanation generated by the native deterministic engine.",
    );

    const markdown = aiContextToMarkdown(buildAiContext({
      spreadId: "sentence-3",
      question: QUESTION,
      cardIds: CARDS,
      analysis: native.plan.analysis,
      plan: native.plan,
      nativeReading: { answer: applied.answer, reading: applied.reading },
      narrativeSource: applied.narrativeSource,
      answerSource: applied.answerSource,
      explanationSource: applied.explanationSource,
    }));
    expect(markdown).toContain("Card interpretation and interpretation plan: native deterministic Lenormand engine.");
    expect(markdown).toContain("Short Answer source: DeepSeek Flash plain-text rewrite of the native deterministic answer.");
    expect(markdown).toContain("Extended explanation source: native deterministic Lenormand engine (never generated by DeepSeek).");
    expect(markdown).toContain("rewritten for fluency by DeepSeek Flash from the native deterministic answer");
    expect(markdown).toContain(applied.answer);
    expect(markdown).toContain(applied.reading);
  });

  it("reports the native Answer source when the rewrite fails without changing the extended explanation", async () => {
    const native = await nativeReading();
    const fallback = {
      ...native,
      answerSource: "native" as const,
      explanationSource: "native-deterministic" as const,
      narrativeSource: "native" as const,
      narrativeFallbackReason: "http-503",
    };
    expect(fallback.reading).toBe(native.reading);
    const markdown = aiContextToMarkdown(buildAiContext({
      spreadId: "sentence-3",
      question: QUESTION,
      cardIds: CARDS,
      analysis: fallback.plan.analysis,
      plan: fallback.plan,
      nativeReading: { answer: fallback.answer, reading: fallback.reading },
      narrativeSource: fallback.narrativeSource,
      answerSource: fallback.answerSource,
      explanationSource: fallback.explanationSource,
      narrativeFallbackReason: fallback.narrativeFallbackReason,
    }));
    expect(markdown).toContain("Short Answer source: native deterministic answer (DeepSeek text rewrite fallback: http-503).");
    expect(markdown).not.toContain("Short Answer source: DeepSeek Flash plain-text rewrite");
    expect(markdown).toContain("Extended explanation source: native deterministic Lenormand engine (never generated by DeepSeek).");
    expect(markdown).toContain("The displayed native Answer and extended explanation were produced locally");
  });
});
