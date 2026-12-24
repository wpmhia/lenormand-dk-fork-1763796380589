import type { ResultsNarrative } from "@/lib/interpretation/results-narrative";

export interface ResultsNarrativeRequest {
  question: string;
  findings: string;
  signal?: AbortSignal;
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

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

function subscribe(
  key: string,
  entry: InFlightNarrative,
  signal?: AbortSignal,
): Promise<ResultsNarrativeAttempt> {
  const token = Symbol("rewrite-subscriber");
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

async function requestRewriteOnce(
  question: string,
  findings: string,
  signal: AbortSignal,
): Promise<ResultsNarrativeAttempt> {
  try {
    const response = await fetch("/api/readings/narrative", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal,
      body: JSON.stringify({ question, findings }),
    });
    if (!response.ok) return { narrative: null, fallbackReason: `http-${response.status}` };
    const rewritten = (await response.text()).trim();
    if (!rewritten) return { narrative: null, fallbackReason: "empty-response" };
    return { narrative: { answer: rewritten }, fallbackReason: null };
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

/**
 * Rewrite the completed native Answer into more fluent plain text. Identical simultaneous
 * requests share one call; cancellation aborts it only when no caller still needs it.
 * The caller keeps the native Answer on any failure.
 */
export async function requestResultsNarrativeAttempt(
  input: ResultsNarrativeRequest,
): Promise<ResultsNarrativeAttempt> {
  if (input.signal?.aborted) return { narrative: null, fallbackReason: "aborted" };
  const key = `${input.question}\u0000${input.findings}`;
  let entry = inFlightByKey.get(key);
  if (!entry) {
    const controller = new AbortController();
    let created: InFlightNarrative | null = null;
    const promise = requestRewriteOnce(input.question, input.findings, controller.signal).finally(() => {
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
