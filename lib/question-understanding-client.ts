"use client";

import {
  QUESTION_UNDERSTANDING_PROMPT_VERSION,
  QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE,
  normalizeQuestionIntent,
  normalizeQuestionOptions,
  normalizeQuestionOrientation,
  normalizeQuestionSubject,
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

interface InFlightUnderstanding {
  promise: Promise<QuestionUnderstanding>;
  controller: AbortController;
  subscribers: Set<symbol>;
}

const inFlight = new Map<string, InFlightUnderstanding>();

/** Test-only cache reset; production reuses valid results across card/spread changes. */
export function resetQuestionUnderstandingClientCache(): void {
  clientCache.clear();
  for (const entry of inFlight.values()) entry.controller.abort();
  inFlight.clear();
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

function cacheResult(cacheKey: string, value: QuestionUnderstanding): void {
  clientCache.set(cacheKey, value);
  while (clientCache.size > MAX_CLIENT_CACHE_ENTRIES) {
    const oldest = clientCache.keys().next().value as string | undefined;
    if (oldest === undefined) break;
    clientCache.delete(oldest);
  }
}

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

/**
 * Join an in-flight request without letting one caller's abort cancel another caller.
 * The underlying fetch is aborted only when every subscriber has gone away.
 */
function subscribeToInFlight(
  cacheKey: string,
  entry: InFlightUnderstanding,
  signal?: AbortSignal,
): Promise<QuestionUnderstanding> {
  const token = Symbol("question-understanding-subscriber");
  entry.subscribers.add(token);
  return new Promise((resolve, reject) => {
    let settled = false;
    const release = () => {
      entry.subscribers.delete(token);
      if (inFlight.get(cacheKey) === entry) inFlight.delete(cacheKey);
    };
    const onAbort = () => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      entry.subscribers.delete(token);
      if (entry.subscribers.size === 0) {
        if (inFlight.get(cacheKey) === entry) inFlight.delete(cacheKey);
        entry.controller.abort();
      }
      reject(abortError());
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    entry.promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        release();
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        release();
        reject(error);
      },
    );
  });
}

async function fetchQuestionUnderstanding(
  question: string,
  cacheKey: string,
  originalQuestion: string | undefined,
  conversationContext: string | undefined,
  signal: AbortSignal,
): Promise<QuestionUnderstanding> {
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
  const normalizedQuestion =
    typeof envelope?.normalizedQuestion === "string" ? envelope.normalizedQuestion.trim() : "";
  if (!normalizedQuestion) {
    throw new QuestionUnderstandingUnavailableError("invalid-response", response.status);
  }
  const parsed: QuestionUnderstanding = {
    source: "ai",
    originalQuestion: question,
    normalizedQuestion,
    subject: normalizeQuestionSubject(envelope?.subject),
    intent: normalizeQuestionIntent(envelope?.intent),
    outcome:
      typeof envelope?.outcome === "string"
        ? envelope.outcome.trim() || null
        : typeof envelope?.propositionText === "string"
          ? envelope.propositionText.trim() || null
          : null,
    orientation: normalizeQuestionOrientation(
      envelope?.orientation ?? envelope?.outcomeOrientation ?? envelope?.propositionDesirability,
    ),
    options: normalizeQuestionOptions(envelope?.options ?? envelope?.alternatives),
    cached: false,
    fallback: false,
    meta:
      envelope?.meta && typeof envelope.meta === "object" && !Array.isArray(envelope.meta)
        ? (envelope.meta as QuestionUnderstanding["meta"])
        : undefined,
  };

  cacheResult(cacheKey, parsed);
  return parsed;
}

/**
 * Ask the single question-understanding endpoint to convert a user question into the shared
 * English context. Identical simultaneous requests are deduplicated, successful results are
 * reused across card/spread/significator changes, and cancellation is propagated safely.
 */
export async function requestQuestionUnderstanding(
  question: string,
  signal?: AbortSignal,
  originalQuestion?: string,
  conversationContext?: string,
): Promise<QuestionUnderstanding> {
  if (signal?.aborted) throw abortError();
  const cacheKey = buildCacheKey(question, originalQuestion, conversationContext);
  const cached = clientCache.get(cacheKey);
  if (cached) return { ...cached, cached: true };

  let entry = inFlight.get(cacheKey);
  if (!entry) {
    const controller = new AbortController();
    let created: InFlightUnderstanding | null = null;
    const promise = fetchQuestionUnderstanding(
      question,
      cacheKey,
      originalQuestion,
      conversationContext,
      controller.signal,
    ).finally(() => {
      if (created && inFlight.get(cacheKey) === created) inFlight.delete(cacheKey);
    });
    // Avoid an unhandled rejection when every subscriber aborts before the fetch settles.
    void promise.catch(() => undefined);
    created = { controller, subscribers: new Set<symbol>(), promise };
    inFlight.set(cacheKey, created);
    entry = created;
  }
  return subscribeToInFlight(cacheKey, entry, signal);
}
