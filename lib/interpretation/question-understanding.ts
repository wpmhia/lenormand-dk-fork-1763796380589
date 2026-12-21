import {
  QUESTION_INTENTS,
  QUESTION_SUBJECTS,
  type QuestionDesirability,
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
  isEnglish?: boolean;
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
  isProposition?: boolean;
  propositionDesirability?: QuestionDesirability | null;
  propositionConcepts?: string[];
  actionPhrase?: string | null;
  semanticRoles?: import("./schema").SemanticRoles | null;
  /** Optional flat role aliases accepted for older callers; normalized into semanticRoles. */
  actor?: string | null;
  recipient?: string | null;
  action?: string | null;
  purpose?: string | null;
  outcome?: string | null;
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
  providerStatus?: number | null;
  failureCategory?: string | null;
  finishReason?: string | null;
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

export const QUESTION_UNDERSTANDING_PROMPT_VERSION = "lenormand.question-understanding.v15";
const MAX_NORMALIZED_QUESTION_CHARS = 320;
// Measured DeepSeek responses: simple questions use ~200-205 completion tokens; complex
// 29-field questions used ~384-417 before compact-JSON output discipline and ~300-321 after it.
// Keep a hard ceiling well above the measured p95.
const MAX_NORMALIZATION_OUTPUT_TOKENS = 1000;
export const QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE =
  "Question understanding is temporarily unavailable. Please try again.";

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
  "Preserve the speaker's intended meaning, register, idioms, euphemisms, negation, modality and temporal orientation; never sanitize or substitute a lookalike English idiom. Use sentence grammar (separable verbs, transitivity, reflexivity, case) to resolve meaning: an arousal/excitement verb with a person as direct object is causal ('turns that person on'), not an intransitive emotion ('is upset') or vague activity ('is up to'). Use subject attraction for romantic or sexual desire, arousal, fantasy and intimacy even when phrased indirectly or euphemistically.",
  "Normalise into concise idiomatic standard English (at most 45 words), preserving meaning, polarity, conditions, temporal orientation, referenced events and assumptions. Correct imperfect grammar, spelling, colloquial speech, implicit subjects, ambiguous pronouns and multiple asks; never reject a clear question just because it lacks an explicit life-area noun.",
  `Return strict JSON only with exactly these keys: language, isEnglish, normalizedQuestion, semanticTarget, subject, subjects, intent, intents, requestedAnswerType, semanticRoles, isProposition, propositionDesirability, propositionConcepts, actionPhrase, temporalOrientation, temporalContext, timeframe, referencedEvents, implicitSubjects, embeddedAssumptions, unresolvedAmbiguities, missingInformation, semanticConfidence, uncertain, negation, conditional, stakes, alternatives, entities, assumption.`,
  `Subject keys: ${SUBJECT_KEYS}; primary first; add communication as an implicit subject when asking how to talk, respond or behave. Intent keys: ${INTENT_KEYS}; behavioral-guidance for how to react/behave, communication-guidance for how to talk/message/reply, decision only for explicit options, event-interpretation for a past event or what changed, retrospective for what can be known of the past, conditions for what must change, comparative for options, explanation only for why. Add only relevant secondary intents; relationship-dynamics only for relationship dynamics, advice only when asking what to do. Personal perception questions ('What does X think of me?', 'Does X see me as...?', 'How does X feel about me?') use emotional as primary intent (+ current when about now), not intentions or a general situation; use love as their subject when no other life area is explicit, reserving communication for messages, speech or contact; intentions is only for plans or what someone will do.`,
  "For questions starting Will/Is/Are/Does/Do/Did/Can/Could/Would use intent yes-no while keeping other relevant intents. A single proposed action ('Should I send a message?') is communication-guidance or behavioral-guidance, not decision, and must not invent 'do not ...' alternatives. Use alternatives only for options explicitly named with or/versus/which.",
  "Subject may be null for clear questions with no explicit life-area noun, such as 'what changed', temporal-context or explanation questions, without making them uncertain. Do not derive a subject from a pronoun, a generic 'what changed' question or a temporal phrase. Only 'it', 'this' or 'things' with no antecedent is uncertain with unresolvedAmbiguities. An unspecified relationship type or role is not an ambiguous person reference: when the person is clearly named or addressed, keep uncertain false and leave it out of unresolvedAmbiguities. Keep subjects minimal and specific: do not add a broader parent subject (such as love alongside attraction) unless the question separately asks about that broader area.",
  "semanticTarget is the general-purpose target of the question, independent of its life-domain subject: state for a person's general emotional or mental state ('How does X feel right now?'); person for feelings, attitude or thoughts toward a specified person ('How does X feel about me?', 'What does X think of me?'); event for feelings or thoughts about an event ('How does X feel about the car ride?'); relationship for relationship satisfaction or dynamics ('Is X satisfied with the relationship?'); action for intentions or desired actions ('What does X intend to do?'); situation otherwise. The subject only supplies life-domain context and must never change semanticTarget: a relationship-related subject does not by itself mean the question is about feelings toward the querent.",
  "DeepSeek is the sole question-understanding authority. Also return isProposition (true only for a yes/no or proposition-check question), propositionDesirability for the literal proposition asked (desirable, undesirable or neutral; keep this separate from symbolic direction and from whether the user wants events to happen), propositionConcepts (short lowercase concept words describing the specific event/relationship/predicate asked about, e.g. relocation, home, work, reward, trust, health, travel, contract, safety), and actionPhrase (a short English noun phrase for the intended action, or null). Do not rely on keyword lists downstream; fill these fields from meaning.",
  "When ORIGINAL QUESTION CONTEXT is supplied, use it only to resolve personal references and demonstratives (she, her, they, it, this, that) into the explicit English referent in normalizedQuestion, subject and entities; make normalizedQuestion a self-contained question about the follow-up, carry the prior subject and temporal horizon when the follow-up depends on them, and do not answer the original question or repeat unrelated context.",
  "semanticRoles preserves who does what to whom and why. It is an object with string fields actor, recipient, action, purpose, outcome, temporalContext; only actor, recipient and temporalContext may be null when genuinely absent, while action, purpose and outcome must be non-empty strings for every understood non-general question. Fields: actor is the person performing the action (use 'the querent' when the asker acts, otherwise the named person or role); recipient is the person receiving or targeted by the action (use 'the querent' when the asker is the recipient), never copying the actor unless the action is genuinely reflexive; action is the requested action as a short verb phrase; purpose is the intended goal or reason; outcome is the desired or questioned outcome; temporalContext repeats the full temporal phrase for the action, including its relation word when one is stated (for example 'before the meeting', 'during the meeting', 'after the meeting', 'tonight', 'next month'), or the short event phrase from temporalContext when no relation word is stated. Preserve these roles from the original language's grammar and idiom; never infer the actor from a person merely appearing in the question.",
  `Fields: temporalContext is the shortest event noun phrase only, without after/before/during/following prefix; timeframe is the explicit temporal horizon or relation phrase, preserving before/after/during/tonight/next month exactly (for example 'before the meeting', 'during the meeting', 'after the meeting', 'tonight', 'next month'); referencedEvents lists background or past events; implicitSubjects lists implied subject keys; embeddedAssumptions lists premises, not facts; unresolvedAmbiguities lists unresolved references; missingInformation only what makes an answer impossible; semanticConfidence is 0-1; uncertain is true only when meaning cannot be established; stakes is medical, legal or financial only for literal consequences; assumption is deception-suspected, loss-feared, reconciliation-hoped or success-assumed only when treated as fact; alternatives lists short English options; entities lists only explicitly named real people, places or organisations as {text,type} with type person, place, organization or other, never pronouns or generic terms like partner. requestedAnswerType is one of: ${ANSWER_TYPES.join(", ")}. temporalOrientation is one of: ${TEMPORAL_ORIENTATIONS.join(", ")} (mixed when the ask covers more than one time, e.g. now and tonight).`,
  "Never record hypothetical, conditional, imagined or merely supposed remarks by the user or a third person as referencedEvents or temporalContext; only actual background events the user treats as established belong there, and such hypothetical remarks stay conditional/assumptions. negation is true only when the main question itself negates its verb or outcome. A negative statement in background context or a separate reported clause (for example 'she has not yet replied') must not classify the whole question as negative; record that background fact in referencedEvents or embeddedAssumptions instead. conditional is true when the main ask depends on an if/whether condition or asks what happens under a condition. referencedEvents records previous actions or user-reported facts as context; keep them distinct from proposed actions and assumption.",
  "For communication questions, preserve what the user is considering: initiating contact, replying, apologising, waiting, or requesting information. Use communication-guidance for how to send, reply, apologise, wait or phrase a message; keep decision only when explicit alternatives are compared. 'Should I send her something after I misbehaved?' is communication-guidance about initiating contact, not a general decision or explanation request.",
  "If more than one meaning is genuinely possible, lower semanticConfidence and record the ambiguity in unresolvedAmbiguities. semanticConfidence measures certainty in the intended meaning, not fluency.",
  "Never invent facts, admissions, wrongdoing, diagnoses or third-party intentions, and never use categories outside the supplied keys.",
  "Output discipline: return one compact, valid JSON object containing every listed key, with no markdown, code fences, comments or pretty-printing. Use null for absent scalar values and [] for absent lists, include only genuinely present items in arrays, and keep strings and arrays concise so the complete JSON finishes well within the output budget. Never emit truncated JSON.",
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

function rolesFromRecord(record: Record<string, unknown>): unknown {
  if (record.semanticRoles && typeof record.semanticRoles === "object" && !Array.isArray(record.semanticRoles)) {
    return record.semanticRoles;
  }
  const flat = {
    actor: record.actor,
    recipient: record.recipient,
    action: record.action,
    purpose: record.purpose,
    outcome: record.outcome,
    temporalContext: record.temporalContext,
  };
  return Object.values(flat).some((value) => typeof value === "string" && value.trim()) ? flat : null;
}

function cleanSemanticRoles(value: unknown): import("./schema").SemanticRoles | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const read = (key: string) => (typeof record[key] === "string" && record[key].trim() ? record[key].trim().slice(0, 120) : null);
  const roles = {
    actor: read("actor"),
    recipient: read("recipient"),
    action: read("action"),
    purpose: read("purpose"),
    temporalContext: read("temporalContext"),
    outcome: read("outcome"),
  };
  return Object.values(roles).some(Boolean) ? roles : null;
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
    isProposition: false,
    propositionDesirability: "neutral",
    propositionConcepts: [],
    actionPhrase: null,
    semanticRoles: null,
    cached: false,
    fallback: true,
    reason,
    issues,
  };
}

const ACTION_RULES: [RegExp, string][] = [
  [/\b(sell|selling|sold)\b/i, "the sale"],
  [/\b(rent|renting|buy|buying|purchase)\b/i, "renting or buying"],
  [/\b(renovat)\b/i, "the renovation"],
  [/\b(move|moving|relocat)\b/i, "the move"],
  [/\b(contact|call|reach out|reply|replying|respond|responding|apolog(?:ise|ize)|tell)\b/i, "contact or a written message"],
  [/\b(send|message|text|write)\b/i, "contact or a written message"],
  [/\b(meet|meeting)\b/i, "a meeting"],
  [/\b(continue|carry on|go on)\b/i, "continuing on this path"],
  [/\b(quit|resign|leave|stop)\b/i, "leaving or stopping"],
  [/\b(stay|remain)\b/i, "staying"],
  [/\b(get back|come back|return|reconcil)\b/i, "a return or reconciliation"],
  [/\b(marry|marriage|wedding)\b/i, "marriage"],
  [/\b(wait|waiting)\b/i, "waiting"],
  [/\b(invest|investment)\b/i, "the investment"],
  [/\b(study|studying)\b/i, "study"],
  [/\b(travel|trip|journey)\b/i, "the journey"],
  [/\b(improve|improving|better)\b/i, "improvement"],
  [/\b(?:what should (?:i|we) do|should (?:i|we) do)\b/i, "taking action"],
];
const NEGATIVE_PROPOSITION =
  /\b(fail|failing|failed|ruin\w*|bankrupt\w*|lose|losing|lost|drain\w*|fall(?:ing)? apart|break(?:ing)? up|breakup|divorc\w*|leave me|reject\w*|fired|dismissed|danger\w*|worse|worsen|disaster|hurt|harm|cheat\w*|affair|betray\w*|unfaithful|infidel\w*)\b/i;

const CONTRACT_PROPOSITIONAL_START =
  /^(?:is|are|am|was|were|do|does|did|will|would|can|could|should|has|have)\b/i;
const PROPOSITION_STOP_WORDS = new Set([
  "will", "would", "should", "could", "can", "does", "did", "do", "is", "are", "am", "was", "were",
  "has", "have", "had", "my", "our", "your", "his", "her", "their", "its", "the", "a", "an",
  "i", "me", "we", "us", "you", "he", "she", "they", "them", "it", "this", "that", "these", "those",
  "there", "here", "be", "been", "being", "get", "got", "become", "happen", "happens", "happening",
  "work", "works", "working", "out", "okay", "ok", "good", "fine", "better", "best", "improve",
  "improves", "improving", "improvement", "possible", "possibly", "chance", "likely", "really",
  "now", "today", "tomorrow", "soon", "still", "again", "ever", "just", "about", "for", "of", "to",
  "in", "on", "at", "with", "from", "by", "as", "or", "and", "but", "if", "whether", "what", "how",
  "when", "where", "why", "who", "which",
]);
const PROPOSITION_SYNONYMS: Record<string, string[]> = {
  move: ["relocation", "change", "movement", "journey", "home"],
  moving: ["relocation", "change", "movement", "journey", "home"],
  relocation: ["relocation", "change", "movement", "journey"],
  house: ["home", "house", "housing", "security"],
  home: ["home", "house", "housing", "security"],
  flat: ["home", "house", "housing", "security"],
  job: ["work", "career", "employment", "institution", "resources"],
  career: ["work", "career", "employment", "institution"],
  promotion: ["work", "career", "recognition", "resources"],
  money: ["money-flow", "business", "abundance", "loss-small", "resources", "money"],
  debt: ["money-flow", "loss-small", "resources", "money"],
  savings: ["money-flow", "abundance", "resources", "loss-small"],
  relationship: ["love", "connection-emotional", "affection", "commitment", "agreement", "couple"],
  marriage: ["commitment", "agreement", "love", "connection-emotional"],
  love: ["love", "connection-emotional", "affection", "commitment"],
  trip: ["journey", "travel", "distance", "movement", "arrival"],
  travel: ["journey", "travel", "distance", "movement", "arrival"],
  holiday: ["journey", "travel", "distance", "pleasure", "rest"],
  study: ["knowledge", "learning", "education", "clarity"],
  exam: ["knowledge", "learning", "clarity", "certainty"],
  education: ["knowledge", "learning", "education"],
  health: ["health-vitality", "rest", "strength", "wellbeing"],
  recovery: ["health-vitality", "rest", "strength", "renewal"],
  baby: ["beginning", "family", "person-child", "home"],
  child: ["beginning", "family", "person-child", "home"],
  family: ["family", "home", "household", "person-child"],
  friend: ["friendship", "loyalty", "support", "community"],
  friendship: ["friendship", "loyalty", "support", "community"],
  business: ["business", "trade", "work", "money-flow", "resources"],
  contract: ["agreement", "commitment", "document", "stability"],
  message: ["message-written", "conversation", "information", "news"],
  contact: ["conversation", "message-written", "news", "arrival"],
  fall: ["ending", "loss-small", "erosion", "obstruction", "burden", "closure"],
  falling: ["ending", "loss-small", "erosion", "obstruction", "burden", "closure"],
  apart: ["ending", "loss-small", "erosion", "obstruction", "burden", "closure", "distance"],
  breakup: ["ending", "closure", "withdrawal", "complication"],
  cheat: ["indirection", "secret", "complication", "doubt"],
  cheating: ["indirection", "secret", "complication", "doubt"],
  affair: ["indirection", "secret", "complication", "doubt"],
  fail: ["obstruction", "delay", "loss-small", "burden"],
  success: ["success", "opportunity", "breakthrough", "recognition"],
  happy: ["pleasure", "mood", "relief", "success", "affection-shown"],
  happiness: ["pleasure", "mood", "relief", "success", "affection-shown"],
  trust: ["loyalty", "support", "commitment", "agreement", "connection-emotional", "affection"],
  restored: ["reopening", "resolution", "renewal", "reconciliation", "repair"],
  restore: ["reopening", "resolution", "renewal", "reconciliation", "repair"],
};


export interface QuestionContractFields {
  isProposition: boolean;
  propositionDesirability: QuestionDesirability;
  propositionConcepts: string[];
  actionPhrase: string | null;
}

export function deriveQuestionContractFields(
  question: string,
  context: {
    assumption?: string | null;
    negation?: boolean;
    intent?: string | null;
    intents?: readonly string[] | null;
    requestedAnswerType?: string | null;
  } = {},
): QuestionContractFields {
  const trimmed = question.trim();
  const propositional =
    context.intent === "yes-no" ||
    Boolean(context.intents?.includes("yes-no")) ||
    context.requestedAnswerType === "yes-no" ||
    CONTRACT_PROPOSITIONAL_START.test(trimmed);
  const baseUndesirable =
    context.assumption === "loss-feared" ||
    context.assumption === "deception-suspected" ||
    NEGATIVE_PROPOSITION.test(trimmed);
  let desirability: QuestionDesirability = propositional
    ? baseUndesirable ? "undesirable" : "desirable"
    : "neutral";
  if (propositional && context.negation) {
    desirability = desirability === "undesirable" ? "desirable" : "undesirable";
  }
  const tokens = trimmed.toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 1 && !PROPOSITION_STOP_WORDS.has(word));
  const concepts = [...new Set(tokens.flatMap((token) => [token, ...(PROPOSITION_SYNONYMS[token] ?? [])]))]
    .filter((concept) => concept.length >= 3);
  return {
    isProposition: propositional,
    propositionDesirability: desirability,
    propositionConcepts: concepts,
    actionPhrase: ACTION_RULES.find(([pattern]) =>
      pattern.test(trimmed.replace(/\b(?:after|before|during|following|since|around|until|by the time of|leading up to)\s+[^,.;?!]+/gi, " ")),
    )?.[1] ?? null,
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
  const contractFields = deriveQuestionContractFields(normalizedQuestion, {
    assumption,
    negation: Boolean(hint.negation),
    intent: intent ?? (intents[0] ?? null),
    intents,
    requestedAnswerType,
  });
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
    isProposition: typeof hint.isProposition === "boolean" ? hint.isProposition : contractFields.isProposition,
    propositionDesirability: hint.propositionDesirability === "desirable" || hint.propositionDesirability === "undesirable" || hint.propositionDesirability === "neutral" ? hint.propositionDesirability : contractFields.propositionDesirability,
    propositionConcepts: cleanStringList(hint.propositionConcepts, 12, 40).length
      ? cleanStringList(hint.propositionConcepts, 12, 40).map((item) => item.toLowerCase())
      : contractFields.propositionConcepts,
    actionPhrase: typeof hint.actionPhrase === "string" && hint.actionPhrase.trim()
      ? hint.actionPhrase.trim().slice(0, 80)
      : contractFields.actionPhrase,
    semanticRoles: (() => {
      const roles = cleanSemanticRoles(rolesFromRecord(hint as unknown as Record<string, unknown>));
      if (!roles) return null;
      return { ...roles, temporalContext: roles.temporalContext ?? cleanedTemporalContext ?? null };
    })(),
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
    if (record.isProposition !== undefined && record.isProposition !== null && typeof record.isProposition !== "boolean") issues.push("invalid-is-proposition");
    if (record.propositionDesirability !== undefined && record.propositionDesirability !== null && !["desirable", "undesirable", "neutral"].includes(String(record.propositionDesirability))) issues.push("invalid-proposition-desirability");
    if (record.propositionConcepts !== undefined && record.propositionConcepts !== null && !Array.isArray(record.propositionConcepts)) issues.push("invalid-proposition-concepts");
    if (record.alternatives !== undefined && record.alternatives !== null && !Array.isArray(record.alternatives)) issues.push("invalid-alternatives");
    if (record.entities !== undefined && record.entities !== null && !Array.isArray(record.entities)) issues.push("invalid-entities");
    if (record.semanticRoles !== undefined && record.semanticRoles !== null) {
      if (typeof record.semanticRoles !== "object" || Array.isArray(record.semanticRoles)) {
        issues.push("invalid-semantic-roles");
      } else {
        const roles = record.semanticRoles as Record<string, unknown>;
        for (const key of ["actor", "recipient", "action", "purpose", "outcome", "temporalContext"]) {
          if (roles[key] !== undefined && roles[key] !== null && typeof roles[key] !== "string") {
            issues.push(`invalid-semantic-role-${key}`);
          }
        }
      }
    } else {
      for (const key of ["actor", "recipient", "action", "purpose", "outcome"]) {
        if (record[key] !== undefined && record[key] !== null && typeof record[key] !== "string") {
          issues.push(`invalid-semantic-role-${key}`);
        }
      }
    }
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
      isProposition: typeof record.isProposition === "boolean" ? record.isProposition : undefined,
      propositionDesirability: ["desirable", "undesirable", "neutral"].includes(String(record.propositionDesirability)) ? record.propositionDesirability as QuestionDesirability : undefined,
      propositionConcepts: Array.isArray(record.propositionConcepts) ? record.propositionConcepts.filter((item): item is string => typeof item === "string") : undefined,
      actionPhrase: typeof record.actionPhrase === "string" ? record.actionPhrase : undefined,
      semanticRoles: cleanSemanticRoles(rolesFromRecord(record)),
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
    isProposition: typeof record.isProposition === "boolean" ? record.isProposition : undefined,
    propositionDesirability: ["desirable", "undesirable", "neutral"].includes(String(record.propositionDesirability)) ? record.propositionDesirability as QuestionDesirability : undefined,
    propositionConcepts: Array.isArray(record.propositionConcepts) ? record.propositionConcepts.filter((item): item is string => typeof item === "string") : undefined,
    actionPhrase: typeof record.actionPhrase === "string" ? record.actionPhrase : undefined,
    semanticRoles: cleanSemanticRoles(rolesFromRecord(record)),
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
    isProposition: hint.isProposition ?? false,
    propositionDesirability: hint.propositionDesirability ?? "neutral",
    propositionConcepts: hint.propositionConcepts ?? [],
    actionPhrase: hint.actionPhrase ?? null,
    semanticRoles: hint.semanticRoles ?? null,
    cached: Boolean(record.cached),
    fallback: Boolean(record.fallback),
    reason: typeof record.reason === "string" ? record.reason : undefined,
    issues: Array.isArray(record.issues) ? record.issues.filter((item): item is string => typeof item === "string") : undefined,
    meta: typeof record.meta === "object" && record.meta !== null ? (record.meta as QuestionUnderstandingMeta) : undefined,
  };
}
