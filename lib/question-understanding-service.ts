/**
 * The single DeepSeek question-understanding service.
 *
 * DeepSeek converts a user question into the minimal shared question context. It never
 * receives cards or readings and never writes interpretation prose. A bounded response cache,
 * provider metrics (including cached-input tokens and peak/off-peak cost) and a kill switch are
 * the only supporting infrastructure.
 */
import { createHash } from "node:crypto";
import { callDeepSeekChat, type ProviderFailureCategory } from "@/lib/deepseek-provider";
import {
  MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS,
  QUESTION_UNDERSTANDING_PROMPT_VERSION,
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  createNeutralQuestionUnderstanding,
  parseQuestionUnderstandingContent,
  type ParsedQuestionUnderstanding,
  type QuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";

export { QUESTION_UNDERSTANDING_PROMPT_VERSION, QUESTION_UNDERSTANDING_SYSTEM_PROMPT };
export const parseQuestionNormalization = parseQuestionUnderstandingContent;

export const QUESTION_MODEL_DEFAULT = "deepseek-flash";
export const QUESTION_BASE_URL_DEFAULT = "https://api.deepseek.com";
// Ordinary questions need roughly 40-70 completion tokens under the compact contract; the
// default budget leaves headroom for complex multi-domain questions without truncation.
export const DEFAULT_QUESTION_MAX_OUTPUT_TOKENS = 300;
export const MIN_QUESTION_OUTPUT_TOKENS = 100;
export const MAX_QUESTION_OUTPUT_TOKENS = 600;
export const DEFAULT_QUESTION_TIMEOUT_MS = 12_000;
export const MAX_QUESTION_TIMEOUT_MS = 18_000;

export type QuestionFailureCategory = ProviderFailureCategory;
export type QuestionFailureKind = "configuration" | "provider" | "transport" | "contract";

export function questionFailureKind(category: string | null | undefined): QuestionFailureKind | null {
  if (!category) return null;
  if (category === "configuration") return "configuration";
  if (category === "network-error" || category === "timeout") return "transport";
  if (
    category === "schema-validation" ||
    category === "output-truncated" ||
    category === "empty-response"
  ) {
    return "contract";
  }
  return "provider";
}

/**
 * Current DeepSeek Flash prices (USD per 1M tokens, peak hours). Off-peak is discounted by
 * `offPeakMultiplier` (DeepSeek's published off-peak rate is half the peak rate).
 * Peak: 01:00-04:00 and 06:00-10:00 UTC Monday-Friday, excluding Chinese public holidays.
 */
export interface QuestionPricing {
  cacheHitInputPerMillionUsd: number;
  cacheMissInputPerMillionUsd: number;
  outputPerMillionUsd: number;
  offPeakMultiplier: number;
  /** Peak cache-miss alias kept for existing reporting callers. */
  inputPerMillionUsd: number;
}

export interface DeepSeekPeakPricing {
  cacheHitInputPerMillionUsd: number;
  cacheMissInputPerMillionUsd: number;
  outputPerMillionUsd: number;
  offPeakMultiplier: number;
}

// Chinese statutory public holidays through 2027 (UTC dates). DeepSeek treats these days as
// off-peak in full. Weekends are already off-peak.
const CHINESE_PUBLIC_HOLIDAYS = new Set([
  // 2025
  "2025-01-01", "2025-01-28", "2025-01-29", "2025-01-30", "2025-01-31", "2025-02-01",
  "2025-02-02", "2025-02-03", "2025-02-04", "2025-04-04", "2025-04-05", "2025-04-06",
  "2025-05-01", "2025-05-02", "2025-05-03", "2025-05-04", "2025-05-05", "2025-05-31",
  "2025-06-01", "2025-06-02", "2025-10-01", "2025-10-02", "2025-10-03", "2025-10-04",
  "2025-10-05", "2025-10-06", "2025-10-07", "2025-10-08",
  // 2026
  "2026-01-01", "2026-01-02", "2026-01-03", "2026-02-15", "2026-02-16", "2026-02-17",
  "2026-02-18", "2026-02-19", "2026-02-20", "2026-02-21", "2026-02-22", "2026-02-23",
  "2026-04-04", "2026-04-05", "2026-04-06", "2026-05-01", "2026-05-02", "2026-05-03",
  "2026-05-04", "2026-05-05", "2026-06-19", "2026-06-20", "2026-06-21", "2026-09-25",
  "2026-09-26", "2026-09-27", "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04",
  "2026-10-05", "2026-10-06", "2026-10-07",
  // 2027
  "2027-01-01", "2027-02-05", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09",
  "2027-02-10", "2027-02-11", "2027-04-05", "2027-05-01", "2027-05-02", "2027-05-03",
  "2027-06-09", "2027-09-15", "2027-10-01", "2027-10-02", "2027-10-03", "2027-10-04",
  "2027-10-05", "2027-10-06", "2027-10-07",
]);

export function isDeepSeekPeakTime(at: Date | number = Date.now()): boolean {
  const date = at instanceof Date ? at : new Date(at);
  if (!Number.isFinite(date.getTime())) return true;
  const day = date.getUTCDay();
  if (day === 0 || day === 6) return false;
  const dateKey = date.toISOString().slice(0, 10);
  if (CHINESE_PUBLIC_HOLIDAYS.has(dateKey)) return false;
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60;
  return (hour >= 1 && hour < 4) || (hour >= 6 && hour < 10);
}

export interface QuestionUnderstandingConfig {
  enabled: boolean;
  killSwitch: boolean;
  hasApiKey: boolean;
  apiKey: string;
  model: string;
  baseUrl: string;
  maxOutputTokens: number;
  timeoutMs: number;
  thinking: "disabled" | "enabled";
  cacheTtlMs: number;
  cacheMaxEntries: number;
  pricing: QuestionPricing;
}

function parseBool(value: string | undefined): boolean {
  if (value === undefined) return false;
  return ["1", "true", "yes", "on", "enabled"].includes(value.trim().toLowerCase());
}

function boundedInt(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function boundedNumber(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export function readQuestionUnderstandingConfig(
  env: Record<string, string | undefined> = process.env,
): QuestionUnderstandingConfig {
  const killSwitch =
    parseBool(env.QUESTION_UNDERSTANDING_KILL_SWITCH) ||
    parseBool(env.DEEPSEEK_QUESTION_KILL_SWITCH);
  const primaryApiKey = typeof env.DEEPSEEK_API_KEY === "string" ? env.DEEPSEEK_API_KEY.trim() : "";
  const legacyApiKey = typeof env.DEEPSEEK_API === "string" ? env.DEEPSEEK_API.trim() : "";
  const apiKey = primaryApiKey || legacyApiKey;
  const enabled = !killSwitch && apiKey.length > 0;
  const cacheHit = boundedNumber(
    env.DEEPSEEK_CACHE_HIT_INPUT_USD_PER_MILLION,
    0.006,
    0,
    1000,
  );
  const cacheMiss = boundedNumber(
    env.DEEPSEEK_CACHE_MISS_INPUT_USD_PER_MILLION ?? env.DEEPSEEK_INPUT_USD_PER_MILLION,
    0.3,
    0,
    1000,
  );
  return {
    enabled,
    killSwitch,
    hasApiKey: apiKey.length > 0,
    apiKey,
    model: (env.DEEPSEEK_MODEL ?? QUESTION_MODEL_DEFAULT).trim() || QUESTION_MODEL_DEFAULT,
    baseUrl:
      (env.DEEPSEEK_BASE_URL ?? QUESTION_BASE_URL_DEFAULT).trim().replace(/\/+$/, "") ||
      QUESTION_BASE_URL_DEFAULT,
    maxOutputTokens: boundedInt(
      env.QUESTION_UNDERSTANDING_MAX_OUTPUT_TOKENS,
      DEFAULT_QUESTION_MAX_OUTPUT_TOKENS,
      MIN_QUESTION_OUTPUT_TOKENS,
      MAX_QUESTION_OUTPUT_TOKENS,
    ),
    timeoutMs: boundedInt(
      env.QUESTION_UNDERSTANDING_TIMEOUT_MS,
      DEFAULT_QUESTION_TIMEOUT_MS,
      1_000,
      MAX_QUESTION_TIMEOUT_MS,
    ),
    thinking:
      parseBool(env.QUESTION_UNDERSTANDING_THINKING ?? env.DEEPSEEK_THINKING) ? "enabled" : "disabled",
    cacheTtlMs: boundedInt(
      env.QUESTION_UNDERSTANDING_CACHE_TTL_MS,
      24 * 60 * 60 * 1000,
      0,
      7 * 24 * 60 * 60 * 1000,
    ),
    cacheMaxEntries: boundedInt(env.QUESTION_UNDERSTANDING_CACHE_MAX_ENTRIES, 400, 0, 5000),
    pricing: {
      cacheHitInputPerMillionUsd: cacheHit,
      cacheMissInputPerMillionUsd: cacheMiss,
      outputPerMillionUsd: boundedNumber(env.DEEPSEEK_OUTPUT_USD_PER_MILLION, 1.2, 0, 1000),
      offPeakMultiplier: boundedNumber(env.DEEPSEEK_OFF_PEAK_MULTIPLIER, 0.5, 0, 1),
      inputPerMillionUsd: cacheMiss,
    },
  };
}

export interface TokenUsage {
  inputTokens?: number;
  cachedInputTokens?: number;
  uncachedInputTokens?: number;
  outputTokens?: number;
}

function normalizedUsage(usage: TokenUsage): {
  cachedInputTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
} {
  const cached = Math.max(0, usage.cachedInputTokens ?? 0);
  const uncached = Math.max(
    0,
    usage.uncachedInputTokens ?? Math.max(0, (usage.inputTokens ?? cached) - cached),
  );
  return {
    cachedInputTokens: cached,
    uncachedInputTokens: uncached,
    outputTokens: Math.max(0, usage.outputTokens ?? 0),
  };
}

/**
 * Cost from actual cached-input, uncached-input and completion-token usage at current
 * DeepSeek peak/off-peak prices. Supports both the historical positional signature
 * `(inputTokens, outputTokens, pricing, at?)` and the structured `(usage, pricing, at?)`.
 */
export function estimateCostUsd(
  inputOrUsage: number | TokenUsage,
  outputOrPricing: number | QuestionPricing,
  pricingOrAt?: QuestionPricing | number | Date,
  maybeAt?: number | Date,
): number {
  let usage: TokenUsage;
  let pricing: QuestionPricing;
  let at: number | Date;
  if (typeof inputOrUsage === "object" && inputOrUsage !== null) {
    usage = inputOrUsage;
    pricing = outputOrPricing as QuestionPricing;
    at = (pricingOrAt as number | Date | undefined) ?? Date.now();
  } else {
    usage = { inputTokens: inputOrUsage, outputTokens: outputOrPricing as number };
    pricing = pricingOrAt as QuestionPricing;
    at = maybeAt ?? Date.now();
  }
  const tokens = normalizedUsage(usage);
  const peakMultiplier = isDeepSeekPeakTime(at) ? 1 : pricing.offPeakMultiplier;
  return (
    (tokens.cachedInputTokens * pricing.cacheHitInputPerMillionUsd * peakMultiplier +
      tokens.uncachedInputTokens * pricing.cacheMissInputPerMillionUsd * peakMultiplier +
      tokens.outputTokens * pricing.outputPerMillionUsd * peakMultiplier) /
    1_000_000
  );
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export interface QuestionMetric {
  timestamp: number;
  model: string;
  success: boolean;
  fallback: boolean;
  cached: boolean;
  reason?: string;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  uncachedInputTokens: number;
  latencyMs: number;
  estimatedCostUsd: number;
  peakPeriod: boolean;
  validationFailed: boolean;
  providerFailed: boolean;
  providerStatus: number | null;
  failureCategory: QuestionFailureCategory | null;
  failureKind: QuestionFailureKind | null;
  finishReason?: string | null;
  issues?: string[];
}

export interface QuestionMetricSummary {
  requests: number;
  successes: number;
  fallbacks: number;
  cacheHits: number;
  validationFailures: number;
  providerFailures: number;
  failureCategories: Record<string, number>;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  uncachedInputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  averageLatencyMs: number;
  last: QuestionMetric | null;
}

const MAX_METRICS = 200;
const metricEntries: QuestionMetric[] = [];

export function recordQuestionMetric(metric: QuestionMetric): void {
  metricEntries.push(metric);
  while (metricEntries.length > MAX_METRICS) metricEntries.shift();
  if (process.env.NODE_ENV !== "test") {
    console.info(
      "[question-understanding]",
      JSON.stringify({
        timestamp: metric.timestamp,
        model: metric.model,
        success: metric.success,
        fallback: metric.fallback,
        cached: metric.cached,
        reason: metric.reason,
        inputTokens: metric.inputTokens,
        outputTokens: metric.outputTokens,
        cachedInputTokens: metric.cachedInputTokens,
        uncachedInputTokens: metric.uncachedInputTokens,
        latencyMs: metric.latencyMs,
        estimatedCostUsd: Number(metric.estimatedCostUsd.toFixed(8)),
        peakPeriod: metric.peakPeriod,
        validationFailed: metric.validationFailed,
        providerFailed: metric.providerFailed,
        providerStatus: metric.providerStatus,
        failureCategory: metric.failureCategory,
        failureKind: metric.failureKind,
        finishReason: metric.finishReason ?? null,
        issues: metric.issues ?? [],
      }),
    );
  }
}

export function getQuestionUnderstandingMetrics(): QuestionMetricSummary {
  const totalLatency = metricEntries.reduce((sum, entry) => sum + entry.latencyMs, 0);
  return {
    requests: metricEntries.length,
    successes: metricEntries.filter((entry) => entry.success).length,
    fallbacks: metricEntries.filter((entry) => entry.fallback).length,
    cacheHits: metricEntries.filter((entry) => entry.cached).length,
    validationFailures: metricEntries.filter((entry) => entry.validationFailed).length,
    providerFailures: metricEntries.filter((entry) => entry.providerFailed).length,
    failureCategories: metricEntries.reduce<Record<string, number>>((counts, entry) => {
      if (entry.failureCategory) counts[entry.failureCategory] = (counts[entry.failureCategory] ?? 0) + 1;
      return counts;
    }, {}),
    inputTokens: metricEntries.reduce((sum, entry) => sum + entry.inputTokens, 0),
    outputTokens: metricEntries.reduce((sum, entry) => sum + entry.outputTokens, 0),
    cachedInputTokens: metricEntries.reduce((sum, entry) => sum + entry.cachedInputTokens, 0),
    uncachedInputTokens: metricEntries.reduce((sum, entry) => sum + entry.uncachedInputTokens, 0),
    totalTokens: metricEntries.reduce((sum, entry) => sum + entry.inputTokens + entry.outputTokens, 0),
    estimatedCostUsd: metricEntries.reduce((sum, entry) => sum + entry.estimatedCostUsd, 0),
    averageLatencyMs: metricEntries.length ? Math.round(totalLatency / metricEntries.length) : 0,
    last: metricEntries.length ? metricEntries[metricEntries.length - 1]! : null,
  };
}

export function resetQuestionUnderstandingMetrics(): void {
  metricEntries.length = 0;
}

interface CacheEntry {
  value: ParsedQuestionUnderstanding;
  createdAt: number;
  model: string;
}

const understandingCache = new Map<string, CacheEntry>();

export function resetQuestionUnderstandingCache(): void {
  understandingCache.clear();
}

export function questionUnderstandingCacheSize(): number {
  return understandingCache.size;
}

function hashKey(parts: unknown[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

export interface QuestionUnderstandingDependencies {
  config?: QuestionUnderstandingConfig;
  fetchImpl?: typeof fetch;
  now?: () => number;
  signal?: AbortSignal;
}

function resultFromValue(
  originalQuestion: string,
  value: ParsedQuestionUnderstanding,
  meta: QuestionUnderstanding["meta"],
  options: { cached?: boolean; reason?: string } = {},
): QuestionUnderstanding {
  return {
    source: "ai",
    originalQuestion,
    ...value,
    cached: Boolean(options.cached),
    fallback: false,
    reason: options.reason,
    meta,
  };
}

/**
 * Convert one user question into the minimal validated context with one lightweight DeepSeek
 * call. Returns the neutral fallback (never throws) when disabled, unavailable, timed out, or
 * invalid; production routes surface that explicitly as a retryable error.
 */
export async function normalizeQuestionWithDeepSeek(
  input: { question: string; originalQuestion?: string; conversationContext?: string },
  deps: QuestionUnderstandingDependencies = {},
): Promise<QuestionUnderstanding> {
  const config = deps.config ?? readQuestionUnderstandingConfig();
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const now = deps.now ?? Date.now;
  const question = input.question.trim();
  const originalQuestion = input.originalQuestion?.trim() || undefined;
  const conversationContext = input.conversationContext?.trim().slice(0, 3000) || undefined;

  const fallback = (
    reason: string,
    extra?: Partial<QuestionUnderstanding>,
    meta?: QuestionUnderstanding["meta"],
  ): QuestionUnderstanding => {
    const neutral = createNeutralQuestionUnderstanding(question, reason, extra?.issues);
    return { ...neutral, ...extra, meta: meta ?? neutral.meta };
  };

  const record = (extra: {
    reason?: string;
    success?: boolean;
    cached?: boolean;
    inputTokens?: number;
    outputTokens?: number;
    cachedInputTokens?: number;
    uncachedInputTokens?: number;
    latencyMs?: number;
    cost?: number;
    validationFailed?: boolean;
    providerFailed?: boolean;
    providerStatus?: number | null;
    failureCategory?: QuestionFailureCategory | null;
    finishReason?: string | null;
    issues?: string[];
    timestamp?: number;
  }) => {
    const timestamp = extra.timestamp ?? now();
    recordQuestionMetric({
      timestamp,
      model: config.model,
      success: Boolean(extra.success),
      fallback: !extra.success,
      cached: Boolean(extra.cached),
      reason: extra.reason,
      inputTokens: extra.inputTokens ?? 0,
      outputTokens: extra.outputTokens ?? 0,
      cachedInputTokens: extra.cachedInputTokens ?? 0,
      uncachedInputTokens: extra.uncachedInputTokens ?? 0,
      latencyMs: extra.latencyMs ?? 0,
      estimatedCostUsd: extra.cost ?? 0,
      peakPeriod: isDeepSeekPeakTime(timestamp),
      validationFailed: Boolean(extra.validationFailed),
      providerFailed: Boolean(extra.providerFailed),
      providerStatus: extra.providerStatus ?? null,
      failureCategory: extra.failureCategory ?? null,
      failureKind: questionFailureKind(extra.failureCategory ?? null),
      finishReason: extra.finishReason ?? null,
      issues: extra.issues,
    });
  };

  if (!question) {
    record({ reason: "empty-question" });
    return fallback("empty-question", undefined, {
      model: config.model,
      providerCalled: false,
      reason: "empty-question",
    });
  }
  if (config.killSwitch) {
    record({ reason: "kill-switch", failureCategory: "configuration" });
    return fallback("kill-switch", undefined, {
      model: config.model,
      providerCalled: false,
      reason: "kill-switch",
      failureCategory: "configuration",
    });
  }
  if (!config.enabled) {
    const reason = config.hasApiKey ? "disabled" : "missing-api-key";
    record({ reason, failureCategory: "configuration" });
    return fallback(reason, undefined, {
      model: config.model,
      providerCalled: false,
      reason,
      failureCategory: "configuration",
    });
  }

  const system = QUESTION_UNDERSTANDING_SYSTEM_PROMPT;
  const userLines = ["QUESTION:", question];
  if (originalQuestion && originalQuestion !== question) {
    userLines.push("", "ORIGINAL QUESTION (resolve references only):", originalQuestion);
  }
  if (conversationContext) {
    userLines.push("", "FOLLOW-UP CONTEXT (resolve references only):", conversationContext);
  }
  const user = userLines.join("\n");
  const estimatedInputTokens = estimateTokens(system) + estimateTokens(user);
  const cacheKey = hashKey([
    "question-understanding-v3",
    QUESTION_UNDERSTANDING_PROMPT_VERSION,
    config.model,
    config.baseUrl,
    question,
    originalQuestion ?? null,
    conversationContext ?? null,
  ]);
  const cached = understandingCache.get(cacheKey);
  if (cached && config.cacheTtlMs > 0 && cached.createdAt + config.cacheTtlMs >= now()) {
    record({ reason: "cache-hit", success: true, cached: true });
    return resultFromValue(
      question,
      cached.value,
      {
        model: cached.model,
        inputTokens: 0,
        outputTokens: 0,
        cachedInputTokens: 0,
        uncachedInputTokens: 0,
        latencyMs: 0,
        estimatedCostUsd: 0,
        cacheHit: true,
        providerCalled: false,
      },
      { cached: true, reason: "cache-hit" },
    );
  }
  if (cached) understandingCache.delete(cacheKey);

  if (!fetchImpl) {
    record({
      reason: "fetch-unavailable",
      providerFailed: true,
      failureCategory: "configuration",
      inputTokens: estimatedInputTokens,
      uncachedInputTokens: estimatedInputTokens,
    });
    return fallback("fetch-unavailable", undefined, {
      model: config.model,
      providerCalled: false,
      reason: "fetch-unavailable",
      failureCategory: "configuration",
    });
  }

  const maxOutputTokens = Math.min(config.maxOutputTokens, MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS);
  const providerResult = await callDeepSeekChat({
    config: {
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
      thinking: config.thinking,
    },
    systemPrompt: system,
    userPrompt: user,
    maxOutputTokens,
    timeoutMs: config.timeoutMs,
    temperature: 0,
    jsonObjectMode: true,
    fetchImpl,
    now,
    signal: deps.signal,
  });
  const metrics = providerResult.metrics;
  const providerStatus = metrics.providerStatus;
  const inputTokens = metrics.inputTokens;
  const outputTokens = metrics.outputTokens;
  const cachedInputTokens = metrics.cachedInputTokens ?? 0;
  const uncachedInputTokens = metrics.uncachedInputTokens ?? Math.max(0, inputTokens - cachedInputTokens);
  const latencyMs = metrics.latencyMs;
  const finishReason = metrics.finishReason;
  const timestamp = now();
  const failedCallCost = metrics.providerCalled
    ? estimateCostUsd(
        { inputTokens, cachedInputTokens, uncachedInputTokens, outputTokens },
        config.pricing,
        timestamp,
      )
    : 0;
  if (!providerResult.ok) {
    const reason = providerResult.reason;
    const failureCategory = providerResult.failureCategory;
    record({
      reason,
      providerFailed: true,
      inputTokens,
      outputTokens,
      cachedInputTokens,
      uncachedInputTokens,
      latencyMs,
      cost: failedCallCost,
      providerStatus,
      failureCategory,
      timestamp,
    });
    return fallback(reason, undefined, {
      model: config.model,
      inputTokens,
      outputTokens,
      cachedInputTokens,
      uncachedInputTokens,
      latencyMs,
      estimatedCostUsd: failedCallCost,
      reason,
      providerCalled: metrics.providerCalled,
      providerStatus,
      failureCategory,
      finishReason,
    });
  }
  const content = providerResult.content;
  if (finishReason === "length" || finishReason === "max_tokens") {
    const issues = ["provider-truncated-response", "finish-reason-length"];
    record({
      reason: "provider-truncated-response",
      providerFailed: true,
      validationFailed: true,
      inputTokens,
      outputTokens,
      cachedInputTokens,
      uncachedInputTokens,
      latencyMs,
      cost: failedCallCost,
      providerStatus,
      failureCategory: "output-truncated",
      finishReason,
      issues,
      timestamp,
    });
    return fallback(
      "provider-truncated-response",
      { issues },
      {
        model: config.model,
        inputTokens,
        outputTokens,
        cachedInputTokens,
        uncachedInputTokens,
        latencyMs,
        estimatedCostUsd: failedCallCost,
        reason: "provider-truncated-response",
        issues,
        providerCalled: true,
        providerStatus,
        failureCategory: "output-truncated",
        finishReason,
      },
    );
  }

  const parsed =
    typeof content === "string"
      ? parseQuestionUnderstandingContent(content)
      : { ok: false as const, issues: ["empty-response"] };
  if (!parsed.ok) {
    const failureCategory: QuestionFailureCategory =
      parsed.issues.includes("empty-response") ? "empty-response" : "schema-validation";
    record({
      reason: "validation-failed",
      validationFailed: true,
      inputTokens,
      outputTokens,
      cachedInputTokens,
      uncachedInputTokens,
      latencyMs,
      cost: failedCallCost,
      providerStatus,
      failureCategory,
      finishReason,
      issues: parsed.issues,
      timestamp,
    });
    return fallback(
      "validation-failed",
      { issues: parsed.issues },
      {
        model: config.model,
        inputTokens,
        outputTokens,
        cachedInputTokens,
        uncachedInputTokens,
        latencyMs,
        estimatedCostUsd: failedCallCost,
        reason: "validation-failed",
        issues: parsed.issues,
        providerCalled: true,
        providerStatus,
        failureCategory,
        finishReason,
      },
    );
  }

  if (config.cacheMaxEntries > 0) {
    understandingCache.set(cacheKey, {
      value: parsed.value,
      createdAt: now(),
      model: config.model,
    });
    while (understandingCache.size > config.cacheMaxEntries) {
      const oldest = understandingCache.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      understandingCache.delete(oldest);
    }
  }
  record({
    reason: "normalized",
    success: true,
    inputTokens,
    outputTokens,
    cachedInputTokens,
    uncachedInputTokens,
    latencyMs,
    cost: failedCallCost,
    providerStatus,
    failureCategory: null,
    finishReason,
    timestamp,
  });
  return resultFromValue(question, parsed.value, {
    model: config.model,
    inputTokens,
    outputTokens,
    cachedInputTokens,
    uncachedInputTokens,
    latencyMs,
    estimatedCostUsd: failedCallCost,
    providerCalled: true,
    providerStatus,
    failureCategory: null,
    finishReason,
  });
}
