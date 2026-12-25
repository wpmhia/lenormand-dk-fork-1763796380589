import { callDeepSeekChat, type ProviderFailureCategory } from "@/lib/deepseek-provider";
import {
  estimateCostUsd,
  isDeepSeekPeakTime,
  readInterpretationConfig,
  type InterpretationConfig,
} from "@/lib/interpretation/config";
import { buildDeterministicReading } from "@/lib/interpretation/nlg";
import {
  buildInterpretationPrompt,
  parseInterpretationOutput,
} from "@/lib/interpretation/prompt";
import {
  isFollowUpRequest,
  type InterpretationMeta,
  type InterpretationRequest,
  type InterpretationSuccess,
  type InterpretationUsage,
} from "@/lib/interpretation/types";

export interface InterpretationDependencies {
  config?: InterpretationConfig;
  fetchImpl?: typeof fetch;
  now?: () => number;
  signal?: AbortSignal;
}

export type InterpretationServiceResult =
  | { ok: true; value: InterpretationSuccess }
  | {
      ok: false;
      reason: string;
      failureCategory: ProviderFailureCategory | "invalid-input" | "structure-missing";
      usage: InterpretationUsage;
      meta: InterpretationMeta;
    };

const EMPTY_USAGE: InterpretationUsage = {
  inputTokens: 0,
  cachedInputTokens: 0,
  uncachedInputTokens: 0,
  outputTokens: 0,
};

export async function generateInterpretation(
  input: InterpretationRequest,
  deps: InterpretationDependencies = {},
): Promise<InterpretationServiceResult> {
  const config = deps.config ?? readInterpretationConfig();
  const now = deps.now ?? Date.now;
  const timestamp = now();
  const peakPeriod = isDeepSeekPeakTime(timestamp);
  const failure = (
    reason: string,
    failureCategory: ProviderFailureCategory | "invalid-input" | "structure-missing",
    usage = EMPTY_USAGE,
    extra: Partial<InterpretationMeta> = {},
  ): InterpretationServiceResult => ({
    ok: false,
    reason,
    failureCategory,
    usage,
    meta: {
      model: config.model,
      providerCalled: false,
      providerStatus: null,
      failureCategory:
        failureCategory === "invalid-input" || failureCategory === "structure-missing"
          ? null
          : failureCategory,
      finishReason: null,
      latencyMs: 0,
      peakPeriod,
      estimatedCostUsd: 0,
      ...extra,
    },
  });

  if (!input.question.trim()) return failure("empty-question", "invalid-input");
  if (config.killSwitch) {
    return failure("kill-switch", "configuration");
  }
  if (!config.enabled) {
    return failure(config.hasApiKey ? "disabled" : "missing-api-key", "configuration");
  }

  let prompt;
  try {
    prompt = buildInterpretationPrompt(input);
  } catch {
    return failure("invalid-spread", "invalid-input");
  }

  const providerResult = await callDeepSeekChat({
    config: {
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
      thinking: "disabled",
    },
    systemPrompt: prompt.systemPrompt,
    userPrompt: prompt.userPrompt,
    maxOutputTokens: prompt.maxOutputTokens,
    timeoutMs: config.timeoutMs,
    temperature: 0,
    fetchImpl: deps.fetchImpl,
    now,
    signal: deps.signal,
  });
  const metrics = providerResult.metrics;
  const usage: InterpretationUsage = {
    inputTokens: metrics.inputTokens,
    cachedInputTokens: metrics.cachedInputTokens,
    uncachedInputTokens: metrics.uncachedInputTokens,
    outputTokens: metrics.outputTokens,
  };
  const metaBase: InterpretationMeta = {
    model: config.model,
    providerCalled: metrics.providerCalled,
    providerStatus: metrics.providerStatus,
    failureCategory: providerResult.ok ? null : providerResult.failureCategory,
    finishReason: metrics.finishReason,
    latencyMs: metrics.latencyMs,
    peakPeriod,
    estimatedCostUsd: metrics.providerCalled
      ? estimateCostUsd(usage, config.pricing, timestamp)
      : 0,
  };
  if (!providerResult.ok) {
    return {
      ok: false,
      reason: providerResult.reason,
      failureCategory: providerResult.failureCategory,
      usage,
      meta: metaBase,
    };
  }
  if (metrics.finishReason === "length" || metrics.finishReason === "max_tokens") {
    return {
      ok: false,
      reason: "output-truncated",
      failureCategory: "output-truncated",
      usage,
      meta: metaBase,
    };
  }
  const answer = providerResult.content
    ? parseInterpretationOutput(providerResult.content)
    : null;
  if (!answer) {
    return {
      ok: false,
      reason: providerResult.content?.trim() ? "structure-missing" : "empty-response",
      failureCategory: providerResult.content?.trim()
        ? "schema-validation"
        : "empty-response",
      usage,
      meta: metaBase,
    };
  }
  if (isFollowUpRequest(input)) {
    return {
      ok: true,
      value: {
        source: "deepseek",
        readingSource: "none",
        answer,
        reading: "",
        usage,
        meta: metaBase,
      },
    };
  }
  const deterministic = buildDeterministicReading({
    spreadId: input.spreadId,
    cardIds: input.cardIds,
    significatorPreference: input.significatorPreference ?? "both",
  });
  return {
    ok: true,
    value: {
      source: "deepseek",
      readingSource: "deterministic",
      answer,
      reading: deterministic.reading,
      usage,
      meta: metaBase,
    },
  };
}
