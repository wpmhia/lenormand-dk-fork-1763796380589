import {
  QUESTION_INTENTS,
  QUESTION_SUBJECTS,
  type QuestionIntent,
  type QuestionSubject,
} from "./schema";
import { franc } from "franc-min";
import LanguageDetect from "languagedetect";
import { isClearlyOutOfDomain, routeQuestion } from "./question-router";

export interface QuestionUnderstandingHint {
  /** The question normalised into English for native interpretation and the reading itself. */
  normalizedQuestion: string;
  subject: QuestionSubject | null;
  subjects: QuestionSubject[];
  intent: QuestionIntent | null;
  intents: QuestionIntent[];
  temporalContext?: string | null;
  timeframe?: string | null;
  /** True when the question could not be classified confidently; use neutral contextual reading. */
  uncertain?: boolean;
}

export interface QuestionUnderstandingMeta {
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
const NON_LATIN_SCRIPT = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;
const languageDetector = new LanguageDetect();
languageDetector.setLanguageType("iso3");

function languageSignals(question: string): {
  francCode: string;
  topCode: string | null;
  topScore: number;
  agreementNonEnglish: boolean;
} {
  let francCode = "und";
  try {
    francCode = franc(question, { minLength: 3 });
  } catch {
    francCode = "und";
  }
  let topCode: string | null = null;
  let topScore = 0;
  try {
    const top = languageDetector.detect(question, 1)[0];
    topCode = top?.[0] ?? null;
    topScore = top?.[1] ?? 0;
  } catch {
    topCode = null;
  }
  const agreementNonEnglish =
    francCode !== "eng" &&
    francCode !== "und" &&
    topCode === francCode &&
    topCode !== "eng";
  return { francCode, topCode, topScore, agreementNonEnglish };
}

export function detectQuestionLanguage(question: string): string {
  const trimmed = question.trim();
  if (!/[\p{L}]/u.test(trimmed)) return "und";
  if (NON_LATIN_SCRIPT.test(trimmed)) return "non-latin";
  return languageSignals(trimmed).francCode;
}

const NON_ENGLISH_TOP_CODES = new Set(["und", "latin", "lat", "crp", "mul", "zxx"]);

/**
 * Conservative check used by the native fallback: only skip the English NLP.js classifier when
 * independent general-purpose language signals agree the text is non-English (or it uses a
 * non-Latin script). This avoids maintaining any per-language keyword dictionaries.
 */
export function isReliablyNonEnglishQuestion(question: string): boolean {
  const trimmed = question.trim();
  if (!trimmed || !/[\p{L}]/u.test(trimmed)) return false;
  if (NON_LATIN_SCRIPT.test(trimmed)) return true;
  const analysis = routeQuestion(trimmed);
  const routeConfident =
    Boolean(analysis.subject) && analysis.intents.some((intent) => intent !== "general");
  const { francCode, topCode, topScore, agreementNonEnglish } = languageSignals(trimmed);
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
  if (NON_LATIN_SCRIPT.test(trimmed)) return true;

  const analysis = routeQuestion(trimmed);
  const hasSubject = Boolean(analysis.subject);
  const hasSpecificIntent = analysis.intents.some((intent) => intent !== "general");
  const routeFullyRecognized = hasSubject && hasSpecificIntent;

  const { francCode, topCode, topScore, agreementNonEnglish } = languageSignals(trimmed);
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
  const normalizedQuestion = typeof hint.normalizedQuestion === "string" ? hint.normalizedQuestion.trim() : "";
  return {
    normalizedQuestion,
    subject: subject ?? (subjects[0] ?? null),
    subjects,
    intent: intent ?? (intents[0] ?? null),
    intents,
    temporalContext: typeof hint.temporalContext === "string" ? hint.temporalContext : null,
    timeframe: typeof hint.timeframe === "string" ? hint.timeframe : null,
    uncertain: Boolean(hint.uncertain) || (!subject && !intent && subjects.length === 0 && intents.length === 0),
  };
}
