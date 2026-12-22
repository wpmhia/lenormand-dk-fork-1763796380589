import {
  QUESTION_INTENTS,
  QUESTION_SUBJECTS,
  type QuestionDesirability,
  type QuestionIntent,
  type QuestionSubject,
} from "./schema";
import { isValidSemanticTarget, type SemanticTarget } from "./semantic-target";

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

export const PROPOSITION_KINDS = [
  "state",
  "action",
  "event",
  "relationship",
  "property",
  "other",
] as const;
export type PropositionKind = (typeof PROPOSITION_KINDS)[number];

export const TEMPORAL_ASPECTS = [
  "continuity",
  "transition",
  "event",
  "habitual",
  "unspecified",
] as const;
export type TemporalAspect = (typeof TEMPORAL_ASPECTS)[number];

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

export const NEGATION_SCOPES = [
  "main",
  "subordinate",
  "background",
  "none",
] as const;
export type NegationScope = (typeof NEGATION_SCOPES)[number];

export const ACTION_STANCES = ["directive", "descriptive", "none"] as const;
export type ActionStance = (typeof ACTION_STANCES)[number];

export type QuestionEntityType = "person" | "place" | "organization" | "other";

export interface QuestionEntity {
  text: string;
  type: QuestionEntityType;
}

/**
 * Shared structured question context. DeepSeek Flash is the single authority for this contract;
 * the native engine consumes it without reconstructing subject, action, outcome, negation,
 * modality or temporal meaning from surface text. The same parser/sanitizer is used on the
 * server and in the browser client.
 */
export interface QuestionUnderstandingHint {
  /** The question normalised into faithful English for native interpretation and the reading itself. */
  normalizedQuestion: string;
  language?: string | null;
  isEnglish?: boolean;
  /** General-purpose kind of ask; independent of the life-domain subject. */
  semanticTarget?: SemanticTarget | null;
  /** Literal proposition or predicate being evaluated, kept verbatim from the understood question. */
  propositionText?: string | null;
  /** Grammatical/propositional structure, separate from the life-domain subject. */
  propositionKind?: PropositionKind | null;
  subject: QuestionSubject | null;
  subjects: QuestionSubject[];
  intent: QuestionIntent | null;
  intents: QuestionIntent[];
  temporalContext?: string | null;
  timeframe?: string | null;
  temporalOrientation?: TemporalOrientation | null;
  /** Continuity vs transition vs bounded event vs habitual pattern. */
  temporalAspect?: TemporalAspect | null;
  requestedAnswerType?: RequestedAnswerType | null;
  /** Events or facts the user reports as established background context. */
  referencedEvents?: string[];
  /** Background facts reported by the user, distinct from proposed actions and premises. */
  reportedFacts?: string[];
  embeddedAssumptions?: string[];
  unresolvedAmbiguities?: string[];
  missingInformation?: string[];
  implicitSubjects?: QuestionSubject[];
  semanticConfidence?: number;
  uncertain?: boolean;
  negation?: boolean;
  /** Where negation occurs: main ask, subordinate clause, background fact or none. */
  negationScope?: NegationScope | null;
  conditional?: boolean;
  /** Writer stance / question modality, including decision, recommendation and hypothetical. */
  modality?: Modality | null;
  stakes?: QuestionStakes | null;
  alternatives?: string[];
  entities?: QuestionEntity[];
  geographicConstraints?: string[];
  assumption?: string | null;
  isProposition?: boolean;
  propositionDesirability?: QuestionDesirability | null;
  propositionConcepts?: string[];
  /** Explicit proposed action when present; null when no action is proposed. */
  actionPhrase?: string | null;
  /** Whether a proposed action is being judged directly (directive) or explored openly (descriptive). */
  actionStance?: ActionStance | null;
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
  validationFailed?: boolean;
  providerFailed?: boolean;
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

export const QUESTION_UNDERSTANDING_PROMPT_VERSION = "lenormand.question-understanding.v20";
const MAX_NORMALIZED_QUESTION_CHARS = 320;
const MAX_NORMALIZATION_OUTPUT_TOKENS = 1000;
export const QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE =
  "Question understanding is temporarily unavailable. Please try again.";

const SUBJECT_KEYS = QUESTION_SUBJECTS.filter((subject) => subject !== "general").join(", ");
const INTENT_KEYS = QUESTION_INTENTS.filter((intent) => intent !== "general").join(", ");
const ENTITY_TYPES: readonly QuestionEntityType[] = ["person", "place", "organization", "other"];

/**
 * The only primary provider call. It converts a question in any language into one validated
 * semantic contract. It never receives cards, spreads or readings, and never writes prose.
 */
export const QUESTION_UNDERSTANDING_SYSTEM_PROMPT = [
  "You convert a user question in any language into a complete validated English semantic contract for a Lenormand card-reading app. Never answer it, mention cards or spreads, or interpret the situation.",
  "Preserve the speaker's intended meaning, register, idioms, euphemisms, negation, modality and temporal orientation; never sanitize or substitute a lookalike English idiom. Use sentence grammar (separable verbs, transitivity, reflexivity, case) to resolve meaning: an arousal/excitement verb with a person as direct object is causal ('turns that person on'), not an intransitive emotion ('is upset') or vague activity ('is up to'). Use subject attraction for romantic or sexual desire, arousal, fantasy and intimacy even when phrased indirectly or euphemistically.",
  "Normalise into concise idiomatic standard English (at most 45 words), preserving meaning, polarity, conditions, temporal orientation, referenced events and assumptions. Correct imperfect grammar, spelling, colloquial speech, implicit subjects, ambiguous pronouns and multiple asks; never reject a clear question just because it lacks an explicit life-area noun.",
  "Return one compact valid JSON object with every key below. Use null for absent scalar values and [] for absent lists; never omit keys and never invent values. Keys: language, isEnglish, normalizedQuestion, semanticTarget, propositionText, propositionKind, subject, subjects, intent, intents, requestedAnswerType, temporalOrientation, temporalContext, timeframe, temporalAspect, referencedEvents, reportedFacts, implicitSubjects, embeddedAssumptions, unresolvedAmbiguities, missingInformation, semanticConfidence, uncertain, negation, negationScope, conditional, modality, stakes, alternatives, entities, geographicConstraints, assumption, isProposition, propositionDesirability, propositionConcepts, actionPhrase, actionStance, semanticRoles.",
  `Subject keys: ${SUBJECT_KEYS}; primary first; add communication as an implicit subject when asking how to talk, respond or behave. Intent keys: ${INTENT_KEYS}; behavioral-guidance for how to react/behave, communication-guidance for how to talk/message/reply, decision only for explicit options, event-interpretation for a past event or what changed, retrospective for what can be known of the past, conditions for what must change, comparative for options, explanation only for why. Add only relevant secondary intents; relationship-dynamics only for relationship dynamics, advice only when asking what to do. Personal perception questions ('What does X think of me?', 'Does X see me as...?', 'How does X feel about me?') use emotional as primary intent (+ current when about now), not intentions or a general situation; use love as their subject when no other life area is explicit, reserving communication for messages, speech or contact; intentions is only for plans or what someone will do.`,
  "For questions starting Will/Is/Are/Does/Do/Did/Can/Could/Would use intent yes-no while keeping other relevant intents. A single proposed action ('Should I send a message?') is communication-guidance or behavioral-guidance, not decision, and must not invent 'do not ...' alternatives. Use alternatives only for options explicitly named with or/versus/which.",
  "Recognise personal names from grammar and semantic context in every supported language: an unfamiliar or culturally specific name used as a person (the subject of a personal state or action, an addressee, a possessor, or the object of a personal relation) must be recorded in entities with type person and used directly in normalizedQuestion and semanticTarget. Never require a name to appear in a known-name dictionary. Never mark the question uncertain or ambiguous merely because a name is unfamiliar, and never put entity-classification uncertainty in unresolvedAmbiguities or missingInformation. Regression example: 'Wordt Mahican nog romantisch nu hier in Nederland?' means 'Will Mahican become romantic again now that we are here in the Netherlands?' — Mahican is a person, 'nog' means again, 'nu hier in Nederland' means now that we are here in the Netherlands, temporalOrientation is future (a future change, not a current state), semanticTarget is state, isProposition is true and uncertain is false.",
  "Preserve tense and temporal direction exactly. A question asking whether someone will become, change, improve, stay or act in the future (including particles such as nog, again, now, soon, straks or straks nog) is about a future change even when it mentions the present location or situation; use future tense in normalizedQuestion and temporalOrientation future for the main ask. Do not flatten a future change into a present-state description.",
  "Subject may be null for clear questions with no explicit life-area noun, such as 'what changed', temporal-context or explanation questions, without making them uncertain. Do not derive a subject from a pronoun, a generic 'what changed' question or a temporal phrase. Only 'it', 'this' or 'things' with no antecedent is uncertain with unresolvedAmbiguities. An unspecified relationship type or role is not an ambiguous person reference: when the person is clearly named or addressed, keep uncertain false and leave it out of unresolvedAmbiguities. Keep subjects minimal and specific: do not add a broader parent subject (such as love alongside attraction) unless the question separately asks about that broader area.",
  "Separate the life-domain subject from the grammatical and propositional structure. semanticTarget is state, person, event, relationship, action or situation, independent of subject: state covers any legal, professional, relational, geographic, emotional or mental state ('How is X?', 'Is X still employed?', 'Is X home?'); person is feelings, attitude or thoughts toward a specified person; event is feelings or thoughts about a named event; relationship is relationship satisfaction or dynamics; action is intentions or desired actions; situation otherwise. propositionKind is state, action, event, relationship, property or other; it must describe the literal predicate, not the life area. propositionText is the exact short English proposition or predicate being evaluated (for example 'the relationship will improve', 'the querent should send a message', 'X is at home'); use null only when no predicate is identifiable.",
  "DeepSeek is the sole question-understanding authority. Return isProposition true only for a yes/no or proposition-check question; propositionDesirability for the literal proposition asked (desirable, undesirable or neutral; keep this separate from symbolic direction, from whether the user wants events to happen and from evidential support); propositionConcepts as short lowercase concept words describing the specific predicate (e.g. relocation, home, work, reward, trust, health, travel, contract, safety); actionPhrase as a short English noun/verb phrase for an explicit proposed action, or null when no action is proposed. A future state, event or outcome is not automatically a proposed action. actionStance is directive when the question evaluates whether to perform that action ('Should I ...?'), descriptive when it openly explores how to carry out an action ('How should I ...?') and none when no action is proposed. Keep the proposed action, purpose and outcome separate; do not turn an outcome into advice or an event into an intention.",
  "semanticRoles records the action frame when clearly present, as an object with fields actor, recipient, action, purpose, outcome, temporalContext, or null for absent roles. Use null for any absent role; never invent roles to fill every field. actor is who performs the action (use 'the querent' when the asker acts); recipient is who receives or is targeted by it (use 'the querent' when the asker is the recipient); action is the core verb/predicate phrase, kept intact even when negated; purpose is the intended goal only if present or clearly implied; outcome is the questioned or desired result, kept strictly separate from the proposed action and from the purpose; temporalContext preserves the full temporal phrase when stated ('before the meeting', 'during the meeting', 'after the meeting', 'tonight', 'next month'). A person mentioned in a question is not automatically the actor or recipient. For guidance distinguish the proposed action from the outcome and never let a favourable outcome endorse the action.",
  "negation is true only when the main question itself negates its verb or outcome. negationScope is main, subordinate, background or none. A negative statement in background context or a separate reported clause (for example 'she has not yet replied') must not classify the whole question as negative; record that fact in referencedEvents or reportedFacts instead. A background statement about the other person's initiating contact, replying, apologising, waiting, or requesting information is not negation of the main ask. conditional is true when the main ask depends on an if/whether condition or asks what happens under a condition. modality is factual, prediction, possibility, decision, recommendation, conditional, hypothetical or other. Do not treat a conditional or hypothetical future as an established event.",
  "Fields: temporalContext is the shortest event noun phrase only, without after/before/during/following prefix; timeframe is the explicit temporal horizon or relation phrase, preserving before/after/during/tonight/next month exactly; temporalAspect is continuity, transition, event, habitual or unspecified; temporalOrientation is past, present, future, mixed or unspecified; referencedEvents lists established background events the user reports; reportedFacts lists other user-reported background facts; geographicConstraints lists explicit places/countries/regions that constrain the question; implicitSubjects lists implied subject keys; embeddedAssumptions lists premises, not facts; unresolvedAmbiguities lists genuine unresolved references; missingInformation only what makes an answer impossible; semanticConfidence is 0-1; uncertain is true only when meaning cannot be established; stakes is medical, legal or financial only for literal consequences; assumption is deception-suspected, loss-feared, reconciliation-hoped or success-assumed only when treated as fact; alternatives lists short English options; entities lists only explicitly named real people, places or organisations as {text,type} with type person, place, organization or other, never pronouns or generic terms like partner; requestedAnswerType is one of: ${ANSWER_TYPES.join(", ")}.",
  "Never record hypothetical, conditional, imagined or merely supposed remarks by the user or a third person as referencedEvents, reportedFacts or temporalContext; only actual background context the user treats as established belongs there. Use semanticTarget and propositionKind instead of keyword matching.",
  "When ORIGINAL QUESTION CONTEXT or FOLLOW-UP CONVERSATION CONTEXT is supplied, use it only to resolve personal references and demonstratives (she, her, they, it, this, that) into the explicit English referent in normalizedQuestion, subject, entities and semanticRoles. Interpret the follow-up as a new self-contained question; do not mechanically inherit the previous action, outcome, recipient, conditions or timeframe. If a follow-up explicitly has no proposed action or outcome, return null for it. Do not answer the original question or repeat unrelated context.",
  "If more than one meaning is genuinely possible, lower semanticConfidence, set uncertain true and record the ambiguity in unresolvedAmbiguities. semanticConfidence measures certainty in the intended meaning, not fluency. Never invent facts, admissions, wrongdoing, diagnoses or third-party intentions, and never use categories outside the supplied keys.",
  "STRICT JSON CONTRACT (mandatory):",
  `- Every scalar field is ONE JSON string or null, never an array: language, normalizedQuestion, semanticTarget, propositionText, propositionKind, subject, intent, requestedAnswerType, temporalOrientation, temporalContext, timeframe, temporalAspect, negationScope, modality, stakes, assumption, propositionDesirability, actionPhrase, actionStance. In particular subject, intent and requestedAnswerType must be single strings, never arrays.`,
  `- subject is one of the keys above or null; subjects is an array of those keys. If subject is present it must equal subjects[0].`,
  `- intent is one of the keys above or null; intents is an array of those keys. Never put conditional, hypothetical, factual, possibility, interpretation or other non-intent field values in intents (conditional/modality belong to conditional and modality; interpretation is only a requestedAnswerType). If intent is present it must equal intents[0].`,
  `- requestedAnswerType is exactly one of: ${ANSWER_TYPES.join(", ")}. Never use aliases such as advice, open, choice or options. Use guidance for advice and how-to questions, communication-guidance for communication guidance, interpretation for open interpretative asks (including another person's feelings or thoughts), decision for a choice between alternatives, and timing for when questions.`,
  "- semanticTarget is required and must be exactly one of: state, person, event, relationship, action, situation (never null).",
  "- Booleans are true or false only: isEnglish, uncertain, negation, conditional, isProposition. semanticConfidence is a number from 0 to 1.",
  "- These fields are JSON arrays of strings: subjects, intents, referencedEvents, reportedFacts, implicitSubjects, embeddedAssumptions, unresolvedAmbiguities, missingInformation, alternatives, propositionConcepts, geographicConstraints. entities is an array of {text,type} objects. semanticRoles is null or an object with string-or-null fields actor, recipient, action, purpose, outcome, temporalContext.",
  "- propositionDesirability is exactly desirable, undesirable or neutral (or null when not applicable). When isProposition is true it must be one of desirable, undesirable or neutral, never null.",
  "- For every isProposition=true contract, propositionConcepts must be a non-empty array of 1-6 short lowercase English concept words naming the literal predicate, and propositionDesirability must be chosen from the literal predicate rather than defaulted. Never leave propositionConcepts empty or desirability vague when the proposition is clearly desirable or undesirable.",
  "- If unresolvedAmbiguities or missingInformation is non-empty, uncertain must be true. If uncertain is true, at least one of those arrays must explain why.",
  "- actionPhrase must be null exactly when actionStance is none; when actionStance is directive or descriptive, actionPhrase must be a non-empty string.",
  "- temporalOrientation is one of past, present, future, mixed, unspecified. temporalAspect is one of continuity, transition, event, habitual, unspecified. propositionKind is one of state, action, event, relationship, property, other. modality is one of factual, prediction, possibility, decision, recommendation, conditional, hypothetical, other. negationScope is one of main, subordinate, background, none. actionStance is one of directive, descriptive, none. stakes is one of medical, legal, financial or null. assumption is one of deception-suspected, loss-feared, reconciliation-hoped, success-assumed or null.",
  "- Output discipline: return one compact valid JSON object with no markdown, code fences, comments or pretty-printing. Include every key; use null for absent scalars and [] for absent lists, include only genuinely present items in arrays, and keep strings and arrays concise so the complete JSON finishes well within the output budget. Never emit truncated JSON. Before responding, verify every scalar is a single string or null and every cross-field rule above holds.",
].join(" ");

export const QUESTION_UNDERSTANDING_REPAIR_PROMPT = [
  "You are repairing a validated English semantic contract for a Lenormand question-understanding service.",
  "The contract is already understood and isProposition is true, but its literal-predicate concepts and/or proposition desirability are missing or left as a vague default.",
  "Use only the original question, the normalizedQuestion, propositionText, propositionKind, semanticTarget and existing semantic roles. Do not re-interpret the question, answer it, mention cards or spreads, change other fields, or invent facts.",
  "Return one compact JSON object with exactly two keys: propositionConcepts (a non-empty array of 1-6 short lowercase English concept words naming the literal predicate, not the life-area subject) and propositionDesirability (exactly desirable, undesirable or neutral, judged from the literal proposition asked, never from the spread or whether the user wants it).",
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
export function isValidPropositionKind(value: unknown): value is PropositionKind {
  return typeof value === "string" && (PROPOSITION_KINDS as readonly string[]).includes(value);
}
export function isValidTemporalAspect(value: unknown): value is TemporalAspect {
  return typeof value === "string" && (TEMPORAL_ASPECTS as readonly string[]).includes(value);
}
export function isValidModality(value: unknown): value is Modality {
  return typeof value === "string" && (MODALITIES as readonly string[]).includes(value);
}
export function isValidNegationScope(value: unknown): value is NegationScope {
  return typeof value === "string" && (NEGATION_SCOPES as readonly string[]).includes(value);
}
export function isValidActionStance(value: unknown): value is ActionStance {
  return typeof value === "string" && (ACTION_STANCES as readonly string[]).includes(value);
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

export function cleanQuestionEntities(value: unknown, maxItems = 12): QuestionEntity[] {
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
    propositionText: null,
    propositionKind: null,
    subject: null,
    subjects: [],
    intent: null,
    intents: [],
    temporalContext: null,
    timeframe: null,
    temporalOrientation: "unspecified",
    temporalAspect: null,
    requestedAnswerType: "general",
    referencedEvents: [],
    reportedFacts: [],
    embeddedAssumptions: [],
    unresolvedAmbiguities: [],
    missingInformation: ["semantic understanding unavailable"],
    implicitSubjects: [],
    semanticConfidence: 0,
    uncertain: true,
    negation: false,
    negationScope: "none",
    conditional: false,
    modality: null,
    stakes: null,
    alternatives: [],
    entities: [],
    geographicConstraints: [],
    assumption: null,
    isProposition: false,
    propositionDesirability: "neutral",
    propositionConcepts: [],
    actionPhrase: null,
    actionStance: "none",
    semanticRoles: null,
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
      : 0;
  const stakes = hint.stakes === null || hint.stakes === undefined
    ? null
    : isValidQuestionStakes(hint.stakes) ? hint.stakes : null;
  const temporalContext =
    typeof hint.temporalContext === "string" && hint.temporalContext.trim()
      ? hint.temporalContext.trim().slice(0, 200)
      : null;
  const assumption =
    typeof hint.assumption === "string" && hint.assumption.trim()
      ? hint.assumption.trim().slice(0, 80)
      : null;
  const cleanedEntities = cleanQuestionEntities(hint.entities);
  const semanticTarget = isValidSemanticTarget(hint.semanticTarget) ? hint.semanticTarget : null;
  const actionPhrase =
    typeof hint.actionPhrase === "string" && hint.actionPhrase.trim()
      ? hint.actionPhrase.trim().slice(0, 120)
      : null;
  const semanticRoles = cleanSemanticRoles(rolesFromRecord(hint as unknown as Record<string, unknown>));

  return {
    normalizedQuestion,
    semanticTarget,
    propositionText:
      typeof hint.propositionText === "string" && hint.propositionText.trim()
        ? hint.propositionText.trim().replace(/\s+/g, " ").slice(0, 240)
        : null,
    propositionKind: isValidPropositionKind(hint.propositionKind) ? hint.propositionKind : null,
    subject: subject ?? (subjects[0] ?? null),
    subjects,
    intent: intent ?? (intents[0] ?? null),
    intents,
    temporalContext,
    timeframe: typeof hint.timeframe === "string" ? hint.timeframe.trim().slice(0, 120) || null : null,
    requestedAnswerType,
    temporalOrientation,
    temporalAspect: isValidTemporalAspect(hint.temporalAspect) ? hint.temporalAspect : null,
    referencedEvents: cleanStringList(hint.referencedEvents),
    reportedFacts: cleanStringList(hint.reportedFacts),
    embeddedAssumptions: cleanStringList(hint.embeddedAssumptions),
    unresolvedAmbiguities: cleanStringList(hint.unresolvedAmbiguities),
    missingInformation: cleanStringList(hint.missingInformation),
    implicitSubjects,
    semanticConfidence: confidence,
    uncertain: typeof hint.uncertain === "boolean" ? hint.uncertain : false,
    negation: hint.negation === true,
    negationScope: isValidNegationScope(hint.negationScope) ? hint.negationScope : null,
    conditional: hint.conditional === true,
    modality: isValidModality(hint.modality) ? hint.modality : null,
    stakes,
    alternatives: cleanStringList(hint.alternatives, 4, 120),
    entities: cleanedEntities,
    geographicConstraints: cleanStringList(hint.geographicConstraints, 6, 120),
    assumption,
    isProposition: hint.isProposition === true,
    propositionDesirability:
      hint.propositionDesirability === "desirable" ||
      hint.propositionDesirability === "undesirable" ||
      hint.propositionDesirability === "neutral"
        ? hint.propositionDesirability
        : "neutral",
    propositionConcepts: cleanStringList(hint.propositionConcepts, 12, 40).map((item) => item.toLowerCase()),
    actionPhrase,
    actionStance: isValidActionStance(hint.actionStance) ? hint.actionStance : null,
    semanticRoles,
  };
}

export interface ParsedQuestionUnderstanding extends QuestionUnderstandingHint {
  language: string | null;
  isEnglish: boolean;
}

const SCALAR_STRING_FIELDS = [
  "language",
  "normalizedQuestion",
  "semanticTarget",
  "propositionText",
  "propositionKind",
  "subject",
  "intent",
  "requestedAnswerType",
  "temporalOrientation",
  "temporalContext",
  "timeframe",
  "temporalAspect",
  "negationScope",
  "modality",
  "stakes",
  "assumption",
  "propositionDesirability",
  "actionPhrase",
  "actionStance",
] as const;

const LOWERCASE_ENUM_FIELDS = [
  "semanticTarget",
  "propositionKind",
  "subject",
  "intent",
  "requestedAnswerType",
  "temporalOrientation",
  "temporalAspect",
  "negationScope",
  "modality",
  "stakes",
  "assumption",
  "propositionDesirability",
  "actionStance",
] as const;

const REQUESTED_ANSWER_TYPE_ALIASES: Record<string, RequestedAnswerType> = {
  advice: "guidance",
  "how-to": "guidance",
  howto: "guidance",
  open: "interpretation",
  choice: "decision",
  choices: "decision",
  option: "decision",
  options: "decision",
  when: "timing",
  why: "explanation",
  explain: "explanation",
  forecast: "prediction",
  "yes/no": "yes-no",
  yesno: "yes-no",
};

const NON_INTENT_MODALITY_VALUES = new Set([
  "factual",
  "possibility",
  "recommendation",
  "conditional",
  "hypothetical",
  "other",
]);

const INTENT_ALIASES: Record<string, QuestionIntent> = {
  interpretation: "explanation",
  "yes/no": "yes-no",
  yesno: "yes-no",
  "how-to": "behavioral-guidance",
  howto: "behavioral-guidance",
};

function normalizeIntentValue(value: string): string | null {
  const lower = value.trim().toLowerCase();
  if (lower === "general" || NON_INTENT_MODALITY_VALUES.has(lower)) return null;
  const mapped = INTENT_ALIASES[lower] ?? lower;
  return mapped;
}

function unwrapScalarString(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  for (const item of value) {
    if (typeof item === "string" && item.trim()) return item;
  }
  return null;
}

/**
 * Canonicalises structural representation noise from the language model before validation:
 * scalar fields arrive as single strings even when the model emits a single-element or
 * primary-first array, enum values use lowercase canonical tokens, and semantically redundant
 * cross-field combinations are reconciled. It never derives meaning from question text and the
 * same function is used on the server and in the browser.
 */
export function canonicalizeQuestionUnderstandingRecord(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...record };
  for (const key of SCALAR_STRING_FIELDS) {
    if (hasOwn(next, key)) next[key] = unwrapScalarString(next[key]);
  }
  for (const key of LOWERCASE_ENUM_FIELDS) {
    if (typeof next[key] === "string") next[key] = (next[key] as string).trim().toLowerCase();
  }
  if (next.subject === "general") next.subject = null;
  if (typeof next.intent === "string") {
    const normalizedIntent = normalizeIntentValue(next.intent);
    if (normalizedIntent === null) next.intent = null;
    else if (normalizedIntent !== next.intent || INTENT_ALIASES[next.intent]) next.intent = normalizedIntent;
  }
  if (Array.isArray(next.subjects)) {
    next.subjects = next.subjects.filter((item) => item !== "general");
  }
  if (Array.isArray(next.intents)) {
    next.intents = next.intents.flatMap((item) => {
      if (typeof item !== "string") return [item];
      const normalizedIntent = normalizeIntentValue(item);
      return normalizedIntent === null ? [] : [normalizedIntent];
    });
  }
  if (typeof next.requestedAnswerType === "string" && !isValidAnswerType(next.requestedAnswerType)) {
    const rawAlias = next.requestedAnswerType;
    const mapped = REQUESTED_ANSWER_TYPE_ALIASES[rawAlias] ?? null;
    if (mapped) {
      next.requestedAnswerType =
        rawAlias === "advice" && next.intent === "communication-guidance"
          ? "communication-guidance"
          : mapped;
    }
  }
  if (
    next.uncertain === false &&
    ((Array.isArray(next.unresolvedAmbiguities) && next.unresolvedAmbiguities.length > 0) ||
      (Array.isArray(next.missingInformation) && next.missingInformation.length > 0))
  ) {
    next.uncertain = true;
  }
  if (
    typeof next.actionPhrase === "string" &&
    next.actionPhrase.trim() &&
    next.actionStance === "none"
  ) {
    next.actionStance = "descriptive";
  }
  return next;
}

const REQUIRED_PROVIDER_KEYS = [
  "language",
  "isEnglish",
  "normalizedQuestion",
  "semanticTarget",
  "subject",
  "subjects",
  "intent",
  "intents",
  "requestedAnswerType",
  "temporalOrientation",
  "isProposition",
  "propositionDesirability",
  "propositionConcepts",
  "actionPhrase",
  "actionStance",
  "semanticRoles",
  "negation",
  "conditional",
  "uncertain",
  "semanticConfidence",
] as const;

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}
function isStringArray(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}
function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

/**
 * Cross-field validation of the complete authoritative contract. Missing core semantic fields,
 * invalid identifiers/types and internal contradictions are rejected instead of being repaired
 * from question text. Optional extension fields may be absent, but when present must be valid.
 */
export function validateQuestionUnderstandingRecord(record: Record<string, unknown>): string[] {
  const issues: string[] = [];
  for (const key of REQUIRED_PROVIDER_KEYS) {
    if (!hasOwn(record, key)) issues.push(`missing-${key}`);
  }

  const stringFields = [
    "normalizedQuestion", "language", "temporalContext", "timeframe", "propositionText",
    "actionPhrase", "assumption",
  ];
  for (const key of stringFields) {
    if (hasOwn(record, key) && !isNullableString(record[key])) issues.push(`invalid-${key}`);
  }
  if (typeof record.normalizedQuestion !== "string" || !record.normalizedQuestion.trim()) {
    issues.push("normalized-question-missing");
  }

  const booleanFields = ["isEnglish", "uncertain", "negation", "conditional", "isProposition", "fallback"];
  for (const key of booleanFields) {
    if (hasOwn(record, key) && record[key] !== null && typeof record[key] !== "boolean") {
      issues.push(`invalid-${key}`);
    }
  }
  if (typeof record.semanticConfidence !== "number" || !Number.isFinite(record.semanticConfidence) ||
      record.semanticConfidence < 0 || record.semanticConfidence > 1) {
    issues.push("invalid-semanticConfidence");
  }

  const enumFields: [string, (value: unknown) => boolean][] = [
    ["semanticTarget", isValidSemanticTarget],
    ["requestedAnswerType", (value) => value === null || isValidAnswerType(value)],
    ["temporalOrientation", (value) => value === null || isValidTemporalOrientation(value)],
    ["temporalAspect", (value) => value === null || isValidTemporalAspect(value)],
    ["stakes", (value) => value === null || isValidQuestionStakes(value)],
    ["assumption", (value) => value === null || typeof value === "string"],
    ["propositionKind", (value) => value === null || isValidPropositionKind(value)],
    ["modality", (value) => value === null || isValidModality(value)],
    ["negationScope", (value) => value === null || isValidNegationScope(value)],
    ["actionStance", (value) => value === null || isValidActionStance(value)],
    ["propositionDesirability", (value) => value === null || value === "desirable" || value === "undesirable" || value === "neutral"],
  ];
  for (const [key, validator] of enumFields) {
    if (hasOwn(record, key) && !validator(record[key])) issues.push(`invalid-${key}`);
  }
  if (!isValidSemanticTarget(record.semanticTarget)) issues.push("semantic-target-missing");

  const subjectFields = ["subject", "intent", "language"];
  for (const key of subjectFields) {
    if (hasOwn(record, key) && record[key] !== null && typeof record[key] !== "string") issues.push(`invalid-${key}`);
  }
  if (hasOwn(record, "subject") && record.subject !== null && !isValidQuestionSubject(record.subject)) {
    issues.push("invalid-subject");
  }
  if (hasOwn(record, "intent") && record.intent !== null && !isValidQuestionIntent(record.intent)) {
    issues.push("invalid-intent");
  }
  if (hasOwn(record, "subjects") && (!Array.isArray(record.subjects) || !record.subjects.every(isValidQuestionSubject))) {
    issues.push("invalid-subjects");
  }
  if (hasOwn(record, "intents") && (!Array.isArray(record.intents) || !record.intents.every(isValidQuestionIntent))) {
    issues.push("invalid-intents");
  }
  const listFields = [
    "referencedEvents", "reportedFacts", "embeddedAssumptions", "unresolvedAmbiguities",
    "missingInformation", "implicitSubjects", "alternatives", "geographicConstraints",
  ];
  for (const key of listFields) {
    if (hasOwn(record, key) && !isStringArray(record[key])) issues.push(`invalid-${key}`);
  }
  for (const key of ["referencedEvents", "reportedFacts", "embeddedAssumptions", "unresolvedAmbiguities", "missingInformation", "geographicConstraints"]) {
    if (hasOwn(record, key) && Array.isArray(record[key]) && !isStringArray(record[key])) issues.push(`invalid-${key}`);
  }
  if (hasOwn(record, "alternatives") && Array.isArray(record.alternatives) && !isStringArray(record.alternatives)) {
    issues.push("invalid-alternatives");
  }
  if (hasOwn(record, "propositionConcepts") && !isStringArray(record.propositionConcepts)) {
    issues.push("invalid-propositionConcepts");
  }
  if (hasOwn(record, "entities") && !Array.isArray(record.entities)) issues.push("invalid-entities");
  if (hasOwn(record, "geographicConstraints") && !isStringArray(record.geographicConstraints)) issues.push("invalid-geographicConstraints");

  if (hasOwn(record, "semanticRoles")) {
    const roles = record.semanticRoles;
    if (roles !== null) {
      if (!roles || typeof roles !== "object" || Array.isArray(roles)) {
        issues.push("invalid-semanticRoles");
      } else {
        const roleRecord = roles as Record<string, unknown>;
        for (const key of ["actor", "recipient", "action", "purpose", "temporalContext", "outcome"]) {
          if (roleRecord[key] !== undefined && roleRecord[key] !== null && typeof roleRecord[key] !== "string") {
            issues.push(`invalid-semanticRoles-${key}`);
          }
        }
      }
    }
  }

  if (typeof record.negation !== "boolean") issues.push("invalid-negation");
  if (typeof record.conditional !== "boolean") issues.push("invalid-conditional");
  if (typeof record.isProposition !== "boolean") issues.push("invalid-isProposition");

  const negationScope = typeof record.negationScope === "string" ? record.negationScope : null;
  const modality = typeof record.modality === "string" ? record.modality : null;
  const actionStance = typeof record.actionStance === "string" ? record.actionStance : null;
  const actionPhrase = typeof record.actionPhrase === "string" ? record.actionPhrase.trim() : null;
  const propositionKind = typeof record.propositionKind === "string" ? record.propositionKind : null;
  if (record.negation === true && negationScope === "none") issues.push("negation-scope-contradiction");
  if (record.negation === false && negationScope === "main") issues.push("negation-scope-contradiction");
  if (record.conditional === true && modality === "factual") issues.push("modality-conditional-contradiction");
  if (record.conditional === false && (modality === "conditional" || modality === "hypothetical")) {
    issues.push("modality-conditional-contradiction");
  }
  if (actionStance && actionStance !== "none" && !actionPhrase) issues.push("action-stance-without-action");
  if (actionStance === "none" && actionPhrase) issues.push("action-without-directive-stance");
  if (record.isProposition === true && record.propositionDesirability === null) {
    issues.push("invalid-propositionDesirability");
  }
  if (record.isProposition === true && hasOwn(record, "propositionKind") && propositionKind === null) {
    issues.push("proposition-kind-missing");
  }
  if (Array.isArray(record.unresolvedAmbiguities) && record.unresolvedAmbiguities.length > 0 && record.uncertain === false) {
    issues.push("ambiguity-uncertainty-contradiction");
  }
  if (Array.isArray(record.missingInformation) && record.missingInformation.length > 0 && record.uncertain === false) {
    issues.push("missing-information-uncertainty-contradiction");
  }
  return [...new Set(issues)];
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
    const record = canonicalizeQuestionUnderstandingRecord(parsed as Record<string, unknown>);
    const issues = validateQuestionUnderstandingRecord(record);
    if (issues.length) return { ok: false, issues };

    const subject = isValidQuestionSubject(record.subject) && record.subject !== "general" ? record.subject : null;
    const subjects = Array.isArray(record.subjects)
      ? [...new Set(record.subjects.filter((item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general"))]
      : [];
    const intent = isValidQuestionIntent(record.intent) && record.intent !== "general" ? record.intent : null;
    const intents = Array.isArray(record.intents)
      ? [...new Set(record.intents.filter((item): item is QuestionIntent => isValidQuestionIntent(item) && item !== "general"))]
      : [];
    const implicitSubjects = Array.isArray(record.implicitSubjects)
      ? [...new Set(record.implicitSubjects.filter((item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general"))]
      : [];
    const hint = sanitizeUnderstandingHint({
      normalizedQuestion: String(record.normalizedQuestion).trim().replace(/\s+/g, " ").slice(0, MAX_NORMALIZED_QUESTION_CHARS),
      semanticTarget: record.semanticTarget as SemanticTarget,
      propositionText: record.propositionText as string | null | undefined,
      propositionKind: record.propositionKind as PropositionKind | null | undefined,
      subject,
      subjects,
      intent,
      intents,
      temporalContext: record.temporalContext as string | null | undefined,
      timeframe: record.timeframe as string | null | undefined,
      requestedAnswerType: record.requestedAnswerType as RequestedAnswerType | null | undefined,
      temporalOrientation: record.temporalOrientation as TemporalOrientation | null | undefined,
      temporalAspect: record.temporalAspect as TemporalAspect | null | undefined,
      referencedEvents: Array.isArray(record.referencedEvents) ? record.referencedEvents as string[] : [],
      reportedFacts: Array.isArray(record.reportedFacts) ? record.reportedFacts as string[] : [],
      implicitSubjects,
      embeddedAssumptions: Array.isArray(record.embeddedAssumptions) ? record.embeddedAssumptions as string[] : [],
      unresolvedAmbiguities: Array.isArray(record.unresolvedAmbiguities) ? record.unresolvedAmbiguities as string[] : [],
      missingInformation: Array.isArray(record.missingInformation) ? record.missingInformation as string[] : [],
      semanticConfidence: record.semanticConfidence as number,
      uncertain: record.uncertain as boolean,
      negation: record.negation as boolean,
      negationScope: record.negationScope as NegationScope | null | undefined,
      conditional: record.conditional as boolean,
      modality: record.modality as Modality | null | undefined,
      stakes: record.stakes as QuestionStakes | null | undefined,
      alternatives: Array.isArray(record.alternatives) ? record.alternatives as string[] : [],
      entities: Array.isArray(record.entities) ? record.entities as QuestionUnderstandingHint["entities"] : [],
      geographicConstraints: Array.isArray(record.geographicConstraints) ? record.geographicConstraints as string[] : [],
      assumption: record.assumption as string | null | undefined,
      isProposition: record.isProposition as boolean,
      propositionDesirability: record.propositionDesirability as QuestionDesirability,
      propositionConcepts: Array.isArray(record.propositionConcepts) ? record.propositionConcepts as string[] : [],
      actionPhrase: record.actionPhrase as string | null | undefined,
      actionStance: record.actionStance as ActionStance | null | undefined,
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
  const subject = isValidQuestionSubject(record.subject) && record.subject !== "general" ? record.subject : null;
  const subjects = Array.isArray(record.subjects)
    ? record.subjects.filter((item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general")
    : [];
  const intent = isValidQuestionIntent(record.intent) && record.intent !== "general" ? record.intent : null;
  const intents = Array.isArray(record.intents)
    ? record.intents.filter((item): item is QuestionIntent => isValidQuestionIntent(item) && item !== "general")
    : [];
  const implicitSubjects = Array.isArray(record.implicitSubjects)
    ? record.implicitSubjects.filter((item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general")
    : [];
  const hint = sanitizeUnderstandingHint({
    normalizedQuestion: String(record.normalizedQuestion).trim(),
    semanticTarget: record.semanticTarget as SemanticTarget,
    propositionText: record.propositionText as string | null | undefined,
    propositionKind: record.propositionKind as PropositionKind | null | undefined,
    subject,
    subjects,
    intent,
    intents,
    temporalContext: record.temporalContext as string | null | undefined,
    timeframe: record.timeframe as string | null | undefined,
    requestedAnswerType: record.requestedAnswerType as RequestedAnswerType | null | undefined,
    temporalOrientation: record.temporalOrientation as TemporalOrientation | null | undefined,
    temporalAspect: record.temporalAspect as TemporalAspect | null | undefined,
    referencedEvents: record.referencedEvents as string[] | undefined,
    reportedFacts: record.reportedFacts as string[] | undefined,
    implicitSubjects,
    embeddedAssumptions: record.embeddedAssumptions as string[] | undefined,
    unresolvedAmbiguities: record.unresolvedAmbiguities as string[] | undefined,
    missingInformation: record.missingInformation as string[] | undefined,
    semanticConfidence: record.semanticConfidence as number,
    uncertain: record.uncertain as boolean,
    negation: record.negation as boolean,
    negationScope: record.negationScope as NegationScope | null | undefined,
    conditional: record.conditional as boolean,
    modality: record.modality as Modality | null | undefined,
    stakes: record.stakes as QuestionStakes | null | undefined,
    alternatives: Array.isArray(record.alternatives) ? record.alternatives as string[] : [],
    entities: Array.isArray(record.entities) ? record.entities as QuestionEntity[] : [],
    geographicConstraints: Array.isArray(record.geographicConstraints) ? record.geographicConstraints as string[] : [],
    assumption: record.assumption as string | null | undefined,
    isProposition: record.isProposition as boolean,
    propositionDesirability: record.propositionDesirability as QuestionDesirability,
    propositionConcepts: Array.isArray(record.propositionConcepts) ? record.propositionConcepts as string[] : [],
    actionPhrase: record.actionPhrase as string | null | undefined,
    actionStance: record.actionStance as ActionStance | null | undefined,
    semanticRoles: cleanSemanticRoles(rolesFromRecord(record)),
  });
  return {
    source: "ai",
    originalQuestion: question,
    normalizedQuestion: hint.normalizedQuestion,
    semanticTarget: hint.semanticTarget ?? null,
    propositionText: hint.propositionText ?? null,
    propositionKind: hint.propositionKind ?? null,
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
    temporalAspect: hint.temporalAspect ?? null,
    referencedEvents: hint.referencedEvents ?? [],
    reportedFacts: hint.reportedFacts ?? [],
    embeddedAssumptions: hint.embeddedAssumptions ?? [],
    unresolvedAmbiguities: hint.unresolvedAmbiguities ?? [],
    missingInformation: hint.missingInformation ?? [],
    implicitSubjects: hint.implicitSubjects ?? [],
    semanticConfidence: hint.semanticConfidence ?? 0,
    uncertain: Boolean(hint.uncertain),
    negation: Boolean(hint.negation),
    negationScope: hint.negationScope ?? null,
    conditional: Boolean(hint.conditional),
    modality: hint.modality ?? null,
    stakes: hint.stakes ?? null,
    alternatives: hint.alternatives ?? [],
    entities: hint.entities ?? [],
    geographicConstraints: hint.geographicConstraints ?? [],
    assumption: hint.assumption ?? null,
    isProposition: hint.isProposition ?? false,
    propositionDesirability: hint.propositionDesirability ?? "neutral",
    propositionConcepts: hint.propositionConcepts ?? [],
    actionPhrase: hint.actionPhrase ?? null,
    actionStance: hint.actionStance ?? null,
    semanticRoles: hint.semanticRoles ?? null,
    cached: Boolean(record.cached),
    fallback: Boolean(record.fallback),
    reason: typeof record.reason === "string" ? record.reason : undefined,
    issues: Array.isArray(record.issues) ? record.issues.filter((item): item is string => typeof item === "string") : undefined,
    meta: typeof record.meta === "object" && record.meta !== null ? (record.meta as QuestionUnderstandingMeta) : undefined,
  };
}
