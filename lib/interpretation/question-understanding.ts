import {
  QUESTION_INTENTS,
  QUESTION_SUBJECTS,
  type QuestionIntent,
  type QuestionSubject,
} from "./schema";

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
  /** The question translated into clear English for native interpretation. */
  normalizedQuestion: string;
  subject?: QuestionSubject | null;
  intent?: QuestionIntent | null;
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

export const QUESTION_UNDERSTANDING_PROMPT_VERSION = "lenormand.question-understanding.v28";
export const MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS = 300;
export const QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE =
  "Question understanding is temporarily unavailable. Please try again.";

export const QUESTION_UNDERSTANDING_SYSTEM_PROMPT = [
  "Translate the question into natural English, preserving its meaning, tense and intent.",
  "Return only these three lines:",
  "question: <English question>",
  `subject: <one of ${QUESTION_SUBJECTS.join(", ")}>`,
  `intent: <one of ${QUESTION_INTENTS.join(", ")}>`,
].join("\n");

export interface ParsedQuestionUnderstanding {
  normalizedQuestion: string;
  subject: QuestionSubject | null;
  intent: QuestionIntent | null;
}

export function normalizeQuestionSubject(value: unknown): QuestionSubject | null {
  return typeof value === "string" && (QUESTION_SUBJECTS as readonly string[]).includes(value)
    ? (value as QuestionSubject)
    : null;
}

export function normalizeQuestionIntent(value: unknown): QuestionIntent | null {
  return typeof value === "string" && (QUESTION_INTENTS as readonly string[]).includes(value)
    ? (value as QuestionIntent)
    : null;
}

export function createNeutralQuestionUnderstanding(
  question: string,
  reason = "understanding-unavailable",
): QuestionUnderstanding {
  return {
    source: "native-neutral",
    originalQuestion: question,
    normalizedQuestion: question,
    subject: null,
    intent: null,
    cached: false,
    fallback: true,
    reason,
  };
}

export function parseQuestionUnderstandingContent(
  content: string,
  fallbackQuestion = "",
): ParsedQuestionUnderstanding | null {
  if (typeof content !== "string" || !content.trim()) return null;
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  let question = "";
  let subjectRaw: unknown = null;
  let intentRaw: unknown = null;
  for (const line of lines) {
    const cleaned = line.replace(/^[-*]\s*/, "");
    const questionMatch = cleaned.match(/^question\s*:\s*(.+)$/i);
    if (questionMatch?.[1]) {
      question = questionMatch[1];
      continue;
    }
    const subjectMatch = cleaned.match(/^subject\s*:\s*(.+)$/i);
    if (subjectMatch?.[1]) {
      subjectRaw = subjectMatch[1];
      continue;
    }
    const intentMatch = cleaned.match(/^intent\s*:\s*(.+)$/i);
    if (intentMatch?.[1]) {
      intentRaw = intentMatch[1];
    }
  }
  if (!question) {
    const fallbackText = lines
      .filter((line) => !/^(?:subject|intent)\s*:/i.test(line))
      .join(" ")
      .trim();
    question = fallbackText || fallbackQuestion;
  }
  const normalizedQuestion = question
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 400);
  if (!normalizedQuestion) return null;
  return {
    normalizedQuestion,
    subject: normalizeQuestionSubject(
      typeof subjectRaw === "string" ? subjectRaw.trim().toLowerCase() : null,
    ),
    intent: normalizeQuestionIntent(
      typeof intentRaw === "string" ? intentRaw.trim().toLowerCase() : null,
    ),
  };
}

export function parseQuestionUnderstandingText(
  content: string,
  fallbackQuestion = "",
): string | null {
  return parseQuestionUnderstandingContent(content, fallbackQuestion)?.normalizedQuestion ?? null;
}
