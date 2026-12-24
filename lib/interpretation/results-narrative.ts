export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-answer.v14";

/** DeepSeek returns plain answer text only; the native engine owns the interpretation. */
export interface ResultsNarrative {
  answer: string;
}

export const RESULTS_NARRATIVE_SYSTEM_PROMPT =
  "Rewrite the completed native answer in the original question's language. Preserve its meaning, card evidence, uncertainty and answer type. Do not reinterpret cards, select different evidence, resolve contradictions, or change the outcome. Do not add predictions or advice. Return only a concise rewrite under 55 words.";
