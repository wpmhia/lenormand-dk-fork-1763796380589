export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-answer.v12";

/** DeepSeek returns plain answer text only; the native engine owns the interpretation. */
export interface ResultsNarrative {
  answer: string;
}

export const RESULTS_NARRATIVE_SYSTEM_PROMPT =
  "Answer the original question in its language using the supplied Lenormand findings. Connect the findings naturally, preserve their meaning and uncertainty, and do not invent unsupported conclusions. Return only the answer.";
