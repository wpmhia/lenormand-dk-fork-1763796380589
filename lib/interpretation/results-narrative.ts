export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-answer.v13";

/** DeepSeek returns plain answer text only; the native engine owns the interpretation. */
export interface ResultsNarrative {
  answer: string;
}

export const RESULTS_NARRATIVE_SYSTEM_PROMPT =
  "Rewrite the native answer for the original question in the question's original language. Preserve its card evidence, meaning, uncertainty and answer type; do not add new cards, predictions or advice. Return only the concise rewritten answer.";
