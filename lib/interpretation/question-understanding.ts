import {
  QUESTION_INTENTS,
  QUESTION_SUBJECTS,
  type QuestionIntent,
  type QuestionSubject,
} from "./schema";
import { isClearlyOutOfDomain, routeQuestion } from "./question-router";
import { detectQuestionLanguage, getLanguageSignals, hasNonLatinScript } from "./language-detection";

export const ANSWER_TYPES = [
  "guidance",
  "communication-guidance",
  "decision",
  "interpretation",
  "prediction",
  "yes-no",
  "comparison",
  "explanation",
  "timing",
  "reassurance",
  "general",
] as const;
export type RequestedAnswerType = (typeof ANSWER_TYPES)[number];

export const TEMPORAL_ORIENTATIONS = [
  "past",
  "present",
  "future",
  "mixed",
  "unspecified",
] as const;
export type TemporalOrientation = (typeof TEMPORAL_ORIENTATIONS)[number];

export interface QuestionUnderstandingHint {
  /** The question normalised into English for native interpretation and the reading itself. */
  normalizedQuestion: string;
  subject: QuestionSubject | null;
  subjects: QuestionSubject[];
  intent: QuestionIntent | null;
  intents: QuestionIntent[];
  temporalContext?: string | null;
  timeframe?: string | null;
  requestedAnswerType?: RequestedAnswerType | null;
  temporalOrientation?: TemporalOrientation | null;
  /** Events the question refers back to (e.g. "the car ride"), distinct from a future timeframe. */
  referencedEvents?: string[];
  embeddedAssumptions?: string[];
  unresolvedAmbiguities?: string[];
  missingInformation?: string[];
  implicitSubjects?: QuestionSubject[];
  semanticConfidence?: number;
  /** True when the question could not be classified confidently; use neutral contextual reading. */
  uncertain?: boolean;
}

export interface QuestionUnderstandingMeta {
  providerCalled?: boolean;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs?: number;
  estimatedCostUsd?: number;
  cacheHit?: boolean;
  reason?: string;
  issues?: string[];
}

export interface QuestionUnderstanding extends QuestionUnderstandingHint {
  source: "ai" | "native-neutral";
  originalQuestion: string;
  language: string | null;
  isEnglish: boolean;
  cached: boolean;
  fallback: boolean;
  reason?: string;
  issues?: string[];
  meta?: QuestionUnderstandingMeta;
}

export function isValidAnswerType(value: unknown): value is RequestedAnswerType {
  return typeof value === "string" && (ANSWER_TYPES as readonly string[]).includes(value);
}

export function isValidTemporalOrientation(value: unknown): value is TemporalOrientation {
  return typeof value === "string" && (TEMPORAL_ORIENTATIONS as readonly string[]).includes(value);
}

function cleanStringList(value: unknown, maxItems = 6, maxLength = 160): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(
    value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim().replace(/\s+/g, " ").slice(0, maxLength))
      .filter(Boolean),
  )].slice(0, maxItems);
}

export function createNeutralQuestionUnderstanding(
  question: string,
  reason = "understanding-unavailable",
  issues?: string[],
): QuestionUnderstanding {
  return {
    source: "native-neutral",
    originalQuestion: question,
    normalizedQuestion: question,
    language: null,
    isEnglish: false,
    subject: null,
    subjects: [],
    intent: null,
    intents: [],
    temporalContext: null,
    timeframe: null,
    requestedAnswerType: "general",
    temporalOrientation: "unspecified",
    referencedEvents: [],
    embeddedAssumptions: [],
    unresolvedAmbiguities: [],
    missingInformation: ["semantic understanding unavailable"],
    implicitSubjects: [],
    semanticConfidence: 0,
    uncertain: true,
    cached: false,
    fallback: true,
    reason,
    issues,
  };
}

/**
 * Language-agnostic routing gate. If the deterministic English rules already recognise a life
 * area or concrete question intent, the local engine can handle it directly. Otherwise the
 * question is sent to the multilingual understanding service before native interpretation;
 * if AI is unavailable the native engine uses a neutral contextual reading.
 * This uses no language-specific keyword dictionaries.
 */
export { detectQuestionLanguage } from "./language-detection";

export function isReliablyNonEnglishQuestion(question: string): boolean {
  const trimmed = question.trim();
  if (!trimmed || !/[\p{L}]/u.test(trimmed)) return false;
  if (hasNonLatinScript(trimmed)) return true;
  const analysis = routeQuestion(trimmed);
  const routeConfident =
    Boolean(analysis.subject) && analysis.intents.some((intent) => intent !== "general");
  const { francCode, topCode, topScore, agreementNonEnglish } = getLanguageSignals(trimmed);
  if (agreementNonEnglish) {
    if (routeConfident && trimmed.length < 40 && topScore < 0.4) return false;
    return true;
  }
  if (francCode === "eng" || francCode === "und") return false;
  if (topCode === "eng" || topCode === "und" || topCode === "crp") return false;
  if (topCode === "latin" || topCode === "mul" || topCode === "zxx") return !routeConfident;
  return !(routeConfident && trimmed.length < 40);
}

/**
 * Decide whether the UI should request multilingual understanding before native interpretation.
 * English questions stay on the native English pipeline (including the NLP.js fallback); only
 * detected non-English or non-Latin questions go to the understanding service.
 */
export function questionNeedsNormalization(question: string): boolean {
  const trimmed = question.trim();
  if (!trimmed) return false;
  if (isClearlyOutOfDomain(trimmed)) return false;
  if (hasNonLatinScript(trimmed)) return true;

  const analysis = routeQuestion(trimmed);
  const hasSubject = Boolean(analysis.subject);
  const hasSpecificIntent = analysis.intents.some((intent) => intent !== "general");
  const routeFullyRecognized = hasSubject && hasSpecificIntent;

  const { francCode, topCode, topScore, agreementNonEnglish } = getLanguageSignals(trimmed);
  if (agreementNonEnglish) {
    // Short English questions can occasionally trip the language detectors; trust a strong
    // English rule match only when the detector confidence is low and the input is short.
    if (routeFullyRecognized && trimmed.length < 40 && topScore < 0.4) return false;
    return true;
  }
  if (francCode === "eng" || francCode === "und") return false;
  if (routeFullyRecognized && trimmed.length < 40) return false;
  if (topCode === "eng" || topCode === "und" || topCode === "crp") return false;
  if (topCode === "latin" || topCode === "mul" || topCode === "zxx") {
    return !routeFullyRecognized;
  }
  return true;
}

export function isValidQuestionSubject(value: unknown): value is QuestionSubject {
  return typeof value === "string" && (QUESTION_SUBJECTS as readonly string[]).includes(value);
}

export function isValidQuestionIntent(value: unknown): value is QuestionIntent {
  return typeof value === "string" && (QUESTION_INTENTS as readonly string[]).includes(value);
}

export function sanitizeUnderstandingHint(hint: QuestionUnderstandingHint): QuestionUnderstandingHint {
  const subject = isValidQuestionSubject(hint.subject) && hint.subject !== "general" ? hint.subject : null;
  const subjects = [...new Set(
    (hint.subjects ?? []).filter((item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general"),
  )];
  if (subject && !subjects.includes(subject)) subjects.unshift(subject);
  const intent = isValidQuestionIntent(hint.intent) && hint.intent !== "general" ? hint.intent : null;
  const intents = [...new Set(
    (hint.intents ?? []).filter((item): item is QuestionIntent => isValidQuestionIntent(item) && item !== "general"),
  )];
  if (intent && !intents.includes(intent)) intents.unshift(intent);
  const implicitSubjects = [...new Set(
    (hint.implicitSubjects ?? []).filter(
      (item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general",
    ),
  )];
  const normalizedQuestion = typeof hint.normalizedQuestion === "string" ? hint.normalizedQuestion.trim() : "";
  const requestedAnswerType = isValidAnswerType(hint.requestedAnswerType) ? hint.requestedAnswerType : null;
  const temporalOrientation = isValidTemporalOrientation(hint.temporalOrientation) ? hint.temporalOrientation : null;
  const confidence =
    typeof hint.semanticConfidence === "number" && Number.isFinite(hint.semanticConfidence)
      ? Math.max(0, Math.min(1, hint.semanticConfidence))
      : null;
  const hasSemanticSignal = Boolean(subject || intent || subjects.length || intents.length || hint.temporalContext || hint.referencedEvents?.length);
  return {
    normalizedQuestion,
    subject: subject ?? (subjects[0] ?? null),
    subjects,
    intent: intent ?? (intents[0] ?? null),
    intents,
    temporalContext: typeof hint.temporalContext === "string" ? hint.temporalContext.trim().slice(0, 200) || null : null,
    timeframe: typeof hint.timeframe === "string" ? hint.timeframe.trim().slice(0, 120) || null : null,
    requestedAnswerType,
    temporalOrientation,
    referencedEvents: cleanStringList(hint.referencedEvents),
    embeddedAssumptions: cleanStringList(hint.embeddedAssumptions),
    unresolvedAmbiguities: cleanStringList(hint.unresolvedAmbiguities),
    missingInformation: cleanStringList(hint.missingInformation),
    implicitSubjects,
    semanticConfidence: confidence ?? (hasSemanticSignal ? 0.75 : 0),
    uncertain: Boolean(hint.uncertain) || (!subject && !intent && subjects.length === 0 && intents.length === 0),
  };
}
