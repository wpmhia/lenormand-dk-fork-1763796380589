/**
 * Shared server-side DeepSeek transport. Credentials are supplied by the caller's validated
 * configuration; this module never reads environment variables or logs prompts/credentials.
 * Each caller keeps its own prompt, JSON contract and validation.
 */
export type ProviderFailureCategory =
  | "configuration"
  | "provider-auth"
  | "provider-rate-limit"
  | "provider-balance"
  | "provider-unavailable"
  | "provider-request"
  | "provider-http-error"
  | "network-error"
  | "timeout"
  | "provider-invalid-json"
  | "output-truncated"
  | "empty-response"
  | "schema-validation";

export interface DeepSeekTransportConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  thinking: "disabled" | "enabled";
}

export interface DeepSeekChatRequest {
  config: DeepSeekTransportConfig;
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens: number;
  timeoutMs: number;
  temperature: number;
  /** Optional provider JSON-object mode for structured callers. */
  jsonObjectMode?: boolean;
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** Aborts the provider call when the client disconnects or a newer run supersedes it. */
  signal?: AbortSignal;
}

export interface DeepSeekUsageMetrics {
  providerCalled: boolean;
  providerStatus: number | null;
  inputTokens: number;
  outputTokens: number;
  /** Prompt tokens billed at the provider's cache-hit input rate. */
  cachedInputTokens: number;
  /** Prompt tokens billed at the provider's cache-miss input rate. */
  uncachedInputTokens: number;
  latencyMs: number;
  finishReason: string | null;
}

export type DeepSeekChatResult =
  | {
      ok: true;
      content: string | null;
      metrics: DeepSeekUsageMetrics;
    }
  | {
      ok: false;
      reason: string;
      failureCategory: ProviderFailureCategory;
      issues?: string[];
      metrics: DeepSeekUsageMetrics;
    };

export function classifyProviderHttpStatus(status: number): {
  failureCategory: ProviderFailureCategory;
  reason: string;
} {
  if (status === 429) {
    return { failureCategory: "provider-rate-limit", reason: "provider-rate-limit" };
  }
  if (status === 401 || status === 403) {
    return { failureCategory: "provider-auth", reason: "provider-auth" };
  }
  if (status === 402) {
    return { failureCategory: "provider-balance", reason: "provider-balance" };
  }
  if (status >= 500) {
    return { failureCategory: "provider-unavailable", reason: "provider-failure" };
  }
  if (status >= 400) {
    return { failureCategory: "provider-request", reason: "provider-failure" };
  }
  return { failureCategory: "provider-http-error", reason: "provider-failure" };
}

export function providerTransportFailure(
  error: unknown,
  timedOut: boolean,
): { failureCategory: ProviderFailureCategory; reason: string } {
  const aborted = error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
  if (timedOut || aborted) {
    return { failureCategory: "timeout", reason: "timeout" };
  }
  return { failureCategory: "network-error", reason: "provider-failure" };
}

export function estimateProviderTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

interface DeepSeekPayload {
  choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    prompt_cache_hit_tokens?: number;
    prompt_cache_miss_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
  };
}

/**
 * Perform one chat-completions request with shared timeout, abort, transport and JSON-response
 * handling. Callers apply their own truncation check, schema validation and metric recording.
 */
export async function callDeepSeekChat(request: DeepSeekChatRequest): Promise<DeepSeekChatResult> {
  const fetchImpl = request.fetchImpl ?? globalThis.fetch;
  const now = request.now ?? Date.now;
  const estimatedInputTokens =
    estimateProviderTokens(request.systemPrompt) + estimateProviderTokens(request.userPrompt);

  if (!fetchImpl) {
    return {
      ok: false,
      reason: "fetch-unavailable",
      failureCategory: "configuration",
      metrics: {
        providerCalled: false,
        providerStatus: null,
        inputTokens: estimatedInputTokens,
        outputTokens: 0,
        cachedInputTokens: 0,
        uncachedInputTokens: estimatedInputTokens,
        latencyMs: 0,
        finishReason: null,
      },
    };
  }

  const started = now();
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, request.timeoutMs);
  const abortFromCaller = () => controller.abort();
  if (request.signal) {
    if (request.signal.aborted) controller.abort();
    else request.signal.addEventListener("abort", abortFromCaller, { once: true });
  }

  const body = {
    model: request.config.model,
    messages: [
      { role: "system", content: request.systemPrompt },
      { role: "user", content: request.userPrompt },
    ],
    temperature: request.temperature,
    max_tokens: request.maxOutputTokens,
    thinking: { type: request.config.thinking },
    ...(request.jsonObjectMode ? { response_format: { type: "json_object" } } : {}),
    stream: false,
  };

  let providerStatus: number | null = null;
  let rawBody = "";
  try {
    const response = await fetchImpl(`${request.config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${request.config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    providerStatus = response.status;
    if (!response.ok) {
      const latencyMs = now() - started;
      const classification = classifyProviderHttpStatus(response.status);
      return {
        ok: false,
        reason: classification.reason,
        failureCategory: classification.failureCategory,
        metrics: {
          providerCalled: true,
          providerStatus,
          inputTokens: estimatedInputTokens,
          outputTokens: 0,
          cachedInputTokens: 0,
          uncachedInputTokens: estimatedInputTokens,
          latencyMs,
          finishReason: null,
        },
      };
    }
    rawBody = await response.text();
  } catch (error) {
    const latencyMs = now() - started;
    const classification = providerTransportFailure(error, timedOut);
    return {
      ok: false,
      reason: classification.reason,
      failureCategory: classification.failureCategory,
      metrics: {
        providerCalled: true,
        providerStatus,
        inputTokens: estimatedInputTokens,
        outputTokens: 0,
        cachedInputTokens: 0,
        uncachedInputTokens: estimatedInputTokens,
        latencyMs,
        finishReason: null,
      },
    };
  } finally {
    clearTimeout(timeout);
    request.signal?.removeEventListener("abort", abortFromCaller);
  }

  let payload: DeepSeekPayload;
  try {
    payload = JSON.parse(rawBody) as DeepSeekPayload;
  } catch {
    return {
      ok: false,
      reason: "provider-invalid-json",
      failureCategory: "provider-invalid-json",
      metrics: {
        providerCalled: true,
        providerStatus,
        inputTokens: estimatedInputTokens,
        outputTokens: 0,
        cachedInputTokens: 0,
        uncachedInputTokens: estimatedInputTokens,
        latencyMs: now() - started,
        finishReason: null,
      },
    };
  }

  const choice = payload.choices?.[0];
  const content = typeof choice?.message?.content === "string" ? choice.message.content : null;
  const finishReason = typeof choice?.finish_reason === "string" ? choice.finish_reason : null;
  const reportedPromptTokens =
    typeof payload.usage?.prompt_tokens === "number" && payload.usage.prompt_tokens > 0
      ? payload.usage.prompt_tokens
      : estimatedInputTokens;
  const reportedHit =
    typeof payload.usage?.prompt_cache_hit_tokens === "number"
      ? payload.usage.prompt_cache_hit_tokens
      : typeof payload.usage?.prompt_tokens_details?.cached_tokens === "number"
        ? payload.usage.prompt_tokens_details.cached_tokens
        : 0;
  const cachedInputTokens = Math.max(0, Math.min(reportedPromptTokens, reportedHit));
  const reportedMiss = payload.usage?.prompt_cache_miss_tokens;
  const uncachedInputTokens =
    typeof reportedMiss === "number" && reportedMiss >= 0
      ? reportedMiss
      : Math.max(0, reportedPromptTokens - cachedInputTokens);
  const inputTokens =
    reportedPromptTokens > 0
      ? reportedPromptTokens
      : cachedInputTokens + uncachedInputTokens;
  const outputTokens =
    typeof payload.usage?.completion_tokens === "number" && payload.usage.completion_tokens > 0
      ? payload.usage.completion_tokens
      : estimateProviderTokens(content ?? "");
  const latencyMs = now() - started;

  return {
    ok: true,
    content,
    metrics: {
      providerCalled: true,
      providerStatus,
      inputTokens,
      outputTokens,
      cachedInputTokens,
      uncachedInputTokens,
      latencyMs,
      finishReason,
    },
  };
}
