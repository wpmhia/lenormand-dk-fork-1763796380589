import { RESULTS_NARRATIVE_PROMPT_VERSION, RESULTS_NARRATIVE_SYSTEM_PROMPT } from "./interpretation/results-narrative";
import { callDeepSeekChat } from "./deepseek-provider";
import { readQuestionUnderstandingConfig, type QuestionUnderstandingConfig } from "./question-understanding-service";

export { RESULTS_NARRATIVE_PROMPT_VERSION, RESULTS_NARRATIVE_SYSTEM_PROMPT };

export const DEFAULT_RESULTS_ANSWER_MAX_OUTPUT_TOKENS = 280;
export const MAX_RESULTS_ANSWER_OUTPUT_TOKENS = 400;

export interface ResultsNarrativeInput {
  answer: string;
}

export interface ResultsNarrativeGeneration {
  source: "ai" | "native-fallback";
  answer: string | null;
  fallback: boolean;
  reason?: string;
  meta: {
    model: string;
    providerCalled: boolean;
    failureCategory: string | null;
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
  };
}

export interface ResultsNarrativeDependencies {
  config?: QuestionUnderstandingConfig;
  fetchImpl?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

/**
 * Rewrite only the completed native Answer for fluency. The question, cards, meanings,
 * combinations, plan, direction, evidence, synthesis, guidance and extended Reading are
 * never sent to the provider.
 */
export async function generateResultsNarrative(
  input: ResultsNarrativeInput,
  deps: ResultsNarrativeDependencies = {},
): Promise<ResultsNarrativeGeneration> {
  const config = deps.config ?? readQuestionUnderstandingConfig();
  const now = deps.now ?? Date.now;
  const answer = typeof input.answer === "string" ? input.answer.trim() : "";

  const fallback = (
    reason: string,
    meta: Partial<ResultsNarrativeGeneration["meta"]> = {},
  ): ResultsNarrativeGeneration => ({
    source: "native-fallback",
    answer: null,
    fallback: true,
    reason,
    meta: {
      model: config.model,
      providerCalled: false,
      failureCategory: null,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 0,
      ...meta,
    },
  });

  if (!answer) return fallback("missing-answer", { failureCategory: "invalid-input" });
  if (config.killSwitch || !config.enabled) {
    return fallback(config.killSwitch ? "kill-switch" : config.hasApiKey ? "disabled" : "missing-api-key", {
      failureCategory: "configuration",
    });
  }

  const timeoutMs = deps.timeoutMs ?? (deps.config ? config.timeoutMs : Math.min(18_000, Math.max(config.timeoutMs, 15_000)));
  const maxOutputTokens = Math.min(
    MAX_RESULTS_ANSWER_OUTPUT_TOKENS,
    Math.max(80, deps.maxOutputTokens ?? DEFAULT_RESULTS_ANSWER_MAX_OUTPUT_TOKENS),
  );
  const providerResult = await callDeepSeekChat({
    config: {
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
      thinking: config.thinking,
    },
    systemPrompt: RESULTS_NARRATIVE_SYSTEM_PROMPT,
    userPrompt: answer,
    maxOutputTokens,
    timeoutMs,
    temperature: 0.35,
    fetchImpl: deps.fetchImpl,
    now,
    signal: deps.signal,
  });
  const metrics = providerResult.metrics;
  if (!providerResult.ok) {
    return fallback(providerResult.reason, {
      providerCalled: metrics.providerCalled,
      failureCategory: providerResult.failureCategory,
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      latencyMs: metrics.latencyMs,
    });
  }
  if (metrics.finishReason === "length" || metrics.finishReason === "max_tokens") {
    return fallback("provider-truncated-response", {
      providerCalled: true,
      failureCategory: "output-truncated",
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      latencyMs: metrics.latencyMs,
    });
  }
  const rewritten = providerResult.content?.trim() ?? "";
  if (!rewritten) {
    return fallback("empty-response", {
      providerCalled: true,
      failureCategory: "empty-response",
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      latencyMs: metrics.latencyMs,
    });
  }
  return {
    source: "ai",
    answer: rewritten,
    fallback: false,
    meta: {
      model: config.model,
      providerCalled: true,
      failureCategory: null,
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      latencyMs: metrics.latencyMs,
    },
  };
}
