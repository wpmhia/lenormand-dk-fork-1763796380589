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
    synthesisKind: (input.plan as unknown as { synthesis?: { kind?: string } }).synthesis?.kind ?? null,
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

/**
 * Request the optional DeepSeek narrative realization of the authoritative native reading.
 * The attempt result keeps the safe fallback reason for Copy for AI and diagnostics; callers
 * keep the native Answer and Reading without surfacing an error to the reader.
 */
export async function requestResultsNarrativeAttempt(
  input: ResultsNarrativeRequest,
): Promise<ResultsNarrativeAttempt> {
  try {
    const response = await fetch("/api/readings/narrative", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal: input.signal,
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
        const errorBody = await response.json() as { reason?: unknown };
        if (typeof errorBody?.reason === "string" && errorBody.reason.trim()) reason = errorBody.reason.trim().slice(0, 80);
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
    return { narrative: null, fallbackReason: "network-failure" };
  }
}

export async function requestResultsNarrative(
  input: ResultsNarrativeRequest,
): Promise<ResultsNarrative | null> {
  return (await requestResultsNarrativeAttempt(input)).narrative;
}
