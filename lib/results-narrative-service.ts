import { RESULTS_NARRATIVE_PROMPT_VERSION, RESULTS_NARRATIVE_SYSTEM_PROMPT } from "./interpretation/results-narrative";
import { callDeepSeekChat } from "./deepseek-provider";
import {
  estimateCostUsd,
  isDeepSeekPeakTime,
  readQuestionUnderstandingConfig,
  type QuestionUnderstandingConfig,
} from "./question-understanding-service";

export { RESULTS_NARRATIVE_PROMPT_VERSION, RESULTS_NARRATIVE_SYSTEM_PROMPT };

export const DEFAULT_RESULTS_ANSWER_MAX_OUTPUT_TOKENS = 160;
export const MAX_RESULTS_ANSWER_OUTPUT_TOKENS = 240;

export interface ResultsNarrativeInput {
  question: string;
  findings: string;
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
    cachedInputTokens: number;
    uncachedInputTokens: number;
    latencyMs: number;
    estimatedCostUsd: number;
    peakPeriod: boolean;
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
 * Formulate the user-facing answer from the original question and compact native findings.
 * The provider receives only those two fields, never the full native reading or debug data.
 */
export async function generateResultsNarrative(
  input: ResultsNarrativeInput,
  deps: ResultsNarrativeDependencies = {},
): Promise<ResultsNarrativeGeneration> {
  const config = deps.config ?? readQuestionUnderstandingConfig();
  const pricing = config.pricing ?? readQuestionUnderstandingConfig().pricing;
  const now = deps.now ?? Date.now;
  const question = typeof input.question === "string" ? input.question.trim() : "";
  const findings = typeof input.findings === "string" ? input.findings.trim() : "";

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
      cachedInputTokens: 0,
      uncachedInputTokens: 0,
      latencyMs: 0,
      estimatedCostUsd: 0,
      peakPeriod: isDeepSeekPeakTime(now()),
      ...meta,
    },
  });

  if (!question || !findings) return fallback("missing-input", { failureCategory: "invalid-input" });
  if (config.killSwitch || !config.enabled) {
    return fallback(config.killSwitch ? "kill-switch" : config.hasApiKey ? "disabled" : "missing-api-key", {
      failureCategory: "configuration",
    });
  }

  const timeoutMs = deps.timeoutMs ?? config.timeoutMs;
  const maxOutputTokens = Math.min(
    MAX_RESULTS_ANSWER_OUTPUT_TOKENS,
    Math.max(60, deps.maxOutputTokens ?? DEFAULT_RESULTS_ANSWER_MAX_OUTPUT_TOKENS),
  );
  const timestamp = now();
  const providerResult = await callDeepSeekChat({
    config: {
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
      thinking: "disabled",
    },
    systemPrompt: RESULTS_NARRATIVE_SYSTEM_PROMPT,
    userPrompt: `Question: ${question}\nFindings: ${findings}`,
    maxOutputTokens,
    timeoutMs,
    temperature: 0.25,
    fetchImpl: deps.fetchImpl,
    now,
    signal: deps.signal,
  });
  const metrics = providerResult.metrics;
  const cost = metrics.providerCalled
    ? estimateCostUsd(
        {
          inputTokens: metrics.inputTokens,
          cachedInputTokens: metrics.cachedInputTokens,
          uncachedInputTokens: metrics.uncachedInputTokens,
          outputTokens: metrics.outputTokens,
        },
        pricing,
        timestamp,
      )
    : 0;
  const baseMeta = {
    model: config.model,
    providerCalled: metrics.providerCalled,
    inputTokens: metrics.inputTokens,
    outputTokens: metrics.outputTokens,
    cachedInputTokens: metrics.cachedInputTokens,
    uncachedInputTokens: metrics.uncachedInputTokens,
    latencyMs: metrics.latencyMs,
    estimatedCostUsd: cost,
    peakPeriod: isDeepSeekPeakTime(timestamp),
  };
  if (!providerResult.ok) {
    return fallback(providerResult.reason, {
      ...baseMeta,
      failureCategory: providerResult.failureCategory,
    });
  }
  if (metrics.finishReason === "length" || metrics.finishReason === "max_tokens") {
    return fallback("provider-truncated-response", {
      ...baseMeta,
      providerCalled: true,
      failureCategory: "output-truncated",
    });
  }
  const rewritten = providerResult.content?.trim() ?? "";
  if (!rewritten) {
    return fallback("empty-response", {
      ...baseMeta,
      providerCalled: true,
      failureCategory: "empty-response",
    });
  }
  return {
    source: "ai",
    answer: rewritten,
    fallback: false,
    meta: {
      ...baseMeta,
      providerCalled: true,
      failureCategory: null,
    },
  };
}
