import {
  applyResultsNarrative,
  buildFollowUpReading,
  buildNativeReading,
  buildNarrativeFindings,
  type NativeReading,
  type ReadingInput,
} from "@/lib/interpretation/narrative";
import {
  requestResultsNarrativeAttempt,
  type ResultsNarrativeAttempt,
  type ResultsNarrativeRequest,
} from "@/lib/results-narrative-client";

export function isAbortError(error: unknown): boolean {
  return (
    (typeof DOMException !== "undefined" &&
      error instanceof DOMException &&
      error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  if (typeof DOMException !== "undefined") {
    throw new DOMException("Aborted", "AbortError");
  }
  const error = new Error("Aborted");
  error.name = "AbortError";
  throw error;
}

export async function executeReadingStage(
  input: ReadingInput,
  options: { followUp?: boolean; signal?: AbortSignal } = {},
): Promise<NativeReading> {
  throwIfAborted(options.signal);
  const reading = options.followUp
    ? await buildFollowUpReading({
        ...input,
        originalQuestion: input.originalQuestion ?? input.question,
      })
    : await buildNativeReading(input);
  throwIfAborted(options.signal);
  return reading;
}

export async function finalizeReadingWithNarrative(
  native: NativeReading,
  requester: typeof requestResultsNarrativeAttempt = requestResultsNarrativeAttempt,
  options: { signal?: AbortSignal; isActive?: () => boolean } = {},
): Promise<{ reading: NativeReading; fallbackReason: string | null }> {
  const active = () => !options.signal?.aborted && (options.isActive?.() ?? true);
  throwIfAborted(options.signal);
  if (!active()) {
    const error = new Error("Aborted");
    error.name = "AbortError";
    throw error;
  }
  const attempt: ResultsNarrativeAttempt = await requester({
    question: native.plan.question,
    findings: buildNarrativeFindings(native),
    signal: options.signal,
  });
  if (!active()) throwIfAborted(options.signal);
  if (attempt.narrative && attempt.narrative.answer.trim()) {
    return { reading: applyResultsNarrative(native, attempt.narrative), fallbackReason: null };
  }
  const fallbackReason = attempt.narrative ? "empty-response" : attempt.fallbackReason ?? "rewrite-unavailable";
  return {
    reading: {
      ...native,
      narrativeSource: "native" as const,
      answerSource: "native" as const,
      explanationSource: "native-deterministic" as const,
      narrativeFallbackReason: fallbackReason,
      technical: [
        ...native.technical,
        `Native Answer retained (DeepSeek text rewrite fallback: ${fallbackReason}); extended explanation remains native deterministic.`,
      ],
    },
    fallbackReason,
  };
}

export function applyTraditionalReadingFallback(
  native: NativeReading,
  reason = "question-understanding-unavailable",
): NativeReading {
  return {
    ...native,
    narrativeSource: "native",
    answerSource: "native",
    explanationSource: "native-deterministic",
    narrativeFallbackReason: reason,
    technical: [
      ...native.technical,
      "Degraded mode: traditional question-independent reading; question understanding unavailable.",
    ],
  };
}
