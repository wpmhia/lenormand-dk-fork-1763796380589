import {
  INTERPRETATION_UNAVAILABLE_MESSAGE,
  isFollowUpRequest,
  type InterpretationMeta,
  type InterpretationRequest,
  type InterpretationSuccess,
  type InterpretationUsage,
} from "@/lib/interpretation/types";
import type { ProviderFailureCategory } from "@/lib/deepseek-provider";

export class InterpretationUnavailableError extends Error {
  constructor(
    readonly reason: string,
    readonly status?: number | null,
    readonly failureCategory?: string | null,
  ) {
    super(INTERPRETATION_UNAVAILABLE_MESSAGE);
    this.name = "InterpretationUnavailableError";
  }
}

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

function isAbort(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

function parseSuccess(data: unknown, allowAnswerOnly = false): InterpretationSuccess | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const raw = data as Record<string, unknown>;
  const answer = typeof raw.answer === "string" ? raw.answer.trim() : "";
  const reading = typeof raw.reading === "string" ? raw.reading.trim() : "";
  const model = typeof raw.model === "string" ? raw.model.trim() : "";
  const readingSource =
    raw.readingSource === "deterministic"
      ? "deterministic"
      : raw.readingSource === "none"
        ? "none"
        : null;
  if (!answer || !model || raw.source !== "deepseek" || !readingSource) return null;
  if (!allowAnswerOnly) {
    if (!reading || readingSource !== "deterministic") return null;
  } else if (readingSource === "deterministic" && !reading) {
    return null;
  }
  const usageRaw =
    raw.usage && typeof raw.usage === "object" && !Array.isArray(raw.usage)
      ? (raw.usage as Record<string, unknown>)
      : {};
  const usage: InterpretationUsage = {
    inputTokens: Number.isFinite(usageRaw.inputTokens) ? Number(usageRaw.inputTokens) : 0,
    cachedInputTokens: Number.isFinite(usageRaw.cachedInputTokens)
      ? Number(usageRaw.cachedInputTokens)
      : 0,
    uncachedInputTokens: Number.isFinite(usageRaw.uncachedInputTokens)
      ? Number(usageRaw.uncachedInputTokens)
      : 0,
    outputTokens: Number.isFinite(usageRaw.outputTokens) ? Number(usageRaw.outputTokens) : 0,
  };
  const metaRaw =
    raw.meta && typeof raw.meta === "object" && !Array.isArray(raw.meta)
      ? (raw.meta as Record<string, unknown>)
      : {};
  const meta: InterpretationMeta = {
    model,
    providerCalled: metaRaw.providerCalled === true,
    providerStatus:
      typeof metaRaw.providerStatus === "number" ? metaRaw.providerStatus : null,
    failureCategory:
      typeof metaRaw.failureCategory === "string"
        ? (metaRaw.failureCategory as ProviderFailureCategory)
        : null,
    finishReason: typeof metaRaw.finishReason === "string" ? metaRaw.finishReason : null,
    latencyMs: Number.isFinite(metaRaw.latencyMs) ? Number(metaRaw.latencyMs) : 0,
    peakPeriod: metaRaw.peakPeriod === true,
    estimatedCostUsd: Number.isFinite(metaRaw.estimatedCostUsd)
      ? Number(metaRaw.estimatedCostUsd)
      : 0,
  };
  return { source: "deepseek", readingSource, answer, reading, usage, meta };
}

export async function requestInterpretation(
  input: InterpretationRequest,
  signal?: AbortSignal,
): Promise<InterpretationSuccess> {
  if (signal?.aborted) throw abortError();
  let response: Response;
  try {
    response = await fetch("/api/readings/interpretation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal,
      body: JSON.stringify(input),
    });
  } catch (error) {
    if (isAbort(error)) throw error;
    throw new InterpretationUnavailableError("network-failure");
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch (error) {
    if (isAbort(error) || signal?.aborted) {
      throw isAbort(error) ? error : abortError();
    }
    throw new InterpretationUnavailableError(
      `http-${response.status}`,
      response.status,
    );
  }
  if (!response.ok) {
    const envelope =
      data && typeof data === "object" && !Array.isArray(data)
        ? (data as Record<string, unknown>)
        : null;
    throw new InterpretationUnavailableError(
      typeof envelope?.reason === "string" ? envelope.reason : `http-${response.status}`,
      response.status,
      typeof envelope?.failureCategory === "string" ? envelope.failureCategory : null,
    );
  }
  const parsed = parseSuccess(data, isFollowUpRequest(input));
  if (!parsed) {
    throw new InterpretationUnavailableError("invalid-response", response.status);
  }
  return parsed;
}
