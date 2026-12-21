import { QUESTION_SUBJECTS, QUESTION_INTENTS, type QuestionSubject, type QuestionIntent, type SemanticRoles } from "./schema";
import { normalizeDomainSpelling } from "./domain-spelling";
import { deriveQuestionContractFields, type QuestionUnderstandingHint } from "./question-understanding";
import { normalizeLanguageCode } from "./language-codes";
import { semanticTargetFromSignals, type SemanticTarget } from "./semantic-target";
import { extractNamedEntities, type NamedEntity } from "./entities";
import { isCausalYesNoQuestion, isHypotheticalReference, isTimingChoice, splitQuestionClauses } from "./question-parts";
import type { RequestedAnswerType, TemporalOrientation } from "./question-understanding";

export type {
  QuestionSubject,
  QuestionIntent,
} from "./schema";

export interface QuestionAnalysis {
  question: string;
  subjects: QuestionSubject[];
  subject: QuestionSubject | null;
  intent: QuestionIntent | null;
  intents: QuestionIntent[];
  negation: boolean;
  conditional: boolean;
  assumption: string | null;
  isProposition: boolean;
  propositionDesirability: "desirable" | "undesirable" | "neutral";
  propositionConcepts: string[];
  actionPhrase: string | null;
  ambiguous: boolean;
  understood: boolean;
  /** Set when the question carries legal or critical financial consequences; health maps to "medical". */
  stakes: "medical" | "legal" | "financial" | null;
  /** A concrete event the question places the reading around ("her visit to Denmark"). */
  temporalContext: string | null;
  /** The period the question asks about ("over the coming weeks"), when stated. */
  timeframe: string | null;
  /** Original verbatim question and normalized question when an understanding layer was used. */
  originalQuestion?: string;
  normalizedQuestion?: string | null;
  semanticTarget?: SemanticTarget | null;
  detectedLanguage?: string;
  normalizedLanguage?: string | null;
  entities?: NamedEntity[];
  alternatives?: string[];
  focus?: { subject?: QuestionSubject | null; intent?: QuestionIntent | null } | null;
  understandingSource?: "rules" | "understanding-service" | "native-neutral" | "native-predefined";
  uncertain?: boolean;
  requestedAnswerType?: RequestedAnswerType | null;
  temporalOrientation?: TemporalOrientation | null;
  referencedEvents?: string[];
  embeddedAssumptions?: string[];
  unresolvedAmbiguities?: string[];
  missingInformation?: string[];
  implicitSubjects?: QuestionSubject[];
  semanticConfidence?: number;
  semanticRoles?: SemanticRoles;
}

export interface EffectiveQuestionOptions {
  originalQuestion?: string;
  originalUnderstanding?: QuestionUnderstandingHint | null;
  focus?: { subject?: QuestionSubject; intent?: QuestionIntent } | null;
  /** Validated understanding supplied by the single question-understanding service. */
  understanding?: QuestionUnderstandingHint | null;
}

const OUT_OF_DOMAIN = /\b(weather|forecast|football|soccer|basketball|match score|election|capital of|washing machine|stock price|share price|price of gold|recipe|cook|cooking|bake|baking|bread|sourdough|repair|bicycle|train to|flight to|bus to|temperature|president|prime minister|king of|queen of|movie|film|song|album|planet|mars|jupiter|saturn|bitcoin|lottery number|homework|password|website|programming|javascript)\b/i;
const LENORMAND_CUE = /\b(cards?|spread|reading|oracle|lenormand|question|situation)\b/i;

export function isClearlyOutOfDomain(question: string): boolean {
  return OUT_OF_DOMAIN.test(question) && !LENORMAND_CUE.test(question);
}

const TEMPORAL_EVENT = /\b(?:after|before|during|following|around|until|since|by the time of|leading up to)\s+((?:her|his|their|my|our|your|the|a|an|this|that)\s+)?([^,.;?!]+)/i;
const TIMEFRAME_PATTERN = /\b(?:(?:over|in|during|across|throughout|within)?\s*(?:the\s+)?(?:coming|next|upcoming)\s+(?:few\s+)?(?:days?|weeks?|months?|years?)|(?:this|next)\s+(?:week|month|year|weekend|season)|in the (?:near )?future|tomorrow (?:morning|afternoon|evening|night)|today|tonight|tomorrow|this (?:morning|afternoon|evening)|right now|long[- ]term)\b/i;

/** Extract a concrete event and period the question frames the reading around. */
export function extractTemporalContext(question: string): { phrase: string; full: string; index: number } | null {
  const match = TEMPORAL_EVENT.exec(question);
  if (!match || match.index === undefined) return null;
  const phrase = match[0].replace(/^\b(?:after|before|during|following|around|until|since|by the time of|leading up to)\s+/i, "").trim();
  if (!phrase || phrase.length > 90) return null;
  if (/^(?:what|which|how|why|when|who|whether)\b/i.test(phrase)) return null;
  if (isHypotheticalReference(question.slice(0, match.index + match[0].length))) return null;
  return { phrase, full: match[0], index: match.index };
}

export function extractTimeframe(question: string): string | null {
  // "tonight or tomorrow" is a choice between timing options, not an established horizon.
  if (splitQuestionClauses(question).some((clause) => isTimingChoice(clause))) return null;
  const match = TIMEFRAME_PATTERN.exec(question);
  return match ? match[0].trim().toLowerCase() : null;
}

function isSubject(value: string | null): value is QuestionSubject {
  return Boolean(value) && (QUESTION_SUBJECTS as readonly string[]).includes(value as string);
}

function isIntent(value: string | null): value is QuestionIntent {
  return Boolean(value) && (QUESTION_INTENTS as readonly string[]).includes(value as string);
}

const ASK_START = /^(?:should|shall|will|would|can|could|do|does|did|is|are|am|was|were|has|have|had|what|when|where|why|how|who|which|whether)\b/i;

/**
 * Negation and conditionals belong to the ask itself. A declarative background statement
 * ("she has not yet let me know...") must not turn the whole question negative.
 */
function mainQuestionText(question: string): string {
  const trimmed = question.trim();
  if (!trimmed) return "";
  const sentences = trimmed.split(/(?<=[?.!;])\s+|\n+/).map((part) => part.trim()).filter(Boolean);
  const asks = sentences.filter((sentence) => sentence.endsWith("?") || ASK_START.test(sentence));
  return (asks.length ? asks : sentences).join(" ");
}

function detectNegationText(text: string): boolean {
  return NEGATION_WORDS.some((word) => text.includes(word));
}

function detectNegationInQuestion(question: string): boolean {
  return detectNegationText(normalize(normalizeDomainSpelling(mainQuestionText(question))));
}

function detectConditionalText(text: string): boolean {
  return CONDITIONAL_WORDS.some((word) => indexOfWord(text, word) !== -1 || text.includes(` ${word} `));
}

function detectAssumptionText(text: string): string | null {
  for (const candidate of ASSUMPTION_FLAGS) {
    if (candidate.phrases.some((phrase) => text.includes(` ${phrase} `) || text.includes(`${phrase} `) || text.includes(` ${phrase}`))) {
      return candidate.flag;
    }
  }
  return null;
}

function detectStakesText(subject: QuestionSubject | null, text: string): QuestionAnalysis["stakes"] {
  if (subject === "health") return "medical";
  if (LEGAL_WORDS.some((word) => text.includes(` ${word} `) || text.includes(` ${word}`))) return "legal";
  if (CRITICAL_FINANCIAL_WORDS.some((word) => text.includes(` ${word} `) || text.includes(` ${word}`))) return "financial";
  return null;
}

/**
 * Convert the validated question-understanding context directly into the native engine's analysis
 * view. This is the only primary-path classification; local rule routing is fallback-only.
 */
function analysisFromUnderstanding(
  question: string,
  sourceQuestion: string,
  options: EffectiveQuestionOptions,
  hint: NonNullable<EffectiveQuestionOptions["understanding"]>,
): QuestionAnalysis {
  const normalizedQuestion = hint.normalizedQuestion?.trim() || null;
  const text = normalize(sourceQuestion);
  const hintSubjects = (hint.subjects ?? []).filter(
    (item): item is QuestionSubject => isSubject(item) && item !== "general",
  );
  const hintIntents = (hint.intents ?? []).filter(
    (item): item is QuestionIntent => isIntent(item) && item !== "general",
  );
  const hintSubject = isSubject(hint.subject ?? null) && hint.subject !== "general" ? hint.subject : null;
  const hintIntent = isIntent(hint.intent ?? null) && hint.intent !== "general" ? hint.intent : null;
  let subject: QuestionSubject | null = hintSubject ?? hintSubjects[0] ?? null;
  let subjects = [...new Set([...(subject ? [subject] : []), ...hintSubjects])];
  let intent: QuestionIntent | null = hintIntent ?? hintIntents[0] ?? null;
  let intents = [...new Set([...(intent ? [intent] : []), ...hintIntents])];

  const originalText = options.originalQuestion?.trim() || "";
  const isFollowUp = Boolean(originalText && originalText !== sourceQuestion.trim());
  const originalHint = isFollowUp ? options.originalUnderstanding ?? null : null;
  const originalHintSubject =
    originalHint && isSubject(originalHint.subject ?? null) && originalHint.subject !== "general"
      ? originalHint.subject
      : null;
  const originalHintSubjects = (originalHint?.subjects ?? []).filter(
    (item): item is QuestionSubject => isSubject(item) && item !== "general",
  );
  const originalHintIntent =
    originalHint && isIntent(originalHint.intent ?? null) && originalHint.intent !== "general"
      ? originalHint.intent
      : null;
  const originalHintIntents = (originalHint?.intents ?? []).filter(
    (item): item is QuestionIntent => isIntent(item) && item !== "general",
  );
  if (isFollowUp) {
    if (!subject) subject = originalHintSubject ?? originalHintSubjects[0] ?? null;
    if (!intent || intent === "general") intent = originalHintIntent ?? originalHintIntents[0] ?? null;
    subjects = [...new Set([...subjects, ...originalHintSubjects, ...(subject ? [subject] : [])])];
    intents = [...new Set([...intents, ...originalHintIntents, ...(intent ? [intent] : [])])];
  }

  const hintNeutral = Boolean(hint.uncertain);
  const recoveredFollowUp = isFollowUp && hintNeutral && Boolean(subject || intent);
  const neutral = hintNeutral && !recoveredFollowUp;
  const effectiveSubject = neutral ? null : subject;
  const effectiveSubjects = neutral ? [] : subjects;
  let effectiveIntent = neutral ? null : intent;
  let effectiveIntents = neutral ? ["general" as QuestionIntent] : intents.length ? intents : ["general" as QuestionIntent];
  const understood = neutral ? false : Boolean(effectiveSubject) || effectiveIntents.some((item) => item !== "general");
  const assumption =
    hint.assumption === undefined
      ? detectAssumptionText(text)
      : typeof hint.assumption === "string" && hint.assumption.trim()
        ? hint.assumption.trim().slice(0, 80)
        : null;
  const negation =
    typeof hint.negation === "boolean"
      ? hint.negation
        ? detectNegationInQuestion(sourceQuestion)
        : false
      : detectNegationInQuestion(sourceQuestion);
  const conditional =
    typeof hint.conditional === "boolean" ? hint.conditional : detectConditionalText(mainQuestionText(sourceQuestion));
  let temporalContext =
    hint.temporalContext !== undefined ? hint.temporalContext : extractTemporalContext(sourceQuestion)?.phrase ?? null;
  let timeframe =
    typeof hint.timeframe === "string" && hint.timeframe.trim()
      ? hint.timeframe.trim()
      : extractTimeframe(sourceQuestion);
  const followUpNeedsContext =
    isFollowUp &&
    ((!hintSubject && !hintIntent) ||
      /\b(?:it|this|that|they|them|he|she|him|her)\b/i.test(sourceQuestion) ||
      sourceQuestion.trim().split(/\s+/).length <= 5);
  if (followUpNeedsContext && originalHint) {
    temporalContext = temporalContext ?? originalHint.temporalContext ?? null;
    timeframe = timeframe ?? originalHint.timeframe ?? null;
  }
  const hypotheticalContext = conditional || isHypotheticalReference(sourceQuestion);
  if (temporalContext && isHypotheticalReference(temporalContext, hypotheticalContext)) temporalContext = null;
  const stakes = hint.stakes !== undefined ? hint.stakes ?? null : detectStakesText(effectiveSubject, text);
  const alternatives =
    hint.alternatives !== undefined ? hint.alternatives : extractAlternatives(sourceQuestion);
  let entities: NamedEntity[] = hint.entities !== undefined
    ? hint.entities.map((entity) => ({
        text: entity.text,
        type: (entity.type === "other" ? "unknown" : entity.type) as NamedEntity["type"],
      }))
    : extractNamedEntities(sourceQuestion);
  if (!entities.length && isFollowUp) {
    const fromFollowUp = extractNamedEntities(sourceQuestion);
    const fromOriginalHint = (originalHint?.entities ?? []).map((entity) => ({
      text: entity.text,
      type: (entity.type === "other" ? "unknown" : entity.type) as NamedEntity["type"],
    }));
    entities = fromFollowUp.length ? fromFollowUp : fromOriginalHint;
  }
  const rawUnresolvedAmbiguities = hint.unresolvedAmbiguities ?? [];
  const hasNamedReference =
    entities.some((entity) => entity.type === "person") || /\b(?:i|me|my|us|our)\b/i.test(sourceQuestion);
  const referentialAmbiguity = rawUnresolvedAmbiguities.some((item) => {
    if (/\b(?:relationship(?:\s+type)?|role|status|nature of the bond)\b/i.test(item) && !/\b(?:pronoun|which person|who .* refers|name)\b/i.test(item)) {
      return false;
    }
    return (
      /\b(?:pronoun|antecedent|referent|refers?|unclear who|which person|unnamed person|identity of the person)\b/i.test(item) ||
      (!hasNamedReference && /\b(?:it|this|that|they|them)\b/i.test(item))
    );
  });
  const ambiguous =
    !neutral &&
    referentialAmbiguity &&
    !(isFollowUp && Boolean(subject || originalHintSubject));
  const requestedAnswerType = hint.requestedAnswerType ?? answerTypeFor(effectiveIntents);
  const temporalOrientation =
    hint.temporalOrientation ??
    temporalOrientationFor(effectiveIntents, temporalContext, timeframe, assumption);
  const referencedEvents = (hint.referencedEvents?.length
    ? hint.referencedEvents
    : temporalContext
      ? [temporalContext]
      : []
  ).filter((item) => !isHypotheticalReference(item, hypotheticalContext));
  const embeddedAssumptions = hint.embeddedAssumptions?.length
    ? hint.embeddedAssumptions
    : assumption
      ? [assumption]
      : [];
  const unresolvedAmbiguities = ambiguous
    ? rawUnresolvedAmbiguities.length
      ? rawUnresolvedAmbiguities
      : ["the question contains a reference that is not resolved"]
    : neutral
      ? rawUnresolvedAmbiguities
      : [];
  const missingInformation = hint.missingInformation?.length
    ? hint.missingInformation
    : !understood
      ? neutral
        ? ["semantic understanding unavailable"]
        : ["the wording does not yet provide a reliable subject or intent"]
      : [];
  const detectedLanguage = normalizeLanguageCode(hint.language) ?? "und";
  const contractFields = deriveQuestionContractFields(normalizedQuestion ?? sourceQuestion, {
    assumption: hint.assumption ?? null,
    negation: Boolean(hint.negation),
    intent: hint.intent ?? null,
    intents: hint.intents ?? [],
    requestedAnswerType: hint.requestedAnswerType ?? null,
  });
  const semanticTarget = semanticTargetFromSignals(
    {
      question: normalizedQuestion ?? sourceQuestion,
      intent: effectiveIntent,
      intents: effectiveIntents,
      subject: effectiveSubject,
      subjects: effectiveSubjects,
      entities,
      temporalContext,
      referencedEvents,
      requestedAnswerType,
    },
    hint.semanticTarget,
  );

  let effective: QuestionAnalysis = {
    question,
    subjects: effectiveSubjects,
    subject: effectiveSubject,
    intent: effectiveIntent,
    intents: effectiveIntents,
    negation,
    conditional,
    assumption,
    ambiguous,
    understood,
    stakes,
    temporalContext,
    timeframe,
    originalQuestion: options.originalQuestion ?? question,
    normalizedQuestion,
    semanticTarget,
    detectedLanguage,
    normalizedLanguage: normalizedQuestion ? "eng" : null,
    isProposition: typeof hint.isProposition === "boolean" ? hint.isProposition : contractFields.isProposition,
    propositionDesirability: hint.propositionDesirability ?? contractFields.propositionDesirability,
    propositionConcepts: hint.propositionConcepts?.length ? hint.propositionConcepts : contractFields.propositionConcepts,
    actionPhrase: typeof hint.actionPhrase === "string" ? hint.actionPhrase : contractFields.actionPhrase,
    entities,
    alternatives,
    focus: options.focus ? { subject: options.focus.subject ?? null, intent: options.focus.intent ?? null } : null,
    understandingSource: neutral ? "native-neutral" : "understanding-service",
    uncertain: !understood || ambiguous || neutral,
    requestedAnswerType,
    temporalOrientation,
    referencedEvents,
    embeddedAssumptions,
    unresolvedAmbiguities,
    missingInformation,
    implicitSubjects: hint.implicitSubjects ?? [],
    semanticConfidence: hint.semanticConfidence ?? 0,
    semanticRoles: hint.semanticRoles
      ? {
          actor: hint.semanticRoles.actor ?? null,
          recipient: hint.semanticRoles.recipient ?? null,
          action: hint.semanticRoles.action ?? null,
          purpose: hint.semanticRoles.purpose ?? null,
          temporalContext: hint.semanticRoles.temporalContext ?? temporalContext ?? null,
          outcome: hint.semanticRoles.outcome ?? null,
        }
      : deriveSemanticRoles(normalizedQuestion ?? sourceQuestion, {
          temporalContext,
          entities,
          actionPhrase: typeof hint.actionPhrase === "string" ? hint.actionPhrase : contractFields.actionPhrase,
        }),
  };

  if (options.focus) {
    const hasSubject = Boolean(options.focus.subject);
    const hasIntent = Boolean(options.focus.intent);
    if (hasSubject || hasIntent) {
      const focusedSubject = options.focus.subject ?? effective.subject;
      const focusedIntent = options.focus.intent ?? effective.intent;
      effective = {
        ...effective,
        subject: focusedSubject,
        subjects: hasSubject ? [options.focus.subject as QuestionSubject] : effective.subjects,
        intent: focusedIntent,
        intents: hasIntent ? [options.focus.intent as QuestionIntent] : effective.intents,
        understood: true,
        uncertain: false,
        focus: { subject: options.focus.subject ?? null, intent: options.focus.intent ?? null },
      };
    }
  }
  return effective;
}


const ROLE_VERBS = [
  "say", "says", "said", "saying", "tell", "tells", "told", "telling", "ask", "asks", "asked", "asking",
  "send", "sends", "sent", "sending", "text", "texts", "texted", "texting", "message", "messages", "messaged", "messaging",
  "call", "calls", "called", "calling", "contact", "contacts", "contacted", "contacting", "reach", "reached", "reaching",
  "write", "writes", "wrote", "writing", "reply", "replies", "replied", "replying", "respond", "responds", "responded", "responding",
  "answer", "answers", "answered", "answering", "apologise", "apologises", "apologised", "apologising",
  "apologize", "apologizes", "apologized", "apologizing", "explain", "explains", "explained", "explaining",
  "talk", "talks", "talked", "talking", "speak", "speaks", "spoke", "speaking", "meet", "meets", "met", "meeting",
  "react", "reacts", "reacted", "reacting", "behave", "behaves", "behaved", "behaving", "act", "acts", "acted", "acting",
  "handle", "handles", "handled", "handling", "deal", "deals", "dealt", "dealing", "approach", "approaches", "approached",
  "confront", "confronts", "confronted", "confronting", "tell", "leave", "leaves", "left", "leaving", "stay", "stays", "stayed", "staying",
  "move", "moves", "moved", "moving", "relocate", "relocates", "relocated", "get", "gets", "got", "getting",
  "find", "finds", "found", "finding", "apply", "applies", "applied", "applying", "quit", "quits", "quitting",
  "invest", "invests", "invested", "investing", "buy", "buys", "bought", "buying", "sell", "sells", "sold", "selling",
  "propose", "proposes", "proposed", "proposing", "marry", "marries", "married", "marrying", "commit", "commits", "committed",
  "take", "takes", "took", "taking", "accept", "accepts", "accepted", "accepting", "refuse", "refuses", "refused", "refusing",
  "give", "gives", "gave", "giving", "show", "shows", "showed", "showing", "offer", "offers", "offered", "offering",
  "admit", "admits", "admitted", "confess", "confesses", "confessed", "forgive", "forgives", "forgave", "forgiving",
  "pay", "pays", "paid", "paying", "help", "helps", "helped", "helping", "support", "supports", "supported", "supporting",
  "choose", "chooses", "chose", "choosing", "decide", "decides", "decided", "deciding", "wait", "waits", "waited", "waiting",
  "improve", "improves", "improved", "improving", "recover", "recovers", "recovered", "recovering", "return", "returns", "returned", "returning",
  "come", "comes", "came", "coming", "go", "goes", "went", "going", "feel", "feels", "felt", "feeling", "think", "thinks", "thought", "thinking",
  "want", "wants", "wanted", "wanting", "need", "needs", "needed", "needing", "intend", "intends", "intended", "plan", "plans", "planned", "planning",
  "present", "presents", "presented", "presenting", "communicate", "communicates", "communicated", "communicating",
  "trust", "trusts", "trusted", "trusting", "fall", "falls", "falling", "fail", "fails", "failed", "failing",
  "do", "does", "did", "doing", "develop", "develops", "developed", "developing", "evolve", "evolves", "evolved", "evolving",
  "unfold", "unfolds", "unfolded", "unfolding", "happen", "happens", "happened", "happening",
  "occur", "occurs", "occurred", "occurring", "arrive", "arrives", "arrived", "arriving", "see", "sees", "saw", "seen", "seeing", "hear", "hears", "heard", "hearing",
  "read", "reads", "reading", "restore", "restores", "restored", "restoring", "survive", "survives", "survived", "surviving",
  "want", "wants", "wanted", "wanting", "wish", "wishes", "wished", "wishing", "expect", "expects", "expected", "expecting",
];
const ROLE_VERB_RE = new RegExp(`\\b(?:${ROLE_VERBS.join("|")})\\b`, "i");
const ROLE_PERSON_RE = new RegExp(
  `^(?:me|you|us|him|her|them|he|she|his|hers|they|their|we|i|` +
  `my\\s+(?:partner|wife|husband|boyfriend|girlfriend|ex|friend|best friend|mother|mom|mum|father|dad|parent|parents|brother|sister|sibling|daughter|son|child|children|boss|manager|colleague|coworker|neighbour|neighbor|investor|business partner|partner in business|fianc[eé]e?|spouse|family|relative|aunt|uncle|cousin|therapist|doctor|landlord|tenant)|` +
  `your\\s+(?:partner|wife|husband|boyfriend|girlfriend|ex|friend|mother|mom|mum|father|dad|parent|parents|brother|sister|child|children|boss|manager|colleague|coworker|neighbour|neighbor|investor|spouse|family)|` +
  `the\\s+(?:other person|interviewer|landlord|tenant|seller|buyer|estate agent|boss|manager|colleague|coworker|neighbour|neighbor|doctor|therapist))$`,
  "i",
);
function isPersonReference(value: string): boolean {
  return ROLE_PERSON_RE.test(value.trim()) || /^[A-Z][a-z]+(?:\\s+[A-Z][a-z]+)?$/.test(value.trim());
}
const ROLE_ACTION_STOP = /\b(?:after|before|when|if|because|since|until|while|although|though|unless|whether|so that|or|today|tonight|tomorrow|this (?:morning|afternoon|evening|night|week|weekend|month|year)|next (?:day|week|weekend|month|year)|in the (?:near )?future|for now|right now|now|later|again|soon)\b/i;
const ROLE_PURPOSE_STOP = /\b(?:after|before|when|if|because|since|until|while|although|though|unless|today|tonight|tomorrow|soon|again|this (?:morning|afternoon|evening|night|week|weekend|month|year)|next (?:day|week|weekend|month|year)|right now|now|later)\b/i;

function cleanRolePhrase(value: string | null | undefined): string | null {
  if (!value) return null;
  let text = value.trim().replace(/^[,;: ]+|[?,.;:!]+$/g, "").replace(/\s+/g, " ");
  text = text.replace(/^(?:so that|in order to|about|regarding|concerning|over|to|for)\s+/i, "").trim();
  text = text.replace(/\b(?:too|very|really|just|still|also|already|ever|again|now|today|tomorrow|tonight)\b/gi, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const lower = text.toLowerCase();
  if (lower === "i" || lower === "me" || lower === "my" || lower === "myself") return "you";
  if (lower === "we" || lower === "us" || lower === "our" || lower === "ourselves") return "you both";
  text = text.replace(/^my\b/i, "your").replace(/^our\b/i, "your").replace(/^me\b/i, "you").replace(/^i\b/i, "you");
  return text;
}

function resolvePersonRole(value: string | null, entities: NamedEntity[] | undefined): string | null {
  if (!value) return null;
  const cleaned = cleanRolePhrase(value);
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  const personEntity = entities?.find((entity) => entity.type === "person");
  if (personEntity && ["she", "her", "he", "him", "they", "them"].includes(lower)) {
    return personEntity.text;
  }
  if (lower === "he" || lower === "him") return "the man you asked about";
  if (lower === "she" || lower === "her") return "the woman you asked about";
  if (lower === "they" || lower === "them") return "the person you asked about";
  return cleaned;
}

function extractPersonReference(text: string): string | null {
  const trimmed = text.replace(/^(?:the|a|an)\s+/i, "").trim();
  if (!trimmed) return null;
  const words = trimmed.split(/\s+/);
  for (let size = Math.min(words.length, 3); size >= 1; size -= 1) {
    const candidate = words.slice(0, size).join(" ");
    if (isPersonReference(candidate)) return candidate;
  }
  return null;
}

function matchPersonAfter(text: string, start: number): { value: string; end: number } | null {
  const rest = text.slice(start).replace(/^\s+/, "");
  if (!rest) return null;
  const match = rest.match(/^(?:(me|you|us|him|her|them|i|we)\b|(my\s+(?:[a-z]+\s+)?(?:partner|wife|husband|boyfriend|girlfriend|ex|friend|mother|mom|mum|father|dad|parent|parents|brother|sister|daughter|son|child|children|boss|manager|colleague|coworker|neighbour|neighbor|investor|spouse|fianc[eé]e?|family|relative|therapist|doctor|landlord|tenant))|(your\s+(?:[a-z]+\s+)?(?:partner|wife|husband|boyfriend|girlfriend|ex|friend|mother|mom|mum|father|dad|parent|parents|brother|sister|child|children|boss|manager|colleague|coworker|neighbour|neighbor|investor|spouse|family))|(the\s+(?:other person|interviewer|landlord|tenant|seller|buyer|estate agent|boss|manager|colleague|coworker|neighbour|neighbor|doctor|therapist))|([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?))\b/);
  if (!match) return null;
  const raw = match[0];
  const end = start + (text.slice(start).match(/^\s+/) ? text.slice(start).match(/^\s+/)![0].length : 0) + raw.length;
  let value = raw;
  if (/^to\s+/i.test(rest.slice(0, raw.length))) {}
  return { value, end };
}

/**
 * Derive grammatical action roles from the normalized question without a second classifier.
 * Roles are labels for the same understood question, so the named person is only the actor
 * when the syntax places them in the actor slot.
 */
export function deriveSemanticRoles(
  question: string,
  context: {
    temporalContext?: string | null;
    entities?: NamedEntity[];
    actionPhrase?: string | null;
  } = {},
): SemanticRoles {
  const raw = question.replace(/[?!.]+$/g, "").trim();
  if (!raw) {
    return { actor: null, recipient: null, action: null, purpose: null, temporalContext: context.temporalContext ?? null, outcome: null };
  }
  const styled = raw;
  const lower = raw.toLowerCase();
  const entities = context.entities ?? [];
  const mask = (text: string) => text
    .replace(/\b(?:after|before|during|following|since|around|until|by the time of|leading up to)\s+[^,.;?!]+/gi, (m) => " ".repeat(m.length))
    .replace(/\b(?:(?:over|in|during|across|throughout|within)\s+)?(?:the\s+)?(?:coming|next|upcoming)\s+(?:few\s+)?(?:days?|weeks?|months?|years?)|\b(?:this|next)\s+(?:week|month|year|weekend|season)\b|\bin the (?:near )?future\b|\btomorrow (?:morning|afternoon|evening|night)\b|\btoday\b|\btonight\b|\btomorrow\b|\bthis (?:morning|afternoon|evening)\b|\bright now\b|\blong[- ]term\b/gi, (m) => " ".repeat(m.length));
  const structured = mask(styled);
  const structuredLower = structured.toLowerCase();
  const passiveMatch = styled.match(
    /^(?:(?:what|how|when|where|why|who)\s+)?(?:should|shall|can|could|would|will)\s+(?:(.+?)\s+)?(?:be|get)\s+([a-z]+)\b(.*)$/i,
  );
  const baseMapForPassive: Record<string, string> = {
    said: "say", sent: "send", told: "tell", asked: "ask", contacted: "contact", messaged: "message",
    called: "call", written: "write", given: "give", made: "make", done: "do", explained: "explain",
    answered: "answer", replied: "reply", left: "leave", kept: "keep", heard: "hear", seen: "see",
    shown: "show", offered: "offer", paid: "pay", bought: "buy", sold: "sell", moved: "move",
    found: "find", received: "receive", restored: "restore", trusted: "trust", forgiven: "forgive",
    met: "meet", confronted: "confront", handled: "handle", changed: "change", fixed: "fix",
  };
  const passiveValid = Boolean(passiveMatch && (baseMapForPassive[passiveMatch[2]!.toLowerCase()] || /(?:ed|en|t)$/i.test(passiveMatch[2]!)));
  if (passiveMatch && passiveValid) {
    const subjectPart = (passiveMatch[1] ?? "").trim();
    const participle = passiveMatch[2]!.toLowerCase();
    const rest = (passiveMatch[3] ?? "").trim();
    const base = baseMapForPassive[participle] ?? participle.replace(/(?:ed|en)$/i, "");
    const subjectIsPerson = Boolean(subjectPart && isPersonReference(subjectPart));
    const subjectIsObject = Boolean(subjectPart && !subjectIsPerson && !/^(?:i|me|we|us|you)$/i.test(subjectPart));
    const recipientFromSubject = subjectIsPerson ? resolvePersonRole(subjectPart, entities) : null;
    let recipient: string | null = recipientFromSubject;
    const toMatch = rest.match(/^(?:to|with|toward|towards|for)\s+(.+?)(?=\s+(?:about|regarding|after|before|when|if|today|tonight|tomorrow)\b|$)/i);
    let afterTo = rest;
    if (toMatch?.[1] && isPersonReference(toMatch[1].trim())) {
      recipient = resolvePersonRole(toMatch[1].trim(), entities);
      afterTo = rest.slice(toMatch[0].length);
    }
    const aboutMatch = afterTo.match(/\b(?:about|regarding|concerning|over)\s+([^,;.?!]+)/i);
    const purpose = aboutMatch?.[1]?.trim() ?? null;
    const action = subjectIsObject ? `${base} ${subjectPart}` : base;
    return {
      actor: "you",
      recipient: cleanRolePhrase(recipient),
      action,
      purpose: purpose ? cleanRolePhrase(purpose) : null,
      temporalContext: context.temporalContext ?? null,
      outcome: action,
    };
  }
  let verbMatch: RegExpExecArray | null = null;
  const verbRe = new RegExp(ROLE_VERB_RE.source, "gi");
  let probe: RegExpExecArray | null;
  while ((probe = verbRe.exec(structured))) {
    const candidate = probe[0].toLowerCase();
    if (/^(?:do|does|did)$/.test(candidate)) {
      const rest = structured.slice(probe.index + probe[0].length);
      const next = new RegExp(ROLE_VERB_RE.source, "i").exec(rest);
      if (next && !/^(?:do|does|did)$/i.test(next[0])) continue;
    }
    if (/^(?:message|messages)$/.test(candidate) && /^\s+(?:from|to|about)\b/i.test(structured.slice(probe.index + probe[0].length))) {
      continue;
    }
    verbMatch = probe;
    break;
  }
  const verbIndex = verbMatch?.index ?? -1;
  const verb = verbMatch?.[0]?.toLowerCase() ?? null;

  let actor: string | null = null;
  if (verbIndex >= 0) {
    const before = structured.slice(0, verbIndex);
    const split = before.split(/\b(?:should|shall|will|would|can|could|do|does|did|is|are|am|was|were|has|have|had|hasn't|haven't|hadn't|isn't|aren't|wasn't|weren't|didn't|doesn't|don't|won't|wouldn't|shouldn't|couldn't|can't|how|what|why|when|where|who|which|whether|if)\b/i);
    let segment = (split[split.length - 1] ?? "").trim().replace(/^[,;:\s]+|[,;:\s]+$/g, "");
    segment = segment.replace(/\b(?:not|never|still|also|really|just|ever|again|already|first|actually|even)\b/gi, " ").replace(/\s+/g, " ").trim();
    const directFirst = segment.match(/\b(?:i|we|you)\b/i)?.[0];
    if (directFirst) actor = /^we$/i.test(directFirst) ? "you both" : "you";
    else if (segment) {
      const person = extractPersonReference(segment);
      if (person) actor = resolvePersonRole(person, entities);
    }
  }
  if (!actor) {
    if (/\b(?:should|shall|will|would|can|could|do|does|did|how|what|why|when|where)\s+(?:i|me)\b/i.test(lower)) actor = "you";
    else if (/\b(?:should|shall|will|would|can|could|do|does|did)\s+we\b/i.test(lower)) actor = "you both";
  }

  let recipient: string | null = null;
  let recipientRaw: string | null = null;
  const afterVerb = verbIndex >= 0 ? styled.slice(verbIndex + (verb?.length ?? 0)) : "";
  const afterStructured = verbIndex >= 0 ? structured.slice(verbIndex + (verb?.length ?? 0)) : "";
  const afterLower = afterStructured.toLowerCase();
  if (/\b(?:my|our)\s+(?:messages?|texts?|calls?|emails?|letters?|replies)\b/i.test(afterLower) || /\b(?:my|our)\s+(?:messages?|texts?|calls?|emails?|letters?|replies)\b/i.test(lower)) {
    if (verb && /^(?:answer|answers|answered|answering|reply|replies|replied|replying|respond|responds|responded|responding|read|reads|reading|see|sees|saw|seen|get|gets|got|getting)$/i.test(verb)) {
      recipient = "you";
      recipientRaw = "my messages";
    }
  }
  if (!recipient && afterStructured.trim()) {
    let candidate = afterStructured.trim();
    candidate = candidate.replace(/^(?:to|with|toward|towards|at|of)\s+/i, "");
    const takesPersonObject = Boolean(verb && /^(?:tell|told|ask|asked|message|messaged|text|texted|call|called|contact|contacted|send|sent|give|gave|show|showed|offer|offered|write|wrote|teach|taught|remind|reminded|reply|replied|respond|responded|answer|answered|apologise|apologize|apologised|apologized|explain|explained|talk|spoke|speak|meet|met|confront|confronted|thank|thanked|greet|greeted|help|helped|support|supported|visit|visited|see|saw|find|found|leave|left|love|loved|forgive|forgave|trust|trusted)$/i.test(verb));
    if (!/^(?:myself|yourself|himself|herself|themselves|ourselves)\b/i.test(candidate) && (takesPersonObject || /^(?:me|you|us|him|her|them|my\s+)/i.test(candidate))) {
      const person = matchPersonAfter(candidate, 0);
      if (person) {
        recipientRaw = person.value;
        recipient = resolvePersonRole(person.value, entities);
      }
    }
  }
  if (!recipient) {
    const prep = /\b(?:to|toward|towards|with|at|for|of)\s+(me|you|us|him|her|them|my\s+[a-z]+(?:\s+[a-z]+)?|your\s+[a-z]+(?:\s+[a-z]+)?|[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/;
    const m = afterStructured.match(prep) ?? structured.match(prep);
    if (m?.[1] && (isPersonReference(m[1]) || /\b(?:my|your|the|him|her|them|me|you|us)\b/i.test(m[1]))) {
      recipientRaw = m[1];
      recipient = resolvePersonRole(m[1], entities);
    }
  }

  if (!recipient && verb && /^(?:want|wants|wanted|need|needs|needed|expect|expects|expected|ask|asks|asked)$/i.test(verb)) {
    const fromMatch = afterStructured.match(/\bfrom\s+(me|you|us|him|her|them|my\s+[a-z]+|your\s+[a-z]+|[A-Z][a-z]+)\b/);
    if (fromMatch?.[1]) {
      recipientRaw = fromMatch[1];
      recipient = resolvePersonRole(fromMatch[1], entities);
    }
  }

  let action: string | null = null;
  if (verbIndex >= 0 && verb) {
    let tail = styled.slice(verbIndex, verbIndex + 90);
    const stop = tail.slice(verb.length).search(ROLE_ACTION_STOP);
    if (stop !== -1) tail = tail.slice(0, verb.length + stop);
    const comma = tail.indexOf(",");
    if (comma !== -1) tail = tail.slice(0, comma);
    const prep = tail.slice(verb.length).search(/\b(?:about|regarding|concerning|over|after|before|with|toward|towards|to|for|from|into|onto|at|in|on|between|of)\b/i);
    if (prep !== -1) tail = tail.slice(0, verb.length + prep);
    tail = tail.trim().replace(/[.?!,;:]+$/g, "");
    if (recipientRaw) {
      const escaped = recipientRaw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      tail = tail.replace(new RegExp(`\\s+${escaped}\\b`, "i"), "").replace(/\s+/g, " ").trim();
    }
    tail = tail.replace(/^i\b/i, "you");
    if (tail.split(/\s+/).filter(Boolean).length <= 1 && context.actionPhrase && /^(?:do|be|have)$/i.test(tail)) action = context.actionPhrase;
    else action = tail || context.actionPhrase || null;
  } else if (context.actionPhrase) {
    action = context.actionPhrase;
  }
  if (action) action = action.replace(/\s+/g, " ").replace(/^me$/i, "you").trim();

  let purpose: string | null = null;
  if (verbIndex >= 0) {
    const tail = structured.slice(verbIndex + (verb?.length ?? 0));
    const purposeMatch =
      tail.match(/\b(?:about|regarding|concerning|over)\s+([^,;.?!]+)/i) ??
      tail.match(/\bso\s+that\s+([^,;.?!]+)/i) ??
      tail.match(/\bso\s+(?:i|we|you|he|she|they)\s+(?:can|could|will|would|may|might)?\s*([^,;.?!]+)/i);
    if (purposeMatch?.[1]) {
      let phrase = purposeMatch[1].trim();
      const stop = phrase.search(ROLE_PURPOSE_STOP);
      if (stop !== -1) phrase = phrase.slice(0, stop).trim();
      if (phrase && !isPersonReference(phrase)) purpose = phrase;
    } else {
      const forMatch = tail.match(/\bfor\s+([^,;.?!]+)/i);
      if (forMatch?.[1]) {
        let phrase = forMatch[1].trim();
        const stop = phrase.search(ROLE_PURPOSE_STOP);
        if (stop !== -1) phrase = phrase.slice(0, stop).trim();
        if (phrase && !isPersonReference(phrase)) purpose = phrase;
      } else {
        const infMatch = tail.match(/\bto\s+([a-zA-Z]+(?:\s+[^,;.?!]+)?)/);
        if (infMatch?.[1]) {
          let phrase = infMatch[1].trim();
          const stop = phrase.search(ROLE_PURPOSE_STOP);
          if (stop !== -1) phrase = phrase.slice(0, stop).trim();
          if (phrase && !isPersonReference(phrase) && !/^(?:me|you|him|her|them|us|my|your)\b/i.test(phrase)) purpose = phrase;
        }
      }
    }
  }
  if (purpose) purpose = cleanRolePhrase(purpose);
  return {
    actor: actor ? cleanRolePhrase(actor) : null,
    recipient: recipient ? cleanRolePhrase(recipient) : null,
    action,
    purpose: purpose ? cleanRolePhrase(purpose) : null,
    temporalContext: context.temporalContext ?? null,
    outcome: action ? cleanRolePhrase(action) : null,
  };
}

/**
 * One authoritative analysis for every downstream consumer.
 *
 * A validated question-understanding context is mapped directly without local subject/intent
 * derivation or correction. Local rules are used only when no structured understanding is
 * available (native boundaries and direct callers). A follow-up inherits only from the previous
 * validated understanding, and manual focus overrides the chosen dimension.
 */
export function resolveQuestionAnalysis(
  question: string,
  options: EffectiveQuestionOptions = {},
): QuestionAnalysis {
  const sourceQuestion = options.understanding?.normalizedQuestion?.trim() || question;
  if (options.understanding) {
    return analysisFromUnderstanding(question, sourceQuestion, options, options.understanding);
  }
  if (!question.trim()) {
    return {
      question,
      subjects: [],
      subject: null,
      intent: null,
      intents: [],
      negation: false,
      conditional: false,
      assumption: null,
      ambiguous: false,
      understood: false,
      stakes: null,
      temporalContext: null,
      timeframe: null,
      originalQuestion: options.originalQuestion ?? question,
      normalizedQuestion: null,
      semanticTarget: "situation",
      isProposition: false,
      propositionDesirability: "neutral",
      propositionConcepts: [],
      actionPhrase: null,
      detectedLanguage: "und",
      normalizedLanguage: null,
      entities: [],
      alternatives: [],
      focus: options.focus ? { subject: options.focus.subject ?? null, intent: options.focus.intent ?? null } : null,
      understandingSource: "native-predefined",
      uncertain: true,
      requestedAnswerType: "general",
      temporalOrientation: "unspecified",
      referencedEvents: [],
      embeddedAssumptions: [],
      unresolvedAmbiguities: [],
      missingInformation: [],
      implicitSubjects: [],
      semanticConfidence: 0,
      semanticRoles: { actor: null, recipient: null, action: null, purpose: null, temporalContext: null, outcome: null },
    };
  }
  let effective = routeQuestion(sourceQuestion);

  if (options.originalQuestion) {
    const original = routeQuestion(options.originalQuestion);
    const originalHint = options.originalUnderstanding ?? null;
    const hintSubject =
      originalHint && isSubject(originalHint.subject ?? null) && originalHint.subject !== "general"
        ? originalHint.subject
        : null;
    const hintSubjects = (originalHint?.subjects ?? []).filter(
      (item): item is QuestionSubject => isSubject(item) && item !== "general",
    );
    const inheritedSubject = hintSubject ?? hintSubjects[0] ?? original.subject;
    if (!effective.subject && !effective.subjects.length && inheritedSubject) {
      const subjects = hintSubjects.length
        ? hintSubjects
        : original.subjects.length
          ? original.subjects
          : [inheritedSubject];
      effective = {
        ...effective,
        subject: hintSubject ?? subjects[0] ?? inheritedSubject,
        subjects: [...new Set([inheritedSubject, ...subjects])],
        understood: true,
        ambiguous: false,
      };
    }
    if (!effective.entities?.length) {
      const hintEntities = (originalHint?.entities ?? []).map((entity) => ({
        text: entity.text,
        type: (entity.type === "other" ? "unknown" : entity.type) as NamedEntity["type"],
      }));
      if (hintEntities.length) effective = { ...effective, entities: hintEntities };
      else if (original.entities?.length) effective = { ...effective, entities: original.entities };
    }
    if (effective.ambiguous && (original.subject || inheritedSubject)) {
      effective = { ...effective, ambiguous: false };
    }
    // A follow-up keeps the original event or period as background unless it names its own.
    effective = {
      ...effective,
      temporalContext: effective.temporalContext ?? originalHint?.temporalContext ?? original.temporalContext,
      timeframe: effective.timeframe ?? originalHint?.timeframe ?? original.timeframe,
    };
  }

  if (
    isCausalYesNoQuestion(sourceQuestion) &&
    effective.requestedAnswerType !== "comparison" &&
    effective.requestedAnswerType !== "decision"
  ) {
    const retained = effective.intents.filter(
      (item) =>
        !["explanation", "advice", "behavioral-guidance", "communication-guidance", "action", "obstacles", "conditions", "yes-no"].includes(
          item,
        ),
    );
    effective = {
      ...effective,
      intent: "yes-no",
      intents: ["yes-no", ...retained],
      requestedAnswerType: "yes-no",
      understood: true,
    };
  }

  if (
    /\bmove on\b/i.test(sourceQuestion) &&
    !/\b(house|home|move house|moving house|property|relocat|rent|landlord|tenant|buyer|purchase)\b/i.test(sourceQuestion) &&
    effective.subject === "housing"
  ) {
    effective = { ...effective, subject: null, subjects: [], ambiguous: false };
  }
  if (
    /\bwork out\b/i.test(sourceQuestion) &&
    !/\b(job|career|workplace|boss|colleague|employment|profession|business)\b/i.test(sourceQuestion) &&
    effective.subject === "career"
  ) {
    effective = { ...effective, subject: null, subjects: [], ambiguous: true };
  }

  const ood = isClearlyOutOfDomain(sourceQuestion);
  if (ood && !effective.subject) {
    effective = {
      ...effective,
      subject: null,
      subjects: [],
      intent: null,
      intents: [],
      understood: false,
      ambiguous: false,
    };
  }

  if (!effective.subject && /\b(cards?|spread|reading)\b/i.test(sourceQuestion)) {
    effective = { ...effective, intent: "general", intents: ["general"], understood: true };
  }

  if (options.focus) {
    const hasSubject = Boolean(options.focus.subject);
    const hasIntent = Boolean(options.focus.intent);
    if (hasSubject || hasIntent) {
      const subject = options.focus.subject ?? effective.subject;
      const intent = options.focus.intent ?? effective.intent;
      const subjects = hasSubject ? [options.focus.subject as QuestionSubject] : effective.subjects;
      const intents = hasIntent ? [options.focus.intent as QuestionIntent] : effective.intents;
      effective = {
        ...effective,
        subject,
        subjects: [...subjects],
        intent,
        intents: [...intents],
        understood: true,
      };
    }
  }

  const guidanceIntent = effective.intents.some(
    (item) => item === "behavioral-guidance" || item === "communication-guidance",
  );
  if (guidanceIntent && (!effective.subject || effective.subject === "general")) {
    const subjects = [...new Set<QuestionSubject>([
      "communication",
      ...effective.subjects.filter((item) => item !== "general"),
    ])];
    effective = {
      ...effective,
      subject: "communication",
      subjects,
      understood: true,
    };
  }
  const sourceForLanguage = question;
  const noSemanticUnderstanding = !effective.understood;
  const referencedEvents = effective.temporalContext ? [effective.temporalContext] : [];
  const embeddedAssumptions = effective.assumption ? [effective.assumption] : [];
  const unresolvedAmbiguities = effective.ambiguous
    ? ["the question contains a reference that is not resolved"]
    : [];
  const missingInformation = noSemanticUnderstanding
    ? ["the wording does not yet provide a reliable subject or intent"]
    : [];
  const implicitSubjects: QuestionSubject[] =
    effective.subjects.includes("communication") &&
    guidanceIntent &&
    !SUBJECT_PATTERNS.communication.words!.some((word) => sourceForLanguage.toLowerCase().includes(word))
      ? ["communication"]
      : [];
  const requestedAnswerType = answerTypeFor(effective.intents);
  const temporalOrientation = temporalOrientationFor(
    effective.intents,
    effective.temporalContext ?? null,
    effective.timeframe ?? null,
    effective.assumption,
  );
  const semanticConfidence = effective.understood
    ? Math.min(0.92, 0.55 + (effective.subjects.length ? 0.2 : 0) + (effective.intents.some((i) => i !== "general") ? 0.17 : 0))
    : 0;
  const entities = extractNamedEntities(sourceForLanguage);
  const contractFields = deriveQuestionContractFields(effective.normalizedQuestion ?? sourceForLanguage, {
    assumption: effective.assumption,
    negation: effective.negation,
    intent: effective.intent,
    intents: effective.intents,
    requestedAnswerType: effective.requestedAnswerType,
  });
  const semanticTarget = semanticTargetFromSignals({
    question: effective.normalizedQuestion ?? sourceForLanguage,
    intent: effective.intent,
    intents: effective.intents,
    subject: effective.subject,
    subjects: effective.subjects,
    entities,
    temporalContext: effective.temporalContext,
    requestedAnswerType,
  });
  return {
    ...effective,
    question,
    originalQuestion: options.originalQuestion ?? question,
    normalizedQuestion: null,
    semanticTarget,
    isProposition: contractFields.isProposition,
    propositionDesirability: contractFields.propositionDesirability,
    propositionConcepts: contractFields.propositionConcepts,
    actionPhrase: contractFields.actionPhrase,
    semanticRoles: deriveSemanticRoles(sourceQuestion, {
      temporalContext: effective.temporalContext ?? null,
      entities: effective.entities,
      actionPhrase: contractFields.actionPhrase,
    }),
    detectedLanguage: "und",
    normalizedLanguage: null,
    entities,
    alternatives: extractAlternatives(sourceForLanguage),
    focus: options.focus ? { subject: options.focus.subject ?? null, intent: options.focus.intent ?? null } : null,
    understandingSource: "rules",
    uncertain: !effective.understood || effective.ambiguous,
    requestedAnswerType,
    temporalOrientation,
    referencedEvents,
    embeddedAssumptions,
    unresolvedAmbiguities,
    missingInformation,
    implicitSubjects,
    semanticConfidence,
  };
}

interface Pattern {
  words?: string[];
  stems?: string[];
}

const SUBJECT_PATTERNS: Record<QuestionSubject, Pattern> = {
  love: {
    words: [
      "love", "loves", "loving", "romance", "romantic", "relationship", "relationships", "connection",
      "boyfriend", "girlfriend", "partner", "partners", "dating", "date", "soulmate", "crush", "heart", "passion",
      "fall in love", "in love", "break up", "breakup", "get back together", "reconciliation", "ex", "meet someone", "someone else", "seeing someone", "other woman", "other man", "another woman", "another man", "back to each other", "way back to each other", "back to me", "back to us",
      "reconcile", "together again", "the one", "single", "lonely", "feel about me", "feelings for me",
      "growing apart", "drifting apart", "drift apart", "intentions", "closeness",
      "emotional closeness", "closer", "emotional connection", "bond", "between us", "between you and me",
      "trust", "fidelity", "still love", "love me", "cheat", "cheating", "unfaithful", "affair",
      "emotionally distant", "emotionally unavailable", "emotionally withdrawn", "distant toward me",
    ],
    stems: ["romanc", "reconcil"],
  },
  marriage: {
    words: [
      "marriage", "marry", "married", "marrying", "wedding", "husband", "wife", "spouse",
      "engagement", "engaged", "divorce", "vows", "commitment", "committed", "settle down",
      "proposal", "propose",
    ],
    stems: ["marri", "engag"],
  },
  attraction: {
    words: [
      "attraction", "attracted", "attractive", "intimacy", "intimate", "chemistry", "fancy",
      "likes me", "like me", "fancies me", "feelings for me", "has feelings for", "secretly",
      "wants me", "interested in me", "into me",
    ],
  },
  communication: {
    words: [
      "communication", "communicate", "talk", "talking", "talk to", "conversation", "conversation",
      "text", "texting", "call", "calling", "argument", "arguments", "arguing", "fight",
      "fighting", "honest", "honesty", "lying", "lies", "truth", "apology", "apologize", "apologise",
      "discuss", "contact", "hear from", "hear back", "hear nothing", "response", "say", "says", "said", "tell", "tells", "told", "silence",
      "answering", "answer me", "message", "messages", "texts", "texted", "send", "sent", "sending",
      "reply", "replying", "replied", "gone quiet", "stopped replying", "no reply", "get in touch",
      "write back", "hear back", "hear nothing",
    ],
    stems: ["messag", "repli", "respond", "convers", "argu"],
  },
  family: {
    words: [
      "family", "relatives", "relative", "parents", "mother", "mom", "mum", "father", "dad", "daughter", "brother",
      "sister", "siblings", "children", "child", "kids", "baby", "pregnant", "pregnancy", "grandmother",
      "grandfather", "in-laws", "aunt", "uncle", "cousin", "household", "upbringing", "my kid",
    ],
    stems: ["grandchild", "son "],
  },
  friendship: {
    words: [
      "friend", "friends", "friendship", "best friend", "mate", "mates", "buddy", "buddies", "neighbour", "neighbor",
      "social circle", "falling out", "my group", "forgive", "forgiveness", "forgiving",
    ],
  },
  career: {
    words: [
      "job", "jobs", "work", "working", "career", "employment", "employer", "boss", "colleague",
      "coworker", "promotion", "raise", "fired", "redundancy", "interview", "interviewer", "applying",
      "profession", "workplace", "unemployed", "resign", "office", "contract",
      "shift", "manager", "salary", "position at work", "new job", "job offer", "job opening", "vacancy", "opening",
    ],
    stems: ["employ", "sollicit"],
  },
  business: {
    words: [
      "business", "company", "startup", "start-up", "venture", "clients", "customers", "trade", "investor", "partnership", "partner in business",
      "sales", "market", "launch", "entrepreneur", "self-employed", "side hustle", "turnover",
    ],
  },
  money: {
    words: [
      "money", "finances", "financial", "income", "salary", "wage", "wages", "debt", "debts", "bankruptcy", "bankrupt", "insolvency",
      "savings", "afford", "budget", "investment", "invest", "inheritance", "payment", "paid",
      "loan", "mortgage", "broke", "spend", "spending", "earnings", "funds", "cash", "financially",
    ],
    stems: ["financ"],
  },
  housing: {
    words: [
      "house", "home", "housing", "apartment", "flat", "move", "moving", "relocation", "relocate", "rent",
      "renting", "landlord", "tenant", "buyer", "purchaser", "seller", "estate agent", "mortgage",
      "property", "neighbourhood", "neighborhood", "emigrate", "settle", "buy a place", "new place",
      "renovation", "renovating", "renovate", "viewing", "sale",
    ],
    stems: ["relocat", "emigrat", "moving"],
  },
  education: {
    words: [
      "study", "studies", "studying", "school", "university", "college", "exam", "exams", "test",
      "course", "degree", "thesis", "learn", "learning", "teacher", "training", "qualification",
      "grades", "pass", "diploma", "class", "lecture", "education",
    ],
  },
  travel: {
    words: [
      "travel", "travelling", "traveling", "trip", "journey", "vacation", "holiday", "flight",
      "abroad", "destination", "visit", "tour", "overseas", "driving around", "driving", "drive around",
    ],
  },
  development: {
    stems: ["grow"],
    words: [
      "growth", "personal development", "myself", "self-esteem", "confidence", "purpose",
      "direction in life", "goals", "goal", "habits", "habit", "better myself", "inner",
      "mindfulness", "potential", "happiness", "happy", "growth", "change myself", "spiritual",
      "self-improvement", "my future self", "life purpose",
    ],
  },
  health: {
    words: [
      "health", "healthy", "ill", "illness", "sick", "sickness", "disease", "recovery", "recover",
      "healing", "heal", "energy", "stamina", "vitality", "tired", "exhausted", "sleep", "insomnia", "stress", "anxious",
      "anxiety", "depression", "wellbeing", "well-being", "body", "diet", "surgery", "treatment",
      "diagnosis", "pain", "symptoms",
    ],
    stems: ["therap"],
  },
  decisions: {
    words: [
      "decision", "decide", "deciding", "choice", "choose", "choosing",
      "whether", "option", "options", "dilemma", "change", "quit", "leave", "stay", "give up",
      "ending", "end", "start", "new beginning", "take the plunge",
    ],
  },
  general: { words: [] },
};


const ASSUMPTION_FLAGS: { flag: string; phrases: string[] }[] = [
  { flag: "deception-suspected", phrases: ["cheating", "cheat", "affair", "lying", "lies", "unfaithful", "hiding something", "deceiving", "deceive", "doubt him", "doubt her", "doubt them", "trust him", "trust her", "trust them", "trust my"] },
  { flag: "loss-feared", phrases: ["losing", "lose", "lost", "ending", "falling apart", "fall apart", "ruin", "ruined", "ruining", "wreck"] },
  { flag: "reconciliation-hoped", phrases: ["get back together", "back together", "come back", "comes back", "coming back", "return", "returns", "reconcile", "rekindle"] },
  { flag: "success-assumed", phrases: ["will definitely", "is definitely", "certainly will", "sure to"] },
];

const LEGAL_WORDS = [
  "sue", "suing", "lawsuit", "court", "custody", "lawyer", "attorney", "solicitor", "legal case",
  "charges", "charged", "police case", "settlement", "contract dispute", "divorce lawyer", "case against",
];

const CRITICAL_FINANCIAL_WORDS = [
  "bankruptcy", "bankrupt", "insolvency", "foreclosure", "repossession", "eviction notice",
  "debt collectors", "bailiff", "garnish", "lawsuit money",
];

/** Subject words that can appear inside phrasal verbs ("work out", "moving in") and do not name a life area on their own. */
const WEAK_SUBJECT_WORDS = ["work", "move", "moving", "change", "end", "ending", "start", "chance", "choice", "stay", "leave", "quit", "fit", "test"];

const CONDITIONAL_WORDS = ["if", "whether", "suppose", "in case", "provided that", "assuming", "what happens if"];

const NEGATION_WORDS = [" not ", "n't", "never", "no longer", "doesn't", "don't", "won't", "isn't", "aren't", "didn't", "can't", "couldn't", "wouldn't", "hasn't", "haven't", "without", "stop"];

const AMBIGUOUS_REFERENCES = [" it ", " it?", " it,", " them ", " this ", " that ", " him ", " her ", " they "];

const YES_NO_STARTERS = [
  "will", "is", "are", "does", "do", "did", "can", "could", "would", "should", "am", "was",
  "has", "have", "had", "shall", "might", "may", "is it", "are they",
];

const INTENT_PATTERNS: Record<QuestionIntent, Pattern> = {
  decision: {
    words: ["should i", "should we", "which", "choose", "choosing", "better to", "worth it", "or", "either", "instead of", "dilemma", "decide", "decision", "weigh up"],
  },
  obstacles: {
    words: ["obstacle", "obstacles", "block", "blocked", "blocking", "stuck", "barrier", "hindrance", "stopping me", "preventing", "holding me back", "getting in the way", "stands in the way", "stand in the way", "in the way", "in my way", "why can't i", "why is it not", "holding back", "setback", "difficulties", "struggling", "struggle", "roadblock"],
    stems: ["obstruct"],
  },

  opportunities: {
    words: ["opportunity", "opportunities", "chance", "chances", "opening", "possibility", "possibilities", "luck", "lucky", "window of"],
  },
  timing: {
    words: ["when", "how long", "how soon", "by when", "which date", "what date", "timing", "how much longer", "how fast"],
  },
  advice: {
    words: ["what should i do", "advice", "what to do", "how do i", "how can i", "how can we", "how do we", "what would you", "help me", "guidance", "recommend", "best way", "any way"],
  },
  action: {
    words: ["if i", "what happens if", "is it a good idea", "good idea to", "worth doing", "apply", "ask them", "ask him", "ask her", "confront", "move to", "send", "propose", "take the job", "take it", "go ahead", "making a move", "make a move", "reach out"],
  },
  "yes-no": {
    words: ["or not", "yes or no"],
  },
  emotional: {
    words: [
      "feel", "feels", "feeling", "feelings", "loves me", "loves", "care", "cares", "caring",
      "happier", "emotion", "emotions", "miss me", "miss", "missing", "heart", "lonely", "connected", "bond",
      "think of me", "thinks of me", "think about me", "thinks about me", "thought of me",
      "feels about me", "feel about me", "feels for me", "see me as", "sees me as",
      "opinion of me", "view of me", "impression of me", "perception of me",
      "think of us", "thinks of us", "think about us", "thinks about us", "feels about us", "feel about us",
    ],
  },
  intentions: {
    words: ["intentions", "intends", "intend", "plans", "planning", "wants", "want", "willing", "going to", "about to", "planning to"],
  },
  prediction: {
    words: ["what will happen", "going to happen", "will happen", "outcome", "how will", "turn out", "unfold", "develop", "evolve", "what's next", "whats next", "expect", "expectation", "foresee", "future hold", "future holds", "holds for"],
  },
  future: {
    words: ["what will", "how will", "next", "soon", "again", "coming weeks", "coming months", "this year", "coming year", "in the future", "future", "later", "eventually", "tomorrow", "next week", "next month", "next year", "going forward", "long term", "long-term", "one day", "someday", "down the line", "where is this going", "where is it going", "where are we going", "where is she going", "where is he going", "is this going", "relationship going", "friendship going", "career going", "situation going"],
  },
  current: {
    words: ["now", "currently", "at the moment", "right now", "present", "today", "how is", "how are", "these days", "lately", "at present", "situation", "state of", "where do we stand", "where i stand"],
  },
  explanation: {
    words: ["why", "how come", "what does it mean", "meaning", "reason", "explain", "explanation", "look like", "what caused", "what's behind", "whats behind", "because of what", "what is going on", "whats going on", "purpose", "life purpose"],
  },
  "behavioral-guidance": {
    words: [
      "how should i react", "how do i react", "how i should react", "how should i respond", "how do i respond",
      "how i should respond", "how should i behave", "how do i behave", "how should i act", "how do i act",
      "how should i handle", "how do i handle", "how should i deal with", "how do i deal with",
      "how should i approach", "how should i take this", "what should my reaction be",
      "what is the right way to react", "what is the right way to respond", "how ought i react",
      "how am i supposed to react", "how am i supposed to respond", "what should i do next",
      "how to react", "how to respond", "how to behave", "how to handle",
    ],
  },
  "communication-guidance": {
    words: [
      "how should i talk", "how do i talk", "how should i communicate", "how do i communicate",
      "how should i say", "how do i say", "what should i say", "what should i tell", "how should i reply",
      "how do i reply", "how should i respond to", "how should i message", "how should i text",
      "how should i write", "how to talk to", "how to communicate", "how to reply", "how to respond to",
      "what should be said", "what should be told", "how should it be said",
      "how should i approach the conversation", "how do i bring it up", "what is the best way to tell",
      "what is the best way to ask", "what should i write",
    ],
  },
  "relationship-dynamics": {
    words: [
      "relationship dynamics", "our dynamic", "the dynamic between", "how do we relate",
      "how does our relationship work", "what is really going on between", "what is going on between",
      "how are things between", "the pattern between", "our relationship pattern",
    ],
  },
  "event-interpretation": {
    words: [
      "what does that mean", "what did that mean", "what was that about", "what does it mean that",
      "interpret what happened", "meaning of what happened", "what does this event mean",
      "what did the argument mean", "what did that argument mean", "what does that argument mean",
      "what did that conversation mean", "what did that fight mean",
      "what did the car ride mean", "what did that incident mean",
      "what happened", "what actually happened", "what went on",
    ],
  },
  conditions: {
    words: [
      "under what conditions", "what conditions", "what needs to happen", "what would make it",
      "what has to change", "what must change", "what would it take", "on what condition",
    ],
  },
  retrospective: {
    words: [
      "looking back", "in hindsight", "retrospect", "why did", "what caused", "how did that happen",
      "what happened", "was it my fault", "was that my fault", "did i do wrong", "was i wrong",
      "what was the effect of", "since that happened", "after the event",
    ],
  },
  comparative: {
    words: [
      "compare", "comparison", "difference between", "versus", "vs", "rather than", "better option",
      "which option", "which is better", "which one is better", "compared to", "pros and cons",
    ],
  },
  general: { words: [] },
};

const INTENT_PRIORITY: QuestionIntent[] = [
  "behavioral-guidance",
  "communication-guidance",
  "relationship-dynamics",
  "obstacles",
  "decision",
  "conditions",
  "comparative",
  "opportunities",
  "timing",
  "advice",
  "action",
  "yes-no",
  "emotional",
  "intentions",
  "prediction",
  "future",
  "event-interpretation",
  "retrospective",
  "explanation",
  "current",
  "general",
];

const CONCRETE_INTENTS: QuestionIntent[] = INTENT_PRIORITY.filter(
  (intent) => intent !== "general",
);

function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, " ").replace(/\s+/g, " ").trim()} `;
}

function escape(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function indexOfWord(text: string, word: string): number {
  const needle = ` ${word.toLowerCase()} `;
  const at = text.indexOf(needle);
  if (at !== -1) return at + 1;
  const padded = text.toLowerCase();
  const exact = new RegExp(`(^| )${escape(word.toLowerCase())}( |$|\\?|!|,|\\.)`).exec(padded);
  return exact ? exact.index + 1 : -1;
}

function indexOfStem(text: string, stem: string): number {
  const match = new RegExp(`(^| )${escape(stem.toLowerCase())}[\\p{L}]*`, "u").exec(text);
  return match ? match.index + 1 : -1;
}

function firstMatch(text: string, pattern: Pattern): number {
  let best = -1;
  for (const word of pattern.words ?? []) {
    const at = indexOfWord(text, word);
    if (at !== -1 && (best === -1 || at < best)) best = at;
  }
  for (const stem of pattern.stems ?? []) {
    const at = indexOfStem(text, stem);
    if (at !== -1 && (best === -1 || at < best)) best = at;
  }
  return best;
}

function startsWithStarter(text: string): boolean {
  const first = text.trim().toLowerCase().split(/\s+/)[0] ?? "";
  return YES_NO_STARTERS.includes(first);
}

/** Recognize explicit "A or B" alternatives inside a single question clause. */
export function extractAlternatives(question: string): string[] {
  if (!/\bor\b/i.test(question) || /\bor not\b/i.test(question)) return [];
  if (!/\b(?:should|whether|choose|choice|either|which|better|is|are|does|do|will|would|can|could)\b/i.test(question)) return [];
  // Only the clause that actually poses the choice: a later sentence ("Will she explain...?")
  // is a separate question, not the second alternative.
  const clause = splitQuestionClauses(question).find(
    (part) =>
      /\bor\b/i.test(part) &&
      !/\bor not\b/i.test(part) &&
      /\b(?:should|whether|choose|choice|either|which|better|is|are|does|do|will|would|can|could)\b/i.test(part),
  );
  if (!clause) return [];
  const raw = clause.replace(/[?]+$/g, "").split(/\s+or\s+/i).map((part) => part.trim()).filter(Boolean);
  if (raw.length < 2 || raw.length > 4) return [];
  return raw
    .map((part, index) => {
      let cleaned = part.replace(/^(?:should i|should we|do i|do we|can i|can we|is it better to|is it|is she|is he|are they|will she|will he|would it be better to)\s+/i, "").trim();
      if (index > 0) cleaned = cleaned.replace(/^(?:is there|is it|should i|should we|would it be|maybe)\s+/i, "").trim();
      return cleaned;
    })
    .filter(Boolean)
    .slice(0, 3);
}

const ANSWER_TYPE_BY_INTENT: Partial<Record<QuestionIntent, RequestedAnswerType>> = {
  "behavioral-guidance": "guidance",
  "communication-guidance": "communication-guidance",
  decision: "decision",
  comparative: "comparison",
  retrospective: "interpretation",
  "event-interpretation": "interpretation",
  explanation: "explanation",
  prediction: "prediction",
  future: "prediction",
  timing: "timing",
  "yes-no": "yes-no",
  advice: "guidance",
  action: "guidance",
  obstacles: "guidance",
  conditions: "guidance",
  emotional: "interpretation",
  intentions: "interpretation",
  current: "interpretation",
  opportunities: "guidance",
};

function answerTypeFor(intents: QuestionIntent[]): RequestedAnswerType {
  for (const intent of intents) {
    const mapped = ANSWER_TYPE_BY_INTENT[intent];
    if (mapped) return mapped;
  }
  return "general";
}

function temporalOrientationFor(
  intents: QuestionIntent[],
  temporalContext: string | null,
  timeframe: string | null,
  assumption?: string | null,
): TemporalOrientation {
  const pastSignal =
    intents.includes("retrospective") ||
    intents.includes("event-interpretation") ||
    Boolean(assumption && /past|reported/i.test(assumption));
  const presentSignal =
    intents.includes("current") ||
    intents.includes("behavioral-guidance") ||
    intents.includes("communication-guidance") ||
    intents.includes("obstacles") ||
    intents.includes("conditions") ||
    Boolean(timeframe && /\b(?:today|tonight|now|this (?:morning|afternoon|evening))\b/i.test(timeframe));
  const futureSignal =
    intents.includes("future") || intents.includes("prediction") || intents.includes("timing");
  if (pastSignal && (presentSignal || futureSignal)) return "mixed";
  if (presentSignal && futureSignal) return "mixed";
  if (temporalContext && /\b(?:after|following|since)\b/i.test(temporalContext) && !futureSignal) return "mixed";
  if (futureSignal && !presentSignal) return "future";
  if (presentSignal && !pastSignal) return "present";
  if (pastSignal) return "past";
  return "unspecified";
}

export function routeQuestion(question: string): QuestionAnalysis {
  const routedQuestion = question;
  const text = normalize(normalizeDomainSpelling(routedQuestion));
  const temporal = extractTemporalContext(routedQuestion);
  const temporalContext = temporal?.phrase ?? null;
  const timeframe = extractTimeframe(routedQuestion);
  const questionOutsideTemporal = temporal
    ? `${routedQuestion.slice(0, temporal.index)} ${routedQuestion.slice(temporal.index + temporal.full.length)}`
    : routedQuestion;
  const textOutsideTemporal = normalize(normalizeDomainSpelling(questionOutsideTemporal));

  const found: { subject: QuestionSubject; at: number }[] = [];
  for (const subject of QUESTION_SUBJECTS) {
    if (subject === "general") continue;
    const at = firstMatch(text, SUBJECT_PATTERNS[subject]);
    if (at !== -1) {
      // "after her visit to Denmark": the visit is temporal context, not a travel reading.
      if (
        subject === "travel" &&
        temporalContext &&
        /\b(visit|trip|journey|travel|holiday|vacation)\b/i.test(temporalContext) &&
        firstMatch(textOutsideTemporal, SUBJECT_PATTERNS.travel) === -1
      ) {
        continue;
      }
      found.push({ subject, at });
    }
  }
  found.sort((a, b) => a.at - b.at || QUESTION_SUBJECTS.indexOf(a.subject) - QUESTION_SUBJECTS.indexOf(b.subject));

  const KEEPING_WORDS = new Set(["at", "in", "on", "for", "with", "about", "to", "from", "or", "and"]);
  const strongFound: { subject: QuestionSubject; at: number }[] = [];
  for (const entry of found) {
    const pattern = SUBJECT_PATTERNS[entry.subject];
    const weakWords = (pattern.words ?? []).filter((w) => WEAK_SUBJECT_WORDS.includes(w));
    const strongWords = (pattern.words ?? []).filter((w) => !WEAK_SUBJECT_WORDS.includes(w));
    const strongStems = [...(pattern.stems ?? [])];
    let bestStrong = -1;
    for (const word of strongWords) {
      const at = indexOfWord(text, word);
      if (at !== -1 && (bestStrong === -1 || at < bestStrong)) bestStrong = at;
    }
    for (const stem of strongStems) {
      const at = indexOfStem(text, stem);
      if (at !== -1 && (bestStrong === -1 || at < bestStrong)) bestStrong = at;
    }
    if (bestStrong !== -1) {
      strongFound.push({ subject: entry.subject, at: bestStrong });
      continue;
    }
    const kept = weakWords
      .map((w) => indexOfWord(text, w))
      .filter((at) => at !== -1)
      .some((at) => {
        const before = text.slice(0, at).trim().split(/\s+/);
        const previous = before[before.length - 1] ?? "";
        return KEEPING_WORDS.has(previous);
      });
    if (kept) strongFound.push({ subject: entry.subject, at: weakWords.map((w) => indexOfWord(text, w)).filter((at) => at !== -1)[0] });
  }
  // Specificity first, position second: an explicit "partnership" (business) outranks a
  // generic "partner" (relation) even when the generic word appears first.
  const SPECIFICITY: Partial<Record<QuestionSubject, string[]>> = {
    business: ["partnership", "investor", "business relationship", "business", "company", "venture", "clients"],
    love: ["romance", "marriage", "relationship", "emotional closeness", "closeness", "emotional connection"],
  };
  const specificityOf = (subject: QuestionSubject): number =>
    Math.max(...(SPECIFICITY[subject] ?? []).map((word) => (firstMatch(text, { words: [word] }) !== -1 ? word.length : 0)), 0);
  strongFound.sort((a, b) => specificityOf(b.subject) - specificityOf(a.subject) || a.at - b.at);
  const subjectList = strongFound.map((f) => f.subject);
  const relationSubjects: QuestionSubject[] = ["love", "marriage", "attraction", "friendship"];
  const primary = subjectList[0] ?? null;
  const subjects =
    primary && relationSubjects.includes(primary)
      ? [primary, ...subjectList.filter((s) => s !== primary && !relationSubjects.includes(s))]
      : subjectList;

  // "She is home again" / "let me know she is home" is a location or state, not a housing matter.
  const homeOnlyState =
    /\b(?:he|she|they|i|we|you|[A-Z][a-z]+)\s+(?:is|are|was|were|got|gets|arrived|arrives|comes?|coming|stays?|staying)\s+home\b|\b(?:is|are|was|were)\s+(?:he|she|they)\s+home\b|\bhome again\b/i.test(routedQuestion) &&
    !/\b(?:house|apartment|flat|move|moving|relocat\w*|rent|renting|landlord|tenant|property|mortgage|buy|buying|sell|selling|renovat\w*|evict\w*|things at home)\b/i.test(routedQuestion);
  if (homeOnlyState) {
    const at = subjects.indexOf("housing");
    if (at !== -1) subjects.splice(at, 1);
  }

  const intents: QuestionIntent[] = [];
  for (const intent of INTENT_PRIORITY) {
    if (intent === "general") continue;
    if (firstMatch(text, INTENT_PATTERNS[intent]) !== -1) {
      intents.push(intent);
    }
  }
  if (
    temporal &&
    /\b(?:after|following|since)\b/i.test(routedQuestion) &&
    !intents.includes("retrospective")
  ) {
    intents.push("retrospective");
  }
  if (
    (intents.includes("behavioral-guidance") || intents.includes("communication-guidance")) &&
    intents.includes("decision") &&
    !/\b(?:or|versus|choose|which)\b/i.test(routedQuestion)
  ) {
    const at = intents.indexOf("decision");
    if (at !== -1) intents.splice(at, 1);
  }
  if (
    intents.includes("advice") &&
    intents.includes("decision") &&
    text.includes(" what should i do ") &&
    !/\bshould\s+(?:i|we)\b[^?;.!]*\bor\b/i.test(routedQuestion)
  ) {
    const at = intents.indexOf("decision");
    if (at !== -1) intents.splice(at, 1);
  }
  const contactAction = /\b(?:send|sending|message|text|write|call|contact|reach out|reply|replying|respond|responding|apolog(?:ise|ize)|ask(?:ing)?|wait|waiting)\b/i.test(routedQuestion);
  const explicitChoice = /\b(?:or|versus|instead of|rather than)\b/i.test(routedQuestion) || extractAlternatives(routedQuestion).length >= 2;
  if (
    contactAction &&
    !explicitChoice &&
    /\b(?:should|shall|can|could|would|what should|how should|is it (?:better|wise))\b/i.test(routedQuestion)
  ) {
    for (const drop of ["decision", "action", "advice"] as const) {
      const at = intents.indexOf(drop);
      if (at !== -1) intents.splice(at, 1);
    }
    if (!intents.includes("communication-guidance")) intents.unshift("communication-guidance");
    if (!subjects.includes("communication")) subjects.unshift("communication");
  }
  // A question that names a concrete intent keeps that intent: the opening auxiliary only
  // signals a yes/no shape, it does not override what the question actually asks.
  const SPECIFIC_INTENTS = INTENT_PRIORITY.filter((intent) => !["yes-no", "general"].includes(intent));
  const hasSpecific = intents.some((intent) => SPECIFIC_INTENTS.includes(intent));
  if (startsWithStarter(routedQuestion) && !intents.includes("yes-no")) {
    intents.push("yes-no");
  }
  if (hasSpecific) {
    const firstSpecific = intents.findIndex((intent) => SPECIFIC_INTENTS.includes(intent));
    const yesNoAt = intents.indexOf("yes-no");
    if (yesNoAt !== -1 && firstSpecific !== -1 && yesNoAt < firstSpecific) {
      intents.splice(yesNoAt, 1);
    }
  }
  const priorityOrder = new Map(INTENT_PRIORITY.map((intent, index) => [intent, index]));
  intents.sort((a, b) => (priorityOrder.get(a) ?? 99) - (priorityOrder.get(b) ?? 99));
  if (!intents.length) intents.push("general");

  // Mixed-domain safety: "stress" or "tension" in a family/social question describes the
  // relational situation, not a medical classification. Only explicit medical wording keeps
  // the health subject and medical stakes.
  const explicitMedical = /\b(?:health|healthy|ill|illness|sick|sickness|disease|recovery|recover|healing|heal|medical|doctor|hospital|surgery|treatment|diagnosis|pain|symptoms?|therap\w*|medication|pregnan\w*|cancer|depress\w*)\b/i.test(routedQuestion);
  const relationSubjectsFound = subjects.some((item) => ["family", "love", "marriage", "friendship", "attraction"].includes(item));
  if (subjects.includes("health") && !explicitMedical && relationSubjectsFound) {
    const idx = subjects.indexOf("health");
    if (idx !== -1) subjects.splice(idx, 1);
    if (subjects.length === 0) subjects.push("family");
  } else if (subjects.includes("health") && !explicitMedical) {
    const idx = subjects.indexOf("health");
    if (idx !== -1) subjects.splice(idx, 1);
  }

  if (
    subjects.length === 0 &&
    intents.some((intent) => intent === "behavioral-guidance" || intent === "communication-guidance")
  ) {
    subjects.push("communication");
  }

  const negation = detectNegationInQuestion(routedQuestion);
  const conditional = detectConditionalText(mainQuestionText(routedQuestion));

  let assumption: string | null = null;
  for (const candidate of ASSUMPTION_FLAGS) {
    if (candidate.phrases.some((phrase) => text.includes(` ${phrase} `) || text.includes(`${phrase} `) || text.includes(` ${phrase}`))) {
      assumption = candidate.flag;
      break;
    }
  }

  const ambiguous =
    AMBIGUOUS_REFERENCES.some((ref) => text.includes(ref)) && !strongFound.length;

  const selfWords = ["i", "my", "me", "mine", "we", "our", "us", "myself", "reading", "cards", "horoscope"];
  const personal = selfWords.some((w) => indexOfWord(text, w) !== -1);

  if (!subjects.length) {
    const pronoun = ["he", "she", "him", "her", "his", "hers", "they", "them", "their"].some((w) => indexOfWord(text, w) !== -1);
    if (pronoun) {
      const referral: Partial<Record<QuestionIntent, QuestionSubject>> = {
        emotional: "love",
        intentions: "love",
        "yes-no": "love",
      };
      for (const intent of intents) {
        const subject = referral[intent];
        if (subject) {
          subjects.push(subject);
          break;
        }
      }
    }
  }
  const descriptiveTemporal =
    !subjects.length &&
    /\b(?:what|how)\b.*\b(?:doing|happening|going on|up to)\b/i.test(routedQuestion) &&
    /\b(?:now|tonight|today|tomorrow|will)\b/i.test(routedQuestion);
  const concreteIntent = intents.some((i) => i !== "current" && CONCRETE_INTENTS.includes(i));
  const understood = subjects.length > 0 || concreteIntent || personal || descriptiveTemporal;

  let stakes: "medical" | "legal" | "financial" | null = null;
  if (subjects.includes("health")) stakes = "medical";
  else if (LEGAL_WORDS.some((w) => text.includes(` ${w} `) || text.includes(` ${w}`))) stakes = "legal";
  else if (CRITICAL_FINANCIAL_WORDS.some((w) => text.includes(` ${w} `) || text.includes(` ${w}`))) stakes = "financial";

  const routeIntent = understood ? intents[0] : null;
  const routeEntities = extractNamedEntities(question);
  const contractFields = deriveQuestionContractFields(question, {
    assumption,
    negation,
    intent: routeIntent,
    intents,
  });
  const semanticTarget = semanticTargetFromSignals({
    question,
    intent: routeIntent,
    intents,
    subject: subjects[0] ?? null,
    subjects,
    entities: routeEntities,
    temporalContext,
  });
  return {
    question,
    subjects,
    subject: subjects[0] ?? null,
    intent: routeIntent,
    intents,
    negation,
    conditional,
    assumption,
    ambiguous,
    understood,
    stakes,
    temporalContext,
    timeframe,
    originalQuestion: question,
    normalizedQuestion: null,
    semanticTarget,
    isProposition: contractFields.isProposition,
    propositionDesirability: contractFields.propositionDesirability,
    propositionConcepts: contractFields.propositionConcepts,
    actionPhrase: contractFields.actionPhrase,
    detectedLanguage: "und",
    normalizedLanguage: null,
    entities: routeEntities,
    alternatives: extractAlternatives(question),
    focus: null,
    understandingSource: "rules",
    uncertain: !understood || ambiguous,
    requestedAnswerType: answerTypeFor(intents),
    temporalOrientation: temporalOrientationFor(intents, temporalContext, timeframe, assumption),
    referencedEvents: temporalContext ? [temporalContext] : [],
    embeddedAssumptions: assumption ? [assumption] : [],
    unresolvedAmbiguities: ambiguous ? ["unclear reference in the question"] : [],
    missingInformation: understood ? [] : ["the question does not yet identify a subject or actionable intent"],
    implicitSubjects: subjects.includes("communication") &&
      !SUBJECT_PATTERNS.communication.words!.some((word) => text.includes(` ${word} `)) &&
      SUBJECT_PATTERNS.communication.stems!.every((stem) => indexOfStem(text, stem) === -1)
      ? ["communication"]
      : [],
    semanticConfidence: understood ? Math.min(0.92, 0.55 + (subjects.length ? 0.2 : 0) + (intents.some((i) => i !== "general") ? 0.17 : 0)) : 0,
    semanticRoles: deriveSemanticRoles(question, {
      temporalContext,
      entities: routeEntities,
      actionPhrase: contractFields.actionPhrase,
    }),
  };
}

/** Cards whose traditional themes connect a question subject to the spread. */
export const SUBJECT_CARD_RELEVANCE: Record<QuestionSubject, number[]> = {
  love: [24, 28, 29, 12],
  marriage: [25, 24, 28, 29],
  attraction: [24, 9, 32, 28, 29],
  communication: [27, 12, 11, 26],
  family: [4, 13, 15, 30],
  friendship: [18, 20, 12],
  career: [35, 14, 15, 16, 19],
  business: [34, 3, 15, 14, 22],
  money: [34, 2, 23, 15, 14],
  housing: [4, 17, 22],
  education: [26, 16, 13, 5],
  travel: [3, 22, 1, 27],
  development: [5, 16, 13, 31, 32],
  health: [5, 8, 23, 6, 36, 31],
  decisions: [22, 2, 33, 8, 10, 17],
  general: [],
};

export const SIGNIFICATOR_CARDS = { anima: 29, animus: 28 };
