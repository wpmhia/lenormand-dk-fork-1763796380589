/**
 * The single DeepSeek question-understanding service.
 *
 * DeepSeek only converts a user question into the shared structured English context. It never
 * receives cards or a reading and never writes interpretation prose. A cache, metrics and a
 * provider timeout are the only supporting infrastructure.
 */
import { createHash } from "node:crypto";
import {
  MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS,
  QUESTION_UNDERSTANDING_PROMPT_VERSION,
  QUESTION_UNDERSTANDING_REPAIR_PROMPT,
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  createNeutralQuestionUnderstanding,
  parseQuestionUnderstandingContent,
  type ParsedQuestionUnderstanding,
  type QuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";

export { QUESTION_UNDERSTANDING_PROMPT_VERSION, QUESTION_UNDERSTANDING_REPAIR_PROMPT, QUESTION_UNDERSTANDING_SYSTEM_PROMPT };
export const parseQuestionNormalization = parseQuestionUnderstandingContent;

export const QUESTION_MODEL_DEFAULT = "deepseek-flash";
export const QUESTION_BASE_URL_DEFAULT = "https://api.deepseek.com";
// Measured provider completions (production prompt/model, temperature 0):
// simple questions 203-204 tokens; complex 29-field questions 384-417 tokens before the
// compact-JSON prompt discipline and 300-321 tokens after it. The old 300 budget truncated
// complex responses with finish_reason "length". 700 leaves more than 2x headroom over the
// worst measured response without allowing runaway output.
export const DEFAULT_QUESTION_MAX_OUTPUT_TOKENS = 700;
export const MIN_QUESTION_OUTPUT_TOKENS = 200;
export const MAX_QUESTION_OUTPUT_TOKENS = 1000;
export const DEFAULT_QUESTION_TIMEOUT_MS = 12_000;
export const MAX_QUESTION_TIMEOUT_MS = 18_000;

export type QuestionFailureCategory =
  | "configuration"
  | "provider-auth"
  | "provider-rate-limit"
  | "provider-unavailable"
  | "provider-request"
  | "provider-http-error"
  | "network-error"
  | "timeout"
  | "provider-invalid-json"
  | "output-truncated"
  | "empty-response"
  | "schema-validation";

export type QuestionFailureKind = "configuration" | "provider" | "transport" | "contract";

export function questionFailureKind(
  category: string | null | undefined,
): QuestionFailureKind | null {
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

export interface QuestionPricing {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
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

/**
 * Question understanding is enabled whenever a server-side key exists and the kill switch is
 * off. The only paid operation is one question-understanding call; no rewriting layer exists.
 */
export function readQuestionUnderstandingConfig(
  env: Record<string, string | undefined> = process.env,
): QuestionUnderstandingConfig {
  const killSwitch =
    parseBool(env.QUESTION_UNDERSTANDING_KILL_SWITCH) ||
    parseBool(env.DEEPSEEK_QUESTION_KILL_SWITCH);
  const primaryApiKey =
    typeof env.DEEPSEEK_API_KEY === "string" ? env.DEEPSEEK_API_KEY.trim() : "";
  const legacyApiKey =
    typeof env.DEEPSEEK_API === "string" ? env.DEEPSEEK_API.trim() : "";
  const apiKey = primaryApiKey || legacyApiKey;
  const enabled = !killSwitch && apiKey.length > 0;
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
      inputPerMillionUsd: boundedNumber(env.DEEPSEEK_INPUT_USD_PER_MILLION, 0.05, 0, 1000),
      outputPerMillionUsd: boundedNumber(env.DEEPSEEK_OUTPUT_USD_PER_MILLION, 0.2, 0, 1000),
    },
  };
}

export function estimateCostUsd(
  inputTokens: number,
  outputTokens: number,
  pricing: QuestionPricing,
): number {
  return (
    (Math.max(0, inputTokens) * pricing.inputPerMillionUsd) / 1_000_000 +
    (Math.max(0, outputTokens) * pricing.outputPerMillionUsd) / 1_000_000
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
  latencyMs: number;
  estimatedCostUsd: number;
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
        latencyMs: metric.latencyMs,
        estimatedCostUsd: Number(metric.estimatedCostUsd.toFixed(8)),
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
      if (entry.failureCategory) {
        counts[entry.failureCategory] = (counts[entry.failureCategory] ?? 0) + 1;
      }
      return counts;
    }, {}),
    inputTokens: metricEntries.reduce((sum, entry) => sum + entry.inputTokens, 0),
    outputTokens: metricEntries.reduce((sum, entry) => sum + entry.outputTokens, 0),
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
  inputTokens: number;
  outputTokens: number;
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

interface ProviderPayload {
  choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

export interface QuestionUnderstandingDependencies {
  config?: QuestionUnderstandingConfig;
  fetchImpl?: typeof fetch;
  now?: () => number;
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
    normalizedQuestion: value.normalizedQuestion,
    semanticTarget: value.semanticTarget ?? null,
    propositionText: value.propositionText ?? null,
    propositionKind: value.propositionKind ?? null,
    language: value.language,
    isEnglish: value.isEnglish,
    subject: value.subject,
    subjects: value.subjects,
    intent: value.intent,
    intents: value.intents,
    temporalContext: value.temporalContext ?? null,
    timeframe: value.timeframe ?? null,
    requestedAnswerType: value.requestedAnswerType ?? null,
    temporalOrientation: value.temporalOrientation ?? null,
    temporalAspect: value.temporalAspect ?? null,
    referencedEvents: value.referencedEvents ?? [],
    reportedFacts: value.reportedFacts ?? [],
    embeddedAssumptions: value.embeddedAssumptions ?? [],
    unresolvedAmbiguities: value.unresolvedAmbiguities ?? [],
    missingInformation: value.missingInformation ?? [],
    implicitSubjects: value.implicitSubjects ?? [],
    semanticConfidence: value.semanticConfidence ?? 0,
    uncertain: Boolean(value.uncertain),
    negation: Boolean(value.negation),
    negationScope: value.negationScope ?? null,
    conditional: Boolean(value.conditional),
    modality: value.modality ?? null,
    stakes: value.stakes ?? null,
    alternatives: value.alternatives ?? [],
    entities: value.entities ?? [],
    geographicConstraints: value.geographicConstraints ?? [],
    assumption: value.assumption ?? null,
    isProposition: value.isProposition ?? false,
    propositionDesirability: value.propositionDesirability ?? "neutral",
    propositionConcepts: value.propositionConcepts ?? [],
    actionPhrase: value.actionPhrase ?? null,
    actionStance: value.actionStance ?? null,
    semanticRoles: value.semanticRoles ?? null,
    cached: Boolean(options.cached),
    fallback: false,
    reason: options.reason,
    meta,
  };
}

function needsPropositionContractRepair(value: ParsedQuestionUnderstanding): boolean {
  return (
    value.isProposition === true &&
    ((value.propositionConcepts ?? []).length === 0 || value.propositionDesirability === "neutral")
  );
}

async function repairPropositionContract(
  question: string,
  value: ParsedQuestionUnderstanding,
  config: QuestionUnderstandingConfig,
  fetchImpl: typeof fetch,
  now: () => number,
): Promise<{ value: ParsedQuestionUnderstanding; inputTokens: number; outputTokens: number; latencyMs: number } | null> {
  const started = now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.min(config.timeoutMs, 7000));
  try {
    const user = [
      "ORIGINAL QUESTION:",
      question,
      "CURRENT VALIDATED FIELDS:",
      JSON.stringify({
        normalizedQuestion: value.normalizedQuestion,
        propositionText: value.propositionText,
        propositionKind: value.propositionKind,
        semanticTarget: value.semanticTarget,
        subject: value.subject,
        intent: value.intent,
        temporalOrientation: value.temporalOrientation,
        semanticRoles: value.semanticRoles ?? null,
        propositionConcepts: value.propositionConcepts ?? [],
        propositionDesirability: value.propositionDesirability,
      }),
      "",
      'Return only the repair JSON {"propositionConcepts":[...],"propositionDesirability":"desirable|undesirable|neutral"}.',
    ].join("\n");
    const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: QUESTION_UNDERSTANDING_REPAIR_PROMPT },
          { role: "user", content: user },
        ],
        temperature: 0,
        max_tokens: Math.min(420, config.maxOutputTokens),
        thinking: { type: config.thinking },
        response_format: { type: "json_object" },
        stream: false,
      }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload = await response.json() as ProviderPayload;
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) return null;
    const latencyMs = Math.max(0, now() - started);
    const inputTokens =
      typeof payload.usage?.prompt_tokens === "number" ? payload.usage.prompt_tokens : 0;
    const outputTokens =
      typeof payload.usage?.completion_tokens === "number" ? payload.usage.completion_tokens : 0;

    const full = parseQuestionUnderstandingContent(content);
    if (
      full.ok &&
      full.value.isProposition === true &&
      (full.value.propositionConcepts ?? []).length > 0
    ) {
      return { value: full.value, inputTokens, outputTokens, latencyMs };
    }

    let delta: unknown;
    try {
      delta = JSON.parse(content);
    } catch {
      return null;
    }
    if (!delta || typeof delta !== "object" || Array.isArray(delta)) return null;
    const record = delta as Record<string, unknown>;
    const concepts = Array.isArray(record.propositionConcepts)
      ? record.propositionConcepts
          .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
          .map((item) => item.trim().toLowerCase())
          .slice(0, 6)
      : null;
    const desirability =
      record.propositionDesirability === "desirable" ||
      record.propositionDesirability === "undesirable" ||
      record.propositionDesirability === "neutral"
        ? record.propositionDesirability
        : null;
    if (!concepts || concepts.length === 0 || !desirability) return null;
    return {
      value: {
        ...value,
        propositionConcepts: concepts,
        propositionDesirability: desirability,
      },
      inputTokens,
      outputTokens,
      latencyMs,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Convert one user question into validated structured English context with one lightweight
 * DeepSeek call. Returns the neutral fallback (never throws) when disabled, unavailable,
 * timed out, or invalid.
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
    latencyMs?: number;
    cost?: number;
    validationFailed?: boolean;
    providerFailed?: boolean;
    providerStatus?: number | null;
    failureCategory?: QuestionFailureCategory | null;
    finishReason?: string | null;
    issues?: string[];
  }) => {
    recordQuestionMetric({
      timestamp: now(),
      model: config.model,
      success: Boolean(extra.success),
      fallback: !extra.success,
      cached: Boolean(extra.cached),
      reason: extra.reason,
      inputTokens: extra.inputTokens ?? 0,
      outputTokens: extra.outputTokens ?? 0,
      latencyMs: extra.latencyMs ?? 0,
      estimatedCostUsd: extra.cost ?? 0,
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
    return fallback("empty-question", undefined, { model: config.model, providerCalled: false, reason: "empty-question" });
  }
  if (config.killSwitch) {
    record({ reason: "kill-switch", failureCategory: "configuration" });
    return fallback("kill-switch", undefined, { model: config.model, providerCalled: false, reason: "kill-switch", failureCategory: "configuration" });
  }
  if (!config.enabled) {
    const reason = config.hasApiKey ? "disabled" : "missing-api-key";
    record({ reason, failureCategory: "configuration" });
    return fallback(reason, undefined, { model: config.model, providerCalled: false, reason, failureCategory: "configuration" });
  }

  const system = QUESTION_UNDERSTANDING_SYSTEM_PROMPT;
  const userLines = [
    "ORIGINAL QUESTION (verbatim; may be any language):",
    question,
  ];
  if (originalQuestion && originalQuestion !== question) {
    userLines.push(
      "",
      "ORIGINAL QUESTION CONTEXT (for resolving follow-up references only; do not answer it):",
      originalQuestion,
    );
  }
  if (conversationContext) {
    userLines.push(
      "",
      "FOLLOW-UP CONVERSATION CONTEXT (resolve pronouns and temporal references against this history; do not answer it):",
      conversationContext,
    );
  }
  const user = userLines.join("\n");
  const estimatedInputTokens = estimateTokens(system) + estimateTokens(user);
  const cacheKey = hashKey([
    "question-understanding-v2",
    QUESTION_UNDERSTANDING_PROMPT_VERSION,
    config.model,
    config.baseUrl,
    question,
    originalQuestion ?? null,
    conversationContext ?? null,
  ]);
  const cached = understandingCache.get(cacheKey);
  if (cached && config.cacheTtlMs > 0 && cached.createdAt + config.cacheTtlMs >= now()) {
    record({
      reason: "cache-hit",
      success: true,
      cached: true,
      inputTokens: cached.inputTokens,
      outputTokens: cached.outputTokens,
      cost: 0,
    });
    return resultFromValue(question, cached.value, {
      model: cached.model,
      inputTokens: cached.inputTokens,
      outputTokens: cached.outputTokens,
      latencyMs: 0,
      estimatedCostUsd: 0,
      cacheHit: true,
      providerCalled: false,
    }, { cached: true, reason: "cache-hit" });
  }
  if (cached) understandingCache.delete(cacheKey);

  if (!fetchImpl) {
    record({ reason: "fetch-unavailable", providerFailed: true, failureCategory: "configuration", inputTokens: estimatedInputTokens });
    return fallback("fetch-unavailable", undefined, {
      model: config.model,
      providerCalled: false,
      reason: "fetch-unavailable",
      failureCategory: "configuration",
    });
  }

  const started = now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
  const maxOutputTokens = Math.min(config.maxOutputTokens, MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS);
  let providerStatus: number | null = null;
  let rawBody = "";
  try {
    const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0,
        max_tokens: maxOutputTokens,
        thinking: { type: config.thinking },
        response_format: { type: "json_object" },
        stream: false,
      }),
      signal: controller.signal,
    });
    providerStatus = response.status;
    if (!response.ok) {
      const latencyMs = now() - started;
      const failureCategory: QuestionFailureCategory =
        response.status === 429
          ? "provider-rate-limit"
          : response.status === 401 || response.status === 403
            ? "provider-auth"
            : response.status >= 500
              ? "provider-unavailable"
              : response.status >= 400 && response.status < 500
                ? "provider-request"
                : "provider-http-error";
      const reason =
        response.status === 429
          ? "provider-rate-limit"
          : response.status === 401 || response.status === 403
            ? "provider-auth"
            : "provider-failure";
      record({
        reason,
        providerFailed: true,
        inputTokens: estimatedInputTokens,
        latencyMs,
        providerStatus,
        failureCategory,
      });
      return fallback(reason, undefined, {
        model: config.model,
        inputTokens: estimatedInputTokens,
        latencyMs,
        reason,
        providerCalled: true,
        providerStatus,
        failureCategory,
      });
    }
    // Read the body while the timeout is still active: a provider that sends headers but
    // stalls mid-body must time out instead of hanging the route indefinitely.
    rawBody = await response.text();
  } catch (error) {
    const latencyMs = now() - started;
    const timedOut =
      controller.signal.aborted ||
      (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError"));
    const reason = timedOut ? "timeout" : "provider-failure";
    const failureCategory: QuestionFailureCategory = timedOut ? "timeout" : "network-error";
    record({
      reason,
      providerFailed: true,
      inputTokens: estimatedInputTokens,
      latencyMs,
      providerStatus,
      failureCategory,
    });
    return fallback(reason, undefined, {
      model: config.model,
      inputTokens: estimatedInputTokens,
      latencyMs,
      reason,
      providerCalled: true,
      providerStatus,
      failureCategory,
    });
  } finally {
    clearTimeout(timeout);
  }

  let payload: ProviderPayload;
  try {
    payload = JSON.parse(rawBody) as ProviderPayload;
  } catch {
    const latencyMs = now() - started;
    record({
      reason: "provider-invalid-json",
      providerFailed: true,
      inputTokens: estimatedInputTokens,
      latencyMs,
      providerStatus,
      failureCategory: "provider-invalid-json",
    });
    return fallback("provider-invalid-json", undefined, {
      model: config.model,
      inputTokens: estimatedInputTokens,
      latencyMs,
      reason: "provider-invalid-json",
      providerCalled: true,
      providerStatus,
      failureCategory: "provider-invalid-json",
    });
  }

  const choice = payload.choices?.[0];
  const content = choice?.message?.content;
  const finishReason = typeof choice?.finish_reason === "string" ? choice.finish_reason : null;
  const inputTokens =
    typeof payload.usage?.prompt_tokens === "number" && payload.usage.prompt_tokens > 0
      ? payload.usage.prompt_tokens
      : estimatedInputTokens;
  const outputTokens =
    typeof payload.usage?.completion_tokens === "number" && payload.usage.completion_tokens > 0
      ? payload.usage.completion_tokens
      : estimateTokens(typeof content === "string" ? content : "");
  const latencyMs = now() - started;
  const cost = estimateCostUsd(inputTokens, outputTokens, config.pricing);

  if (finishReason === "length" || finishReason === "max_tokens") {
    const issues = ["provider-truncated-response", "finish-reason-length"];
    record({
      reason: "provider-truncated-response",
      providerFailed: true,
      validationFailed: true,
      inputTokens,
      outputTokens,
      latencyMs,
      cost,
      providerStatus,
      failureCategory: "output-truncated",
      finishReason,
      issues,
    });
    return fallback(
      "provider-truncated-response",
      { issues },
      {
        model: config.model,
        inputTokens,
        outputTokens,
        latencyMs,
        estimatedCostUsd: cost,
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
      latencyMs,
      cost,
      providerStatus,
      failureCategory,
      finishReason,
      issues: parsed.issues,
    });
    return fallback(
      "validation-failed",
      { issues: parsed.issues },
      {
        model: config.model,
        inputTokens,
        outputTokens,
        latencyMs,
        estimatedCostUsd: cost,
        reason: "validation-failed",
        issues: parsed.issues,
        providerCalled: true,
        providerStatus,
        failureCategory,
        finishReason,
      },
    );
  }

  let resolvedValue = parsed.value;
  let totalLatencyMs = latencyMs;
  let totalInputTokens = inputTokens;
  let totalOutputTokens = outputTokens;
  if (needsPropositionContractRepair(resolvedValue) && typeof fetchImpl === "function") {
    const repaired = await repairPropositionContract(question, resolvedValue, config, fetchImpl, now);
    if (repaired) {
      resolvedValue = repaired.value;
      totalLatencyMs += repaired.latencyMs;
      totalInputTokens += repaired.inputTokens;
      totalOutputTokens += repaired.outputTokens;
    }
  }

  if (config.cacheMaxEntries > 0) {
    understandingCache.set(cacheKey, {
      value: resolvedValue,
      createdAt: now(),
      model: config.model,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
    });
    while (understandingCache.size > config.cacheMaxEntries) {
      const oldest = understandingCache.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      understandingCache.delete(oldest);
    }
  }
  const totalCost = estimateCostUsd(totalInputTokens, totalOutputTokens, config.pricing);
  record({
    reason: "normalized",
    success: true,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    latencyMs: totalLatencyMs,
    cost: totalCost,
    providerStatus,
    failureCategory: null,
    finishReason,
  });
  return resultFromValue(question, resolvedValue, {
    model: config.model,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    latencyMs: totalLatencyMs,
    estimatedCostUsd: totalCost,
    providerCalled: true,
    providerStatus,
    failureCategory: null,
    finishReason,
  });
}
