/**
 * General-purpose semantic target of a question, independent of its life-domain subject.
 *
 * The subject chooses the contextual vocabulary for cards (love, work, housing...); the semantic
 * target keeps the question pointed at what it actually asks about: a person's general state,
 * feelings toward a person, feelings about an event, relationship satisfaction, or intentions.
 */
export const SEMANTIC_TARGETS = [
  "state",
  "person",
  "event",
  "relationship",
  "action",
  "situation",
] as const;

export type SemanticTarget = (typeof SEMANTIC_TARGETS)[number];

export interface SemanticTargetSignals {
  question: string;
  intent?: string | null;
  intents?: readonly string[] | null;
  subject?: string | null;
  subjects?: readonly string[] | null;
  entities?: readonly { text: string; type: string }[] | null;
  temporalContext?: string | null;
  referencedEvents?: readonly string[] | null;
  requestedAnswerType?: string | null;
}

export function isValidSemanticTarget(value: unknown): value is SemanticTarget {
  return typeof value === "string" && (SEMANTIC_TARGETS as readonly string[]).includes(value);
}

function objectAfterRelation(question: string): string | null {
  const match = question.match(
    /\b(?:about|toward|towards|for|of|to|from|regarding)\s+([^?.!,;]+)/i,
  );
  if (!match?.[1]) return null;
  return match[1]
    .trim()
    .replace(/\s+(?:right now|now|currently|at the moment|today|tonight|tomorrow|these days)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .slice(0, 80) || null;
}

function personObject(question: string, entities: SemanticTargetSignals["entities"]): string | null {
  const mentalContext =
    /\b(?:feel|feels|felt|feeling|feelings|think|thinks|thought|thoughts|opinion|attitude|regard|regards|care|cares|cared|love|loves|loved|miss|misses|missed|want|wants|wanted|need|needs|needed|attract\w*|intend\w*|intention\w*)\b/i.test(question) ||
    /\b(?:see|sees|view|views|perceive|perceives)\b[^?]*\b(?:as|of)\b/i.test(question);
  if (!mentalContext) return null;
  const direct = question.match(
    /\b(?:about|toward|towards|for|of|to|from|regarding|love|loves|loved|miss|misses|missed|want|wants|wanted|needs|needed|need|care|cares|cared|think|thinks|thought|see|sees|saw|feel|feels|felt|attracted)\s+(me|you|us|him|her|them|someone)\b/i,
  );
  if (direct?.[1]) return direct[1].toLowerCase();
  const object = objectAfterRelation(question);
  if (!object) return null;
  const lower = object.toLowerCase();
  const named = entities?.find(
    (entity) => entity.type === "person" && lower.startsWith(entity.text.toLowerCase()),
  );
  if (named) return named.text;
  if (/\b(?:mother|father|mom|mum|dad|parent|parents|brother|sister|sibling|friend|partner|wife|husband|boyfriend|girlfriend|spouse|ex|boss|colleague|manager|neighbo(?:u)?r|daughter|son|child|children|family|someone)\b/i.test(object)) {
    return object;
  }
  const capitalized = question.match(
    /\b(?:about|toward|towards|for|of|to|from|regarding)\s+([A-Z][a-z]+)\b/,
  );
  return capitalized?.[1] ?? null;
}

export function inferSemanticTarget(input: SemanticTargetSignals): SemanticTarget {
  const question = input.question.trim();
  if (!question) return "situation";
  const lower = question.toLowerCase();
  const intents = new Set<string>([
    ...((input.intents ?? []).filter(Boolean) as string[]),
    ...(input.intent ? [input.intent] : []),
  ]);

  const asksIntentions =
    input.intent === "intentions" ||
    /\b(?:intend|intends|intended|intention|intentions)\b/i.test(question) ||
    /\bwhat (?:does|do) .+ (?:want|wish|desire)\b/i.test(question) ||
    /\bwhat are .+ (?:plans|wishes|desires)\b/i.test(question) ||
    /\b(?:does|do|will|would|is|are)\b[^?]*\b(?:he|she|they|[A-Z][a-z]+)\b[^?]*\b(?:want|wants|plan|plans|wish|wishes|desire|desires|willing)\b/.test(question);
  if (asksIntentions) {
    return "action";
  }

  const person = personObject(question, input.entities);
  if (person) {
    if (person === "us") return "relationship";
    return "person";
  }

  const relationshipWord = /\b(?:relationship|marriage|bond|connection|commitment|together)\b/i.test(lower);
  const relationshipAsk =
    intents.has("relationship-dynamics") ||
    /\b(?:satisf\w*|happy with|content with|unhappy with|fulfil\w*|committed|dynamics|quality of (?:the )?(?:relationship|marriage|bond)|feel(?:s)? about (?:the )?(?:relationship|marriage|bond|us)|feel(?:s)? (?:about )?us|how (?:is|are) (?:the )?(?:relationship|marriage|bond))\b/i.test(lower);
  if (relationshipAsk || (relationshipWord && /\b(?:satisf\w*|happy|content|feel|feels|felt|think|thinks|going|developing|dynamics)\b/i.test(lower))) {
    return "relationship";
  }

  const feelingOrThinking =
    /\b(?:feel|feels|felt|feeling|feelings|think|thinks|thought|thoughts|opinion|view|views|regard|reaction|react|respond)\b/i.test(question);
  const object = objectAfterRelation(question);
  if (feelingOrThinking && (object || input.referencedEvents?.length || input.temporalContext)) {
    return "event";
  }

  if (
    intents.has("emotional") ||
    (intents.has("current") &&
      /\b(?:feel|feels|feeling|mood|emotion|emotionally|doing|state)\b/i.test(question))
  ) {
    return "state";
  }

  return "situation";
}

/** Short English reference for the semantic target, used by the narrative layer. */
export function semanticTargetReference(
  input: SemanticTargetSignals,
  explicit?: string | null,
): string | null {
  const target = semanticTargetFromSignals(input, explicit);
  if (target === "person") {
    const person = personObject(input.question, input.entities);
    if (!person) return null;
    if (person.toLowerCase() === "me") return "you";
    if (person.toLowerCase() === "us") return "you both";
    return person;
  }
  if (target === "event") {
    const object = objectAfterRelation(input.question);
    if (object) return object;
    if (input.referencedEvents?.length) return input.referencedEvents[0] ?? null;
    if (input.temporalContext) return input.temporalContext;
    return null;
  }
  if (target === "relationship") return "the relationship";
  return null;
}

export function semanticTargetFromSignals(
  signals: SemanticTargetSignals,
  explicit?: string | null,
): SemanticTarget {
  return isValidSemanticTarget(explicit) ? explicit : inferSemanticTarget(signals);
}
