export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-answer.v15";

/** DeepSeek returns plain answer text only; the native engine owns the interpretation. */
export interface ResultsNarrative {
  answer: string;
}

export const RESULTS_NARRATIVE_SYSTEM_PROMPT =
  "Rewrite only the wording of the completed native answer in the original language, under 30 words. Do not reinterpret cards, change evidence, resolve contradictions, change the outcome, or add yes/no, likelihood, advice, conclusions, predictions, or uncertainty not present in the native answer. Return only plain text.";
