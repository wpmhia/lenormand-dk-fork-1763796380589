import {
  QUESTION_INTENTS,
  QUESTION_SUBJECTS,
  type QuestionIntent,
  type QuestionSubject,
  type SemanticRoles,
} from "./schema";
import { isValidSemanticTarget, type SemanticTarget } from "./semantic-target";

export const MODALITIES = [
  "factual",
  "prediction",
  "possibility",
  "decision",
  "recommendation",
  "conditional",
  "hypothetical",
  "other",
] as const;
export type Modality = (typeof MODALITIES)[number];

export const TEMPORAL_ORIENTATIONS = [
  "past",
  "present",
  "future",
  "mixed",
  "unspecified",
] as const;
export type TemporalOrientation = (typeof TEMPORAL_ORIENTATIONS)[number];

export const QUESTION_STAKES = ["medical", "legal", "financial"] as const;
export type QuestionStakes = (typeof QUESTION_STAKES)[number];

export const ASSUMPTIONS = [
  "deception-suspected",
  "loss-feared",
  "reconciliation-hoped",
  "success-assumed",
] as const;
export type QuestionAssumption = (typeof ASSUMPTIONS)[number];

export const PROPOSITION_DESIRABILITIES = ["desirable", "undesirable", "neutral"] as const;
export type PropositionDesirability = (typeof PROPOSITION_DESIRABILITIES)[number];

/**
 * Minimal shared question context. DeepSeek Flash is the sole authority for this contract;
 * the native engine consumes only these fields (and internal native derivations) without
 * reconstructing meaning from question keywords. The same parser is used on the server and
 * in the browser.
 */
export interface QuestionUnderstandingHint {
  /** The question normalised into concise English for native interpretation. */
  normalizedQuestion: string;
  subject?: QuestionSubject | null;
  intent?: QuestionIntent | null;

  /** Additional life areas only when the question explicitly combines more than one. */
  subjects?: QuestionSubject[];
  semanticTarget?: SemanticTarget | null;
  semanticRoles?: SemanticRoles | null;
  negation?: boolean;
  conditional?: boolean;
  modality?: Modality | null;
  temporalOrientation?: TemporalOrientation | null;
  temporalContext?: string | null;
  timeframe?: string | null;
  alternatives?: string[];
  propositionDesirability?: PropositionDesirability | null;
  assumption?: QuestionAssumption | null;
  stakes?: QuestionStakes | null;
}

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
  issues?: string[];
  providerStatus?: number | null;
  failureCategory?: string | null;
  finishReason?: string | null;
  validationFailed?: boolean;
  providerFailed?: boolean;
}

export interface QuestionUnderstanding extends QuestionUnderstandingHint {
  source: "ai" | "native-neutral";
  originalQuestion: string;
  cached: boolean;
  fallback: boolean;
  reason?: string;
  issues?: string[];
  meta?: QuestionUnderstandingMeta;
}

export const QUESTION_UNDERSTANDING_PROMPT_VERSION = "lenormand.question-understanding.v23";
const MAX_NORMALIZED_QUESTION_CHARS = 400;
export const MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS = 300;
export const QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE =
  "Question understanding is temporarily unavailable. Please try again.";

const SUBJECT_KEYS = QUESTION_SUBJECTS.join(", ");
const INTENT_KEYS = QUESTION_INTENTS.join(", ");

/**
 * The single question-understanding prompt. It trusts the model's multilingual competence:
 * no grammar tables, name lists, regression examples or repeated representation constraints.
 */
export const QUESTION_UNDERSTANDING_SYSTEM_PROMPT = [
  "JSON only. Convert question; never answer/interpret. Preserve meaning,names,polarity,modality,conditions,time. normalizedQuestion: concise English; omit if already English.",
  `If clear:subject(${QUESTION_SUBJECTS.filter((item) => item !== "general").join("|")});subjects[] if multiple;intent(yes-no|prediction|current|emotional|intentions|obstacles|opportunities|explanation|timing|advice|decision|conditions|communication-guidance|behavioral-guidance).`,
  "Optional if present:semanticTarget(state|person|event|relationship|action|situation);semanticRoles(actor,recipient,action,outcome);negation;conditional;modality;temporalOrientation(past|present|future|mixed);temporalContext;timeframe;alternatives[];propositionDesirability.",
  "Omit absent/obvious/null fields; JSON<45 tokens. Follow-up resolves references only; new question.",
].join(" ");

export function isValidModality(value: unknown): value is Modality {
  return typeof value === "string" && (MODALITIES as readonly string[]).includes(value);
}
export function isValidTemporalOrientation(value: unknown): value is TemporalOrientation {
  return typeof value === "string" && (TEMPORAL_ORIENTATIONS as readonly string[]).includes(value);
}
export function isValidQuestionSubject(value: unknown): value is QuestionSubject {
  return typeof value === "string" && (QUESTION_SUBJECTS as readonly string[]).includes(value);
}
export function isValidQuestionIntent(value: unknown): value is QuestionIntent {
  return typeof value === "string" && (QUESTION_INTENTS as readonly string[]).includes(value);
}
export function isValidQuestionStakes(value: unknown): value is QuestionStakes {
  return typeof value === "string" && (QUESTION_STAKES as readonly string[]).includes(value);
}
export function isValidPropositionDesirability(value: unknown): value is PropositionDesirability {
  return typeof value === "string" && (PROPOSITION_DESIRABILITIES as readonly string[]).includes(value);
}
export function isValidAssumption(value: unknown): value is QuestionAssumption {
  return typeof value === "string" && (ASSUMPTIONS as readonly string[]).includes(value);
}

function cleanString(value: unknown, maxLength = 200): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed ? trimmed.slice(0, maxLength) : null;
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

function cleanSemanticRoles(value: unknown): SemanticRoles | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const read = (key: string) => cleanString(record[key], 160);
  const roles = {
    actor: read("actor"),
    recipient: read("recipient"),
    action: read("action"),
    purpose: read("purpose"),
    temporalContext: read("temporalContext"),
    outcome: read("outcome"),
  };
  const present = Object.fromEntries(Object.entries(roles).filter(([, item]) => item !== null));
  return Object.keys(present).length ? (present as SemanticRoles) : null;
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
    subject: null,
    intent: null,
    cached: false,
    fallback: true,
    reason,
    issues,
  };
}

export interface ParsedQuestionUnderstanding extends QuestionUnderstandingHint {}

export interface QuestionUnderstandingValidation {
  issues: string[];
}

/**
 * Minimal structural validation. Only at least one recognised field is required; normalizedQuestion,
 * subject, intent and all other fields are optional and default locally when absent. Invalid
 * enum/type values are rejected.
 */
export function validateQuestionUnderstandingRecord(record: Record<string, unknown>): string[] {
  const issues: string[] = [];
  const hasOwn = (key: string) => Object.prototype.hasOwnProperty.call(record, key);

  const recognizedKeys = [
    "normalizedQuestion", "subject", "subjects", "intent", "semanticTarget", "semanticRoles",
    "negation", "conditional", "modality", "temporalOrientation", "temporalContext", "timeframe",
    "alternatives", "propositionDesirability", "assumption", "stakes",
  ];
  if (!recognizedKeys.some((key) => hasOwn(key) && record[key] !== undefined && record[key] !== null)) {
    issues.push("missing-normalizedQuestion");
  } else if (
    hasOwn("normalizedQuestion") &&
    (typeof record.normalizedQuestion !== "string" || !record.normalizedQuestion.trim())
  ) {
    issues.push("invalid-normalizedQuestion");
  }
  for (const key of ["subject", "intent"]) {
    if (!hasOwn(key) || record[key] === null) continue;
    if (typeof record[key] !== "string") {
      issues.push(`invalid-${key}`);
      continue;
    }
    if (key === "subject" && !isValidQuestionSubject(record[key])) issues.push("invalid-subject");
    if (key === "intent" && !isValidQuestionIntent(record[key])) issues.push("invalid-intent");
  }

  if (hasOwn("subjects")) {
    if (!Array.isArray(record.subjects) || !record.subjects.every(isValidQuestionSubject)) {
      issues.push("invalid-subjects");
    }
  }
  if (hasOwn("semanticTarget") && record.semanticTarget !== null && !isValidSemanticTarget(record.semanticTarget)) {
    issues.push("invalid-semanticTarget");
  }
  if (hasOwn("semanticRoles") && record.semanticRoles !== null) {
    const roles = record.semanticRoles;
    if (!roles || typeof roles !== "object" || Array.isArray(roles)) {
      issues.push("invalid-semanticRoles");
    } else {
      for (const key of ["actor", "recipient", "action", "purpose", "temporalContext", "outcome"]) {
        const value = (roles as Record<string, unknown>)[key];
        if (value !== undefined && value !== null && typeof value !== "string") {
          issues.push(`invalid-semanticRoles-${key}`);
        }
      }
    }
  }
  for (const key of ["negation", "conditional"]) {
    if (hasOwn(key) && typeof record[key] !== "boolean") issues.push(`invalid-${key}`);
  }
  if (hasOwn("modality") && record.modality !== null && !isValidModality(record.modality)) {
    issues.push("invalid-modality");
  }
  if (
    hasOwn("temporalOrientation") &&
    record.temporalOrientation !== null &&
    !isValidTemporalOrientation(record.temporalOrientation)
  ) {
    issues.push("invalid-temporalOrientation");
  }
  for (const key of ["temporalContext", "timeframe"]) {
    if (hasOwn(key) && record[key] !== null && typeof record[key] !== "string") issues.push(`invalid-${key}`);
  }
  if (hasOwn("alternatives") && !Array.isArray(record.alternatives)) issues.push("invalid-alternatives");
  if (hasOwn("alternatives") && Array.isArray(record.alternatives) && !record.alternatives.every((item) => typeof item === "string")) {
    issues.push("invalid-alternatives");
  }
  if (
    hasOwn("propositionDesirability") &&
    record.propositionDesirability !== null &&
    !isValidPropositionDesirability(record.propositionDesirability)
  ) {
    issues.push("invalid-propositionDesirability");
  }
  if (hasOwn("assumption") && record.assumption !== null && !isValidAssumption(record.assumption)) {
    issues.push("invalid-assumption");
  }
  if (hasOwn("stakes") && record.stakes !== null && !isValidQuestionStakes(record.stakes)) {
    issues.push("invalid-stakes");
  }
  return [...new Set(issues)];
}

/**
 * Canonicalise harmless representation drift (a scalar wrapped in a single-element array,
 * case/whitespace in enum keys) without deriving meaning from question text.
 */
export function canonicalizeQuestionUnderstandingRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...record };
  const required = ["normalizedQuestion", "subject", "intent"];
  for (const key of required) {
    if (Array.isArray(next[key])) {
      next[key] = next[key].find((item: unknown) => typeof item === "string" && item.trim()) ?? null;
    }
  }
  if (typeof next.normalizedQuestion === "string") next.normalizedQuestion = next.normalizedQuestion.trim();
  for (const key of ["subject", "intent", "semanticTarget", "modality", "temporalOrientation", "propositionDesirability", "assumption", "stakes"]) {
    if (typeof next[key] === "string") next[key] = (next[key] as string).trim().toLowerCase();
  }
  if (next.subject === "general") next.subject = null;
  if (next.intent === "general") next.intent = null;
  const subjectAliases: Record<string, string> = { relationship: "love", relationships: "love", romance: "love", career_job: "career" };
  if (typeof next.subject === "string" && subjectAliases[next.subject]) next.subject = subjectAliases[next.subject];
  if (
    next.temporalOrientation === "current" ||
    next.temporalOrientation === "now" ||
    next.temporalOrientation === "ongoing"
  ) {
    next.temporalOrientation = "present";
  }
  if (
    typeof next.temporalOrientation === "string" &&
    (next.temporalOrientation.includes("to") || next.temporalOrientation.includes("/"))
  ) {
    next.temporalOrientation = "mixed";
  }
  const modalityAliases: Record<string, string> = {
    should: "recommendation",
    advice: "recommendation",
    can: "possibility",
    could: "possibility",
    might: "possibility",
    may: "possibility",
    will: "prediction",
    would: "prediction",
    probability: "possibility",
    probable: "possibility",
    likely: "possibility",
  };
  if (typeof next.modality === "string" && modalityAliases[next.modality]) {
    next.modality = modalityAliases[next.modality];
  }
  if (Array.isArray(next.subjects)) {
    next.subjects = [
      ...new Set(
        next.subjects
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim().toLowerCase())
          .filter((item) => item && item !== "general"),
      ),
    ];
  }
  return next;
}

function compactHint(record: Record<string, unknown>, fallbackQuestion = ""): ParsedQuestionUnderstanding {
  const normalized =
    typeof record.normalizedQuestion === "string" && record.normalizedQuestion.trim()
      ? record.normalizedQuestion
      : fallbackQuestion;
  const hint: ParsedQuestionUnderstanding = {
    normalizedQuestion: String(normalized).trim().replace(/\s+/g, " ").slice(0, MAX_NORMALIZED_QUESTION_CHARS),
    subject: isValidQuestionSubject(record.subject) && record.subject !== "general" ? record.subject : null,
    intent: isValidQuestionIntent(record.intent) && record.intent !== "general" ? record.intent : null,
  };
  if (Array.isArray(record.subjects)) {
    const additional = [...new Set(
      record.subjects.filter(
        (item): item is QuestionSubject =>
          isValidQuestionSubject(item) && item !== "general" && item !== hint.subject,
      ),
    )];
    if (additional.length) hint.subjects = additional;
  }
  if (isValidSemanticTarget(record.semanticTarget)) hint.semanticTarget = record.semanticTarget;
  const roles = cleanSemanticRoles(record.semanticRoles);
  if (roles) hint.semanticRoles = roles;
  if (record.negation === true) hint.negation = true;
  if (record.conditional === true) hint.conditional = true;
  if (isValidModality(record.modality)) hint.modality = record.modality;
  if (isValidTemporalOrientation(record.temporalOrientation)) hint.temporalOrientation = record.temporalOrientation;
  const temporalContext = cleanString(record.temporalContext, 200);
  if (temporalContext) hint.temporalContext = temporalContext;
  const timeframe = cleanString(record.timeframe, 120);
  if (timeframe) hint.timeframe = timeframe;
  const alternatives = cleanStringList(record.alternatives, 4, 120);
  if (alternatives.length >= 2) hint.alternatives = alternatives;
  if (isValidPropositionDesirability(record.propositionDesirability) && record.propositionDesirability !== "neutral") {
    hint.propositionDesirability = record.propositionDesirability;
  }
  if (isValidAssumption(record.assumption)) hint.assumption = record.assumption;
  if (isValidQuestionStakes(record.stakes)) hint.stakes = record.stakes;
  return hint;
}

/** Single parser/validator for the raw provider JSON. */
export function parseQuestionUnderstandingContent(
  content: string,
  fallbackQuestion = "",
): { ok: true; value: ParsedQuestionUnderstanding } | { ok: false; issues: string[] } {
  let raw = content.trim();
  if (!raw) return { ok: false, issues: ["empty-response"] };
  raw = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, issues: ["response-not-json"] };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, issues: ["response-not-object"] };
  }
  const record = canonicalizeQuestionUnderstandingRecord(parsed as Record<string, unknown>);
  const issues = validateQuestionUnderstandingRecord(record);
  if (issues.length) return { ok: false, issues };
  return { ok: true, value: compactHint(record, fallbackQuestion) };
}

/** Validate a server QuestionUnderstanding response on the browser using the same contract. */
export function parseQuestionUnderstandingResponse(
  question: string,
  data: unknown,
): QuestionUnderstanding | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const record = canonicalizeQuestionUnderstandingRecord(data as Record<string, unknown>);
  if (record.source !== "ai") return null;
  const issues = validateQuestionUnderstandingRecord(record);
  if (issues.length) return null;
  const hint = compactHint(record, question);
  return {
    source: "ai",
    originalQuestion: question,
    ...hint,
    cached: Boolean(record.cached),
    fallback: Boolean(record.fallback),
    reason: typeof record.reason === "string" ? record.reason : undefined,
    issues: Array.isArray(record.issues)
      ? record.issues.filter((item): item is string => typeof item === "string")
      : undefined,
    meta: typeof record.meta === "object" && record.meta !== null
      ? (record.meta as QuestionUnderstandingMeta)
      : undefined,
  };
}
