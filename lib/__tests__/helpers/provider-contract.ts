import type { QuestionUnderstandingHint } from "@/lib/interpretation/question-understanding";

/**
 * Compact valid provider contract used by parser/service tests. Only the three mandatory
 * keys plus relevant optional fields are emitted; absent optional fields are omitted.
 */
export function validProviderContract(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    normalizedQuestion: "Will my relationship improve?",
    subject: "love",
    intent: "yes-no",
    semanticTarget: "situation",
    modality: "prediction",
    temporalOrientation: "future",
    propositionDesirability: "desirable",
    ...overrides,
  };
}

export function withCompleteHint(
  hint: QuestionUnderstandingHint,
): QuestionUnderstandingHint {
  return {
    normalizedQuestion: "Will my relationship improve?",
    subject: "love",
    intent: "yes-no",
    ...hint,
  };
}
