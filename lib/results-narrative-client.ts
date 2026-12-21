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
  };
}

/**
 * Request the optional DeepSeek narrative realization of the authoritative native reading.
 * Any network, provider, parsing or validation failure returns null so the caller can keep the
 * native Answer and Reading without surfacing an error to the reader.
 */
export async function requestResultsNarrative(
  input: ResultsNarrativeRequest,
): Promise<ResultsNarrative | null> {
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
    if (!response.ok) return null;
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      return null;
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const record = data as Record<string, unknown>;
    if (record.fallback === true || record.source === "native-fallback") return null;
    const validated = validateResultsNarrative(
      { answer: record.answer, reading: record.reading },
      validationContext(input),
    );
    return validated.ok ? validated.value : null;
  } catch {
    return null;
  }
}
