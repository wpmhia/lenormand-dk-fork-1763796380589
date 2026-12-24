import { afterEach, describe, expect, it, vi } from "vitest";
import { buildNativeReading, applyResultsNarrative, buildNarrativeFindings } from "@/lib/interpretation/narrative";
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
  intent: "communication-guidance" as const,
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
    understanding: { ...UNDERSTANDING, normalizedQuestion: question },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("DeepSeek answer formulation", () => {
  it("sends the original question and compact native findings, then returns plain answer text", async () => {
    const native = await nativeReading();
    const findings = buildNarrativeFindings(native);
    let calls = 0;
    let requestBody: any = null;
    const result = await generateResultsNarrative(
      { question: QUESTION, findings },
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
    expect(requestBody.messages[0].content).toBe(RESULTS_NARRATIVE_SYSTEM_PROMPT);
    expect(requestBody.messages[1].content).toBe(`Question: ${QUESTION}\nFindings: ${findings}`);
    expect(findings).toContain("Clouds");
    expect(findings).toContain("Mountain");
    expect(JSON.stringify(requestBody)).not.toContain("interpretationPlan");
    expect(JSON.stringify(requestBody)).not.toContain("traditionalMeaning");
    expect(JSON.stringify(requestBody)).not.toContain("selectedCombinations");
    expect(JSON.stringify(requestBody)).not.toContain("technical");
  });

  it("falls back cleanly on provider failure, truncation, empty output or kill switch", async () => {
    const native = await nativeReading();
    const findings = buildNarrativeFindings(native);
    const config = readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" });
    const input = { question: QUESTION, findings };

    const missing = await generateResultsNarrative({ question: " ", findings }, { config });
    expect(missing.source).toBe("native-fallback");
    expect(missing.reason).toBe("missing-input");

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

  it("returns plain answer text without semantic parsing or revalidation", async () => {
    const native = await nativeReading();
    const plain = "Yes — the cards offer a clear, hopeful direction without any guarantee.";
    const result = await generateResultsNarrative(
      { question: QUESTION, findings: buildNarrativeFindings(native) },
      {
        config: readQuestionUnderstandingConfig({ DEEPSEEK_API_KEY: "test-key" }),
        fetchImpl: async () => providerResponse(plain),
      },
    );
    expect(result.source).toBe("ai");
    expect(result.answer).toBe(plain);
  });
});

describe("client answer-formulation contract", () => {
  it("posts question and findings as JSON and returns plain answer text", async () => {
    const native = await nativeReading();
    const findings = buildNarrativeFindings(native);
    let sentBody = "";
    let sentContentType = "";
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
      sentBody = String(init?.body);
      sentContentType = String((init?.headers as Record<string, string>)["Content-Type"]);
      return new Response(REWRITTEN, { status: 200, headers: { "Content-Type": "text/plain" } });
    }));
    await expect(requestResultsNarrative({ question: QUESTION, findings })).resolves.toEqual({ answer: REWRITTEN });
    expect(JSON.parse(sentBody)).toEqual({ question: QUESTION, findings });
    expect(sentContentType).toBe("application/json");
  });

  it("falls back on HTTP failure, empty text and network failures", async () => {
    const input = { question: QUESTION, findings: "Clouds and Mountain." };
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Unavailable.", { status: 503 })));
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
      "Short Answer formulated by DeepSeek Flash from native findings; extended explanation generated by the native deterministic engine.",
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
    expect(markdown).toContain("Short Answer source: DeepSeek Flash answer formulated from authoritative native findings.");
    expect(markdown).toContain("Extended explanation source: native deterministic Lenormand engine (never generated by DeepSeek).");
    expect(markdown).toContain("formulated by DeepSeek Flash from authoritative native findings");
    expect(markdown).toContain(applied.answer);
    expect(markdown).toContain(applied.reading);
  });

  it("reports the native Answer source when formulation fails without changing the extended explanation", async () => {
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
    expect(markdown).toContain("Short Answer source: native deterministic answer (DeepSeek answer fallback: http-503).");
    expect(markdown).not.toContain("Short Answer source: DeepSeek Flash answer formulated");
    expect(markdown).toContain("Extended explanation source: native deterministic Lenormand engine (never generated by DeepSeek).");
    expect(markdown).toContain("The displayed native Answer and extended explanation were produced locally");
  });
});
