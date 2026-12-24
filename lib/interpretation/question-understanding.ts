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

export type QuestionOrientation = "positive" | "negative" | "neutral";

export interface QuestionUnderstandingHint {
  /** The question translated into clear English for native interpretation. */
  normalizedQuestion: string;
  subject?: QuestionSubject | null;
  intent?: QuestionIntent | null;
  /** The outcome or action the question asks about, in concise English. */
  outcome?: string | null;
  /** Whether the asked outcome is desirable (positive), undesirable (negative), or neutral. */
  orientation?: QuestionOrientation | null;
  /** For a choice question, the more constructive option first and the closing option second. */
  options?: string[];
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

export const QUESTION_UNDERSTANDING_PROMPT_VERSION = "lenormand.question-understanding.v32";
export const MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS = 300;
export const QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE =
  "Question understanding is temporarily unavailable. Please try again.";

export const QUESTION_UNDERSTANDING_SYSTEM_PROMPT = [
  "Translate the question into natural English, preserving meaning, tense and intent.",
  "Return only these four lines:",
  "question: <English question>",
  `subject: <one of ${QUESTION_SUBJECTS.join(", ")}>`,
  `intent: <one of ${QUESTION_INTENTS.join(", ")}>`,
  "frame: <positive if the asked outcome is desirable, negative if undesirable, neutral otherwise> | <short outcome asked> | <if the question offers two choices: the more constructive option; else none> | <if it offers two choices: the more closing option; else none>",
].join("\n");

export interface ParsedQuestionUnderstanding {
  normalizedQuestion: string;
  subject: QuestionSubject | null;
  intent: QuestionIntent | null;
  outcome: string | null;
  orientation: QuestionOrientation | null;
  options: string[];
}

export function normalizeQuestionOrientation(value: unknown): QuestionOrientation | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return normalized === "positive" || normalized === "negative" || normalized === "neutral"
    ? normalized
    : null;
}

export function normalizeQuestionOptions(value: unknown): string[] {
  const values = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split("|")
      : [];
  return values
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item && !/^(?:none|-|n\/a|neutral)$/i.test(item))
    .slice(0, 2);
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
    outcome: null,
    orientation: null,
    options: [],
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
  let outcomeRaw: unknown = null;
  let orientationRaw: unknown = null;
  let optionsRaw: unknown = null;
  for (const line of lines) {
    const cleaned = line.replace(/^[-*]\s*/, "");
    const frameMatch = cleaned.match(/^frame\s*:\s*(.+)$/i);
    if (frameMatch?.[1]) {
      const parts = frameMatch[1].split("|").map((part) => part.trim());
      orientationRaw = parts[0] || null;
      outcomeRaw = parts[1] || null;
      optionsRaw = [parts[2], parts[3]].filter(Boolean).join(" | ") || "none";
      continue;
    }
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
      continue;
    }
    const outcomeMatch = cleaned.match(/^outcome\s*:\s*(.+)$/i);
    if (outcomeMatch?.[1]) {
      outcomeRaw = outcomeMatch[1];
      continue;
    }
    const orientationMatch = cleaned.match(/^orientation\s*:\s*(.+)$/i);
    if (orientationMatch?.[1]) {
      orientationRaw = orientationMatch[1];
      continue;
    }
    const optionsMatch = cleaned.match(/^options\s*:\s*(.+)$/i);
    if (optionsMatch?.[1]) {
      optionsRaw = optionsMatch[1];
    }
  }
  if (!question) {
    const fallbackText = lines
      .filter((line) => !/^(?:subject|intent|outcome|orientation|options|frame)\s*:/i.test(line))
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
  const outcome =
    typeof outcomeRaw === "string"
      ? outcomeRaw.trim().replace(/^["'`]+|["'`]+$/g, "").slice(0, 220) || null
      : null;
  return {
    normalizedQuestion,
    subject: normalizeQuestionSubject(
      typeof subjectRaw === "string" ? subjectRaw.trim().toLowerCase() : null,
    ),
    intent: normalizeQuestionIntent(
      typeof intentRaw === "string" ? intentRaw.trim().toLowerCase() : null,
    ),
    outcome,
    orientation: normalizeQuestionOrientation(orientationRaw),
    options: normalizeQuestionOptions(optionsRaw),
  };
}

export function parseQuestionUnderstandingText(
  content: string,
  fallbackQuestion = "",
): string | null {
  return parseQuestionUnderstandingContent(content, fallbackQuestion)?.normalizedQuestion ?? null;
}
