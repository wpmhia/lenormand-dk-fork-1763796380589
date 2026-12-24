import {
  type QuestionIntent,
  type QuestionSubject,
} from "./schema";
import {
  normalizeQuestionIntent,
  normalizeQuestionSubject,
  type QuestionUnderstandingHint,
} from "./question-understanding";

export interface QuestionAnalysis {
  question: string;
  originalQuestion: string;
  normalizedQuestion: string | null;
  subject: QuestionSubject | null;
  intent: QuestionIntent | null;
  focus: { subject?: QuestionSubject | null; intent?: QuestionIntent | null } | null;
  understandingSource: "rules" | "understanding-service" | "native-neutral" | "native-predefined";
  understood: boolean;
}

export interface EffectiveQuestionOptions {
  originalQuestion?: string;
  focus?: { subject?: QuestionSubject; intent?: QuestionIntent } | null;
  understanding?: QuestionUnderstandingHint | null;
}

export function createQuestionAnalysis(
  question: string,
  overrides: Partial<QuestionAnalysis> = {},
): QuestionAnalysis {
  return {
    question,
    originalQuestion: question,
    normalizedQuestion: null,
    subject: null,
    intent: null,
    focus: null,
    understandingSource: "native-neutral",
    understood: false,
    ...overrides,
  };
}

/**
 * The DeepSeek understanding is the only semantic interpretation of the question. The native
 * layer never reconstructs subjects, intents or clauses with local dictionaries or regexes.
 */
export function resolveQuestionAnalysis(
  question: string,
  options: EffectiveQuestionOptions = {},
): QuestionAnalysis {
  const normalizedQuestion = options.understanding?.normalizedQuestion?.trim() || null;
  const sourceQuestion = normalizedQuestion || question.trim();
  const hintSource = options.understanding?.source ?? null;
  const trustHint = hintSource !== "native-neutral";
  const focusSubject = options.focus?.subject ?? null;
  const focusIntent = options.focus?.intent ?? null;
  const hintSubject = trustHint ? normalizeQuestionSubject(options.understanding?.subject) : null;
  const hintIntent = trustHint ? normalizeQuestionIntent(options.understanding?.intent) : null;
  const subject = focusSubject ?? hintSubject;
  const intent = focusIntent ?? hintIntent;
  const understandingSource = options.understanding
    ? trustHint
      ? "understanding-service"
      : "native-neutral"
    : focusSubject || focusIntent
      ? "rules"
      : "native-neutral";
  const understood = Boolean(
    sourceQuestion &&
      (focusSubject ||
        focusIntent ||
        (trustHint && (normalizedQuestion || hintSubject || hintIntent))),
  );
  return createQuestionAnalysis(question, {
    originalQuestion: options.originalQuestion ?? question,
    normalizedQuestion,
    subject,
    intent,
    focus: options.focus ?? null,
    understandingSource,
    understood,
  });
}

/** Neutral native entry point when no DeepSeek understanding or manual focus is available. */
export function routeQuestion(question: string): QuestionAnalysis {
  return createQuestionAnalysis(question, {
    originalQuestion: question,
    normalizedQuestion: null,
    subject: null,
    intent: null,
    understandingSource: "native-neutral",
    understood: false,
  });
}
