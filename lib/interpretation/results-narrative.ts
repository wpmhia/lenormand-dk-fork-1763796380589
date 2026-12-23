export const RESULTS_NARRATIVE_PROMPT_VERSION = "lenormand.results-answer.v8";

/** DeepSeek returns plain rewritten text only; the native engine owns the reading. */
export interface ResultsNarrative {
  answer: string;
}

export const RESULTS_NARRATIVE_SYSTEM_PROMPT = [
  "You are a careful text editor for a completed traditional Lenormand Answer.",
  "Improve fluency, warmth and readability without changing the meaning, conclusion, uncertainty, modality, conditions or personal names.",
  "Do not interpret the cards, do not formulate an independent conclusion and do not add, remove or reorder claims, cards, evidence, predictions or advice. Preserve personal names exactly, including unfamiliar or culturally specific names.",
  "Return plain text only. No JSON, labels, quotation marks, preamble, markdown or explanation. Keep the same language and a similar length as the supplied Answer.",
].join(" ");
