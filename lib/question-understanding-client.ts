"use client";

import {
  QUESTION_UNDERSTANDING_PROMPT_VERSION,
  QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE,
  parseQuestionUnderstandingResponse,
  type QuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";

export class QuestionUnderstandingUnavailableError extends Error {
  constructor(
    readonly reason: string,
    readonly status?: number | null,
  ) {
    super(QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE);
    this.name = "QuestionUnderstandingUnavailableError";
  }
}

const MAX_CLIENT_CACHE_ENTRIES = 100;
const clientCache = new Map<string, QuestionUnderstanding>();

/** Test-only cache reset; production reuses valid results across card/spread changes. */
export function resetQuestionUnderstandingClientCache(): void {
  clientCache.clear();
}

function buildCacheKey(
  question: string,
  originalQuestion?: string,
  conversationContext?: string,
): string {
  return JSON.stringify([
    QUESTION_UNDERSTANDING_PROMPT_VERSION,
    question.trim(),
    originalQuestion?.trim() || null,
    conversationContext?.trim() || null,
  ]);
}

/**
 * Ask the single question-understanding endpoint to convert a user question into the shared
 * English context. Failures are surfaced to the caller so the UI can show a retryable error;
 * cards and readings are never part of this request and no local interpretation fallback exists.
 * Successful results are cached by question (plus follow-up context) so changing only drawn
 * cards, spread, significator or manual focus reuses the same understanding without another call.
 */
export async function requestQuestionUnderstanding(
  question: string,
  signal?: AbortSignal,
  originalQuestion?: string,
  conversationContext?: string,
): Promise<QuestionUnderstanding> {
  const cacheKey = buildCacheKey(question, originalQuestion, conversationContext);
  const cached = clientCache.get(cacheKey);
  if (cached) return { ...cached, cached: true };

  const payload: { question: string; originalQuestion?: string; conversationContext?: string } = { question };
  if (originalQuestion && originalQuestion !== question) payload.originalQuestion = originalQuestion;
  if (conversationContext?.trim()) payload.conversationContext = conversationContext.trim().slice(0, 3000);
  let response: Response;
  try {
    response = await fetch("/api/readings/question-understanding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new QuestionUnderstandingUnavailableError("network-failure", null);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) {
      throw new QuestionUnderstandingUnavailableError(`http-${response.status}`, response.status);
    }
    throw new QuestionUnderstandingUnavailableError("invalid-response", response.status);
  }
  const envelope =
    data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : null;
  const envelopeReason =
    typeof envelope?.reason === "string" && envelope.reason.trim()
      ? envelope.reason.trim().slice(0, 80)
      : null;
  if (!response.ok) {
    throw new QuestionUnderstandingUnavailableError(
      envelopeReason ?? `http-${response.status}`,
      response.status,
    );
  }
  if (
    envelope &&
    (envelope.fallback === true || envelope.degraded === true || envelope.source !== "ai")
  ) {
    throw new QuestionUnderstandingUnavailableError(
      envelopeReason ?? "provider-unavailable",
      response.status,
    );
  }
  const parsed = parseQuestionUnderstandingResponse(question, data);
  if (!parsed) throw new QuestionUnderstandingUnavailableError("invalid-response", response.status);

  clientCache.set(cacheKey, parsed);
  while (clientCache.size > MAX_CLIENT_CACHE_ENTRIES) {
    const oldest = clientCache.keys().next().value as string | undefined;
    if (oldest === undefined) break;
    clientCache.delete(oldest);
  }
  return parsed;
}
