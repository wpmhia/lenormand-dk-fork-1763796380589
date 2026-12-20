import {
  QUESTION_INTENTS,
  QUESTION_SUBJECTS,
  type QuestionIntent,
  type QuestionSubject,
} from "./schema";
import { isHypotheticalReference } from "./question-parts";
import { isValidSemanticTarget, semanticTargetFromSignals, type SemanticTarget } from "./semantic-target";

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

export const QUESTION_STAKES = ["medical", "legal", "financial"] as const;
export type QuestionStakes = (typeof QUESTION_STAKES)[number];

export type QuestionEntityType = "person" | "place" | "organization" | "other";

export interface QuestionEntity {
  text: string;
  type: QuestionEntityType;
}

/**
 * Shared structured question context. The question-understanding service produces this shape; the same validation and
 * sanitization path is used by the server parser and the browser client. It stays deliberately
 * small and domain-general: no relationship-specific flags belong here.
 */
export interface QuestionUnderstandingHint {
  /** The question normalised into English for native interpretation and the reading itself. */
  normalizedQuestion: string;
  /** Language reported by the understanding service (the native detector is used when absent). */
  language?: string | null;
  /** General-purpose target of the ask, independent of the life-domain subject. */
  semanticTarget?: SemanticTarget | null;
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
  /** General question properties used by the native engine/NLG without re-parsing text. */
  negation?: boolean;
  conditional?: boolean;
  stakes?: QuestionStakes | null;
  alternatives?: string[];
  entities?: QuestionEntity[];
  assumption?: string | null;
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

export const QUESTION_UNDERSTANDING_PROMPT_VERSION = "lenormand.question-understanding.v4";
const MAX_NORMALIZED_QUESTION_CHARS = 320;
const MAX_NORMALIZATION_OUTPUT_TOKENS = 300;

const SUBJECT_KEYS = QUESTION_SUBJECTS.filter((subject) => subject !== "general").join(", ");
const INTENT_KEYS = QUESTION_INTENTS.filter((intent) => intent !== "general").join(", ");
const ENTITY_TYPES: readonly QuestionEntityType[] = ["person", "place", "organization", "other"];

/**
 * One lightweight prompt for the only provider call in the application. It converts a question
 * in any language into the shared English question context. It never receives cards, spreads,
 * readings or instructions to interpret or answer.
 */
export const QUESTION_UNDERSTANDING_SYSTEM_PROMPT = [
  "You convert a user question in any language into validated English question context for a Lenormand card-reading app. Never answer it, mention cards or spreads, or interpret the situation.",
  "Normalise into concise idiomatic standard English (at most 45 words), preserving meaning, polarity, conditions, temporal orientation, referenced events and assumptions. Correct imperfect grammar, spelling, colloquial speech, implicit subjects, ambiguous pronouns and multiple asks; never reject a clear question just because it lacks an explicit life-area noun.",
  `Return strict JSON only with exactly these keys: language, isEnglish, normalizedQuestion, semanticTarget, subject, subjects, intent, intents, requestedAnswerType, temporalOrientation, temporalContext, timeframe, referencedEvents, implicitSubjects, embeddedAssumptions, unresolvedAmbiguities, missingInformation, semanticConfidence, uncertain, negation, conditional, stakes, alternatives, entities, assumption.`,
  `Subject keys: ${SUBJECT_KEYS}; primary first; add communication as an implicit subject when asking how to talk, respond or behave. Intent keys: ${INTENT_KEYS}; behavioral-guidance for how to react/behave, communication-guidance for how to talk/message/reply, decision only for explicit options, event-interpretation for a past event or what changed, retrospective for what can be known of the past, conditions for what must change, comparative for options, explanation only for why. Add only relevant secondary intents; relationship-dynamics only for relationship dynamics, advice only when asking what to do. Personal perception questions ('What does X think of me?', 'Does X see me as...?', 'How does X feel about me?') use emotional as primary intent (+ current when about now), not intentions or a general situation; use love as their subject when no other life area is explicit, reserving communication for messages, speech or contact; intentions is only for plans or what someone will do.`,
  "For questions starting Will/Is/Are/Does/Do/Did/Can/Could/Would use intent yes-no while keeping other relevant intents. A single proposed action ('Should I send a message?') is communication-guidance or behavioral-guidance, not decision, and must not invent 'do not ...' alternatives. Use alternatives only for options explicitly named with or/versus/which.",
  "Subject may be null for clear questions with no explicit life-area noun, such as 'what changed', temporal-context or explanation questions, without making them uncertain. Do not derive a subject from a pronoun, a generic 'what changed' question or a temporal phrase. Only 'it', 'this' or 'things' with no antecedent is uncertain with unresolvedAmbiguities. An unspecified relationship type or role is not an ambiguous person reference: when the person is clearly named or addressed, keep uncertain false and leave it out of unresolvedAmbiguities.",
  "semanticTarget is the general-purpose target of the question, independent of its life-domain subject: state for a person's general emotional or mental state ('How does X feel right now?'); person for feelings, attitude or thoughts toward a specified person ('How does X feel about me?', 'What does X think of me?'); event for feelings or thoughts about an event ('How does X feel about the car ride?'); relationship for relationship satisfaction or dynamics ('Is X satisfied with the relationship?'); action for intentions or desired actions ('What does X intend to do?'); situation otherwise. The subject only supplies life-domain context and must never change semanticTarget: a relationship-related subject does not by itself mean the question is about feelings toward the querent.",
  "When ORIGINAL QUESTION CONTEXT is supplied, use it only to resolve personal references and demonstratives (she, her, they, it, this, that) into the explicit English referent in normalizedQuestion, subject and entities; make normalizedQuestion a self-contained question about the follow-up, carry the prior subject and temporal horizon when the follow-up depends on them, and do not answer the original question or repeat unrelated context.",
  `Fields: temporalContext is the shortest event noun phrase only, without after/before/during/following prefix; timeframe is an explicit horizon; referencedEvents lists background or past events; implicitSubjects lists implied subject keys; embeddedAssumptions lists premises, not facts; unresolvedAmbiguities lists unresolved references; missingInformation only what makes an answer impossible; semanticConfidence is 0-1; uncertain is true only when meaning cannot be established; stakes is medical, legal or financial only for literal consequences; assumption is deception-suspected, loss-feared, reconciliation-hoped or success-assumed only when treated as fact; alternatives lists short English options; entities lists only explicitly named real people, places or organisations as {text,type} with type person, place, organization or other, never pronouns or generic terms like partner. requestedAnswerType is one of: ${ANSWER_TYPES.join(", ")}. temporalOrientation is one of: ${TEMPORAL_ORIENTATIONS.join(", ")} (mixed when the ask covers more than one time, e.g. now and tonight).`,
  "Never record hypothetical, conditional, imagined or merely supposed remarks by the user or a third person as referencedEvents or temporalContext; only actual background events the user treats as established belong there, and such hypothetical remarks stay conditional/assumptions. negation is true only when the main question itself negates its verb or outcome. A negative statement in background context or a separate reported clause (for example 'she has not yet replied') must not classify the whole question as negative; record that background fact in referencedEvents or embeddedAssumptions instead. conditional is true when the main ask depends on an if/whether condition or asks what happens under a condition. referencedEvents records previous actions or user-reported facts as context; keep them distinct from proposed actions and assumption.",
  "For communication questions, preserve what the user is considering: initiating contact, replying, apologising, waiting, or requesting information. Use communication-guidance for how to send, reply, apologise, wait or phrase a message; keep decision only when explicit alternatives are compared. 'Should I send her something after I misbehaved?' is communication-guidance about initiating contact, not a general decision or explanation request.",
  "Never invent facts, admissions, wrongdoing, diagnoses or third-party intentions, and never use categories outside the supplied keys.",
].join(" ");

export const MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS = MAX_NORMALIZATION_OUTPUT_TOKENS;

export function isValidAnswerType(value: unknown): value is RequestedAnswerType {
  return typeof value === "string" && (ANSWER_TYPES as readonly string[]).includes(value);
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

function cleanStringList(value: unknown, maxItems = 6, maxLength = 160): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(
    value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim().replace(/\s+/g, " ").slice(0, maxLength))
      .filter(Boolean),
  )].slice(0, maxItems);
}

export function cleanQuestionEntities(value: unknown, maxItems = 6): QuestionEntity[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: QuestionEntity[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as { text?: unknown; type?: unknown };
    if (typeof record.text !== "string") continue;
    const text = record.text.trim().replace(/\s+/g, " ").slice(0, 100);
    if (!text) continue;
    const type = typeof record.type === "string" && (ENTITY_TYPES as readonly string[]).includes(record.type)
      ? (record.type as QuestionEntityType)
      : "other";
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ text, type });
    if (out.length >= maxItems) break;
  }
  return out;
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
    semanticTarget: null,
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
    negation: false,
    conditional: false,
    stakes: null,
    alternatives: [],
    entities: [],
    assumption: null,
    cached: false,
    fallback: true,
    reason,
    issues,
  };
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
  const stakes = hint.stakes === null || hint.stakes === undefined
    ? null
    : isValidQuestionStakes(hint.stakes) ? hint.stakes : null;
  const conditionalLike =
    Boolean(hint.conditional) || isHypotheticalReference(hint.normalizedQuestion ?? "");
  const rawTemporalContext =
    typeof hint.temporalContext === "string"
      ? hint.temporalContext
          .trim()
          .replace(/^(?:after|before|during|following|since|around|until|by the time of|leading up to)\s+/i, "")
          .slice(0, 200) || null
      : null;
  const cleanedTemporalContext =
    rawTemporalContext && !isHypotheticalReference(rawTemporalContext, conditionalLike) ? rawTemporalContext : null;
  if (subjects.length > 1 && subjects.includes("decisions") && subjects.some((item) => item !== "decisions")) {
    const concrete = subjects.filter((item) => item !== "decisions");
    const primary = subject && subject !== "decisions" && concrete.includes(subject) ? subject : concrete[0] ?? null;
    subjects.splice(0, subjects.length, ...concrete);
    if (primary && subjects[0] !== primary) {
      const at = subjects.indexOf(primary);
      if (at > 0) subjects.unshift(...subjects.splice(at, 1));
    }
    return sanitizeUnderstandingHint({
      ...hint,
      subject: primary,
      subjects,
      temporalContext: cleanedTemporalContext,
    });
  }
  const assumption =
    typeof hint.assumption === "string" && hint.assumption.trim()
      ? hint.assumption.trim().slice(0, 80)
      : null;
  const cleanedReferencedEvents = cleanStringList(hint.referencedEvents).filter((item) => !isHypotheticalReference(item, conditionalLike));
  const cleanedEntities = cleanQuestionEntities(hint.entities);
  const hasSemanticSignal = Boolean(subject || intent || subjects.length || intents.length || hint.temporalContext || hint.referencedEvents?.length);
  const semanticTarget = semanticTargetFromSignals(
    {
      question: normalizedQuestion,
      intent: intent ?? (intents[0] ?? null),
      intents,
      subject: subject ?? (subjects[0] ?? null),
      subjects,
      entities: cleanedEntities,
      temporalContext: cleanedTemporalContext,
      referencedEvents: cleanedReferencedEvents,
      requestedAnswerType,
    },
    hint.semanticTarget,
  );
  return {
    normalizedQuestion,
    semanticTarget,
    subject: subject ?? (subjects[0] ?? null),
    subjects,
    intent: intent ?? (intents[0] ?? null),
    intents,
    temporalContext: cleanedTemporalContext,
    timeframe: typeof hint.timeframe === "string" ? hint.timeframe.trim().slice(0, 120) || null : null,
    requestedAnswerType,
    temporalOrientation,
    referencedEvents: cleanedReferencedEvents,
    embeddedAssumptions: cleanStringList(hint.embeddedAssumptions),
    unresolvedAmbiguities: cleanStringList(hint.unresolvedAmbiguities),
    missingInformation: cleanStringList(hint.missingInformation),
    implicitSubjects,
    semanticConfidence: confidence ?? (hasSemanticSignal ? 0.75 : 0),
    uncertain: Boolean(hint.uncertain) || (!subject && !intent && subjects.length === 0 && intents.length === 0),
    negation: Boolean(hint.negation),
    conditional: Boolean(hint.conditional),
    stakes,
    alternatives: cleanStringList(hint.alternatives, 4, 120),
    entities: cleanedEntities,
    assumption,
  };
}

export interface ParsedQuestionUnderstanding extends QuestionUnderstandingHint {
  language: string | null;
  isEnglish: boolean;
}

/**
 * Single parser/validator for the raw provider JSON. Used by the server and tests so there is
 * only one interpretation of the structured contract.
 */
export function parseQuestionUnderstandingContent(
  content: string,
): { ok: true; value: ParsedQuestionUnderstanding } | { ok: false; issues: string[] } {
  let raw = content.trim();
  if (!raw) return { ok: false, issues: ["empty-response"] };
  raw = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, issues: ["response-not-object"] };
    }
    const record = parsed as Record<string, unknown>;
    const issues: string[] = [];
    const normalizedQuestion = typeof record.normalizedQuestion === "string" ? record.normalizedQuestion.trim().replace(/\s+/g, " ") : "";
    if (!normalizedQuestion) issues.push("normalized-question-missing");
    if (normalizedQuestion.length > MAX_NORMALIZED_QUESTION_CHARS) issues.push("normalized-question-too-long");
    if (normalizedQuestion.split(/\s+/).filter(Boolean).length > 60) issues.push("normalized-question-too-long");
    if (!normalizedQuestion.endsWith("?") && /^(yes|no|maybe|probably|certainly|the cards)\b/i.test(normalizedQuestion)) {
      issues.push("normalized-question-looks-like-an-answer");
    }
    if (!/[A-Za-z]/.test(normalizedQuestion)) issues.push("normalized-question-not-English-script");

    const rawSubjects = Array.isArray(record.subjects) ? record.subjects : [];
    const rawIntents = Array.isArray(record.intents) ? record.intents : [];
    const rawImplicitSubjects = Array.isArray(record.implicitSubjects) ? record.implicitSubjects : [];
    const subject = isValidQuestionSubject(record.subject) && record.subject !== "general" ? record.subject : null;
    const subjects = [...new Set(rawSubjects.filter((item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general"))];
    const intent = isValidQuestionIntent(record.intent) && record.intent !== "general" ? record.intent : null;
    const intents = [...new Set(rawIntents.filter((item): item is QuestionIntent => isValidQuestionIntent(item) && item !== "general"))];
    const implicitSubjects = [...new Set(rawImplicitSubjects.filter((item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general"))];
    const generalSubject = record.subject === "general";
    const generalIntent = record.intent === "general";
    if (record.subject !== null && record.subject !== undefined && subject === null && !generalSubject) issues.push("invalid-subject");
    if (record.intent !== null && record.intent !== undefined && intent === null && !generalIntent) issues.push("invalid-intent");
    if (rawSubjects.some((item) => !isValidQuestionSubject(item))) issues.push("invalid-subjects");
    if (rawIntents.some((item) => !isValidQuestionIntent(item))) issues.push("invalid-intents");
    if (rawImplicitSubjects.some((item) => !isValidQuestionSubject(item) || item === "general")) issues.push("invalid-implicit-subjects");

    const requestedAnswerType =
      record.requestedAnswerType === null || record.requestedAnswerType === undefined
        ? null
        : isValidAnswerType(record.requestedAnswerType)
          ? record.requestedAnswerType
          : (issues.push("invalid-answer-type"), null);
    const temporalOrientation =
      record.temporalOrientation === null || record.temporalOrientation === undefined
        ? null
        : isValidTemporalOrientation(record.temporalOrientation)
          ? record.temporalOrientation
          : (issues.push("invalid-temporal-orientation"), null);
    if (record.semanticConfidence !== undefined && record.semanticConfidence !== null) {
      if (typeof record.semanticConfidence !== "number" || !Number.isFinite(record.semanticConfidence) || record.semanticConfidence < 0 || record.semanticConfidence > 1) {
        issues.push("invalid-semantic-confidence");
      }
    }
    if (record.negation !== undefined && record.negation !== null && typeof record.negation !== "boolean") issues.push("invalid-negation");
    if (record.conditional !== undefined && record.conditional !== null && typeof record.conditional !== "boolean") issues.push("invalid-conditional");
    if (record.stakes !== undefined && record.stakes !== null && !isValidQuestionStakes(record.stakes)) issues.push("invalid-stakes");
    if (record.semanticTarget !== undefined && record.semanticTarget !== null && !isValidSemanticTarget(record.semanticTarget)) issues.push("invalid-semantic-target");
    if (record.alternatives !== undefined && record.alternatives !== null && !Array.isArray(record.alternatives)) issues.push("invalid-alternatives");
    if (record.entities !== undefined && record.entities !== null && !Array.isArray(record.entities)) issues.push("invalid-entities");
    if (issues.length) return { ok: false, issues };

    const hint = sanitizeUnderstandingHint({
      normalizedQuestion,
      semanticTarget: isValidSemanticTarget(record.semanticTarget) ? record.semanticTarget : null,
      subject,
      subjects,
      intent,
      intents,
      temporalContext: typeof record.temporalContext === "string" ? record.temporalContext : null,
      timeframe: typeof record.timeframe === "string" ? record.timeframe : null,
      requestedAnswerType,
      temporalOrientation,
      referencedEvents: Array.isArray(record.referencedEvents) ? record.referencedEvents as string[] : [],
      implicitSubjects,
      embeddedAssumptions: Array.isArray(record.embeddedAssumptions) ? record.embeddedAssumptions as string[] : [],
      unresolvedAmbiguities: Array.isArray(record.unresolvedAmbiguities) ? record.unresolvedAmbiguities as string[] : [],
      missingInformation: Array.isArray(record.missingInformation) ? record.missingInformation as string[] : [],
      semanticConfidence:
        typeof record.semanticConfidence === "number" && Number.isFinite(record.semanticConfidence)
          ? record.semanticConfidence
          : undefined,
      uncertain: typeof record.uncertain === "boolean" ? record.uncertain : false,
      negation: typeof record.negation === "boolean" ? record.negation : false,
      conditional: typeof record.conditional === "boolean" ? record.conditional : false,
      stakes: isValidQuestionStakes(record.stakes) ? record.stakes : null,
      alternatives: Array.isArray(record.alternatives) ? record.alternatives as string[] : [],
      entities: Array.isArray(record.entities) ? record.entities as QuestionUnderstandingHint["entities"] : [],
      assumption: typeof record.assumption === "string" ? record.assumption : null,
    });
    return {
      ok: true,
      value: {
        language: typeof record.language === "string" ? record.language.trim().slice(0, 40) || null : null,
        isEnglish: typeof record.isEnglish === "boolean" ? record.isEnglish : false,
        ...hint,
      },
    };
  } catch {
    return { ok: false, issues: ["response-not-json"] };
  }
}

/** Validate a server QuestionUnderstanding response on the browser using the shared schema. */
export function parseQuestionUnderstandingResponse(
  question: string,
  data: unknown,
): QuestionUnderstanding | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  if (record.source !== "ai" || typeof record.normalizedQuestion !== "string") return null;
  const normalizedQuestion = record.normalizedQuestion.trim();
  if (!normalizedQuestion) return null;
  const hint = sanitizeUnderstandingHint({
    normalizedQuestion,
    semanticTarget: isValidSemanticTarget(record.semanticTarget) ? record.semanticTarget : null,
    subject: isValidQuestionSubject(record.subject) && record.subject !== "general" ? record.subject : null,
    subjects: Array.isArray(record.subjects)
      ? record.subjects.filter((item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general")
      : [],
    intent: isValidQuestionIntent(record.intent) && record.intent !== "general" ? record.intent : null,
    intents: Array.isArray(record.intents)
      ? record.intents.filter((item): item is QuestionIntent => isValidQuestionIntent(item) && item !== "general")
      : [],
    temporalContext: typeof record.temporalContext === "string" ? record.temporalContext : null,
    timeframe: typeof record.timeframe === "string" ? record.timeframe : null,
    requestedAnswerType: record.requestedAnswerType as RequestedAnswerType | null | undefined,
    temporalOrientation: record.temporalOrientation as TemporalOrientation | null | undefined,
    referencedEvents: record.referencedEvents as string[] | undefined,
    implicitSubjects: record.implicitSubjects as QuestionSubject[] | undefined,
    embeddedAssumptions: record.embeddedAssumptions as string[] | undefined,
    unresolvedAmbiguities: record.unresolvedAmbiguities as string[] | undefined,
    missingInformation: record.missingInformation as string[] | undefined,
    semanticConfidence: typeof record.semanticConfidence === "number" ? record.semanticConfidence : undefined,
    uncertain: typeof record.uncertain === "boolean" ? record.uncertain : false,
    negation: typeof record.negation === "boolean" ? record.negation : false,
    conditional: typeof record.conditional === "boolean" ? record.conditional : false,
    stakes: isValidQuestionStakes(record.stakes) ? record.stakes : null,
    alternatives: Array.isArray(record.alternatives) ? record.alternatives as string[] : [],
    entities: Array.isArray(record.entities) ? record.entities as QuestionEntity[] : [],
    assumption: typeof record.assumption === "string" ? record.assumption : null,
  });
  return {
    source: "ai",
    originalQuestion: question,
    normalizedQuestion: hint.normalizedQuestion,
    semanticTarget: hint.semanticTarget ?? null,
    language: typeof record.language === "string" ? record.language : null,
    isEnglish: typeof record.isEnglish === "boolean" ? record.isEnglish : false,
    subject: hint.subject ?? null,
    subjects: hint.subjects,
    intent: hint.intent ?? null,
    intents: hint.intents,
    temporalContext: hint.temporalContext ?? null,
    timeframe: hint.timeframe ?? null,
    requestedAnswerType: hint.requestedAnswerType ?? null,
    temporalOrientation: hint.temporalOrientation ?? null,
    referencedEvents: hint.referencedEvents ?? [],
    embeddedAssumptions: hint.embeddedAssumptions ?? [],
    unresolvedAmbiguities: hint.unresolvedAmbiguities ?? [],
    missingInformation: hint.missingInformation ?? [],
    implicitSubjects: hint.implicitSubjects ?? [],
    semanticConfidence: hint.semanticConfidence ?? 0,
    uncertain: Boolean(hint.uncertain),
    negation: Boolean(hint.negation),
    conditional: Boolean(hint.conditional),
    stakes: hint.stakes ?? null,
    alternatives: hint.alternatives ?? [],
    entities: hint.entities ?? [],
    assumption: hint.assumption ?? null,
    cached: Boolean(record.cached),
    fallback: Boolean(record.fallback),
    reason: typeof record.reason === "string" ? record.reason : undefined,
    issues: Array.isArray(record.issues) ? record.issues.filter((item): item is string => typeof item === "string") : undefined,
    meta: typeof record.meta === "object" && record.meta !== null ? (record.meta as QuestionUnderstandingMeta) : undefined,
  };
}
