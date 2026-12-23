export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-answer.v9";

/** DeepSeek returns plain rewritten text only; the native engine owns the reading. */
export interface ResultsNarrative {
  answer: string;
}

export const RESULTS_NARRATIVE_SYSTEM_PROMPT = [
  "Improve only the naturalness and elegance of the supplied Lenormand Answer.",
  "Do not change its meaning, conclusion, uncertainty, conditions, advice or personal names.",
  "Return plain text only, same language, concise (about 20-25 words), no labels or markdown.",
].join(" ");
