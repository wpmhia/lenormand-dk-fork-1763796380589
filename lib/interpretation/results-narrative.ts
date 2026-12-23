export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-answer.v11";

/** DeepSeek returns plain rewritten text only; the native engine owns the reading. */
export interface ResultsNarrative {
  answer: string;
}

export const RESULTS_NARRATIVE_SYSTEM_PROMPT =
  "Rewrite this answer in natural, concise language, as an experienced Lenormand reader. Preserve its meaning and certainty. Remove jargon and repetition. Return only the answer.";
