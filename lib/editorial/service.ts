import { readEditorialConfig, estimateCostUsd, type EditorialConfig } from "./config";
import { buildEditorialBrief } from "./brief";
import { parseEditorialResponse, validateEditorialResponse } from "./validation";
import { getCachedEditorial, hashEditorialKey, setCachedEditorial } from "./cache";
import { recordEditorialMetric } from "./metrics";
import type { EditorialInput, EditorialMeta, EditorialReading, EditorialResult } from "./types";
import { estimateTokens } from "./tokens";

export interface EditorialDependencies {
  config?: EditorialConfig;
  fetchImpl?: typeof fetch;
  now?: () => number;
  cache?: {
    get: typeof getCachedEditorial;
    set: typeof setCachedEditorial;
  };
}

interface ProviderPayload {
  choices?: { message?: { content?: string | null } }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

function fallbackResult(
  input: EditorialInput,
  reason: string,
  meta: EditorialMeta,
  issues?: string[],
): EditorialResult {
  return {
    enhanced: false,
    source: "native",
    reading: { answer: input.native.answer, reading: input.native.reading },
    fallback: true,
    cached: false,
    reason,
    issues,
    meta,
  };
}

export async function enhanceReadingWithEditorial(
  input: EditorialInput,
  deps: EditorialDependencies = {},
): Promise<EditorialResult> {
  const config = deps.config ?? readEditorialConfig();
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const now = deps.now ?? Date.now;

  if (config.killSwitch) {
    recordEditorialMetric({
      timestamp: now(),
      model: config.model,
      enhanced: false,
      fallback: true,
      cached: false,
      reason: "kill-switch",
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 0,
      estimatedCostUsd: 0,
      validationFailed: false,
      providerFailed: false,
    });
    return fallbackResult(input, "kill-switch", { model: config.model, reason: "kill-switch", providerCalled: false });
  }
  if (!config.enabled) {
    const reason = config.hasApiKey ? "flag-disabled" : "missing-api-key";
    recordEditorialMetric({
      timestamp: now(),
      model: config.model,
      enhanced: false,
      fallback: true,
      cached: false,
      reason,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 0,
      estimatedCostUsd: 0,
      validationFailed: false,
      providerFailed: false,
    });
    return fallbackResult(input, reason, { model: config.model, reason, providerCalled: false });
  }

  const started = now();
  let brief;
  try {
    brief = buildEditorialBrief(input, config.maxInputTokens);
  } catch {
    recordEditorialMetric({
      timestamp: now(),
      model: config.model,
      enhanced: false,
      fallback: true,
      cached: false,
      reason: "invalid-input",
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 0,
      estimatedCostUsd: 0,
      validationFailed: false,
      providerFailed: false,
    });
    return fallbackResult(input, "invalid-input", { model: config.model, reason: "invalid-input", providerCalled: false });
  }

  if (!brief.withinBudget) {
    recordEditorialMetric({
      timestamp: now(),
      model: config.model,
      enhanced: false,
      fallback: true,
      cached: false,
      reason: "input-budget-exceeded",
      inputTokens: brief.inputTokens,
      outputTokens: 0,
      latencyMs: 0,
      estimatedCostUsd: 0,
      validationFailed: false,
      providerFailed: false,
    });
    return fallbackResult(
      input,
      "input-budget-exceeded",
      { model: config.model, inputTokens: brief.inputTokens, reason: "input-budget-exceeded", providerCalled: false },
    );
  }

  const cacheKey = hashEditorialKey([
    "editorial-v1",
    brief.version,
    config.model,
    config.baseUrl,
    input.spreadId,
    input.question.trim(),
    input.cardIds,
    input.significatorPreference ?? "both",
    input.focus ?? null,
    input.understanding?.normalizedQuestion ?? null,
    input.understanding?.subject ?? null,
    input.understanding?.subjects ?? null,
    input.understanding?.intent ?? null,
    input.understanding?.intents ?? null,
    input.understanding?.temporalContext ?? null,
    input.understanding?.timeframe ?? null,
    input.understanding?.requestedAnswerType ?? null,
    input.understanding?.temporalOrientation ?? null,
    input.understanding?.referencedEvents ?? null,
    input.understanding?.implicitSubjects ?? null,
    input.understanding?.embeddedAssumptions ?? null,
    input.understanding?.unresolvedAmbiguities ?? null,
    input.understanding?.missingInformation ?? null,
    input.understanding?.semanticConfidence ?? null,
    input.understanding?.uncertain ?? null,
    input.native.answer,
    input.native.reading,
  ]);
  const cacheGet = deps.cache?.get ?? getCachedEditorial;
  const cacheSet = deps.cache?.set ?? setCachedEditorial;
  const cached = cacheGet(cacheKey, config.cacheTtlMs, now());
  if (cached) {
    recordEditorialMetric({
      timestamp: now(),
      model: cached.model,
      enhanced: true,
      fallback: false,
      cached: true,
      reason: "cache-hit",
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 0,
      estimatedCostUsd: 0,
      validationFailed: false,
      providerFailed: false,
    });
    return {
      enhanced: true,
      source: "deepseek",
      reading: cached.reading,
      fallback: false,
      cached: true,
      reason: "cache-hit",
      meta: {
        model: cached.model,
        inputTokens: cached.inputTokens,
        outputTokens: cached.outputTokens,
        latencyMs: 0,
        estimatedCostUsd: 0,
        cacheHit: true,
        providerCalled: false,
      },
    };
  }

  if (!fetchImpl) {
    recordEditorialMetric({
      timestamp: now(),
      model: config.model,
      enhanced: false,
      fallback: true,
      cached: false,
      reason: "fetch-unavailable",
      inputTokens: brief.inputTokens,
      outputTokens: 0,
      latencyMs: now() - started,
      estimatedCostUsd: 0,
      validationFailed: false,
      providerFailed: true,
    });
    return fallbackResult(input, "fetch-unavailable", { model: config.model, reason: "fetch-unavailable", providerCalled: false });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
  let response: Response;
  try {
    response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: brief.system },
          { role: "user", content: brief.user },
        ],
        temperature: config.temperature,
        max_tokens: config.maxOutputTokens,
        thinking: { type: config.thinking },
        stream: false,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timeout);
    const reason = error instanceof Error && error.name === "AbortError" ? "timeout" : "provider-failure";
    const latencyMs = now() - started;
    recordEditorialMetric({
      timestamp: now(),
      model: config.model,
      enhanced: false,
      fallback: true,
      cached: false,
      reason,
      inputTokens: brief.inputTokens,
      outputTokens: 0,
      latencyMs,
      estimatedCostUsd: 0,
      validationFailed: false,
      providerFailed: true,
    });
    return fallbackResult(input, reason, { model: config.model, inputTokens: brief.inputTokens, latencyMs, reason, providerCalled: true });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const latencyMs = now() - started;
    const reason = response.status === 429 ? "provider-rate-limit" : response.status === 401 || response.status === 403 ? "provider-auth" : "provider-failure";
    recordEditorialMetric({
      timestamp: now(),
      model: config.model,
      enhanced: false,
      fallback: true,
      cached: false,
      reason,
      inputTokens: brief.inputTokens,
      outputTokens: 0,
      latencyMs,
      estimatedCostUsd: 0,
      validationFailed: false,
      providerFailed: true,
    });
    return fallbackResult(input, reason, { model: config.model, inputTokens: brief.inputTokens, latencyMs, reason, providerCalled: true });
  }

  let payload: ProviderPayload;
  try {
    payload = (await response.json()) as ProviderPayload;
  } catch {
    const latencyMs = now() - started;
    recordEditorialMetric({
      timestamp: now(),
      model: config.model,
      enhanced: false,
      fallback: true,
      cached: false,
      reason: "provider-invalid-json",
      inputTokens: brief.inputTokens,
      outputTokens: 0,
      latencyMs,
      estimatedCostUsd: 0,
      validationFailed: false,
      providerFailed: true,
    });
    return fallbackResult(input, "provider-invalid-json", { model: config.model, inputTokens: brief.inputTokens, latencyMs, providerCalled: true });
  }

  const content = payload.choices?.[0]?.message?.content;
  const inputTokens = typeof payload.usage?.prompt_tokens === "number" && payload.usage.prompt_tokens > 0
    ? payload.usage.prompt_tokens
    : brief.inputTokens;
  const outputTokens = typeof payload.usage?.completion_tokens === "number" && payload.usage.completion_tokens > 0
    ? payload.usage.completion_tokens
    : estimateTokens(typeof content === "string" ? content : "");
  const latencyMs = now() - started;
  const estimatedCostUsd = estimateCostUsd(inputTokens, outputTokens, config.pricing);

  const parsed = typeof content === "string" ? parseEditorialResponse(content) : { ok: false as const, issues: ["empty-response"] };
  if (!parsed.ok) {
    recordEditorialMetric({
      timestamp: now(),
      model: config.model,
      enhanced: false,
      fallback: true,
      cached: false,
      reason: "validation-failed",
      inputTokens,
      outputTokens,
      latencyMs,
      estimatedCostUsd,
      validationFailed: true,
      providerFailed: false,
    });
    return fallbackResult(
      input,
      "validation-failed",
      { model: config.model, inputTokens, outputTokens, latencyMs, estimatedCostUsd, reason: "validation-failed", issues: parsed.issues, providerCalled: true },
      parsed.issues,
    );
  }

  const validation = validateEditorialResponse(parsed.value, brief);
  if (!validation.ok) {
    recordEditorialMetric({
      timestamp: now(),
      model: config.model,
      enhanced: false,
      fallback: true,
      cached: false,
      reason: "validation-failed",
      inputTokens,
      outputTokens,
      latencyMs,
      estimatedCostUsd,
      validationFailed: true,
      providerFailed: false,
    });
    return fallbackResult(
      input,
      "validation-failed",
      { model: config.model, inputTokens, outputTokens, latencyMs, estimatedCostUsd, reason: "validation-failed", issues: validation.issues, providerCalled: true },
      validation.issues,
    );
  }

  const reading: EditorialReading = { answer: parsed.value.answer, reading: parsed.value.reading };
  cacheSet(
    cacheKey,
    {
      reading,
      createdAt: now(),
      inputTokens,
      outputTokens,
      model: config.model,
    },
    config.cacheMaxEntries,
  );
  recordEditorialMetric({
    timestamp: now(),
    model: config.model,
    enhanced: true,
    fallback: false,
    cached: false,
    inputTokens,
    outputTokens,
    latencyMs,
    estimatedCostUsd,
    validationFailed: false,
    providerFailed: false,
  });

  return {
    enhanced: true,
    source: "deepseek",
    reading,
    fallback: false,
    cached: false,
    meta: {
      model: config.model,
      inputTokens,
      outputTokens,
      latencyMs,
      estimatedCostUsd,
      providerCalled: true,
    },
  };
}
