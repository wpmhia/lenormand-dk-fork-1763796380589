import type { InterpretationPlan } from "@/lib/interpretation/schema";
import type { SpreadId } from "@/lib/spread-definitions";
import {
  validateResultsNarrative,
  type NarrativeValidationContext,
  type ResultsNarrative,
} from "@/lib/interpretation/results-narrative";

export interface ResultsNarrativeRequest {
  spreadId: SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  analysis?: InterpretationPlan["analysis"] | null;
  plan: InterpretationPlan;
  signal?: AbortSignal;
}

function validationContext(input: ResultsNarrativeRequest): NarrativeValidationContext {
  return {
    drawnCardIds: input.cardIds,
    direction: input.plan.direction,
    support: input.plan.proposition?.support,
    assumption: input.plan.analysis?.assumption ?? null,
    uncertain: Boolean(input.plan.analysis?.uncertain || input.plan.analysis?.ambiguous),
    synthesisKind: input.plan.synthesis?.kind ?? null,
    actionSupport: input.plan.actionOutcome?.actionSupport ?? null,
    actionNegated: Boolean(input.plan.actionOutcome?.negated),
    directive: Boolean(input.plan.actionOutcome?.directive),
    analysis: input.plan.analysis ?? null,
    proposition: input.plan.proposition ?? null,
  };
}

export interface ResultsNarrativeAttempt {
  narrative: ResultsNarrative | null;
  fallbackReason: string | null;
}

interface InFlightNarrative {
  promise: Promise<ResultsNarrativeAttempt>;
  controller: AbortController;
  subscribers: Set<symbol>;
}

const MAX_IN_FLIGHT_ENTRIES = 24;
const inFlightByKey = new Map<string, InFlightNarrative>();

function buildRequestKey(input: ResultsNarrativeRequest): string {
  return JSON.stringify([
    input.spreadId,
    input.question,
    input.cardIds,
    input.significatorPreference ?? "both",
    input.plan,
  ]);
}

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

function subscribe(
  key: string,
  entry: InFlightNarrative,
  signal?: AbortSignal,
): Promise<ResultsNarrativeAttempt> {
  const token = Symbol("narrative-subscriber");
  entry.subscribers.add(token);
  return new Promise((resolve, reject) => {
    let settled = false;
    const release = () => {
      entry.subscribers.delete(token);
      if (inFlightByKey.get(key) === entry) inFlightByKey.delete(key);
    };
    const onAbort = () => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      entry.subscribers.delete(token);
      if (entry.subscribers.size === 0) {
        if (inFlightByKey.get(key) === entry) inFlightByKey.delete(key);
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

async function requestNarrativeOnce(
  input: ResultsNarrativeRequest,
  signal: AbortSignal,
): Promise<ResultsNarrativeAttempt> {
  try {
    const response = await fetch("/api/readings/narrative", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal,
      body: JSON.stringify({
        spreadId: input.spreadId,
        question: input.question,
        cardIds: input.cardIds,
        significatorPreference: input.significatorPreference ?? "both",
        analysis: input.plan.analysis ?? input.analysis ?? null,
        plan: input.plan,
      }),
    });
    if (!response.ok) {
      let reason: string | null = null;
      try {
        const errorBody: unknown = await response.json();
        if (errorBody && typeof errorBody === "object" && !Array.isArray(errorBody)) {
          const reasonValue = (errorBody as Record<string, unknown>).reason;
          if (typeof reasonValue === "string" && reasonValue.trim()) {
            reason = reasonValue.trim().slice(0, 80);
          }
        }
      } catch {
        // Ignore malformed error bodies.
      }
      return { narrative: null, fallbackReason: reason ?? `http-${response.status}` };
    }
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      return { narrative: null, fallbackReason: "invalid-response" };
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { narrative: null, fallbackReason: "invalid-response" };
    }
    const record = data as Record<string, unknown>;
    if (record.fallback === true || record.source === "native-fallback") {
      return { narrative: null, fallbackReason: "provider-fallback" };
    }
    const validated = validateResultsNarrative(
      { answer: record.answer, reading: record.reading },
      validationContext(input),
    );
    if (!validated.ok) return { narrative: null, fallbackReason: "validation-failed" };
    return { narrative: validated.value, fallbackReason: null };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { narrative: null, fallbackReason: "aborted" };
    }
    if (error instanceof Error && error.name === "AbortError") {
      return { narrative: null, fallbackReason: "aborted" };
    }
    return { narrative: null, fallbackReason: "network-failure" };
  }
}

/**
 * Request the optional DeepSeek narrative realization of the authoritative native reading.
 * Identical simultaneous requests share one paid call; cancellation aborts the shared call
 * only when no caller still needs it. The caller keeps the native reading on any failure.
 */
export async function requestResultsNarrativeAttempt(
  input: ResultsNarrativeRequest,
): Promise<ResultsNarrativeAttempt> {
  if (input.signal?.aborted) {
    return { narrative: null, fallbackReason: "aborted" };
  }
  const key = buildRequestKey(input);
  let entry = inFlightByKey.get(key);
  if (!entry) {
    const controller = new AbortController();
    let created: InFlightNarrative | null = null;
    const promise = requestNarrativeOnce(input, controller.signal).finally(() => {
      if (created && inFlightByKey.get(key) === created) inFlightByKey.delete(key);
    });
    void promise.catch(() => undefined);
    created = { promise, controller, subscribers: new Set<symbol>() };
    entry = created;
    inFlightByKey.set(key, entry);
    while (inFlightByKey.size > MAX_IN_FLIGHT_ENTRIES) {
      const oldest = inFlightByKey.keys().next().value as string | undefined;
      if (oldest === undefined || oldest === key) break;
      inFlightByKey.delete(oldest);
    }
  }
  try {
    return await subscribe(key, entry, input.signal);
  } catch (error) {
    if (
      (error instanceof DOMException && error.name === "AbortError") ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      return { narrative: null, fallbackReason: "aborted" };
    }
    return { narrative: null, fallbackReason: "network-failure" };
  }
}

export async function requestResultsNarrative(
  input: ResultsNarrativeRequest,
): Promise<ResultsNarrative | null> {
  return (await requestResultsNarrativeAttempt(input)).narrative;
}
