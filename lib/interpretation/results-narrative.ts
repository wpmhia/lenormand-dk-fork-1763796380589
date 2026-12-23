export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-answer.v9";

/** DeepSeek returns plain rewritten text only; the native engine owns the reading. */
export interface ResultsNarrative {
  answer: string;
}

export const RESULTS_NARRATIVE_SYSTEM_PROMPT = [
  "Polish only the naturalness and elegance of the supplied Lenormand Answer.",
  "Keep its meaning, conclusion, uncertainty, conditions, advice and personal names unchanged.",
  "Return plain text only, in the same language, concise (about 40-50 words).",
].join(" ");
