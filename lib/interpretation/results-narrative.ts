export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-answer.v15";

/** DeepSeek returns plain answer text only; the native engine owns the interpretation. */
export interface ResultsNarrative {
  answer: string;
}

export const RESULTS_NARRATIVE_SYSTEM_PROMPT =
  "Rewrite the completed native answer in the original language. Preserve its meaning, evidence, uncertainty and answer type; do not reinterpret cards, change evidence, resolve contradictions, change the outcome, or add predictions or advice. Return only a concise rewrite under 35 words.";
