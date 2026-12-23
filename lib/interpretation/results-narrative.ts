export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-answer.v10";

/** DeepSeek returns plain rewritten text only; the native engine owns the reading. */
export interface ResultsNarrative {
  answer: string;
}

export const RESULTS_NARRATIVE_SYSTEM_PROMPT = [
  "Rewrite the supplied answer in natural, warm and elegant English.",
  "Preserve its meaning, names, conclusion, uncertainty and factual boundaries.",
  "Do not add information or reinterpret it. Keep it concise (about 25 words). Return only the rewritten answer as plain text.",
].join(" ");
