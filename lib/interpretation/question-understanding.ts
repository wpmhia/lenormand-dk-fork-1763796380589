import {
  QUESTION_INTENTS,
  QUESTION_SUBJECTS,
  type QuestionIntent,
  type QuestionSubject,
} from "./schema";
import { routeQuestion } from "./question-router";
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

export const QUESTION_UNDERSTANDING_PROMPT_VERSION = "lenormand.question-understanding.v3";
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
  "You convert a user question in any language into validated English question context for a Lenormand card-reading app.",
  "Normalise the question into concise idiomatic standard English (at most 45 words), using correct auxiliaries, articles and prepositions and translating the meaning rather than word-for-word, while preserving intent, polarity, conditions, temporal orientation, referenced events and assumptions. For example, use the natural English pattern 'What does X think of me?' rather than a literal word-order transfer. Handle imperfect grammar, spelling, colloquial speech, implicit subjects, ambiguous pronouns and multiple asks; never reject a clear question just because it lacks an explicit life-area noun. Do not answer the question, mention cards or spread, or interpret the situation.",
  `Return strict JSON only, no markdown or explanation, with exactly these keys: language, isEnglish, normalizedQuestion, subject, subjects, intent, intents, requestedAnswerType, temporalOrientation, temporalContext, timeframe, referencedEvents, implicitSubjects, embeddedAssumptions, unresolvedAmbiguities, missingInformation, semanticConfidence, uncertain, negation, conditional, stakes, alternatives, entities, assumption.`,
  `Use only these subject keys: ${SUBJECT_KEYS}. Put the primary first; include communication as an implicit subject when the wording asks how to talk, respond or behave.`,
  `Use only these intent keys: ${INTENT_KEYS}. Prefer behavioral-guidance for how to react/behave, communication-guidance for how to talk/message/reply, decision only when the question explicitly compares options, event-interpretation for a past event or what changed after an event, retrospective for what can be known about the past, conditions for what must change, comparative for comparing options, explanation only for why something is so. Add only directly relevant secondary intents; relationship-dynamics only for questions about relationship dynamics, advice only when asking what to do. Questions about how someone perceives, views or feels about the user (for example 'What does X think of me?', 'Does X see me as...?', 'How does X feel about me?') are personal perception questions: use emotional as the primary intent with current when asked about now or the present; use intentions only for what someone plans or will do, not for personal perception, and do not reduce such questions to a general situation reading.`,
  "Write normalizedQuestion as a direct standard-English equivalent of the source meaning. Do not add interpretation or synonyms; preserve explicit words. For any question beginning Will/Is/Are/Does/Do/Did/Can/Could/Would, make intent yes-no (other relevant intents stay in intents). A single proposed action such as 'Should I send a message?' uses communication-guidance or behavioral-guidance, not decision, and must not invent 'do not ...' alternatives. Use alternatives only for options explicitly named with or/versus/which.",
  "Do not assign a life-area subject from an unresolved pronoun, a generic 'what changed' question, or a temporal phrase. If the question only says 'it', 'this' or 'things' with no antecedent, keep subject null and subjects empty and set uncertain true with unresolvedAmbiguities; never guess a life area. Temporal context words such as car/visit/trip must not create a travel subject. An unspecified relationship type or role (for example whether the person is a partner, friend or relative) is not an ambiguous person reference: when the person is clearly named or addressed, keep uncertain false and do not put the relationship type in unresolvedAmbiguities.",
  "temporalContext is the shortest event noun phrase only, with no after/before/during/following prefix (put the full reference in referencedEvents). Translate event phrases literally and consistently. timeframe is only an explicit horizon stated in the question.",
  `requestedAnswerType is one of: ${ANSWER_TYPES.join(", ")}.`,
  `temporalOrientation is one of: ${TEMPORAL_ORIENTATIONS.join(", ")}. temporalContext is a short event/period phrase when stated; timeframe is the explicit horizon when stated; referencedEvents lists past events the question refers back to.`,
  "implicitSubjects are subject keys implied by the wording; embeddedAssumptions are assumptions carried by the question, not facts; unresolvedAmbiguities are unresolved references; missingInformation is only information without which a meaningful answer is impossible. semanticConfidence is 0 to 1; uncertain is true only when the intended meaning cannot be established.",
  "negation is true only when the main question itself negates the verb or outcome being asked about. A negative statement in background context or a separate reported clause (for example 'she has not yet replied' after the question) must not classify the whole question as negative; record that background fact in referencedEvents or embeddedAssumptions instead. conditional is true when the main question depends on an if/whether/condition or asks what happens under a condition. stakes is medical, legal or financial only for literal health, legal or consequential financial decisions, otherwise null.",
  "Temporal orientation follows the main ask: mixed when the question asks about more than one time perspective (for example what is happening now and what she will still do tonight). referencedEvents records previous actions or user-reported facts as context; keep them distinct from proposed actions and from assumptions. Put user-reported facts and background facts in referencedEvents or embeddedAssumptions, and reserve assumption for the four listed premise flags.",
  "For communication questions, preserve what the user is actually considering: initiating contact, replying, apologising, waiting, or requesting information. Use communication-guidance for how to send, reply, apologise, wait or phrase a message; keep decision only when explicit alternatives are compared. A single question such as 'Should I send her something after I misbehaved?' is communication-guidance about initiating contact, not a general decision or an explanation request.",
  "alternatives lists short English option phrases when the question compares or chooses between options, otherwise []. entities lists explicitly named real people, places or organisations as {text,type} with type person, place, organization or other, otherwise []. assumption is deception-suspected, loss-feared, reconciliation-hoped or success-assumed only when the question treats that premise as fact, otherwise null.",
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

export { detectQuestionLanguage } from "./language-detection";

/**
 * Fallback guard used only when the understanding service is unavailable. A confident English
 * local classification overrides the short-text language detectors' false positives, while
 * genuine non-Latin or non-English input stays on the neutral native path.
 */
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
  const cleanedTemporalContext =
    typeof hint.temporalContext === "string"
      ? hint.temporalContext
          .trim()
          .replace(/^(?:after|before|during|following|since|around|until|by the time of|leading up to)\s+/i, "")
          .slice(0, 200) || null
      : null;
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
  const hasSemanticSignal = Boolean(subject || intent || subjects.length || intents.length || hint.temporalContext || hint.referencedEvents?.length);
  return {
    normalizedQuestion,
    subject: subject ?? (subjects[0] ?? null),
    subjects,
    intent: intent ?? (intents[0] ?? null),
    intents,
    temporalContext: cleanedTemporalContext,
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
    negation: Boolean(hint.negation),
    conditional: Boolean(hint.conditional),
    stakes,
    alternatives: cleanStringList(hint.alternatives, 4, 120),
    entities: cleanQuestionEntities(hint.entities),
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
    if (record.subject !== null && record.subject !== undefined && subject === null) issues.push("invalid-subject");
    if (record.intent !== null && record.intent !== undefined && intent === null) issues.push("invalid-intent");
    if (rawSubjects.some((item) => !isValidQuestionSubject(item) || item === "general")) issues.push("invalid-subjects");
    if (rawIntents.some((item) => !isValidQuestionIntent(item) || item === "general")) issues.push("invalid-intents");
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
    if (record.alternatives !== undefined && record.alternatives !== null && !Array.isArray(record.alternatives)) issues.push("invalid-alternatives");
    if (record.entities !== undefined && record.entities !== null && !Array.isArray(record.entities)) issues.push("invalid-entities");
    if (issues.length) return { ok: false, issues };

    const hint = sanitizeUnderstandingHint({
      normalizedQuestion,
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
