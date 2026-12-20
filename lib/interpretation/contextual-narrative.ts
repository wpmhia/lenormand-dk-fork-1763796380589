import { CARD_PROFILES } from "./knowledge/cards";
import { contextualMeaning, meaningDomain, type MeaningDomain } from "./knowledge/context";
import { SUBJECT_PHRASES } from "./knowledge/answers";
import { HOUSE_DEFINITIONS } from "./knowledge/houses";
import {
  capitalized,
  interpretPairContext,
  interpretTripleContext,
  joinNatural,
} from "./contextual";
import { classifyTriple, isAdverseCard, isRenewalCard, isResolvingCard, RELATION_PRIORITY } from "./engine-relations";
import { analyzeQuestionNuance, nuanceLabels, type QuestionNuance } from "./question-nuance";
import { extractNamedEntities } from "./entities";
import {
  semanticTargetFromSignals,
  semanticTargetReference,
  type SemanticTarget,
} from "./semantic-target";
import type { InterpretationPlan, QuestionSubject, SymbolicDirection } from "./schema";
import type { PlacedCard, SpreadFacts } from "./structured-facts";
import type { RelationGraph } from "./relation-graph";
import { SUBJECT_CARD_RELEVANCE } from "./question-router";
import {
  analyzeQuestionParts,
  isCompoundQuestion,
  isFutureTemporalClause,
  isPresentTemporalClause,
  type QuestionPart,
} from "./question-parts";
import type { Section } from "@/lib/nlg/schema";

type Aggregation = ReturnType<typeof import("./engine").aggregateEvidence>;

export interface ContextualNarrativeInput {
  question: string;
  originalQuestion?: string;
  spreadId: string;
  cardIds: number[];
  facts: SpreadFacts;
  rel: RelationGraph;
  aggregation: Aggregation;
  plan: InterpretationPlan;
}

export interface ContextualNarrativeResult {
  answer: string;
  reading: string;
  sections: Section[];
  wordCount: number;
  missing: string[];
  technical: string[];
}

interface QuestionFrame {
  action: string | null;
  personName: string | null;
  negativeOutcome: boolean;
}

const ACTION_RULES: [RegExp, string][] = [
  [/\b(sell|selling|sold)\b/i, "the sale"],
  [/\b(rent|renting|buy|buying|purchase)\b/i, "renting or buying"],
  [/\b(renovat)\b/i, "the renovation"],
  [/\b(move|moving|relocat)\b/i, "the move"],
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

/** Turn a reported event into a grammatical reference without altering a noun phrase. */
function naturalEventPhrase(context: string | null | undefined, fallback = "what happened"): string | null {
  if (!context) return null;
  const trimmed = context.trim().replace(/^(?:after|before|following|since)\s+/i, "");
  if (!trimmed) return fallback;
  if (
    /^(?:i|we|he|she|they|you)\s+(?:[a-z]+ed|misbehaved|did|was|were|is|are|had|have|made|said|told|went|came|felt|broke|hurt|forgot|left|got)\b/i.test(
      trimmed,
    )
  ) {
    return fallback;
  }
  return trimmed;
}

function sectionCardsPhrase(cards: PlacedCard[], domain: MeaningDomain): string {
  return joinNatural(cards.map((card) => `${card.name} (${contextualMeaning(card.cardId, domain).noun})`));
}

/** Short natural theme used in concise answers, avoiding parenthetical card glosses. */
function conciseTheme(cardIds: number[], domain: MeaningDomain): string {
  return cardIds.map((id) => contextualMeaning(id, domain).noun).join(", ");
}

function explicitSignificatorRole(question: string, role: "anima" | "animus"): string | null {
  const male = /\b(?:he|him|his|husband|boyfriend|father|son|brother|man|guy)\b/i.test(question);
  const female = /\b(?:she|her|hers|wife|girlfriend|mother|daughter|sister|woman|lady)\b/i.test(question);
  if (role === "animus" && male && !female) return "the man you asked about";
  if (role === "anima" && female && !male) return "the woman you asked about";
  return null;
}

const NAME_STOP_WORDS = new Set([
  "I", "We", "He", "She", "They", "You", "Me", "Us", "Him", "Her", "Them",
  "Will", "Would", "Should", "Could", "Can", "Does", "Did", "Do", "Is", "Are", "Am", "Was",
  "Were", "Have", "Has", "Had", "What", "When", "Where", "Why", "How", "Who", "Which", "Whose",
  "The", "This", "That", "These", "Those", "My", "Our", "Your", "Their", "His", "Her", "Its",
  "If", "And", "But", "Or", "For", "From", "With", "About", "After", "Before", "What's",
  "As", "At", "By", "In", "On", "Of", "To", "So", "Yet", "Nor", "Not", "No", "Yes", "Please",
  "Tell", "Can", "May", "Might", "Must", "Shall", "Than", "Then", "There", "Here", "While",
  "Because", "Since", "During", "Between", "Over", "Under", "Into", "Through", "Against",
  "Without", "Within", "Along", "Across", "Near", "Now", "Today", "Tomorrow", "Tonight",
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "January", "February", "March", "April", "May", "June", "July", "August", "September",
  "October", "November", "December",
  "Netherlands", "Denmark",
]);

const NEGATIVE_OUTCOME =
  /\b(fail|failing|failed|ruin|ruined|bankrupt|bankruptcy|lose|losing|lost|drain|drained|fall apart|falling apart|break up|leave me|reject|rejected|fired|dismissed|danger|dangerous|worse|worsen|disaster|wrong|hurt|harm|cheat|cheating|affair|betray|betrayed|unfaithful)\b/i;

function extractQuestionFrame(question: string): QuestionFrame {
  const action = ACTION_RULES.find(([pattern]) => pattern.test(question))?.[1] ?? null;
  const personalQuestion =
    /\b(he|she|him|her|his|hers|they|them|their|feel|feels|felt|think|thinks|intends|wants|want|message|text|write|call|contact|relationship|friendship|partner|about me|toward me|to me|with me|of me)\b/i.test(
      question,
    );
  const personName = extractNamedEntities(question).find((entity) => entity.type === "person")?.text ?? null;
  return { action, personName, negativeOutcome: NEGATIVE_OUTCOME.test(question) };
}

function semanticTargetFor(plan: InterpretationPlan, question: string): SemanticTarget {
  const analysis = plan.analysis;
  return semanticTargetFromSignals(
    {
      question: analysis.normalizedQuestion ?? question,
      intent: analysis.intent,
      intents: analysis.intents,
      subject: analysis.subject,
      subjects: analysis.subjects,
      entities: analysis.entities ?? extractNamedEntities(analysis.normalizedQuestion ?? question),
      temporalContext: analysis.temporalContext,
      referencedEvents: analysis.referencedEvents,
      requestedAnswerType: analysis.requestedAnswerType,
    },
    analysis.semanticTarget,
  );
}

function semanticTargetReferenceFor(plan: InterpretationPlan, question: string): string | null {
  const analysis = plan.analysis;
  return semanticTargetReference(
    {
      question: analysis.normalizedQuestion ?? question,
      intent: analysis.intent,
      intents: analysis.intents,
      subject: analysis.subject,
      subjects: analysis.subjects,
      entities: analysis.entities ?? extractNamedEntities(analysis.normalizedQuestion ?? question),
      temporalContext: analysis.temporalContext,
      referencedEvents: analysis.referencedEvents,
      requestedAnswerType: analysis.requestedAnswerType,
    },
    analysis.semanticTarget,
  );
}

function subjectPhraseFor(
  plan: InterpretationPlan,
  spreadId: string,
  question = "",
): string {
  if (spreadId === "daily-card") return SUBJECT_PHRASES.daily;
  const subject = plan.analysis.subject;
  if (
    subject === "love" &&
    plan.analysis.subjects?.includes("communication") &&
    /\b(?:emotional\s+closeness|closeness|emotional\s+connection)\b/i.test(question)
  ) {
    return "communication and emotional closeness";
  }
  const target = semanticTargetFor(plan, question);
  const normalized = plan.analysis.normalizedQuestion ?? question;
  const person =
    plan.analysis.entities?.find((entity) => entity.type === "person")?.text ??
    extractNamedEntities(normalized).find((entity) => entity.type === "person")?.text ??
    null;
  if (target === "state") {
    return person ? `${person}'s emotional state` : "the emotional state in question";
  }
  const base = subject && subject !== "general" ? SUBJECT_PHRASES[subject] : null;
  if (target === "person") {
    const reference = semanticTargetReferenceFor(plan, question);
    const toward = reference && reference !== "you" ? reference : "you";
    const focus = person ? `${person}'s feelings toward ${toward}` : `how the other person feels toward ${toward}`;
    return base ? `${base} and ${focus}` : focus;
  }
  if (target === "event") {
    const reference = semanticTargetReferenceFor(plan, question);
    return reference ? `feelings about ${reference}` : "the response to the event";
  }
  if (target === "action") {
    const focus = person ? `${person}'s intentions` : "the intentions";
    return base ? `${focus} in ${base}` : focus;
  }
  if (target === "relationship") {
    return base && (subject === "love" || subject === "marriage" || subject === "attraction" || subject === "friendship")
      ? base
      : "the relationship";
  }
  if (!base) return SUBJECT_PHRASES.general;
  return base;
}

function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(options: T[], seed: string): T {
  return options[hash(seed) % options.length]!;
}

function directionPhrase(direction: SymbolicDirection): string {
  switch (direction) {
    case "favourable":
      return "points toward an opening";
    case "unfavourable":
      return "points toward real difficulty";
    case "mixed":
      return "carries both constructive and obstructive evidence";
    default:
      return "shows movement without a settled direction";
  }
}

function hasResolutionEvidence(rel: RelationGraph, aggregation: Aggregation): boolean {
  return (
    aggregation.clusters.some((cluster) => cluster.kind === "resolved-adversity") ||
    rel.edges.some((edge) =>
      ["adverse-resolved", "closure-then-renewal", "clarity-after-doubt", "reopening"].includes(edge.relation),
    ) ||
    rel.triples.some((triple) => triple.relation === "triple-resolves")
  );
}

function adverseCard(facts: SpreadFacts, subjects: QuestionSubject[] = []) {
  return (
    facts.cards.find((card) => {
      const profile = CARD_PROFILES[card.cardId];
      return profile ? isAdverseCard(profile, subjects) : false;
    }) ?? null
  );
}

function resolvingCard(facts: SpreadFacts) {
  return (
    facts.cards.find((card) => {
      const profile = CARD_PROFILES[card.cardId];
      return profile ? isResolvingCard(profile) : false;
    }) ?? null
  );
}

/** A closing pair whose recorded relation softens an adjacent strain without resolving it. */
function closingMitigationForLine(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
): string | null {
  const { facts, rel, plan } = input;
  if (facts.layout !== "line" || facts.cardCount < 2) return null;
  const previous = facts.cards[facts.cardCount - 2]!;
  const closing = facts.cards[facts.cardCount - 1]!;
  const edge = rel.edges.find(
    (candidate) =>
      candidate.evidence.positions.includes(previous.position) &&
      candidate.evidence.positions.includes(closing.position),
  );
  if (!edge || edge.relation !== "adverse-mitigated") return null;
  const previousProfile = CARD_PROFILES[previous.cardId];
  const closingProfile = CARD_PROFILES[closing.cardId];
  if (
    !previousProfile ||
    !closingProfile ||
    !isAdverseCard(previousProfile, plan.analysis.subjects) ||
    isAdverseCard(closingProfile, plan.analysis.subjects)
  ) {
    return null;
  }
  const previousMeaning = contextualMeaning(previous.cardId, domain);
  const closingMeaning = contextualMeaning(closing.cardId, domain);
  return `${previous.name} (${previousMeaning.noun}) is met by ${closing.name} (${closingMeaning.noun}) as a partial counterweight: the difficulty is softened rather than fully resolved.`;
}

function qualificationSentences(
  plan: InterpretationPlan,
  question: string,
  nuance: QuestionNuance,
): string[] {
  const analysis = plan.analysis;
  const sentences: string[] = [];

  if (!analysis.understood) {
    sentences.push(
      "The wording does not give a reliable subject or actionable intent, so the cards are read as a symbolic picture; rephrasing it more concretely would sharpen the answer, but the drawn cards remain fully valid.",
    );
  } else if (analysis.ambiguous) {
    sentences.push(
      "The question refers to something it does not name, so the reading stays with the situation the cards describe and does not guess at the missing reference.",
    );
  }

  if (analysis.negation) {
    sentences.push(
      "The question is framed around something not happening; the cards are read for the underlying situation rather than turned into a literal repetition of the negative wording.",
    );
  }
  if (analysis.conditional) {
    sentences.push(
      "Because the question depends on something else happening first, the cards describe the conditions that path would meet rather than promising that the condition itself will occur.",
    );
  }
  if (analysis.assumption === "deception-suspected" && !nuance.fidelityConcern) {
    sentences.push(
      "The cards describe trust, openness and guardedness in the relationship; they cannot establish what anyone has privately done, and the question's suspicion is not treated as fact.",
    );
  } else if (analysis.assumption === "loss-feared") {
    sentences.push(
      "The question anticipates a loss; the cards are read for what they actually show rather than confirming the feared ending in advance.",
    );
  } else if (analysis.assumption === "reconciliation-hoped") {
    sentences.push(
      "The question looks toward a reunion; the cards show whether an opening is present without promising that a return will happen.",
    );
  } else if (analysis.assumption === "success-assumed") {
    sentences.push(
      "The question assumes a certain result; the reading stays with what the spread itself carries rather than confirming that assumption first.",
    );
  }

  const stakes = analysis.stakes ?? null;
  if (stakes === "medical" || analysis.subject === "health") {
    sentences.push(
      "This is a symbolic reading, not a medical assessment; it cannot establish a medical condition or promise recovery, and health concerns belong with a doctor.",
    );
  } else if (stakes === "legal") {
    sentences.push(
      "This is a symbolic reading of the situation, not legal advice; questions with legal consequences belong with a qualified lawyer.",
    );
  } else if (stakes === "financial") {
    sentences.push(
      "This is a symbolic reading, not a financial assessment; decisions with real financial consequences belong with a qualified adviser.",
    );
  }

  if (nuance.fearFramed && !nuance.fidelityConcern) {
    sentences.push(
      "The fear in the question is treated as concern to be understood, not as proof that the feared outcome has already taken place.",
    );
  }
  if (nuance.reportedPast && !nuance.fidelityConcern && !nuance.trustConcern) {
    sentences.push(
      "Because the question refers to something that has already happened, the cards describe its present effect rather than establishing facts beyond what you already know.",
    );
  }
  void question;
  return sentences;
}

function thirdPartyQuestion(question: string): boolean {
  return /\b(he|she|him|her|his|hers|they|them|their|partner|ex|boyfriend|girlfriend|man|woman)\b/i.test(
    question,
  );
}

function spreadBeat(input: ContextualNarrativeInput, domain: MeaningDomain): string {
  const { facts, spreadId } = input;
  if (facts.cardCount === 1) {
    const card = facts.cards[0]!;
    const meaning = contextualMeaning(card.cardId, domain);
    return spreadId === "daily-card"
      ? `For today, ${card.name} brings ${meaning.noun}`
      : `${card.name} brings ${meaning.noun}`;
  }
  if (facts.layout === "line") {
    const opening = facts.cards[0]!;
    const centre = facts.cards[Math.floor(facts.cardCount / 2)]!;
    const closing = facts.cards[facts.cardCount - 1]!;
    const o = contextualMeaning(opening.cardId, domain).noun;
    const c = contextualMeaning(centre.cardId, domain).noun;
    const e = contextualMeaning(closing.cardId, domain).noun;
    if (facts.cardCount === 3) {
      return `The line runs from ${opening.name} (${o}) through ${centre.name} (${c}) to ${closing.name} (${e})`;
    }
    return `${opening.name} opens with ${o}, ${centre.name} sits at the centre with ${c}, and ${closing.name} closes with ${e}`;
  }
  const ranked = rankGridFindings(facts, input.rel);
  if (!ranked.length) {
    const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
    return `The reading gathers around ${centre.name} (${contextualMeaning(centre.cardId, domain).noun}) and its surrounding lines`;
  }
  const selected: RankedGridLine[] = [];
  const add = (item: RankedGridLine | undefined) => {
    if (!item || selected.some((entry) => entry.triple.positions.join("-") === item.triple.positions.join("-"))) return;
    selected.push(item);
  };
  const focalPosition = facts.significator?.position ?? facts.centre?.position ?? null;
  add(focalPosition ? ranked.find((item) => item.triple.positions.includes(focalPosition)) : undefined);
  add(ranked[0]);
  const first = selected[0];
  if (first) {
    add(
      ranked.find(
        (item) =>
          item.triple.positions.join("-") !== first.triple.positions.join("-") &&
          item.triple.relation !== first.triple.relation &&
          item.triple.direction !== "unclear",
      ),
    );
  }
  add(ranked.find((item) => item.triple.hasDifficulty || item.triple.direction === "unfavourable"));
  add(ranked[1]);
  return selected
    .slice(0, 2)
    .map((item) => conciseGridFinding(item.triple, domain))
    .join("; ");
}

function nuanceAnswer(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  nuance: QuestionNuance,
): string[] | null {
  const { facts, plan, question, spreadId } = input;
  const analysis = plan.analysis;
  const subjectPhrase = subjectPhraseFor(plan, spreadId, question);
  const direction = plan.direction;
  const centre = facts.centre ?? facts.cards[Math.floor((facts.cardCount - 1) / 2)] ?? facts.cards[0]!;
  const centreMeaning = contextualMeaning(centre.cardId, domain);
  const renewal = facts.cards.find((card) => {
    const profile = CARD_PROFILES[card.cardId];
    return profile ? isRenewalCard(profile) : false;
  });
  const anchor = renewal ?? centre;
  const anchorMeaning = contextualMeaning(anchor.cardId, domain);
  const adverseCards = facts.cards.filter((card) => {
    const profile = CARD_PROFILES[card.cardId];
    return profile ? isAdverseCard(profile, analysis.subjects) : false;
  });
  const pressureNames = [...new Set(adverseCards.map((card) => card.name))].slice(0, 3);
  const resolvingCards = facts.cards.filter((card) => {
    const profile = CARD_PROFILES[card.cardId];
    return profile ? isResolvingCard(profile) : false;
  });
  const pressureClause = pressureNames.length
    ? `${joinNatural(pressureNames)} ${pressureNames.length > 1 ? "mark" : "marks"} where the strain gathers`
    : "no single card carries the whole weight";
  const supportClause = resolvingCards.length
    ? `${joinNatural(resolvingCards.slice(0, 2).map((card) => card.name))} ${resolvingCards.length > 1 ? "offer" : "offers"} a constructive counterweight`
    : "";

  if (nuance.fidelityConcern && nuance.fidelityPresent) {
    const tone =
      direction === "favourable"
        ? "warmer and more open than closed"
        : direction === "unfavourable"
          ? "guarded, strained or hard to read right now"
          : direction === "mixed"
            ? "mixed: some openness alongside real reserve"
            : "unsettled and not yet clear";
    return [
      `The cards cannot establish what your partner has privately done; they speak to the present quality of trust and openness in ${subjectPhrase}.`,
      `At this point ${centre.name} brings ${centreMeaning.noun} to the centre, ${pressureClause}, and the overall tone around ${subjectPhrase} is ${tone}.`,
      "The suspicion in the question is treated as a concern about trust, not as a fact the spread is asked to confirm.",
    ];
  }

  if (nuance.fidelityConcern && (nuance.fidelityFuture || nuance.recurrence || nuance.fearFramed)) {
    const recurrencePhrase = nuance.recurrence ? "that the past will repeat" : "that the same pattern will unfold in the future";
    if (direction === "favourable") {
      return [
        `The cards do not lean toward a repeating pattern around ${subjectPhrase}; the stronger movement runs through ${anchor.name} (${anchorMeaning.noun}) toward rebuilding trust.`,
        `${centre.name} brings ${centreMeaning.noun} into the reading, and ${pressureClause}${supportClause ? `, while ${supportClause}` : ""}.`,
        `They describe a tendency in the connection rather than establishing ${recurrencePhrase} or confirming what your partner will do.`,
        nuance.fearFramed ? "The fear in the question is read as concern to be understood, not as proof that the feared outcome is already true." : "",
      ].filter(Boolean);
    }
    if (direction === "unfavourable") {
      return [
        `The strongest theme is how fragile renewed trust still feels around ${subjectPhrase}.`,
        `${anchor.name} brings ${anchorMeaning.noun}, and ${pressureClause}, so old tensions could resurface and disturb a new beginning.`,
        `That pressure is real in the spread, but the cards do not establish ${recurrencePhrase} or confirm that your partner will behave unfaithfully again.`,
        nuance.fearFramed ? "The fear in the question is treated as concern, not as a prediction the cards are obliged to confirm." : "",
      ].filter(Boolean);
    }
    if (direction === "mixed") {
      return [
        `The strongest theme is how fragile renewed trust still feels around ${subjectPhrase}.`,
        `${anchor.name} brings ${anchorMeaning.noun}, while ${pressureClause}${supportClause ? ` and ${supportClause}` : ""}; old tensions could resurface and disturb that new beginning.`,
        `The cards do not establish ${recurrencePhrase} or confirm that the feared pattern will take hold again, and the question's fear is treated as concern rather than proof.`,
      ];
    }
    return [
      `The cards do not settle ${subjectPhrase} as a repeated pattern or a clear reassurance.`,
      `${anchor.name} brings ${anchorMeaning.noun}, and ${pressureClause}.`,
      `The spread describes an unresolved tendency around trust, not a confirmed outcome in the future.`,
    ];
  }

  if (nuance.trustConcern && !nuance.fidelityConcern) {
    const trustTone =
      direction === "favourable"
        ? "the cards show a real basis for trust to be rebuilt, though gradually and through consistent conditions"
        : direction === "unfavourable"
          ? "the cards show trust still under real strain, so rebuilding it would take time and clear conditions rather than reassurance alone"
          : direction === "mixed"
            ? "the cards show trust can begin to recover, but only where the conditions behind the rupture are addressed"
            : "the cards show trust still forming, without a settled verdict";
    return [
      `The question turns on trust rather than on a separate verdict about fidelity in ${subjectPhrase}: ${trustTone}.`,
      `${centre.name} brings ${centreMeaning.noun} to the centre, with ${pressureClause}${supportClause ? ` and ${supportClause}` : ""}.`,
      nuance.reportedPast
        ? "Because the question refers to something that has already happened, the cards describe its effect on trust now rather than establishing facts beyond what you already know."
        : "The cards describe the conditions for trust to recover, not a guarantee that it will be fully restored.",
    ];
  }

  if (nuance.survival) {
    if (analysis.negation) {
      return direction === "favourable"
        ? [
            `The cards do not support the feared ending around ${subjectPhrase}: ${centre.name} brings ${centreMeaning.noun}, and the spread carries constructive movement.`,
            `${pressureClause}; the balance still leans toward the connection finding a way to continue.`,
          ]
        : [
            `The cards carry real strain around ${subjectPhrase}, with ${centre.name} bringing ${centreMeaning.noun}.`,
            `That pressure describes a difficult chapter rather than confirming the feared ending as a fixed result.`,
          ];
    }
    if (direction === "favourable") {
      return [
        `The cards point to resilience in ${subjectPhrase}: ${centre.name} brings ${centreMeaning.noun}, and ${supportClause || "the movement stays constructive"}.`,
        `${pressureClause}, but the spread shows enough strength in the connection to continue rather than breaking apart.`,
        "That is a symbolic tendency rather than a guarantee about the future.",
      ];
    }
    if (direction === "unfavourable") {
      return [
        `The cards show ${subjectPhrase} under real strain: ${centre.name} brings ${centreMeaning.noun}, and ${pressureClause}.`,
        `The spread describes pressure that could pull the connection apart, not a fixed ending or a guaranteed outcome.`,
      ];
    }
    if (direction === "mixed") {
      return [
        `The cards show resilience and strain together in ${subjectPhrase}: ${centre.name} brings ${centreMeaning.noun}, while ${pressureClause}.`,
        `${supportClause || "Other cards offer some support"}, so whether the relationship holds depends on how the difficulty is met rather than on a single verdict.`,
      ];
    }
    return [
      `The cards do not settle whether ${subjectPhrase} endures: ${centre.name} brings ${centreMeaning.noun}, and ${pressureClause}.`,
      "The spread describes a situation still in motion rather than a fixed ending.",
    ];
  }

  if (nuance.presentLove) {
    if (direction === "favourable") {
      return [
        `The cards suggest warmer, affectionate feeling is still present around ${subjectPhrase}: ${centre.name} brings ${centreMeaning.noun}, and ${supportClause || "the movement stays constructive"}.`,
        "They describe the quality of the bond rather than confirming his private thoughts, and no single card settles the whole connection alone.",
      ];
    }
    if (direction === "unfavourable") {
      return [
        `The cards show ${subjectPhrase} under strain, with warmth harder to reach right now: ${centre.name} brings ${centreMeaning.noun}, and ${pressureClause}.`,
        "They describe the emotional current in the connection rather than establishing what he privately feels.",
      ];
    }
    if (direction === "mixed") {
      return [
        `Warmth and reserve both appear around ${subjectPhrase}: ${centre.name} brings ${centreMeaning.noun}, while ${pressureClause}.`,
        `${supportClause || "Some affection remains visible"}, but the cards describe mixed feeling rather than a settled verdict on his private thoughts.`,
      ];
    }
    return [
      `The cards show feeling still in motion around ${subjectPhrase}: ${centre.name} brings ${centreMeaning.noun}, and ${pressureClause}.`,
      "They describe the quality of the bond rather than confirming what he privately thinks.",
    ];
  }
  return null;
}

const OPTION_STOP_WORDS = new Set([
  "a", "an", "the", "to", "of", "or", "and", "my", "your", "her", "his", "their", "our",
  "i", "me", "we", "us", "is", "are", "be", "do", "does", "should", "would", "could", "with",
  "for", "in", "on", "at", "from", "by", "about", "as", "it", "this", "that", "than",
]);
const OPTION_SYNONYMS: Record<string, string[]> = {
  alone: ["isolation", "distance", "boundaries", "self"],
  solo: ["isolation", "distance", "boundaries", "self"],
  someone: ["person", "friendship", "community", "public", "social", "support"],
  together: ["connection", "friendship", "community", "support", "couple"],
  company: ["friendship", "community", "public", "social"],
  children: ["child", "family", "household"],
  child: ["child", "family", "household"],
  family: ["family", "home", "household"],
  money: ["money", "finance", "resources", "flow"],
  work: ["work", "career", "employment", "job"],
  job: ["work", "career", "employment", "job"],
  travel: ["travel", "journey", "departure", "arrival", "trip"],
  home: ["home", "house", "housing", "security"],
  house: ["home", "house", "housing", "security"],
};

function optionTokens(option: string): string[] {
  return [...new Set(option.toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 1 && !OPTION_STOP_WORDS.has(word)))];
}

function optionEvidence(
  option: string,
  sharedTokens: Set<string>,
  facts: SpreadFacts,
  rel: RelationGraph,
  domain: MeaningDomain,
): { cards: { name: string; noun: string; lean: string }[]; matched: boolean } {
  const tokens = optionTokens(option).filter((token) => !sharedTokens.has(token));
  const terms = [...new Set(tokens.flatMap((token) => [token, ...(OPTION_SYNONYMS[token] ?? [])]))];
  if (!terms.length) return { cards: [], matched: false };
  const scored = facts.cards
    .map((card) => {
      const profile = CARD_PROFILES[card.cardId];
      const meaning = contextualMeaning(card.cardId, domain);
      if (!profile) return null;
      const haystack = `${profile.name} ${profile.concepts.join(" ")} ${profile.subjects.join(" ")} ${meaning.noun} ${meaning.clause}`.toLowerCase();
      const score = terms.reduce((total, term) => total + (term.length >= 3 && haystack.includes(term) ? 1 : 0), 0);
      return score > 0 ? { card, score, meaning } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => b.score - a.score);

  return {
    matched: scored.length > 0,
    cards: scored.slice(0, 2).map(({ card, meaning }) => {
      const edges = rel.edges.filter((edge) => edge.evidence.positions.includes(card.position));
      const favourable = edges.filter((edge) => edge.direction === "favourable").length;
      const adverse = edges.filter((edge) => edge.direction === "unfavourable").length;
      const mixed = edges.filter((edge) => edge.direction === "mixed").length;
      const lean = favourable > adverse && favourable >= mixed ? "leans constructive" : adverse > favourable ? "leans strained" : mixed > 0 ? "is mixed" : "is neutral";
      return { name: card.name, noun: meaning.noun, lean };
    }),
  };
}

function compareAlternativeEvidence(
  options: string[],
  facts: SpreadFacts,
  rel: RelationGraph,
  domain: MeaningDomain,
): string {
  const tokenSets = options.map((option) => new Set(optionTokens(option)));
  const shared = new Set<string>();
  for (const token of tokenSets[0] ?? []) {
    if (tokenSets.slice(1).every((set) => set.has(token))) shared.add(token);
  }
  const analysed = options.map((option) => ({ option, evidence: optionEvidence(option, shared, facts, rel, domain) }));
  const clauses = analysed.map(({ option, evidence }) => {
    if (!evidence.matched) return `No placed card maps directly to ${option}; the spread leaves that option less defined.`;
    const list = evidence.cards.map((card) => `${card.name} (${card.noun}; ${card.lean})`).join(" and ");
    return `For ${option}, the nearest placed evidence is ${list}.`;
  });
  const matched = analysed.filter((item) => item.evidence.matched);
  let conclusion: string;
  if (matched.length === 0) {
    conclusion = "The spread therefore cannot distinguish between these options; it describes the shared conditions of the decision instead.";
  } else if (matched.length < analysed.length) {
    conclusion = "The spread gives a clearer symbolic echo to one option than the other, but this is a lean rather than a fixed assignment.";
  } else {
    const leans = analysed.map((item) => `${item.option}: ${item.evidence.cards.map((card) => card.lean).join("/")}`);
    conclusion = `Both options have symbolic echoes (${leans.join("; ")}), so the cards distinguish them by emphasis and condition rather than by certainty.`;
  }
  return `${clauses.join(" ")} ${conclusion}`;
}

function isGuidancePlan(plan: InterpretationPlan): boolean {
  return (
    plan.analysis.intent === "behavioral-guidance" ||
    plan.analysis.intent === "communication-guidance" ||
    plan.analysis.intents.includes("behavioral-guidance") ||
    plan.analysis.intents.includes("communication-guidance")
  );
}

function pairTextForCards(
  input: ContextualNarrativeInput,
  firstIndex: number,
  secondIndex: number,
  domain: MeaningDomain,
): string {
  const first = input.facts.cards[firstIndex];
  const second = input.facts.cards[secondIndex];
  if (!first || !second) return "";
  const edge = input.rel.edges.find(
    (candidate) =>
      candidate.evidence.positions.includes(first.position) &&
      candidate.evidence.positions.includes(second.position),
  );
  const relation = edge?.relation ?? "modification";
  return interpretPairContext(first.cardId, second.cardId, relation, domain).text;
}

function buildGuidanceAnswer(input: ContextualNarrativeInput, domain: MeaningDomain): string[] {
  const { facts, rel, plan } = input;
  const analysis = plan.analysis;
  const cards = facts.cards;
  const concepts = new Set(
    cards.flatMap((card) => CARD_PROFILES[card.cardId]?.concepts ?? []),
  );
  const hasAny = (values: string[]) => values.some((value) => concepts.has(value));
  const isLine = facts.layout === "line";
  const centreCard = isLine
    ? cards[Math.floor(cards.length / 2)]!
    : facts.centre ?? cards[Math.floor(cards.length / 2)] ?? cards[0]!;
  const lastCard = isLine ? cards[cards.length - 1]! : null;
  const eventContext = analysis.referencedEvents?.[0] ?? analysis.temporalContext ?? null;
  const sentences: string[] = [];

  const tones: string[] = [];
  if (hasAny(["caution", "self-interest", "strategy", "risk"])) tones.push("caution");
  if (hasAny(["loyalty", "friendship", "support", "affection", "peace"])) tones.push("friendliness");
  if (hasAny(["uncertainty", "doubt", "anxiety", "obstacle", "delay", "boundaries", "isolation", "conflict", "closure", "erosion", "burden"])) tones.push("restraint");
  if (!tones.length) tones.push("care");

  const questionText = `${input.question} ${analysis.normalizedQuestion ?? ""}`;
  const communicationQuestion =
    domain === "communication" ||
    analysis.subjects.includes("communication") ||
    analysis.intents.includes("communication-guidance") ||
    hasAny(["message-written", "conversation", "information", "document"]);
  const wantsCommunicationAction =
    communicationQuestion &&
    /\b(?:should|shall|can|could|would|what should|how should|is it (?:better|wise))\b/i.test(questionText) &&
    /\b(?:send|sending|message|text|write|call|contact|reach out|reply|replying|respond|responding|apolog(?:ise|ize)|wait|waiting|ask|asking)\b/i.test(input.question);
  const contactKind = /\b(?:reply|replying|respond|responding)\b/i.test(input.question)
    ? "reply"
    : /\b(?:apolog(?:ise|ize)|apology)\b/i.test(input.question)
      ? "apologise"
      : /\b(?:wait|waiting|hold off|hold back)\b/i.test(input.question)
        ? "wait"
        : /\b(?:ask|asking|find out|request)\b/i.test(input.question) &&
            !/\b(?:send|message|text|write|call|contact|reach out)\b/i.test(input.question)
          ? "ask"
          : /\b(?:send|sending|message|text|write|call|contact|reach out)\b/i.test(input.question)
            ? "reach out"
            : null;
  const communicationVerb =
    contactKind === "reply"
      ? "reply"
      : contactKind === "apologise"
        ? "offer a brief apology"
        : contactKind === "wait"
          ? "wait before reaching out"
          : contactKind === "ask"
            ? "ask for the information you need"
            : "send a brief message";

  if (wantsCommunicationAction && contactKind) {
    const tonePhrase = joinNatural(tones.slice(0, 3));
    if (plan.direction === "unfavourable") {
      sentences.push(
        `Not yet — the cards show too much friction around this, so wait until the tone settles before you ${communicationVerb}; when you do, keep it ${tonePhrase}.`,
      );
    } else if (plan.direction === "favourable") {
      sentences.push(
        `Yes — you can ${communicationVerb}, and the cards suggest doing so with ${tonePhrase} rather than pressure.`,
      );
    } else if (plan.direction === "mixed") {
      sentences.push(
        `Yes — you can still ${communicationVerb}, but do it with ${tonePhrase} and without pressing for an answer.`,
      );
    } else {
      sentences.push(
        `The cards leave the timing open: if you ${communicationVerb}, keep it ${tonePhrase} and gentle.`,
      );
    }
  } else {
    sentences.push(`Respond with ${joinNatural(tones.slice(0, 3))}.`);
  }

  if (communicationQuestion) {
    const qualities = new Set<string>();
    if (hasAny(["beginning", "smallness", "person-child", "opportunity"])) {
      qualities.add("simple");
    }
    if (hasAny(["loyalty", "friendship", "support", "affection", "peace"])) {
      qualities.add("respectful");
    }
    if (hasAny(["peace", "maturity", "integrity"])) {
      qualities.add("measured");
    }
    if (hasAny(["message-written", "conversation", "information", "document"])) {
      qualities.add("clear");
    }
    if (!qualities.size) qualities.add("clear");
    const uncertainty = hasAny(["uncertainty", "doubt"]);
    const eventPhrase = naturalEventPhrase(eventContext);
    const eventClause = eventPhrase ? ` about ${eventPhrase}` : "";
    const centreNoun = contextualMeaning(centreCard.cardId, domain).noun;
    sentences.push(
      `With ${centreCard.name} at the centre, carrying ${centreNoun}, keep communication ${joinNatural([...qualities].slice(0, 2))} in the conversation${uncertainty ? ", without forcing an immediate answer" : ""}${eventClause}.`,
    );
  } else {
    const centreMeaning = contextualMeaning(centreCard.cardId, domain);
    sentences.push(`${centreCard.name} at the centre points the response toward ${centreMeaning.noun}.`);
  }

  const clauseOf = (text: string): string => {
    const firstSentence = text.trim().replace(/\.$/, "").split(/\.\s+/)[0] ?? text.trim();
    const head = firstSentence.split(/:\s+/)[0];
    return (head || firstSentence).trim();
  };
  const combinationLines: string[] = [];
  if (isLine && cards.length >= 3) {
    combinationLines.push(clauseOf(pairTextForCards(input, 0, 1, domain)));
    if (cards.length >= 5) {
      if (!wantsCommunicationAction) {
        combinationLines.push(clauseOf(pairTextForCards(input, cards.length - 3, cards.length - 2, domain)));
      }
      const previous = cards[cards.length - 2]!;
      const previousName = CARD_PROFILES[previous.cardId]?.name;
      const previousNoun = contextualMeaning(previous.cardId, domain).noun;
      let closingPair = clauseOf(pairTextForCards(input, cards.length - 2, cards.length - 1, domain));
      if (previousName) {
        for (const lead of [
          `${previousName} brings ${previousNoun}, and `,
          `${previousName} brings ${previousNoun}; `,
          `${previousName} offers ${previousNoun}, and `,
          `${previousName} leaves ${previousNoun} in the picture, and `,
        ]) {
          if (closingPair.startsWith(lead)) {
            closingPair = closingPair.slice(lead.length);
            break;
          }
        }
      }
      if (wantsCommunicationAction) combinationLines.push(closingPair);
    } else {
      combinationLines.push(clauseOf(pairTextForCards(input, cards.length - 2, cards.length - 1, domain)));
    }
  } else if (facts.layout === "grid") {
    const top = rankGridFindings(facts, rel)[0]?.triple;
    if (top) combinationLines.push(conciseGridFinding(top, domain));
  }
  if (combinationLines.length === 1) {
    sentences.push(`${combinationLines[0]}.`);
  } else if (combinationLines.length === 2) {
    sentences.push(`${combinationLines[0]}, while ${combinationLines[1]}.`);
  } else if (combinationLines.length > 2) {
    sentences.push(`${combinationLines[0]}; ${combinationLines[1]}; and ${combinationLines[2]}.`);
  }

  const wrongdoingContext = /\b(?:misbehav\w*|mistake\w*|my fault|wrong(?:doing)?|hurt\w*|upset\w*|argu\w*|apolog\w*)\b/i.test(
    `${questionText} ${(analysis.referencedEvents ?? []).join(" ")} ${analysis.temporalContext ?? ""}`,
  );
  if (wantsCommunicationAction && contactKind && wrongdoingContext) {
    sentences.push(
      "If you have not yet apologised for what happened, lead with a brief, sincere apology and own what you did without excuses; if you already have, give them space and let one calm message stand without asking for a reply.",
    );
  }

  if (lastCard && !wantsCommunicationAction) {
    const closeConcepts = new Set(CARD_PROFILES[lastCard.cardId]?.concepts ?? []);
    const hasClose = (values: string[]) => values.some((value) => closeConcepts.has(value));
    const closeMeaning = contextualMeaning(lastCard.cardId, domain);
    let guidance: string;
    if (hasClose(["uncertainty", "doubt"])) {
      guidance = "avoid drawing premature conclusions or reacting to assumptions";
      sentences.push(`${lastCard.name} closes the line with unresolved uncertainty, so ${guidance}.`);
    } else if (hasClose(["obstacle", "delay", "boundaries", "isolation", "closure", "conflict", "erosion", "burden"])) {
      guidance = "allow more time and avoid forcing a result";
      sentences.push(`${lastCard.name} closes the line with ${closeMeaning.noun}, so ${guidance}.`);
    } else if (hasClose(["loyalty", "support", "affection", "opportunity", "beginning", "peace"])) {
      guidance = "let that constructive note guide the next step";
      sentences.push(`${lastCard.name} closes the line with ${closeMeaning.noun}, so ${guidance}.`);
    } else {
      guidance = "keep the response measured and observe what follows";
      sentences.push(`${lastCard.name} closes the line with ${closeMeaning.noun}, so ${guidance}.`);
    }
  } else if (!wantsCommunicationAction && facts.layout === "grid") {
    const adverse = adverseCard(facts, analysis.subjects);
    const resolving = resolvingCard(facts);
    if (adverse && resolving && adverse.cardId !== resolving.cardId) {
      sentences.push(
        `${adverse.name} marks the strain, while ${resolving.name} supplies a constructive counterweight; respond with the resolving theme rather than forcing the strained one.`,
      );
    } else if (adverse) {
      sentences.push(
        `${adverse.name} marks where the strain gathers, so keep the response measured until the picture clears.`,
      );
    }
  }

  return sentences;
}
function conciseGridFinding(triple: RelationGraph["triples"][number], domain: MeaningDomain): string {
  const names = triple.cardIds.map((id) => CARD_PROFILES[id]?.name ?? "the card");
  const nouns = triple.cardIds.map((id) => contextualMeaning(id, domain).noun);
  const [A, B, C] = names as [string, string, string];
  const [a, b, c] = nouns as [string, string, string];
  const label = names.join("–");
  const adverseNames = triple.adverseAt.map((index) => names[index]!);
  const adverseNouns = triple.adverseAt.map((index) => nouns[index]!);
  const personIndexes = triple.cardIds
    .map((id, index) => ({ id, index }))
    .filter(({ id }) => Boolean(CARD_PROFILES[id]?.person))
    .map(({ index }) => index);
  const personNames = personIndexes.map((index) => names[index]!);
  const themeIndexes = triple.cardIds
    .map((_, index) => index)
    .filter((index) => !triple.adverseAt.includes(index) && !personIndexes.includes(index));
  const themeNames = themeIndexes.map((index) => names[index]!);
  const themeNouns = themeIndexes.map((index) => nouns[index]!);
  const personPhrase = personNames.length ? `, with ${joinNatural(personNames)} at the centre of that strain` : "";
  const resolutionIndex = triple.resolutionAt;
  const resolutionNoun = resolutionIndex !== null ? nouns[resolutionIndex]! : null;
  const renewalNoun = triple.renewalAt !== null ? nouns[triple.renewalAt]! : null;

  switch (triple.relation) {
    case "triple-compounds":
      if (adverseNouns.length && themeNouns.length) {
        return `${label} shows ${joinNatural(themeNouns)} worn down by ${joinNatural(adverseNouns)}${personPhrase}`;
      }
      if (adverseNouns.length) {
        return `${label} places ${joinNatural(adverseNouns)} at the centre of the strain${personPhrase}`;
      }
      return `${label} joins ${joinNatural(nouns)} without a resolving counterweight`;
    case "triple-closure":
      return `${label} carries ${joinNatural(themeNouns.length ? themeNouns : [a, b, c])} into closure without a reopening card`;
    case "triple-resolves":
      return adverseNouns.length && resolutionNoun
        ? `${label} meets ${joinNatural(adverseNouns)} with ${resolutionNoun}, so the line opens rather than stopping at the difficulty`
        : `${label} links ${joinNatural(nouns)} toward an opening`;
    case "triple-interrupted-renewal":
      return `${label} sets ${renewalNoun ?? resolutionNoun ?? b} against ${joinNatural(adverseNouns.length ? adverseNouns : [a, c])}, so the opening is real but interrupted`;
    case "triple-fragile-renewal":
      return `${label} sets a real opening (${renewalNoun ?? b}) against ${joinNatural(adverseNouns.length ? adverseNouns : [a, c])}, leaving it fragile rather than resolved`;
    case "triple-adverse-mitigated":
      return `${label} sets ${joinNatural(adverseNouns.length ? adverseNouns : [a])} against a partial counterweight, so the difficulty is softened rather than removed`;
    case "triple-reinforces":
    case "triple-confirms":
      return `${label} brings ${joinNatural(nouns)} together in support of one another`;
    default:
      if (triple.cardIds.includes(28) && triple.cardIds.includes(29)) {
        const others = triple.cardIds.filter((id) => id !== 28 && id !== 29).map((id) => CARD_PROFILES[id]?.name ?? "the card");
        return `Woman and Man are linked${others.length ? ` through ${joinNatural(others)}` : ""} in this line, framing the connection without inventing a third party`;
      }
      return `${label} links ${joinNatural(nouns)} without a settled verdict`;
  }
}

function communicationTripleLine(triple: RelationGraph["triples"][number]): string {
  const names = triple.cardIds.map((id) => CARD_PROFILES[id]?.name ?? "the card");
  if (triple.direction === "favourable" && !triple.hasDifficulty) {
    return `${names.join("–")} gives the conversation a constructive opening, so a simple, direct message is more likely to help than a long confrontation.`;
  }
  return `${names.join("–")} links communication to the same strain, so words help most when they stay simple and unhurried.`;
}

const CLAUSE_STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "if", "then", "than", "so", "to", "of", "for", "from",
  "with", "without", "in", "on", "at", "by", "about", "into", "over", "under", "after", "before",
  "during", "between", "through", "against", "within", "around", "near", "as", "is", "are", "am",
  "was", "were", "be", "been", "being", "do", "does", "did", "will", "would", "should", "could",
  "can", "may", "might", "must", "shall", "has", "have", "had", "i", "me", "my", "mine", "we",
  "us", "our", "ours", "you", "your", "yours", "he", "him", "his", "she", "her", "hers", "it",
  "its", "they", "them", "their", "theirs", "this", "that", "these", "those", "what", "which",
  "who", "whom", "whose", "when", "where", "why", "how", "whether", "now", "today", "tomorrow",
  "currently", "still", "yet", "already", "fully", "completely", "really", "very", "just", "only",
  "also", "too", "not", "no", "yes", "any", "some", "all", "more", "most", "ever", "again", "once",
]);

/** General concept bridges used to align everyday question words with the card vocabulary. */
const CLAUSE_SYNONYMS: Record<string, string[]> = {
  commit: ["commitment", "agreement", "loyalty", "stability"],
  committed: ["commitment", "agreement", "loyalty", "stability"],
  commitment: ["commitment", "agreement", "loyalty", "stability"],
  commitments: ["commitment", "agreement", "loyalty", "stability"],
  child: ["child", "family", "household"],
  children: ["child", "family", "household"],
  kid: ["child", "family", "household"],
  kids: ["child", "family", "household"],
  doubt: ["doubt", "uncertainty", "anxiety"],
  doubts: ["doubt", "uncertainty", "anxiety"],
  doubtful: ["doubt", "uncertainty", "anxiety"],
  doubtfulness: ["doubt", "uncertainty", "anxiety"],
  worry: ["anxiety", "uncertainty", "doubt"],
  worried: ["anxiety", "uncertainty", "doubt"],
  anxious: ["anxiety", "uncertainty", "doubt"],
  withdraw: ["withdrawal", "distance", "ending", "isolation", "boundaries"],
  withdraws: ["withdrawal", "distance", "ending", "isolation", "boundaries"],
  withdrew: ["withdrawal", "distance", "ending", "isolation", "boundaries"],
  withdrawn: ["withdrawal", "distance", "ending", "isolation", "boundaries"],
  withdrawal: ["withdrawal", "distance", "ending", "isolation", "boundaries"],
  distance: ["distance", "withdrawal", "journey"],
  distant: ["distance", "withdrawal", "journey"],
  family: ["family", "household", "home", "child"],
  love: ["love", "connection-emotional", "affection", "commitment"],
  loved: ["love", "connection-emotional", "affection", "commitment"],
  relationship: ["love", "connection-emotional", "commitment", "agreement"],
  communication: ["communication", "conversation", "message-written", "news"],
  communicate: ["communication", "conversation", "message-written", "news"],
  conversation: ["conversation", "communication", "message-written"],
  trust: ["loyalty", "trust", "commitment", "agreement"],
  money: ["money-flow", "resources", "abundance", "gain"],
  finance: ["money-flow", "resources", "abundance"],
  financial: ["money-flow", "resources", "abundance"],
  work: ["work", "employment", "career"],
  job: ["work", "employment", "career"],
  career: ["work", "employment", "career"],
  home: ["home", "house", "household", "property"],
  house: ["home", "house", "household", "property"],
  move: ["relocation", "journey", "change"],
  moving: ["relocation", "journey", "change"],
  health: ["health-vitality", "vitality", "growth", "rest"],
  illness: ["health-vitality", "rest", "growth"],
  decision: ["choice", "alternatives", "decision", "certainty"],
  decide: ["choice", "alternatives", "decision", "certainty"],
  choice: ["choice", "alternatives", "decision"],
  choose: ["choice", "alternatives", "decision"],
};

const CLAUSE_OUTCOME_PATTERN = /\b(?:over|ended|finished|done|complete|completed|resolved|settled)\b/i;
const CLAUSE_OUTCOME_CONCEPTS = ["ending", "closure", "resolution", "reopening", "opportunity"];

const POSITIVE_CARD_EFFECTS: Record<string, number> = {
  resolution: 1, reopening: 0.6, opportunity: 0.5, reinforcement: 0.5,
  stabilisation: 0.4, continuation: 0.2,
};
const NEGATIVE_CARD_EFFECTS: Record<string, number> = {
  obstruction: 0.8, closure: 0.8, escalation: 0.6, diminishment: 0.6, delay: 0.5, uncertainty: 0.5,
};

function clauseWords(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

function clauseTokens(text: string, excludedNames: Set<string>): string[] {
  return clauseWords(text).filter(
    (word) => word.length > 2 && !CLAUSE_STOP_WORDS.has(word) && !excludedNames.has(word),
  );
}

function expandClauseToken(token: string): string[] {
  const direct = CLAUSE_SYNONYMS[token];
  if (direct) return [token, ...direct];
  const singular = token.replace(/(?:es|s)$/i, "");
  const singularMatch = CLAUSE_SYNONYMS[singular];
  if (singularMatch) return [token, ...singularMatch];
  return [token];
}

function clauseWordMatches(term: string, words: string[]): boolean {
  if (term.length < 3) return false;
  return words.some((word) => {
    if (word === term) return true;
    if (word.length < 4 || term.length < 4) return false;
    const min = Math.min(word.length, term.length);
    let prefix = 0;
    while (prefix < min && word[prefix] === term[prefix]) prefix += 1;
    return prefix >= Math.min(6, Math.max(4, Math.floor(min * 0.75)));
  });
}

function cardClauseWords(cardId: number, domain: MeaningDomain): string[] {
  const profile = CARD_PROFILES[cardId];
  const meaning = contextualMeaning(cardId, domain);
  return clauseWords(
    [
      profile?.name ?? "",
      ...(profile?.concepts ?? []).map((concept) => concept.replace(/-/g, " ")),
      ...(profile?.subjects ?? []),
      ...(profile?.effects ?? []).map((effect) => effect.replace(/-/g, " ")),
      meaning.noun,
      meaning.clause,
    ].join(" "),
  );
}

function cardLeanScore(cardId: number): number {
  const profile = CARD_PROFILES[cardId];
  if (!profile) return 0;
  let score =
    profile.polarity === "supportive" ? 1.2 :
    profile.polarity === "challenging" ? -1.2 :
    profile.polarity === "mixed" ? -0.4 : 0;
  for (const effect of profile.effects) {
    score += POSITIVE_CARD_EFFECTS[effect] ?? 0;
    score -= NEGATIVE_CARD_EFFECTS[effect] ?? 0;
  }
  return score;
}

interface ClauseCardHit {
  card: PlacedCard;
  noun: string;
  lean: number;
  conditionScore: number;
  outcomeScore: number;
  score: number;
}

interface ClauseEvaluation {
  part: QuestionPart;
  direction: SymbolicDirection;
  outcomeRequested: boolean;
  hits: ClauseCardHit[];
  conditionHits: ClauseCardHit[];
  outcomeHits: ClauseCardHit[];
}

function evaluateClause(part: QuestionPart, input: ContextualNarrativeInput, domain: MeaningDomain): ClauseEvaluation {
  const entityNames = new Set(
    (input.plan.analysis.entities ?? [])
      .flatMap((entity) => clauseWords(entity.text))
      .filter((word) => word.length > 1),
  );
  const tokens = clauseTokens(part.text, entityNames);
  const outcomeRequested = CLAUSE_OUTCOME_PATTERN.test(part.text);
  const conditionTokens = tokens.filter((token) => !CLAUSE_OUTCOME_PATTERN.test(token));
  const conditionTerms = [...new Set(conditionTokens.flatMap(expandClauseToken))];
  const outcomeTerms = outcomeRequested ? CLAUSE_OUTCOME_CONCEPTS : [];

  const hits: ClauseCardHit[] = [];
  for (const card of input.facts.cards) {
    const words = cardClauseWords(card.cardId, domain);
    const conditionMatches = conditionTerms.filter((term) => clauseWordMatches(term, words));
    const outcomeMatches = outcomeTerms.filter((term) => clauseWordMatches(term, words));
    if (!conditionMatches.length && !outcomeMatches.length) continue;
    const lean = cardLeanScore(card.cardId);
    const conditionScore = conditionMatches.length;
    const outcomeScore = outcomeMatches.length;
    hits.push({
      card,
      noun: contextualMeaning(card.cardId, domain).noun,
      lean,
      conditionScore,
      outcomeScore,
      score: conditionScore * lean + outcomeScore * lean * 0.55 + conditionScore * 0.2 + outcomeScore * 0.15,
    });
  }

  const conditionHits = hits.filter((hit) => hit.conditionScore > 0).sort((a, b) => b.score - a.score);
  const outcomeHits = hits.filter((hit) => hit.outcomeScore > 0).sort((a, b) => b.score - a.score);
  const conditionLean = conditionHits.reduce((sum, hit) => sum + hit.conditionScore * hit.lean, 0);
  const outcomeLean = outcomeHits.reduce((sum, hit) => sum + hit.outcomeScore * hit.lean, 0);
  const totalLean = hits.reduce((sum, hit) => sum + hit.score, 0);

  let direction: SymbolicDirection;
  if (conditionHits.length > 0) {
    if (conditionLean >= 0.8) {
      direction = outcomeRequested && outcomeLean < -0.2 ? "mixed" : "favourable";
    } else if (conditionLean <= -0.6) {
      direction = outcomeLean >= 1.0 ? "mixed" : "unfavourable";
    } else {
      direction = outcomeLean > 0.8 && conditionLean > -0.2 ? "favourable" : "mixed";
    }
  } else if (hits.length > 0) {
    direction = totalLean >= 0.8 ? "favourable" : totalLean <= -0.6 ? "unfavourable" : "mixed";
  } else {
    direction = input.plan.direction;
  }

  return { part, direction, outcomeRequested, hits, conditionHits, outcomeHits };
}

function clauseVerdict(evaluation: ClauseEvaluation): string {
  switch (evaluation.direction) {
    case "favourable":
      return "the cards lean yes";
    case "unfavourable":
      return "the cards lean no";
    case "mixed":
      return evaluation.outcomeRequested
        ? "the cards show an easing or partial improvement, but not a complete end"
        : "the cards give a mixed answer rather than a clear yes or no";
    default:
      return "the cards do not settle it either way";
  }
}

/**
 * Multi-clause yes/no questions ("Is X? Is Y?") are answered clause by clause using the cards
 * whose native meanings and relations actually match each clause. This keeps the answer tied
 * to the actual asks instead of routing it through the action/explanation compound template.
 */
function buildYesNoCompoundAnswer(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  parts: QuestionPart[],
): string[] {
  const evaluations = parts.map((part) => evaluateClause(part, input, domain));
  const count = evaluations.length;
  const favourable = evaluations.filter((item) => item.direction === "favourable").length;
  const unfavourable = evaluations.filter((item) => item.direction === "unfavourable").length;
  const mixed = evaluations.filter((item) => item.direction === "mixed").length;

  const overall =
    favourable === count
      ? "the cards lean yes"
      : unfavourable === count
        ? "the cards lean no"
        : favourable > 0 && mixed > 0
          ? "the cards give a qualified yes with part of the question still unresolved"
          : favourable > 0 && unfavourable > 0
            ? "the cards give a mixed answer rather than a single yes or no"
            : unfavourable > 0
              ? "the cards lean no with only partial easing"
              : "the cards show a mixed, partly open picture";

  const labels = ["first point", "second point", "third point"];
  const sentences: string[] = [`Taken together, ${overall}.`];

  for (const [index, evaluation] of evaluations.entries()) {
    const label = labels[index] ?? `point ${index + 1}`;
    if (!evaluation.hits.length) {
      sentences.push(
        `On the ${label}, no single placed card maps directly to the wording, so it is read through the spread's overall emphasis (${clauseVerdict(evaluation)}).`,
      );
      continue;
    }
    if (evaluation.outcomeRequested && evaluation.conditionHits.length) {
      const conditionHits = [...evaluation.conditionHits]
        .sort((a, b) => b.conditionScore - a.conditionScore || Math.abs(b.lean) - Math.abs(a.lean))
        .slice(0, 2);
      const openings = evaluation.outcomeHits.slice(0, 2);
      const conditionText = joinNatural(conditionHits.map((hit) => `${hit.card.name} (${hit.noun})`));
      let detail = `On the ${label} (“${evaluation.part.text}”), ${conditionText} ${conditionHits.length > 1 ? "show" : "shows"} the condition is still active in the spread;`;
      if (openings.length) {
        const openingText = joinNatural(openings.map((hit) => `${hit.card.name} (${hit.noun})`));
        detail += ` ${openingText} ${openings.length > 1 ? "offer" : "offers"} an opening, but the cards do not show the matter fully settled.`;
      } else {
        detail += " no placed card supplies a clear resolution yet.";
      }
      sentences.push(detail);
      continue;
    }
    const top = [...evaluation.conditionHits, ...evaluation.outcomeHits]
      .filter((hit, hitIndex, all) => all.findIndex((other) => other.card.position === hit.card.position) === hitIndex)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    const evidence = joinNatural(top.map((hit) => `${hit.card.name} (${hit.noun})`));
    sentences.push(
      `On the ${label} (“${evaluation.part.text}”), ${evidence} ${cardPhraseForEvaluation(evaluation, top.length > 1)}.`,
    );
  }
  return sentences;
}

function cardPhraseForEvaluation(evaluation: ClauseEvaluation, plural: boolean): string {
  switch (evaluation.direction) {
    case "favourable":
      return plural ? "weigh toward yes on this point" : "weighs toward yes on this point";
    case "unfavourable":
      return plural ? "weigh against a yes on this point" : "weighs against a yes on this point";
    case "mixed":
      return plural ? "show a mixed, incomplete movement on this point" : "shows a mixed, incomplete movement on this point";
    default:
      return plural ? "leave this point unresolved" : "leaves this point unresolved";
  }
}

function buildCompoundAnswer(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  parts: QuestionPart[],
): string[] {
  const { facts, rel, plan, question } = input;
  const analysis = plan.analysis;
  const direction = plan.direction;
  const sentences: string[] = [];
  const ranked = rankGridFindings(facts, rel);
  const top = ranked[0]?.triple ?? null;
  const timingChoice = parts.some((part) => part.timingChoice);
  const contactDecision = parts.some(
    (part) =>
      part.action &&
      /\b(?:contact|call|message|text|send|reach out|talk|speak|write|wait|meet)\b/i.test(part.text),
  );
  const otherAction = parts.some((part) => part.action && !part.relationshipAdvice);
  const explanationRequested = parts.some((part) => part.explanationRequested);
  const otherPersonDevelopment = parts.some((part) => part.otherPersonDevelopment);
  const relationshipAdvice =
    parts.some((part) => part.relationshipAdvice) ||
    (analysis.subjects.includes("love") && parts.some((part) => part.action));
  const nuance = analyzeQuestionNuance(question, analysis);

  if (timingChoice || contactDecision) {
    if (direction === "favourable") {
      sentences.push(
        "Making contact is supported by the spread, but the cards do not prescribe a specific time; choose a calm moment rather than treating either option as favoured.",
      );
    } else if (direction === "unfavourable") {
      sentences.push(
        "Making contact is possible, but the spread shows strain around it, so do not treat either option as specially favoured; wait until you can speak calmly.",
      );
    } else if (direction === "mixed") {
      sentences.push(
        "Making contact is possible with care, but the cards do not prescribe a specific time; choose a calm moment rather than treating either option as favoured.",
      );
    } else {
      sentences.push(
        "The cards do not prescribe a specific time for contact; choose the moment when you can be calm and clear.",
      );
    }
  } else if (otherAction) {
    const stance =
      direction === "favourable"
        ? "the step is supported, though it still needs care"
        : direction === "unfavourable"
          ? "the step meets resistance and should not be forced"
          : direction === "mixed"
            ? "the step is possible but conditional on how the other person responds"
            : "the spread shows no settled timing or outcome for the step";
    sentences.push(`On the action you are weighing, ${stance}.`);
  }

  if (explanationRequested || otherPersonDevelopment) {
    const opening =
      direction === "favourable"
        ? "An explanation may be easier to reach than the rest of the spread suggests, but it is not guaranteed"
        : direction === "unfavourable"
          ? "An explanation is not guaranteed on this showing"
          : direction === "mixed"
            ? "An explanation is not guaranteed on this showing"
            : "Whether there will be an explanation remains open";
    sentences.push(`${opening}${top ? `: ${conciseGridFinding(top, domain)}.` : "."}`);
  } else if (top) {
    sentences.push(`${conciseGridFinding(top, domain)}.`);
  }

  const communicationCards = new Set<number>([
    ...SUBJECT_CARD_RELEVANCE.communication,
    ...Object.values(CARD_PROFILES)
      .filter((profile) => profile.subjects.includes("communication"))
      .map((profile) => profile.id),
  ]);
  const topPositions = top?.positions.join("-");
  const communicationFinding =
    ranked
      .map((item) => item.triple)
      .find(
        (triple) =>
          triple.positions.join("-") !== topPositions &&
          triple.cardIds.some((id) => communicationCards.has(id)) &&
          (triple.direction !== "unclear" || triple.relation !== "triple-develops"),
      ) ?? null;
  const obstacleNouns = top
    ? top.adverseAt.map((index) => contextualMeaning(top.cardIds[index]!, domain).noun)
    : [];
  const fallbackAdverse = adverseCard(facts, analysis.subjects);
  const obstacleText = obstacleNouns.length
    ? joinNatural(obstacleNouns)
    : fallbackAdverse
      ? contextualMeaning(fallbackAdverse.cardId, domain).noun
      : null;

  if (communicationFinding && (contactDecision || explanationRequested)) {
    sentences.push(`That obstacle matters for contact: ${communicationTripleLine(communicationFinding)}`);
  } else if (obstacleText) {
    sentences.push(`The main obstacle is ${obstacleText}.`);
  } else {
    sentences.push("No single card carries the main obstacle; the uncertainty itself is what makes the next step unclear.");
  }

  if (relationshipAdvice) {
    const guidance =
      direction === "favourable"
        ? "build on the opening with one clear, low-pressure conversation, and let consistent openness carry it forward."
        : direction === "unfavourable"
          ? "avoid forcing a full answer; state one specific concern, set a calm boundary, and watch whether the other person meets you with consistent openness."
          : direction === "mixed"
            ? "keep the next conversation specific and low-pressure: name the worry, ask whether they are willing to talk, and let the response show whether they will meet you halfway."
            : "let the situation settle a little before asking for more, and keep the next conversation short, specific and calm.";
    sentences.push(`For the relationship, ${guidance}`);
  }

  if (explanationRequested || otherPersonDevelopment) {
    const trustFramed =
      nuance.fidelityConcern ||
      analysis.assumption === "deception-suspected" ||
      /\b(?:cheat\w*|affair|betray\w*|unfaithful|wrongdoing|misconduct|trust)\b/i.test(question);
    const horizon =
      analysis.temporalOrientation === "future"
        ? "future development"
        : analysis.temporalOrientation === "past"
          ? "present effect"
          : "present dynamic";
    sentences.push(
      trustFramed
        ? `The cards cannot establish what happened or guarantee an explanation, and an explanation would not by itself prove wrongdoing. They describe the ${horizon} rather than a fixed record.`
        : `The cards describe the ${horizon}; they cannot establish facts beyond the spread or guarantee another person's explanation.`,
    );
  }

  return sentences;
}

function isDescriptiveTemporalQuestion(
  questionParts: QuestionPart[],
  temporalOrientation: string | null | undefined,
): boolean {
  if (questionParts.length < 2) return false;
  const hasPresent = questionParts.some((part) => isPresentTemporalClause(part.text));
  const hasFuture = questionParts.some((part) => isFutureTemporalClause(part.text));
  const asksForAction = questionParts.some(
    (part) =>
      part.action ||
      part.yesNo ||
      part.explanationRequested ||
      part.timingChoice ||
      part.obstacleQuestion ||
      part.relationshipAdvice,
  );
  return (temporalOrientation === "mixed" || (hasPresent && hasFuture)) && hasPresent && hasFuture && !asksForAction;
}

function buildDescriptiveTemporalAnswer(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  questionParts: QuestionPart[],
): string[] {
  const { facts, plan } = input;
  const analysis = plan.analysis;
  const subjectPhrase = subjectPhraseFor(plan, input.spreadId, input.question);
  const count = facts.cards.length;
  const centreCount = Math.ceil(count / 2);
  const presentCards = facts.cards.slice(0, centreCount);
  const laterCards = facts.cards.slice(centreCount);
  const futurePart = questionParts.find((part) => isFutureTemporalClause(part.text));
  const windowMatch = futurePart?.text.match(
    /\b(tonight|tomorrow|later|this evening|next (?:day|week|weekend|month|year)|in the future)\b/i,
  );
  const window = (analysis.timeframe ?? windowMatch?.[0] ?? "the period ahead").toLowerCase();
  const sentences: string[] = [];
  const presentPhrase = conciseTheme(presentCards.map((card) => card.cardId), domain);
  const laterPhrase = conciseTheme(
    (laterCards.length ? laterCards : facts.cards.slice(-1)).map((card) => card.cardId),
    domain,
  );
  const presentNames = joinNatural(presentCards.map((card) => card.name));
  const laterNames = joinNatural(
    (laterCards.length ? laterCards : facts.cards.slice(-1)).map((card) => card.name),
  );
  const personName = analysis.entities?.find((entity) => entity.type === "person")?.text ?? null;
  sentences.push(
    `Now ${presentNames} shape the present for ${personName ?? subjectPhrase}: ${presentPhrase}; toward ${window}, ${laterNames} turn the line toward ${laterPhrase}.`,
  );

  const adverse = adverseCard(facts, analysis.subjects);
  const laterSupport = adverse
    ? facts.cards.filter((card) => {
        if (card.position <= adverse.position) return false;
        const profile = CARD_PROFILES[card.cardId];
        return Boolean(profile && !isAdverseCard(profile, analysis.subjects));
      })
    : [];
  if (adverse && laterSupport.length) {
    const laterSupportThemes = conciseTheme(laterSupport.map((card) => card.cardId), domain);
    sentences.push(
      `${adverse.name} brings ${conciseTheme([adverse.cardId], domain)} into the mix, but ${joinNatural(laterSupport.map((card) => card.name))} later soften it through ${laterSupportThemes}, so the difficulty is tempered rather than dominant.`,
    );
  }
  sentences.push(
    `The cards describe a symbolic pattern around ${subjectPhrase}, not a factual report of anyone's exact whereabouts or private actions.`,
  );
  return sentences;
}

function buildAnswer(input: ContextualNarrativeInput, domain: MeaningDomain, frame: QuestionFrame): string {
  const { plan, facts, rel, aggregation, question, spreadId } = input;
  const analysis = plan.analysis;
  const subjectPhrase = subjectPhraseFor(plan, spreadId, question);
  const direction = plan.direction;
  const temporalContext = analysis.temporalContext ?? null;
  const timeframe = analysis.timeframe ?? null;
  const intent = analysis.intent ?? "general";
  const wantsYesNo =
    analysis.requestedAnswerType === "yes-no" ||
    intent === "yes-no" ||
    analysis.intents.includes("yes-no");
  const requestedType = analysis.requestedAnswerType ?? null;
  const futureBehaviorQuestion =
    analysis.temporalOrientation === "future" &&
    /^(?:how|what)\b[^?]*\b(?:will|going to)\b/i.test(question);
  const primaryFutureIntent = intent === "prediction" || intent === "future";
  const wantsPrediction =
    (primaryFutureIntent &&
      (requestedType === "prediction" ||
        !requestedType ||
        requestedType === "general" ||
        requestedType === "interpretation")) ||
    (futureBehaviorQuestion &&
      !primaryFutureIntent &&
      !wantsYesNo &&
      !isGuidancePlan(plan) &&
      intent !== "decision" &&
      intent !== "comparative" &&
      intent !== "relationship-dynamics");
  const keyCard = facts.centre ?? facts.cards[Math.floor((facts.cardCount - 1) / 2)] ?? facts.cards[0]!;
  const keyMeaning = contextualMeaning(keyCard.cardId, domain);
  const opening = facts.cards[0]!;
  const closing = facts.cards[facts.cardCount - 1]!;
  const closingMeaning = contextualMeaning(closing.cardId, domain);
  const resolution = hasResolutionEvidence(rel, aggregation);
  const adverse = adverseCard(facts, analysis.subjects);
  const resolving = resolvingCard(facts);
  const action = frame.action ? ` in relation to ${frame.action}` : "";
  const beat = spreadBeat(input, domain);
  const sentences: string[] = [];
  const nuance = analyzeQuestionNuance(question, plan.analysis);
  const nuanced = nuanceAnswer(input, domain, nuance);
  const questionParts = analyzeQuestionParts(question);
  const compound = isCompoundQuestion(question) && questionParts.length >= 2;
  const seed = `${question}|${input.cardIds.join(",")}|${domain}|${intent}|${direction}`;
  const keyReference = `${keyCard.name} brings ${keyMeaning.noun} into the reading`;
  const closingReference = `${closing.name} brings ${closingMeaning.noun}`;

  if (!analysis.understood) {
    const generalDirection =
      direction === "favourable"
        ? "The cards still form a constructive picture"
        : direction === "unfavourable"
          ? "The cards still carry a heavy, difficult picture"
          : direction === "mixed"
            ? "The cards still hold an opening and a difficulty together"
            : "The cards still show a process in motion";
    sentences.push(`${generalDirection} for ${subjectPhrase}: ${beat}.`);
  } else if (wantsPrediction) {
    const horizon = (timeframe ?? "").trim();
    const lead = horizon
      ? capitalized(horizon)
      : analysis.temporalOrientation === "future"
        ? "In the period ahead"
        : "Looking ahead";
    const tone =
      direction === "favourable"
        ? "open and constructive"
        : direction === "unfavourable"
          ? "guarded or strained"
          : direction === "mixed"
            ? "mixed, with warmth and caution together"
            : "still taking shape";
    const dominantPositions = aggregation.dominant?.evidence[0]?.positions ?? [];
    const main = (dominantPositions.length
      ? facts.cards.filter((card) => dominantPositions.includes(card.position))
      : facts.cards.slice(0, 3)
    ).slice(0, 4);
    const rest = facts.cards
      .filter((card) => !main.includes(card))
      .slice(0, facts.cardCount <= 7 ? 4 : 2);
    const cardsClause = `${joinNatural(main.map((card) => card.name))} ${main.length > 1 ? "carry" : "carries"} ${conciseTheme(main.map((card) => card.cardId), domain)}${rest.length ? `; ${joinNatural(rest.map((card) => card.name))} ${rest.length > 1 ? "add" : "adds"} ${conciseTheme(rest.map((card) => card.cardId), domain)}` : ""}`;
    const personName =
      analysis.entities?.find((entity) => entity.type === "person")?.text ?? frame.personName ?? null;
    const explicitRole =
      facts.significator ? explicitSignificatorRole(question, facts.significator.role) : null;
    const focusSubject = personName ?? explicitRole ?? subjectPhrase;
    const communicationFocus =
      (personName || explicitRole) && analysis.subjects.includes("communication")
        ? /communicat/i.test(subjectPhrase)
          ? ` in ${subjectPhrase}`
          : " in communication"
        : "";
    const temporalNote = temporalContext ? `, with ${temporalContext} as context` : "";
    sentences.push(
      `${lead}, ${personName || explicitRole ? `${focusSubject} is likely to come across as ${tone}${communicationFocus}` : `the cards trace ${tone} around ${focusSubject}`}${temporalNote}: ${cardsClause}.`,
    );
    if (direction === "favourable" && aggregation.clusters.some((cluster) => cluster.direction === "mixed")) {
      sentences.push(
        `The interpretation plan remains favourable overall: the mixed note nuances that emphasis without overturning it, so the focus stays on ${frame.action ?? subjectPhrase} moving forward.`,
      );
    } else if (direction === "unfavourable") {
      sentences.push(
        `The interpretation plan leans difficult around ${frame.action ?? subjectPhrase}, so the forecast describes pressure to respect rather than a settled outcome.`,
      );
    } else if (direction === "mixed") {
      sentences.push(
        `The interpretation plan itself is mixed around ${frame.action ?? subjectPhrase}, so the outcome depends on how the difficult side is handled.`,
      );
    }
    sentences.push("This is a symbolic forecast of emphasis, not a guarantee of exact behaviour.");
  } else if (isGuidancePlan(plan) && analysis.intent !== "decision" && !compound) {
    sentences.push(...buildGuidanceAnswer(input, domain));
  } else if (isDescriptiveTemporalQuestion(questionParts, analysis.temporalOrientation)) {
    sentences.push(...buildDescriptiveTemporalAnswer(input, domain, questionParts));
  } else if (compound && questionParts.every((part) => part.yesNo)) {
    sentences.push(...buildYesNoCompoundAnswer(input, domain, questionParts));
  } else if (compound) {
    sentences.push(...buildCompoundAnswer(input, domain, questionParts));
  } else if ((plan.analysis.alternatives?.length ?? 0) >= 2) {
    const describeOption = (option: string): string =>
      option
        .replace(/^take\s+/i, "choosing ")
        .replace(/^stay\s+where\s+i\s+am$/i, "staying in your current place")
        .replace(/^stay\s+/i, "staying ")
        .replace(/^with\s+/i, "going with ")
        .replace(/^collect\s+/i, "collecting ")
        .replace(/^confront\s+/i, "confronting ")
        .replace(/^tell\s+/i, "telling ")
        .replace(/^send\s+/i, "sending ");
    const options = plan.analysis.alternatives!.map(describeOption);
    const explanatory = analysis.intents.includes("explanation") || /\b(reason|why|showing|deeper|meaning|because)\b/i.test(question);
    if (explanatory) {
      sentences.push(
        `The question contrasts ${options[0]} with ${options[1]}. The cards do not establish another person's private motive or confirm either explanation; around ${subjectPhrase}, the spread ${directionPhrase(direction)}: ${beat}.`,
      );
      const evidence = compareAlternativeEvidence(options, facts, rel, domain);
      if (evidence) sentences.push(evidence);
    } else {
      sentences.push(
        `The question weighs ${options[0]} against ${options[1]} in the decision around ${subjectPhrase}. The spread does not assign fixed cards to either option, so the comparison is symbolic resonance rather than a forced verdict.`,
      );
      sentences.push(compareAlternativeEvidence(options, facts, rel, domain));
      sentences.push(
        `Whichever option is chosen, the condition to watch is ${keyCard.name} (${keyMeaning.noun}); treat the cards as conditional guidance, not a guaranteed outcome.`,
      );
    }
  } else if (nuanced) {
    sentences.push(...nuanced);
  } else if (wantsYesNo) {
    if (analysis.negation) {
      const leaning =
        direction === "favourable"
          ? "a constructive emphasis"
          : direction === "unfavourable"
            ? "a blocked or difficult emphasis"
            : direction === "mixed"
              ? "both an opening and a difficulty"
              : "a process without a settled answer";
      sentences.push(
        `${pick(["The wording turns on something not happening, so the cards are read for the underlying situation", "Because the question is framed negatively, the reading looks at what the cards actually show"], seed)} around ${subjectPhrase}: ${leaning.toLowerCase()}, with ${beat}.`,
      );
    } else if (frame.negativeOutcome) {
      if (direction === "favourable") {
        sentences.push(
          `The cards do not show the feared outcome taking hold around ${subjectPhrase}: ${beat}. The emphasis is on a way through rather than the difficulty you named.`,
        );
      } else if (direction === "unfavourable") {
        sentences.push(
          `The cards carry a heavy tone around ${subjectPhrase}, which reflects the strain you are asking about: ${beat}. This describes pressure and difficulty rather than confirming a fixed event.`,
        );
      } else if (direction === "mixed") {
        sentences.push(
          `Real strain sits alongside real room for movement around ${subjectPhrase}: ${beat}. The cards show pressure worth taking seriously without turning it into a fixed outcome.`,
        );
      } else {
        sentences.push(
          `The cards do not confirm the feared outcome around ${subjectPhrase}: ${beat}. The spread shows a situation still in motion rather than a fixed result.`,
        );
      }
    } else if (["emotional", "intentions"].some((value) => analysis.intents.includes(value as never))) {
      const tone =
        direction === "favourable"
          ? "warmer and more open"
          : direction === "unfavourable"
            ? "more guarded or blocked"
            : direction === "mixed"
              ? "mixed, with warmth and reserve together"
              : "unsettled and not yet clear";
      sentences.push(
        `The cards suggest a ${tone} current around ${subjectPhrase}: ${beat}.`,
      );
    } else if (direction === "favourable") {
      if (resolution && adverse && resolving && adverse.cardId !== resolving.cardId) {
        sentences.push(
          `Yes — through the difficulty rather than around it. ${beat}. ${adverse.name} sets the obstacle, while ${resolving.name} supplies the way through for ${subjectPhrase}${action}, so the answer is affirmative with conditions rather than a flat promise.`,
        );
      } else {
        const variants = [
          `Yes — the spread gives ${subjectPhrase} a constructive direction${action}. ${beat}, and the cards lean clearly to the favourable side.`,
          `Yes, with the qualification the cards show. ${beat}; together they give ${subjectPhrase} a constructive direction${action}.`,
        ];
        sentences.push(pick(variants, seed));
      }
    } else if (direction === "unfavourable") {
      const variants = [
        `No, not as the spread stands: ${subjectPhrase} meets real difficulty${action}. ${beat}, and the balance falls on the obstruction rather than an opening.`,
        `The answer leans no for now. ${beat}, so ${subjectPhrase} is carrying heavier symbolism than the situation can easily support${action}.`,
      ];
      sentences.push(pick(variants, seed));
    } else if (direction === "mixed") {
      const tension = adverse ?? keyCard;
      const tensionMeaning = contextualMeaning(tension.cardId, domain);
      sentences.push(
        `The answer is mixed rather than a simple yes or no: ${beat}. ${tension.name} brings ${tensionMeaning.noun} into the middle of it, so both an opening and an obstacle are present in ${subjectPhrase}${action} and the result depends on how that obstacle is met.`,
      );
    } else {
      sentences.push(
        `The cards do not settle ${subjectPhrase} as a straight yes or no: ${beat}. The direction is still forming rather than fixed.`,
      );
    }
  } else if (intent === "relationship-dynamics") {
    const tone =
      direction === "favourable"
        ? "warmth, loyalty and room to move closer"
        : direction === "unfavourable"
          ? "strain, reserve and friction that needs direct handling"
          : direction === "mixed"
            ? "warmth and reserve together, with trust tested by friction"
            : "a pattern still forming rather than settled";
    const friction = adverse ?? keyCard;
    const frictionMeaning = contextualMeaning(friction.cardId, domain);
    sentences.push(
      `The dynamics around ${subjectPhrase} show ${tone}: ${beat}. Where the strain gathers around ${friction.name}, it carries ${frictionMeaning.noun}, so the bond depends on how that theme is met rather than on assuming how either person privately feels.`,
    );
  } else if (intent === "event-interpretation" || intent === "retrospective") {
    const context = analysis.temporalContext ?? analysis.referencedEvents?.[0] ?? null;
    const weight = adverse ?? keyCard;
    const weightMeaning = contextualMeaning(weight.cardId, domain);
    sentences.push(
      `${context ? `Read symbolically, ${context} carries` : "Read symbolically, that event carries"} ${weightMeaning.noun} through ${weight.name}, while ${beat}. The cards describe its significance and aftermath, not a factual record of what happened.`,
    );
  } else if (intent === "conditions") {
    const block = adverse ?? keyCard;
    const blockMeaning = contextualMeaning(block.cardId, domain);
    const opening = resolving ?? keyCard;
    const openingMeaning = contextualMeaning(opening.cardId, domain);
    sentences.push(
      `Change around ${subjectPhrase} depends on meeting what ${block.name} brings (${blockMeaning.noun}) and actively using what ${opening.name} offers (${openingMeaning.noun}). Without that condition, the spread ${directionPhrase(direction)}.`,
    );
  } else if (intent === "comparative") {
    const alternatives = analysis.alternatives ?? [];
    if (alternatives.length >= 2) {
      sentences.push(compareAlternativeEvidence(alternatives, facts, rel, domain));
    } else {
      const opening = resolving ?? keyCard;
      const openingMeaning = contextualMeaning(opening.cardId, domain);
      const tension = adverse ?? keyCard;
      const tensionMeaning = contextualMeaning(tension.cardId, domain);
      sentences.push(
        `Comparing the options around ${subjectPhrase}, the construction in the spread runs through ${opening.name} (${openingMeaning.noun}) against ${tension.name} (${tensionMeaning.noun}); weigh which condition you can actually work with rather than treating either side as guaranteed.`,
      );
    }
  } else if (intent === "current") {
    sentences.push(
      `At present, ${subjectPhrase} ${directionPhrase(direction)}${action}: ${beat}.`,
    );
  } else if (intent === "emotional") {
    const target = semanticTargetFor(plan, question);
    const tone =
      target === "state"
        ? direction === "favourable"
          ? "warmth, openness and steady energy"
          : direction === "unfavourable"
            ? "withdrawal, heaviness or a blocked current"
            : direction === "mixed"
              ? "warmth and withdrawal together"
              : "feeling that has not yet found a clear outlet"
        : direction === "favourable"
          ? "warmth, openness and a helpful current"
          : direction === "unfavourable"
            ? "reserve, distance or a blocked current"
            : direction === "mixed"
              ? "warmth and reservation together"
              : "feeling that has not yet found a clear outlet";
    const focalName =
      frame.personName ??
      analysis.entities?.find((entity) => entity.type === "person")?.text ??
      null;
    const explicitRole =
      facts.significator ? explicitSignificatorRole(question, facts.significator.role) : null;
    const targetReference = semanticTargetReferenceFor(plan, question);
    if (target === "state") {
      const subjectLabel = focalName
        ? `${focalName}'s overall emotional state`
        : explicitRole
          ? `${explicitRole}'s overall emotional state`
          : "The overall emotional state in question";
      sentences.push(
        `${subjectLabel} comes across as ${tone}, not a report of private thoughts: ${beat}.`,
      );
    } else if (target === "event") {
      const event = targetReference ?? analysis.temporalContext ?? analysis.referencedEvents?.[0] ?? "the event";
      const owner = focalName
        ? `${focalName}'s response`
        : explicitRole
          ? `${explicitRole}'s response`
          : "the emotional response";
      sentences.push(
        `Regarding ${event}, ${owner} comes across as ${tone}, not a report of private thoughts: ${beat}.`,
      );
    } else if (target === "relationship") {
      const satisfaction = /\b(?:satisf\w*|happy with|content with|unhappy with|fulfil\w*)\b/i.test(question);
      const owner = focalName
        ? `${focalName}'s ${satisfaction ? "satisfaction with" : "sense of"} ${subjectPhrase}`
        : `${satisfaction ? "Satisfaction in" : "The emotional current around"} ${subjectPhrase}`;
      sentences.push(
        `${owner} comes across as ${tone}, not a report of private thoughts: ${beat}.`,
      );
    } else if (target === "action") {
      const owner = focalName ? `${focalName}'s wishes or intentions` : "The intended direction";
      sentences.push(
        `${owner} ${focalName ? "come" : "comes"} across as ${tone}, not a report of private thoughts: ${beat}.`,
      );
    } else if (target === "person" && focalName) {
      const toward = targetReference && targetReference !== "you" ? targetReference : "you";
      sentences.push(
        `In the connection, ${focalName}'s stance toward ${toward} comes across as ${tone}, not a report of private thoughts: ${beat}.`,
      );
    } else if (target === "person" && explicitRole) {
      sentences.push(
        `In the connection, ${explicitRole} comes across as ${tone}, not a report of private thoughts: ${beat}.`,
      );
    } else {
      sentences.push(
        `The emotional current around ${subjectPhrase} carries ${tone}, not a report of private thoughts: ${beat}.`,
      );
    }
  } else if (intent === "intentions") {
    const tone =
      direction === "favourable"
        ? "willingness and an open direction"
        : direction === "unfavourable"
          ? "reserve or a withheld step"
          : direction === "mixed"
            ? "mixed signals and competing pulls"
            : "intention that is not yet legible";
    sentences.push(
      `The spread shows ${tone} around ${subjectPhrase}: ${beat}. It cannot establish someone's private intentions as fact.`,
    );
  } else if (intent === "obstacles") {
    const obstacle = adverse ?? keyCard;
    const obstacleMeaning = contextualMeaning(obstacle.cardId, domain);
    const wayOut = resolving ?? closing;
    const wayMeaning = contextualMeaning(wayOut.cardId, domain);
    sentences.push(
      `What stands in front of ${subjectPhrase} is ${obstacleMeaning.noun}, carried by ${obstacle.name}. ${wayOut.name} offers ${wayMeaning.noun}, so the block is real but not the only influence in the spread.`,
    );
  } else if (intent === "opportunities") {
    const opportunity = resolving ?? keyCard;
    const opportunityMeaning = contextualMeaning(opportunity.cardId, domain);
    sentences.push(
      `The opening around ${subjectPhrase} gathers around ${opportunity.name}: it brings ${opportunityMeaning.noun}, and the spread ${directionPhrase(direction)}.`,
    );
  } else if (intent === "explanation") {
    const tension = adverse ?? keyCard;
    const tensionMeaning = contextualMeaning(tension.cardId, domain);
    const openingMeaning = contextualMeaning(opening.cardId, domain);
    const focus = frame.action ?? subjectPhrase;
    const openingClause =
      tension.cardId !== opening.cardId
        ? `${opening.name} brings ${openingMeaning.noun}, which runs into ${tension.name}.`
        : `${tension.name} opens the line with ${tensionMeaning.noun}.`;
    sentences.push(
      `The cards point to ${tension.name} as the source of the difficulty around ${focus}: ${tensionMeaning.clause}. ${openingClause}`,
    );
    if (keyCard.cardId !== tension.cardId) {
      const centreMeaning = contextualMeaning(keyCard.cardId, domain);
      sentences.push(`At the centre, ${keyCard.name} shows that ${centreMeaning.clause}.`);
    }
    const supportAfterCentre = facts.cards.filter((card) => {
      if (card.position <= keyCard.position || card.cardId === tension.cardId) return false;
      const profile = CARD_PROFILES[card.cardId];
      return Boolean(profile && !isAdverseCard(profile, analysis.subjects));
    });
    if (supportAfterCentre.length) {
      sentences.push(
        `${joinNatural(supportAfterCentre.map((card) => card.name))} later bring ${conciseTheme(supportAfterCentre.map((card) => card.cardId), domain)}, so the closing cards soften the interruption rather than making it final.`,
      );
    } else if (closing.cardId !== tension.cardId) {
      sentences.push(
        `${closing.name} closes the line with ${closingMeaning.noun}, so the difficulty is not clearly resolved in this spread.`,
      );
    }
    sentences.push("This is a symbolic reading of the likely reason, not a factual account of what happened.");
  } else if (intent === "timing") {
    const tempo = CARD_PROFILES[keyCard.cardId]?.tempo ?? "moderate";
    const pace =
      tempo === "fast"
        ? "quickly, though the cards do not give a date"
        : tempo === "slow"
          ? "slowly, through a patient process rather than an abrupt date"
          : "at a steady pace, without a fixed date";
    sentences.push(
      `The cards describe pace rather than a calendar date: ${subjectPhrase} is moving ${pace}, and ${beat}.`,
    );
  } else if (intent === "advice") {
    const guidance =
      direction === "favourable"
        ? "move with the opening already present and protect its practical conditions"
        : direction === "unfavourable"
          ? "work with the obstruction rather than forcing the situation, and wait for a clearer opening"
          : direction === "mixed"
            ? "address the difficulty directly instead of going around it"
            : "let the situation develop a little further before committing";
    sentences.push(
      `The guidance around ${subjectPhrase} is to ${guidance}: ${beat}.`,
    );
  } else if (intent === "action") {
    sentences.push(
      `The step you are considering for ${subjectPhrase} ${directionPhrase(direction)}${action}: ${beat}${recognitionSuffix(direction)}.`,
    );
  } else if (intent === "decision") {
    const choice =
      direction === "favourable"
        ? "one route carries the stronger opening, though the cards ask for a deliberate choice"
        : direction === "unfavourable"
          ? "neither route is free of difficulty, and the clearer option is the one that avoids adding pressure"
          : direction === "mixed"
            ? "the alternatives carry different kinds of cost, and the choice turns on which condition you can act on"
            : "the options are not yet distinct enough to choose by symbolism alone";
    sentences.push(`For the decision about ${subjectPhrase}, ${choice}: ${beat}.`);
  } else {
    sentences.push(
      `Taken as a whole, ${subjectPhrase} ${directionPhrase(direction)}: ${beat}.`,
    );
  }

  if (
    facts.layout === "line" &&
    facts.cardCount === 5 &&
    !nuanced &&
    !compound &&
    intent !== "explanation" &&
    intent !== "event-interpretation" &&
    intent !== "retrospective" &&
    !wantsPrediction &&
    !isGuidancePlan(plan) &&
    (plan.analysis.alternatives?.length ?? 0) < 2
  ) {
    const centralTriple =
      rel.triples.find(
        (triple) =>
          triple.positions.length === 3 &&
          triple.positions[0] === 2 &&
          triple.positions[1] === 3 &&
          triple.positions[2] === 4,
      ) ?? rel.triples[0];
    if (centralTriple) {
      const centralText = interpretTripleContext(centralTriple.cardIds, centralTriple, domain).text;
      if (!sentences.some((sentence) => sentence.includes(centralText))) sentences.push(centralText);
      const mitigation = closingMitigationForLine(input, domain);
      if (mitigation && !sentences.some((sentence) => sentence.includes("partial counterweight") && sentence.includes(facts.cards[facts.cardCount - 1]!.name))) {
        sentences.push(mitigation);
      }
    }
  }

  if (facts.cardCount === 1) {
    sentences.push(
      `${keyCard.name} is the whole spread in a one-card draw, so its emphasis on ${keyMeaning.noun} is the point the reading returns to.`,
    );
  }
  void opening;
  const qualifications = qualificationSentences(plan, question, nuance);
  if (compound) {
    const alreadyCoversPast = /cannot establish what happened|cannot establish|do not establish/i.test(sentences.join(" "));
    sentences.push(
      ...qualifications.filter(
        (sentence) => !(alreadyCoversPast && /Because the question refers to something that has already happened/i.test(sentence)),
      ),
    );
  } else if (isGuidancePlan(plan)) {
    sentences.push(
      ...qualifications.filter(
        (sentence) => !/Because the question refers to something that has already happened/i.test(sentence),
      ),
    );
  } else if (intent === "explanation") {
    sentences.push(
      ...qualifications.filter(
        (sentence) =>
          !/framed around something not happening/i.test(sentence) &&
          !/Because the question refers to something that has already happened/i.test(sentence),
      ),
    );
  } else {
    sentences.push(...qualifications);
  }

  if (input.originalQuestion) {
    sentences.unshift(
      "The same cards are read from this new angle; no new cards are drawn and the positions stay fixed.",
    );
  }

  return sentences.join(" ");
}

function recognitionSuffix(direction: SymbolicDirection): string {
  if (direction === "favourable") return ", and the spread leans toward taking it with care";
  if (direction === "unfavourable") return ", and the spread shows resistance rather than an open door";
  if (direction === "mixed") return ", and the result depends on how the obstacle is handled";
  return ", and the spread shows a situation still in motion";
}

function cardWithNoun(cardId: number, domain: MeaningDomain): string {
  const name = CARD_PROFILES[cardId]?.name ?? "the card";
  const meaning = contextualMeaning(cardId, domain);
  return `${name} (${meaning.noun})`;
}

function frameParagraph(plan: InterpretationPlan, frame: QuestionFrame, domain: MeaningDomain, question = ""): string | null {
  const parts: string[] = [];
  if (!plan.analysis.understood) {
    parts.push("The wording leaves the subject unspecified, so the reading stays with the symbolic picture without guessing the context.");
  } else if (plan.analysis.ambiguous) {
    parts.push("Because the question leaves its referent open, the reading stays with the card picture rather than guessing at it.");
  }
  if (frame.action) {
    parts.push(`The question asks about ${frame.action}, and the line is read with that in mind.`);
  }
  if (frame.personName) {
    parts.push(`The question centres on ${frame.personName}.`);
  }
  if (plan.analysis.subjects.length > 1) {
    const labels = plan.analysis.subjects
      .slice(0, 2)
      .map((subject) => SUBJECT_PHRASES[subject])
      .join(" and ");
    parts.push(`The question joins ${labels}, and the reading keeps both in view.`);
  }
  if (plan.analysis.temporalContext) {
    const contextPhrase = naturalEventPhrase(plan.analysis.temporalContext, "the earlier event");
    parts.push(
      `The question places the reading around ${contextPhrase}, which is treated as relevant context rather than a fixed milestone.`,
    );
  }
  if (
    plan.analysis.subject === "love" &&
    plan.analysis.subjects?.includes("communication") &&
    /\b(?:emotional\s+closeness|closeness)\b/i.test(question)
  ) {
    parts.push("Communication and emotional closeness are read together, so the cards speak to how each shapes the other.");
  }
  if (plan.analysis.assumption && !frame.personName) {
    // Assumption handling is in the answer; no need to repeat it here.
  }
  void domain;
  return parts.length ? parts.join(" ") : null;
}

function section(id: string, title: string, paragraphs: string[], keys: string[]): Section {
  return { id, title, paragraphs, keys };
}

function singleSections(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  frame: QuestionFrame,
): Section[] {
  const { facts, plan, spreadId } = input;
  const card = facts.cards[0]!;
  const meaning = contextualMeaning(card.cardId, domain);
  const isDaily = spreadId === "daily-card";
  const subjectPhrase = subjectPhraseFor(plan, spreadId, input.question);
  const seed = `${input.question}|${card.cardId}|${domain}`;
  const opening = isDaily
    ? pick(
        [
          `For today, ${card.name} is the card to read.`,
          `Today's card is ${card.name}.`,
          `The card drawn for today is ${card.name}.`,
        ],
        seed,
      )
    : pick(
        [
          `The single card for this question is ${card.name}.`,
          `For this one-card reading, the card is ${card.name}.`,
          `${card.name} is the card drawn for this question.`,
        ],
        seed,
      );
  const overview = [
    opening,
    `${card.name} brings ${meaning.noun}: ${meaning.clause}.`,
    `Read against the question about ${subjectPhrase}, the card ${directionPhrase(plan.direction)}.`,
  ].join(" ");

  const detail = [
    `Because this is a one-card draw, the whole reading rests on ${card.name} rather than on a sequence or a surrounding geometry.`,
    `Its symbolism gives ${subjectPhrase} a ${plan.direction === "favourable" ? "constructive" : plan.direction === "unfavourable" ? "heavy" : plan.direction === "mixed" ? "qualified" : "open"} tone, and the card describes a tendency rather than a fixed event.`,
    isDaily
      ? `Keep the day's emphasis on ${meaning.noun} in view, because that is what this card adds to the day.`
      : `The card's emphasis on ${meaning.noun} is the point to carry into the situation.`,
  ].join(" ");

  const frameText = frameParagraph(plan, frame, domain, input.question);
  const paragraphs = [overview, detail];
  if (frameText) paragraphs.splice(1, 0, frameText);
  return [
    section("core", "The card", paragraphs, ["single.overview", "single.detail"]),
  ];
}

function lineSections(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  frame: QuestionFrame,
): Section[] {
  const { facts, rel, aggregation, plan, cardIds } = input;
  const subjectPhrase = subjectPhraseFor(plan, input.spreadId, input.question);
  const count = facts.cards.length;
  const opening = facts.cards[0]!;
  const centreIndex = Math.floor(count / 2);
  const centre = facts.cards[centreIndex]!;
  const closing = facts.cards[count - 1]!;
  const centreMeaning = contextualMeaning(centre.cardId, domain);
  const closingMeaning = contextualMeaning(closing.cardId, domain);

  const countName = count === 3 ? "three-card" : count === 5 ? "five-card" : `${count}-card`;
  const seed = `${input.question}|${cardIds.join(",")}|${domain}`;
  const overviewOpen = pick(
    [
      `The ${countName} line runs from ${opening.name} to ${closing.name}, with ${centre.name} at the centre.`,
      `${opening.name} opens this ${countName} line and ${closing.name} closes it, with ${centre.name} at the centre.`,
      `Read from left to right, this ${countName} line moves from ${opening.name} to ${closing.name}, and ${centre.name} holds the centre.`,
    ],
    seed,
  );
  const overviewParts = [
    overviewOpen,
    `Read as one connected line around ${subjectPhrase}, ${centre.name} at the centre gives the response its core theme of ${centreMeaning.noun}, and the line ${directionPhrase(plan.direction)}.`,
  ];
  const frameText = frameParagraph(plan, frame, domain, input.question);
  if (frameText) overviewParts.push(frameText);

  const lineConnectors = [
    "From the opening, ",
    "As the line reaches the centre, ",
    "From there, ",
    "Toward the close, ",
    "At the end, ",
  ];
  let previousCardId: number | null = null;
  const transitions = rel.edges
    .filter((edge) => edge.evidence.positions.length === 2)
    .sort((a, b) => a.evidence.positions[0]! - b.evidence.positions[0]!)
    .map((edge, index) => {
      const combination = interpretPairContext(
        edge.pair.cardA,
        edge.pair.cardB,
        edge.relation,
        domain,
        index + Math.floor(index / 2),
      );
      const aName = CARD_PROFILES[edge.pair.cardA]?.name ?? "";
      const aNoun = contextualMeaning(edge.pair.cardA, domain).noun;
      const connector =
        count === 3
          ? index === 0
            ? "From the opening, "
            : "Toward the close, "
          : lineConnectors[index] ?? "";
      let raw = combination.text;
      if (index > 0 && previousCardId === edge.pair.cardA) {
        for (const lead of [`${aName} brings ${aNoun}, and `, `${aName} brings ${aNoun}; `]) {
          if (raw.startsWith(lead)) {
            raw = raw.slice(lead.length);
            break;
          }
        }
      }
      const bName = CARD_PROFILES[edge.pair.cardB]?.name ?? "";
      let text = raw;
      if (connector) {
        if (raw.startsWith(aName) || raw.startsWith(bName)) {
          text = `${connector}${raw}`;
        } else {
          text = `${connector}${raw.charAt(0).toLowerCase()}${raw.slice(1)}`;
        }
      }
      previousCardId = edge.pair.cardB;
      return { ...combination, text };
    })
    .filter((combination, index, all) => all.findIndex((item) => item.proposition === combination.proposition) === index);

  const movementParagraphs: string[] = [];
  if (transitions.length) {
    movementParagraphs.push(transitions.slice(0, 2).map((item) => item.text).join(" "));
    if (transitions.length > 2) {
      movementParagraphs.push(transitions.slice(2).map((item) => item.text).join(" "));
    }
  }

  const subjects = plan.analysis.subjects;
  const adverse = adverseCard(facts, subjects);
  const resolving = resolvingCard(facts);
  const supportiveCards = facts.cards.filter((card) => {
    const profile = CARD_PROFILES[card.cardId];
    return profile?.polarity === "supportive" && !isAdverseCard(profile, subjects);
  });
  const synthesisParts: string[] = [];
  synthesisParts.push(
    `Taken as a whole, the line ${directionPhrase(plan.direction)}.`,
  );
  if (adverse) {
    const laterSupport = facts.cards.filter((card) => {
      if (card.position <= adverse.position) return false;
      const profile = CARD_PROFILES[card.cardId];
      return Boolean(profile && !isAdverseCard(profile, subjects));
    });
    const earlierSupport = facts.cards.filter((card) => {
      if (card.position >= adverse.position) return false;
      const profile = CARD_PROFILES[card.cardId];
      return Boolean(profile && !isAdverseCard(profile, subjects));
    });
    if (laterSupport.length) {
      const pluralAdverse = /^(?:Birds|Clouds|Crossroads|Mice|Stars)$/.test(adverse.name);
      const partial = !hasResolutionEvidence(rel, aggregation);
      synthesisParts.push(
        partial
          ? `${adverse.name} (${contextualMeaning(adverse.cardId, domain).noun}) ${pluralAdverse ? "mark" : "marks"} a strain, but ${sectionCardsPhrase(laterSupport, domain)} ${laterSupport.length > 1 ? "come" : "comes"} later as a partial counterweight, so the strain is softened rather than fully resolved.`
          : `${adverse.name} (${contextualMeaning(adverse.cardId, domain).noun}) ${pluralAdverse ? "mark" : "marks"} a strain, but ${sectionCardsPhrase(laterSupport, domain)} ${laterSupport.length > 1 ? "come" : "comes"} later as a constructive counterweight, so the strain is mitigated rather than left as the final word.`,
      );
    } else if (earlierSupport.length >= 2 && plan.direction !== "unfavourable") {
      synthesisParts.push(
        `${adverse.name} (${contextualMeaning(adverse.cardId, domain).noun}) sits near the close, but the constructive weight of ${sectionCardsPhrase(earlierSupport.slice(0, 3), domain)} remains in the line, so this is not an overwhelmingly negative picture.`,
      );
    } else if (resolving && adverse.cardId !== resolving.cardId) {
      const resolvingLine =
        plan.direction === "favourable"
          ? "offers a way through"
          : plan.direction === "mixed"
            ? "offers a counterweight without cancelling the difficulty"
            : "offers only a partial counterweight";
      synthesisParts.push(
        `The pressure gathers around ${cardWithNoun(adverse.cardId, domain)}, while ${cardWithNoun(resolving.cardId, domain)} ${resolvingLine}.`,
      );
    } else {
      synthesisParts.push(
        `${adverse.name} is the heaviest note in the line, and no later card supplies a clear counterweight.`,
      );
    }
  } else if (supportiveCards.length >= 2) {
    synthesisParts.push(
      `The constructive weight gathers around ${sectionCardsPhrase(supportiveCards.slice(0, 3), domain)}, so the line is carried by its supportive combinations rather than by a single mixed note.`,
    );
  } else if (resolving) {
    synthesisParts.push(
      `The line's strongest opening comes through ${cardWithNoun(resolving.cardId, domain)}.`,
    );
  } else {
    synthesisParts.push(
      `No single card carries a heavy obstructive charge; the movement comes from ${centre.name} and its neighbours.`,
    );
  }
  const closingProfile = CARD_PROFILES[closing.cardId];
  const closingSupportive = Boolean(closingProfile && !isAdverseCard(closingProfile, subjects));
    if (!closingSupportive) {
    synthesisParts.push(
      `${closing.name} completes the line, leaving ${closingMeaning.noun} in the final position rather than a resolved answer.`,
    );
  } else if (plan.direction === "mixed" || plan.direction === "unfavourable") {
    synthesisParts.push(
      `${closing.name} completes the line on a constructive note (${closingMeaning.noun}), softening the earlier strain rather than cancelling it.`,
    );
  } else {
    synthesisParts.push(
      `${closing.name} completes the line, leaving ${closingMeaning.noun} in the final position.`,
    );
  }
  if (aggregation.direction === "mixed") {
    synthesisParts.push(
      `Read together, the mixed evidence is conditional rather than fixed: the constructive combinations remain real, and ${closing.name} leaves the line on ${closingMeaning.noun} rather than a closed verdict.`,
    );
  }
  if (isGuidancePlan(plan) && (plan.analysis.temporalContext || plan.analysis.temporalOrientation === "mixed")) {
    const rawContext = plan.analysis.temporalContext ?? plan.analysis.referencedEvents?.[0] ?? null;
    const context = naturalEventPhrase(rawContext, "the earlier event") ?? "the earlier event";
    synthesisParts.push(`The cards offer symbolic guidance for how to respond, not a factual account of ${context}.`);
  }
  if (count === 5) {
    const centralTriple = rel.triples.find(
      (triple) => triple.positions[0] === 2 && triple.positions[1] === 3 && triple.positions[2] === 4,
    );
    if (centralTriple) {
      synthesisParts.push(`Read across the middle, ${conciseGridFinding(centralTriple, domain)}.`);
    }
    const mirrorPairs: [PlacedCard, PlacedCard][] = [
      [facts.cards[0]!, facts.cards[4]!],
      [facts.cards[1]!, facts.cards[3]!],
    ];
    const mirrorNotes = mirrorPairs.map(
      ([left, right]) =>
        `${left.name} (${contextualMeaning(left.cardId, domain).noun}) beside ${right.name} (${contextualMeaning(right.cardId, domain).noun})`,
    );
    synthesisParts.push(
      `Mirrored across the centre, ${mirrorNotes[0]} reflect one another, and ${mirrorNotes[1]} do the same, without collapsing the two halves into a single message.`,
    );
  }

  const keys = [
    "line.overview",
    ...transitions.map((_, index) => `line.transition.${index}`),
    "line.synthesis",
  ];
  return [
    section("overview", "The line as a whole", [overviewParts.join(" ")], ["line.overview"]),
    ...(movementParagraphs.length
      ? [section("movement", "How the line moves", movementParagraphs, transitions.map((_, index) => `line.transition.${index}`))]
      : []),
    section("synthesis", "Putting the line together", [synthesisParts.join(" ")], ["line.synthesis"]),
  ].map((item) => (item.id === "overview" ? { ...item, keys: [keys[0]!] } : item));
}

interface RankedGridLine {
  score: number;
  triple: RelationGraph["triples"][number];
  group: SpreadFacts["groups"][number] | null;
  label: string;
}

function rankGridFindings(facts: SpreadFacts, rel: RelationGraph): RankedGridLine[] {
  const centerPos = facts.centre?.position ?? 5;
  const primarySigPosition = facts.significator?.position ?? null;
  const significatorPositions = new Set(facts.significators.map((sig) => sig.position));
  const axisPositions = new Set(facts.centreAxis.map((card) => card.position));
  const conventionPositions = new Set(facts.centreConvention.map((card) => card.position));
  const relationStrength = (relation: string, direction: string): number => {
    if (direction === "unclear") return 0;
    if (["triple-resolves", "triple-closure", "triple-interrupted-renewal", "triple-fragile-renewal", "triple-compounds", "triple-blocked"].includes(relation)) return 3;
    return 2;
  };

  return rel.triples
    .filter((triple) => triple.positions.length === 3)
    .map((triple) => {
      const group =
        facts.groups.find(
          (item) =>
            item.positions.length === triple.positions.length &&
            item.positions.every((position, index) => position === triple.positions[index]),
        ) ?? null;
      const axisHits = triple.positions.filter((position) => axisPositions.has(position)).length;
      const conventionHits = triple.positions.filter((position) => conventionPositions.has(position)).length;
      const sigHits = triple.positions.filter((position) => significatorPositions.has(position)).length;
      const primarySigHit = primarySigPosition !== null && triple.positions.includes(primarySigPosition);
      const strength = relationStrength(triple.relation, triple.direction);
      const semanticTension =
        triple.hasDifficulty && (triple.hasResolution || triple.cardIds.some((id) => CARD_PROFILES[id]?.polarity === "supportive")) ? 2 : 0;
      const score =
        triple.evidence.relevance * 5 +
        triple.evidence.focal * 3 +
        strength * 2 +
        semanticTension +
        axisHits * 2 +
        conventionHits +
        sigHits +
        (primarySigHit ? 5 : 0) +
        (triple.positions.includes(centerPos) ? 1 : 0);
      const label = group?.label ?? `Positions ${triple.positions.join("-")}`;
      return { score, triple, group, label };
    })
    .sort((a, b) => b.score - a.score || a.triple.positions[0]! - b.triple.positions[0]!);
}

function gridLines(facts: SpreadFacts, rel: RelationGraph): RankedGridLine[] {
  const ranked = rankGridFindings(facts, rel);
  if (facts.cardCount === 9) {
    // Every one of the eight 3-card lines is evaluated and ranked; the narrative will focus
    // on the central lines and the highest-value finding rather than listing all eight.
    return ranked;
  }

  const columns = facts.columns ?? 9;
  const usedLines = new Set<string>();
  const selected: RankedGridLine[] = [];
  for (const item of ranked) {
    if (selected.length >= 4) break;
    const triple = item.triple;
    const [p0, p1, p2] = triple.positions;
    const diff = p1! - p0!;
    const row =
      diff === 1 &&
      p2! - p1! === 1 &&
      Math.floor((p0! - 1) / columns) === Math.floor((p1! - 1) / columns);
    const column = diff === columns && p2! - p1! === columns;
    const line = row
      ? `row:${Math.floor((p0! - 1) / columns)}`
      : column
        ? `column:${(p0! - 1) % columns}`
        : null;
    if (!line || usedLines.has(line)) continue;
    usedLines.add(line);
    selected.push(item);
  }
  return selected;
}

function describeSignificatorFrame(
  input: ContextualNarrativeInput,
  centre: PlacedCard,
): string | null {
  const { facts, question } = input;
  if (!facts.significators.length) return null;
  const roleLabel = (role: "anima" | "animus") => (role === "anima" ? "Woman" : "Man");
  if (facts.significators.length >= 2) {
    const sigs = facts.significators.map((sig) => ({
      sig,
      card: facts.cards[sig.position - 1]!,
      label: roleLabel(sig.role),
    }));
    const positions = sigs.map((item) => item.sig.position);
    const sharedGroup = facts.groups.find((group) => positions.every((position) => group.positions.includes(position)));
    const throughCentre = sharedGroup?.positions.includes(centre.position);
    const groupPhrase = sharedGroup
      ? throughCentre
        ? `share the ${sharedGroup.label.toLowerCase()} through ${centre.name} at the centre`
        : `share the ${sharedGroup.label.toLowerCase()}`
      : `sit at positions ${positions.join(" and ")}`;
    return `${joinNatural(sigs.map((item) => `${item.label === item.card.name ? item.label : `${item.label} (${item.card.name})`} at position ${item.sig.position}`))} ${groupPhrase}; the placement frames the connection between the people in the question without assigning identities or inventing a third party.`;
  }
  const sig = facts.significators[0]!;
  const card = facts.cards[sig.position - 1]!;
  const label = roleLabel(sig.role);
  const explicit = explicitSignificatorRole(question, sig.role);
  if (explicit) {
    return `${label} sits at position ${sig.position} as ${explicit}; the lines around it describe how that person comes across in the situation.`;
  }
  return `${label} sits at position ${sig.position} as the person card; the lines around it show how that person comes across symbolically without fixing an identity or inventing a third party.`;
}

function houseSentence(house: RelationGraph["houses"][number], domain: MeaningDomain): string {
  const meaning = contextualMeaning(house.cardId, domain);
  const relation =
    house.affinity === "favourable"
      ? "the card's theme and this area of life support one another"
      : house.affinity === "adverse"
        ? "the card's theme works against what this area of life represents"
        : house.affinity === "person"
          ? "the person belongs to the affairs of this house without that fixing their role"
          : "the card passes through this house without being reshaped by it";
  const variants = [
    `${house.cardName} sits at position ${house.position} in the house of ${house.houseTheme}, where ${meaning.noun} meets that area of life: ${relation}.`,
    `In the house of ${house.houseTheme} at position ${house.position}, ${house.cardName} brings ${meaning.noun}; there ${relation}.`,
    `${house.cardName}, at position ${house.position}, occupies the house of ${house.houseTheme}: ${meaning.noun} enters that life area, where ${relation}.`,
  ];
  return pick(variants, `${house.position}-${house.house}-${house.cardName}`);
}

export function rankSignificatorNeighbours(
  edges: RelationGraph["edges"],
  significatorPosition: number,
  significatorPositions: number[] = [significatorPosition],
) {
  const strength = (relation: string): number => {
    const index = RELATION_PRIORITY.indexOf(relation);
    if (index === -1) return 0;
    return Math.max(1, RELATION_PRIORITY.length - index);
  };
  return [...edges]
    .filter((edge) => edge.evidence.positions.includes(significatorPosition))
    .sort((a, b) => {
      const score = (edge: RelationGraph["edges"][number]) => {
        const questionRelevance = edge.evidence.relevance * 5;
        const positionalImportance =
          edge.evidence.focal * 3 +
          (edge.evidence.positions.filter((position) => significatorPositions.includes(position)).length * 2);
        const relationStrength = strength(edge.relation) * 2;
        const directional = edge.direction === "unclear" ? 0 : 2;
        return questionRelevance + positionalImportance + relationStrength + directional;
      };
      return score(b) - score(a) || a.evidence.positions[0]! - b.evidence.positions[0]!;
    });
}

function gridSections(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
  frame: QuestionFrame,
  nuance: QuestionNuance,
): Section[] {
  const { facts, rel, aggregation, plan } = input;
  const subjectPhrase = subjectPhraseFor(plan, input.spreadId, input.question);
  const isPetit = facts.cardCount === 9;
  const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
  const centreMeaning = contextualMeaning(centre.cardId, domain);

  const gridSeed = `${input.question}|${input.cardIds.join(",")}|${domain}`;
  const overviewParts = [
    isPetit
      ? pick(
          [
            `In this nine-card tableau, ${centre.name} sits at the centre and gives the reading its focal theme: ${centreMeaning.clause}.`,
            `The focal card of this nine-card tableau is ${centre.name} at the centre: ${centreMeaning.clause}.`,
            `This nine-card tableau turns on ${centre.name} at the centre: ${centreMeaning.clause}.`,
          ],
          gridSeed,
        )
      : pick(
          [
            `In this Grand Tableau, the geometric centre axis holds ${joinNatural(facts.centreAxis.map((card) => `${card.name} at position ${card.position} (${contextualMeaning(card.cardId, domain).noun})`))}; the grid is read through valid rows, columns, houses and focal cards, not as one running story.`,
            `The exact geometric centre axis of this Grand Tableau runs through ${joinNatural(facts.centreAxis.map((card) => `${card.name} at position ${card.position}`))}; rows, columns, houses and focal cards carry the interpretation, not one running story.`,
          ],
          gridSeed,
        ),
  ];
  if (!isPetit) {
    const centralCards = facts.centreConvention;
    if (centralCards.length === 4) {
      overviewParts.push(
        `The separately documented four-cell reference block (positions 14, 15, 23 and 24 — an interpretive convention, not the mathematical centre) holds ${joinNatural(centralCards.map((card) => `${card.name} (${contextualMeaning(card.cardId, domain).noun})`))}.`,
      );
    }
  }
  const significatorFrame = describeSignificatorFrame(input, centre);
  if (significatorFrame) overviewParts.push(significatorFrame);
  overviewParts.push(`Read in relation to ${subjectPhrase}, the spread ${directionPhrase(plan.direction)}.`);
  const frameText = frameParagraph(plan, frame, domain, input.question);
  if (frameText) overviewParts.push(frameText);

  const rankedFindings = rankGridFindings(facts, rel);
  const lines = gridLines(facts, rel);
  const narrativePriority = (triple: RelationGraph["triples"][number]): number => {
    let score = triple.direction === "unclear" ? 0 : 2;
    if (triple.relation === "triple-closure") score += 3;
    else if (["triple-resolves", "triple-fragile-renewal", "triple-interrupted-renewal", "triple-compounds", "triple-blocked"].includes(triple.relation)) score += 2;
    return score;
  };
  let selectedLines: RankedGridLine[];
  if (isPetit) {
    const chosen: RankedGridLine[] = [];
    const add = (item: RankedGridLine | undefined) => {
      if (!item) return;
      if (chosen.some((entry) => entry.triple.positions.join("-") === item.triple.positions.join("-"))) return;
      chosen.push(item);
    };
    // Start with the strongest central reference, then take the highest-ranked lines from all
    // eight (including peripheral rows/columns), ensuring every drawn card is represented.
    add(rankedFindings.find((item) => item.triple.positions.includes(centre.position)));
    const byPriority = [...rankedFindings].sort(
      (a, b) => narrativePriority(b.triple) - narrativePriority(a.triple) || b.score - a.score,
    );
    for (const item of byPriority) {
      if (chosen.length >= 4) break;
      add(item);
    }
    const covered = new Set(chosen.flatMap((item) => item.triple.positions));
    for (const item of byPriority) {
      if (chosen.length >= 6) break;
      if (item.triple.positions.some((position) => !covered.has(position))) {
        add(item);
        item.triple.positions.forEach((position) => covered.add(position));
      }
    }
    selectedLines = chosen;
  } else {
    selectedLines = lines;
  }
  const lineParagraphs: string[] = [];
  const seenGridSentences = new Set<string>();
  for (let i = 0; i < selectedLines.length; i += 2) {
    const group = selectedLines.slice(i, i + 2).map(({ triple }) => {
      // Reuse the graph's classified sequence; never reclassify a combination in a second path.
      const result = interpretTripleContext(triple.cardIds, triple, domain, facts.layout === "grid" ? "grid" : "sequence");
      return result.text
        .split(/(?<=[.!?])\s+/)
        .filter((sentence) => {
          const key = sentence.trim().toLowerCase();
          if (!key || seenGridSentences.has(key)) return false;
          seenGridSentences.add(key);
          return true;
        })
        .join(" ");
    }).filter(Boolean);
    if (group.length) lineParagraphs.push(group.join(" "));
  }

  const houseParagraphs: string[] = [];
  if (!isPetit) {
    if (facts.significators.length) {
      const sigText = facts.significators.map((sig) => {
        const card = facts.cards[sig.position - 1]!;
        const meaning = contextualMeaning(card.cardId, domain);
        const neighbours = rankSignificatorNeighbours(
          rel.edges,
          sig.position,
          facts.significators.map((item) => item.position),
        )
          .slice(0, 2)
          .map((edge, edgeIndex) =>
            interpretPairContext(
              edge.pair.cardA,
              edge.pair.cardB,
              edge.relation,
              domain,
              edgeIndex + sig.position,
            ).text,
          );
        const label = sig.role === "anima" ? "Woman" : "Man";
        const labelText = label === card.name ? label : `${label} (${card.name})`;
        return `${labelText} sits at position ${sig.position} in the house of ${HOUSE_THEMES[sig.position] ?? "the surrounding field"} with ${meaning.noun}.${
          neighbours.length ? ` ${neighbours.join(" ")}` : ""
        }`;
      });
      houseParagraphs.push(sigText.join(" "));
    }
    const houses = rel.houses
      .filter((house) => house.focal > 0 || house.relevance > 0)
      .sort((a, b) => b.focal + b.relevance - (a.focal + a.relevance) || a.house - b.house)
      .slice(0, 4);
    if (houses.length) {
      houseParagraphs.push(houses.map((house) => houseSentence(house, domain)).join(" "));
    }
  }

  const adverse = adverseCard(facts, plan.analysis.subjects);
  const resolving = resolvingCard(facts);
  const synthesisParts = [
    `Taken as a whole, the tableau ${directionPhrase(plan.direction)}.`,
  ];
  if (adverse && resolving && adverse.cardId !== resolving.cardId) {
    const favourableClusters = aggregation.clusters.filter((cluster) => cluster.direction === "favourable").length;
    const resolvingLine =
      plan.direction === "favourable" || favourableClusters >= 2
        ? "supplies a counterweight alongside the constructive lines"
        : plan.direction === "mixed"
          ? "supplies a counterweight without cancelling the difficulty"
          : "supplies only a partial counterweight";
    synthesisParts.push(
      `The heavier current gathers around ${cardWithNoun(adverse.cardId, domain)}, while ${cardWithNoun(resolving.cardId, domain)} ${resolvingLine}.`,
    );
  } else if (adverse) {
    const supportiveCards = facts.cards.filter((card) => {
      const profile = CARD_PROFILES[card.cardId];
      return profile?.polarity === "supportive" && !isAdverseCard(profile, plan.analysis.subjects);
    });
    if (supportiveCards.length >= 2 && plan.direction !== "unfavourable") {
      synthesisParts.push(
        `Although ${cardWithNoun(adverse.cardId, domain)} carries strain, ${sectionCardsPhrase(supportiveCards.slice(0, 3), domain)} give the spread substantial constructive weight, so the difficult note does not dominate the tableau.`,
      );
    } else {
      synthesisParts.push(
        `The heavier current gathers around ${cardWithNoun(adverse.cardId, domain)}, and the surrounding lines show whether it eases.`,
      );
    }
  } else if (resolving) {
    synthesisParts.push(
      `The clearest opening comes through ${cardWithNoun(resolving.cardId, domain)}.`,
    );
  }
  synthesisParts.push(
    `Across the lines, ${centre.name} (${centreMeaning.noun}) is the recurring reference, and the different directions are read together rather than treated as a single verdict on ${subjectPhrase}.`,
  );
  if (nuance.fidelityConcern && (nuance.fidelityFuture || nuance.recurrence || nuance.fearFramed)) {
    synthesisParts.push(
      "Read against the question, the lines describe how fragile renewed trust feels and where old tensions could resurface; they do not establish that the feared pattern will repeat.",
    );
  } else if (nuance.trustRestoration) {
    synthesisParts.push(
      "Read against the question, the lines describe the conditions for trust to recover rather than guaranteeing that it will be fully restored.",
    );
  } else if (nuance.survival) {
    synthesisParts.push(
      "Read against the question, the lines show resilience and strain together, so whether the bond continues depends on how the difficulty is met rather than on one fixed outcome.",
    );
  }


  const sections: Section[] = [
    section("overview", isPetit ? "The tableau as a whole" : "The Grand Tableau as a whole", [overviewParts.join(" ")], ["grid.overview"]),
  ];
  if (lineParagraphs.length) {
    sections.push(
      section("movement", "The lines through the spread", lineParagraphs, selectedLines.map((_, index) => `grid.line.${index}`)),
    );
  }
  if (houseParagraphs.length) {
    sections.push(
      section("houses", "Houses and focal cards", houseParagraphs, ["grid.houses"]),
    );
  }
  sections.push(
    section("synthesis", "Putting the spread together", [synthesisParts.join(" ")], ["grid.synthesis"]),
  );
  return sections;
}

function buildTechnicalDetails(
  input: ContextualNarrativeInput,
  domain: MeaningDomain,
): string[] {
  const { facts, plan, rel, aggregation } = input;
  const lines: string[] = [];
  lines.push(`Spread: ${plan.spreadId} (${facts.cardCount} cards)`);
  if (plan.analysis.temporalContext) lines.push(`Temporal context: ${plan.analysis.temporalContext}`);
  if (plan.analysis.timeframe) lines.push(`Timeframe: ${plan.analysis.timeframe}`);
  lines.push("Positions: " + facts.cards.map((card) => `${card.position}=${card.name}`).join(", "));
  if (facts.significators.length) {
    lines.push(
      "Significators: " +
        facts.significators.map((sig) => `${sig.role} at position ${sig.position}`).join("; "),
    );
  }
  lines.push(
    "Traditional card meanings: " +
      facts.cards
        .map((card) => `${card.position}. ${card.name} — ${CARD_PROFILES[card.cardId]?.concepts.join(", ") ?? ""}`)
        .join("; "),
  );
  lines.push(
    "Contextual meanings: " +
      facts.cards
        .map((card) => `${card.position}. ${card.name} — ${contextualMeaning(card.cardId, domain).noun}`)
        .join("; "),
  );
  for (const pair of facts.pairs) {
    lines.push(
      `Positions ${pair.positionA}-${pair.positionB}: ${CARD_PROFILES[pair.cardA]?.name} + ${CARD_PROFILES[pair.cardB]?.name}${pair.direction ? ` (${pair.direction})` : ""}`,
    );
  }
  for (const group of facts.groups) {
    lines.push(`Geometry ${group.label}: ${group.positions.join("-")} (${group.cardIds.map((id) => CARD_PROFILES[id]?.name).join(", ")})`);
  }
  for (const house of facts.houses.slice(0, 12)) {
    const def = HOUSE_THEMES[house.house];
    lines.push(`House ${house.house} (${def}): ${CARD_PROFILES[house.cardId]?.name}`);
  }
  lines.push(`Symbolic direction: ${plan.direction}`);
  const dominant = aggregation.dominant;
  if (dominant) {
    lines.push(
      `Supporting evidence: ${dominant.evidence
        .slice(0, 4)
        .map((evidence) => `${evidence.scope} (${evidence.relation})`)
        .join("; ")}`,
    );
  }
  lines.push(`Units selected: ${plan.coverage.selected}`);
  if (plan.unresolved.length) lines.push(`Unresolved: ${plan.unresolved.join(" ")}`);
  return lines;
}

const HOUSE_THEMES: Record<number, string> = {
  1: "news and movement", 2: "small luck and chance", 3: "journeys and distance",
  4: "home and family", 5: "health and slow growth", 6: "doubt and confusion",
  7: "complication and desire", 8: "endings and rest", 9: "gifts and pleasantness",
  10: "sudden decisions and cuts", 11: "conflict and repetition", 12: "conversation and nerves",
  13: "beginnings and smallness", 14: "work and self-interest", 15: "strength and resources",
  16: "hope and direction", 17: "change and movement", 18: "friendship and loyalty",
  19: "institutions and boundaries", 20: "public and social life", 21: "obstacles and delay",
  22: "choices and alternatives", 23: "erosion and worry", 24: "love and feelings",
  25: "commitment and agreements", 26: "knowledge and secrets", 27: "documents and messages",
  28: "the man in the situation", 29: "the woman in the situation", 30: "peace and maturity",
  31: "success and vitality", 32: "recognition and mood", 33: "solutions and importance",
  34: "money and flow", 35: "stability and work", 36: "burdens and duty",
};

export function buildContextualNarrative(input: ContextualNarrativeInput): ContextualNarrativeResult {
  const subjectDomain =
    input.plan.analysis.subject && input.plan.analysis.subject !== "general"
      ? input.plan.analysis.subject
      : input.plan.analysis.intent === "emotional"
        ? "love"
        : null;
  const domain = meaningDomain(subjectDomain);
  const frame = extractQuestionFrame(input.question);
  const nuance = analyzeQuestionNuance(input.question, input.plan.analysis);
  const answer = buildAnswer(input, domain, frame);
  const sections =
    input.facts.layout === "single"
      ? singleSections(input, domain, frame)
      : input.facts.layout === "line"
        ? lineSections(input, domain, frame)
        : gridSections(input, domain, frame, nuance);
  const reading = sections
    .map((item) => item.paragraphs.join("\n\n"))
    .filter(Boolean)
    .join("\n\n");
  const wordCount = reading.split(/\s+/).filter(Boolean).length;
  return {
    answer,
    reading,
    sections,
    wordCount,
    missing: [],
    technical: buildTechnicalDetails(input, domain),
  };
}
