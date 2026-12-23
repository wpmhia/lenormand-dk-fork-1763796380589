export interface QuestionUnderstandingMeta {
  providerCalled?: boolean;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
  uncachedInputTokens?: number;
  latencyMs?: number;
  estimatedCostUsd?: number;
  cacheHit?: boolean;
  reason?: string;
  providerStatus?: number | null;
  failureCategory?: string | null;
  finishReason?: string | null;
  validationFailed?: boolean;
  providerFailed?: boolean;
}

export interface QuestionUnderstandingHint {
  /** The question rewritten in clear English for native interpretation. */
  normalizedQuestion: string;
  source?: "ai" | "native-neutral";
}

export interface QuestionUnderstanding extends QuestionUnderstandingHint {
  source: "ai" | "native-neutral";
  originalQuestion: string;
  cached: boolean;
  fallback: boolean;
  reason?: string;
  meta?: QuestionUnderstandingMeta;
}

export const QUESTION_UNDERSTANDING_PROMPT_VERSION = "lenormand.question-understanding.v27";
export const MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS = 300;
export const QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE =
  "Question understanding is temporarily unavailable. Please try again.";

export const QUESTION_UNDERSTANDING_SYSTEM_PROMPT =
  "Translate the question into natural English, preserving its meaning, tense and intent. Return only the question.";

export function createNeutralQuestionUnderstanding(
  question: string,
  reason = "understanding-unavailable",
): QuestionUnderstanding {
  return {
    source: "native-neutral",
    originalQuestion: question,
    normalizedQuestion: question,
    cached: false,
    fallback: true,
    reason,
  };
}

export function parseQuestionUnderstandingText(content: string): string | null {
  if (typeof content !== "string") return null;
  const cleaned = content
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, 400);
}
