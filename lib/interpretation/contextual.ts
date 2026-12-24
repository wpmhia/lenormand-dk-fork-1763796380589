import { CARD_PROFILES } from "./knowledge/cards";
import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { PAIR_OVERRIDES } from "./knowledge/pairs/overrides";
import { DOMAIN_LABELS, contextualMeaning, type MeaningDomain } from "./knowledge/context";
import { pairKey } from "./structured-facts";
import { relationDirection, type TripleSemantics } from "./engine-relations";
import type { SymbolicDirection } from "./schema";

export interface ContextualCombination {
  relation: string;
  direction: SymbolicDirection;
  proposition: string;
  /** The complete authoritative interpretation used by every downstream consumer. */
  text: string;
  /** Compact presentation of the same interpretation, for spread-level synthesis. */
  brief: string;
  /** Documented traditional pair note (canonical, unordered), when the knowledge base has one. */
  traditional: string | null;
  /** Original ordered composition in the question's life domain. */
  composition: string;
  /** Clearly separates documented traditional meanings from original composition. */
  provenance: string;
}

const PLURAL_CARD_NAMES = /^(?:Birds|Paths|Mice)$/;
const PLURAL_VERBS: Record<string, string> = {
  brings: "bring", leaves: "leave", follows: "follow", adds: "add", offers: "offer",
  gives: "give", closes: "close", opens: "open", keeps: "keep", holds: "hold",
  makes: "make", takes: "take", turns: "turn", points: "point", supplies: "supply",
  meets: "meet", introduces: "introduce", marks: "mark", shows: "show", has: "have",
  is: "are", was: "were", does: "do", sets: "set", comes: "come", enters: "enter",
  reinforces: "reinforce", stands: "stand", remains: "remain", carries: "carry",
  creates: "create", echoes: "echo", completes: "complete", supports: "support",
};

function agreePluralCardNames(text: string): string {
  return text.replace(/\b(Birds|Paths|Mice)\s+([a-z]+)\b/g, (match, name: string, verb: string) => {
    const replacement = PLURAL_VERBS[verb];
    return replacement && PLURAL_CARD_NAMES.test(name) ? `${name} ${replacement}` : match;
  });
}

function nameOf(cardId: number): string {
  return CARD_PROFILES[cardId]?.name ?? "the card";
}

function conceptsOf(cardId: number, limit = 3): string {
  return (CARD_PROFILES[cardId]?.concepts ?? []).slice(0, limit).join(", ");
}

interface PairTokens {
  A: string;
  B: string;
  a: string;
  b: string;
}

type PairFrame = (t: PairTokens) => string;

/**
 * Original ordered composition. Each frame states only what the ordered relation contributes;
 * the cards' own traditional and contextual meanings supply the specific content. Neutral
 * relations never imply mitigation, and support never automatically implies resolution.
 */
const PAIR_FRAMES: Record<string, PairFrame> = {
  "adverse-resolved": ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} answers with ${b}. The obstacle and the later opening belong to the same line.`,
  "closure-then-renewal": ({ A, B, a, b }) =>
    `${A} closes a chapter through ${a}, and ${B} opens the next with ${b}. The ending clears the ground rather than ending the story.`,
  "clarity-after-doubt": ({ A, B, a, b }) =>
    `${A} brings ${a} first, and ${B} follows with ${b}. What was obscured begins to clear as the line moves on.`,
  reopening: ({ A, B, a, b }) =>
    `${A} carries ${a} into a pause, and ${B} adds ${b}. Something that looked closed begins to open again.`,
  "resolution-blocked": ({ A, B, a, b }) =>
    `${A} opens through ${a}, but ${B} follows with ${b}. The way through is real yet held back for now.`,
  "closure-threat": ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} adds ${b}. The earlier movement is cut toward closure before it can settle.`,
  contradiction: ({ A, B, a, b }) =>
    `${A} and ${B} pull in different directions: ${a} against ${b}. Both are present, and neither cancels the other.`,
  "adverse-standing": ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} adds ${b}. The pressure stays active rather than resolving.`,
  "obstruction-standing": ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} keeps ${b} beside it. The obstruction remains in place rather than lifting.`,
  transformation: ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} turns it toward ${b}. The situation changes form rather than simply continuing.`,
  escalation: ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} adds ${b}. The two pressures compound and the situation tightens.`,
  diminishment: ({ A, B, a, b }) =>
    `${A} brings ${a}, while ${B} adds ${b}. Something is worn down gradually and the loss accumulates.`,
  "support-under-strain": ({ A, B, a, b }) =>
    `${A} offers ${a}, and ${B} adds ${b}. Support is present but tested by the pressure around it.`,
  "adverse-mitigated": ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} offers ${b}. The difficulty is softened by what follows without being erased.`,
  reinforcement: ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} reinforces it with ${b}. The two cards confirm one another rather than dividing.`,
  "opportunity-firming": ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} adds ${b}, making the opening firmer than it first looked.`,
  "person-context": ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} brings ${b}. The person card marks a focal participant without adding adversity or virtue on its own.`,
  "persons-meet": ({ A, B, a, b }) =>
    `${A} and ${B} stand in the same frame: ${a} and ${b}. Their connection is the point of the pair, not a private verdict about either person.`,
  continuation: ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} continues the same register with ${b}. The theme carries on without a sharp turn.`,
  modification: ({ A, B, a, b }) =>
    `${A} brings ${a}, and ${B} adds ${b}. The two themes meet as one qualified movement without one displacing the other.`,
};


/** Short relation phrase used in the compact synthesis of the same pair interpretation. */
const RELATION_BRIEFS: Record<string, string> = {
  "adverse-resolved": "difficulty answered by a later opening",
  "closure-then-renewal": "ending clears the ground for renewal",
  "clarity-after-doubt": "doubt begins to clear",
  reopening: "closed matter opens again",
  "resolution-blocked": "opening held back",
  "closure-threat": "movement cut toward closure",
  contradiction: "opposing currents held together",
  "adverse-standing": "pressure stays active",
  "obstruction-standing": "obstruction remains in place",
  transformation: "situation changes form",
  escalation: "pressures compound",
  diminishment: "gradual erosion continues",
  "support-under-strain": "support tested by strain",
  "adverse-mitigated": "difficulty softened but not erased",
  reinforcement: "cards confirm one another in support",
  "opportunity-firming": "opening becomes firmer",
  "person-context": "person in context",
  "persons-meet": "two people in the same frame",
  continuation: "same theme continues",
  modification: "qualified movement, neither replaces the other",
};

function provenanceForPair(cardA: number, cardB: number, domain: MeaningDomain): string {
  const domainLabel = DOMAIN_LABELS[domain];
  const override = PAIR_OVERRIDES[`${cardA}.${cardB}`];
  if (override) {
    const status =
      override.reviewStatus === "source-reviewed"
        ? "source-reviewed ordered pair override"
        : "original-contextual ordered pair override (not a historical source claim)";
    return `${status}; documented traditional pair note where available; interpreted for ${domainLabel}`;
  }
  const sources = [
    ...new Set([
      ...(CARD_PROFILES[cardA]?.sourceIds ?? []),
      ...(CARD_PROFILES[cardB]?.sourceIds ?? []),
    ]),
  ].join(", ");
  return `traditional card meanings (${sources}) composed into an original ordered interpretation; not a historical source claim; interpreted for ${domainLabel}`;
}

/**
 * Contextual interpretation of an ordered pair. The traditional pair note from the knowledge
 * base and the original ordered composition are both kept: the first is documented and
 * unordered, the second preserves order, domain and relation. This is the single authoritative
 * semantic representation used by the relation graph, plan, narrative, viewer and Copy for AI.
 */
export function interpretPairContext(
  cardA: number,
  cardB: number,
  relation: string,
  domain: MeaningDomain,
  _variantOffset = 0,
): ContextualCombination {
  const a = contextualMeaning(cardA, domain);
  const b = contextualMeaning(cardB, domain);
  const direction = relationDirection(relation);
  const frame = PAIR_FRAMES[relation];
  const A = nameOf(cardA);
  const B = nameOf(cardB);
  const composition = agreePluralCardNames(
    frame
      ? frame({ A, B, a: a.noun, b: b.noun })
      : `${A} brings ${a.noun}, and ${B} brings ${b.noun}. The two cards remain distinct rather than forcing an unknown relation.`,
  );
  const traditional = KNOWLEDGE_BANK[`pair.${pairKey(cardA, cardB)}`] ?? null;
  const domainLabel = DOMAIN_LABELS[domain];
  const text = traditional
    ? `${traditional} Ordered reading for ${domainLabel}: ${composition}`
    : composition;
  const brief = agreePluralCardNames(
    `${A} (${conceptsOf(cardA, 2)}; ${a.noun}) → ${B} (${conceptsOf(cardB, 2)}): ${RELATION_BRIEFS[relation] ?? "ordered relationship"}`,
  );
  return {
    relation,
    direction,
    proposition: `${relation}:${direction}:${domain}:${cardA}.${cardB}`,
    text,
    brief,
    traditional,
    composition,
    provenance: provenanceForPair(cardA, cardB, domain),
  };
}

function tripleClosure(
  semantics: TripleSemantics,
  mode: "sequence" | "grid",
): string {
  const [first, second] = semantics.adjacentRelations;
  const d1 = relationDirection(first);
  const d2 = relationDirection(second);
  const spatial = mode === "grid";
  if (d1 === "unfavourable" && d2 === "favourable") {
    return spatial
      ? "The strain and its later answer sit together in this line rather than leaving the pressure alone."
      : "The difficulty rises first and is answered by what follows rather than left standing.";
  }
  if (d1 === "favourable" && d2 === "unfavourable") {
    return spatial
      ? "Constructive movement and pressure share this line, with the opening qualified rather than completed."
      : "The opening is real, but what follows interrupts or qualifies it rather than completing it.";
  }
  if (d1 === "favourable" && d2 === "favourable") {
    return spatial
      ? "The three cards support one another across this line without an opposing weight."
      : "The cards support one another through the sequence without an opposing weight.";
  }
  if (d1 === "unfavourable" && d2 === "unfavourable") {
    return spatial
      ? "The pressure carries across all three positions without a resolving counterweight."
      : "The pressure carries through all three positions without a resolving counterweight.";
  }
  if (semantics.direction === "mixed") {
    return spatial
      ? "Support and strain both remain in this line without settling into one verdict."
      : "Support and strain both remain in the sequence without settling into one verdict.";
  }
  if (semantics.direction === "favourable") {
    return spatial
      ? "The constructive pair sits beside an open development in this line rather than a clear opposition."
      : "The constructive pair sits beside an open development in the sequence rather than a clear opposition.";
  }
  if (semantics.direction === "unfavourable") {
    return spatial
      ? "The heavier pair sets the tone of this line without a resolving counterweight."
      : "The heavier pair sets the tone of the sequence without a resolving counterweight.";
  }
  return spatial
    ? "The line develops through all three cards without a fixed verdict."
    : "The sequence develops through all three cards without a fixed verdict.";
}

function tripleClosureBrief(semantics: TripleSemantics): string {
  const [first, second] = semantics.adjacentRelations;
  const d1 = relationDirection(first);
  const d2 = relationDirection(second);
  if (d1 === "unfavourable" && d2 === "favourable") return "strain answered later";
  if (d1 === "favourable" && d2 === "unfavourable") return "opening qualified later";
  if (d1 === "favourable" && d2 === "favourable") return "support through the line without opposition";
  if (d1 === "unfavourable" && d2 === "unfavourable") return "pressure through the line without a counterweight";
  if (semantics.direction === "mixed") return "support and strain both held";
  if (semantics.direction === "favourable") return "constructive pair beside open development";
  if (semantics.direction === "unfavourable") return "heavier pair sets the tone";
  return "open development without a fixed verdict";
}

/**
 * A triple is interpreted by composing its two actual adjacent pair interpretations. It never
 * recounts positive or negative cards, and it never replaces the pair semantics it is built from.
 */
export function interpretTripleContext(
  cardIds: number[],
  semantics: TripleSemantics,
  domain: MeaningDomain,
  mode: "sequence" | "grid" = "sequence",
): ContextualCombination {
  const names = cardIds.map(nameOf);
  const [A, B, C] = names as [string, string, string];
  const first = interpretPairContext(cardIds[0]!, cardIds[1]!, semantics.adjacentRelations[0], domain);
  const second = interpretPairContext(cardIds[1]!, cardIds[2]!, semantics.adjacentRelations[1], domain);
  const closure = tripleClosure(semantics, mode);
  const opening =
    mode === "grid"
      ? `${A}, ${B} and ${C} form one line:`
      : `${A} → ${B} → ${C} read as one connected sequence:`;
  const text = agreePluralCardNames(`${opening} ${first.text} ${second.text} ${closure}`);
  const brief = agreePluralCardNames(`${A}–${B}–${C}: ${tripleClosureBrief(semantics)}`);
  return {
    relation: semantics.relation,
    direction: semantics.direction,
    proposition: `${semantics.relation}:${semantics.direction}:${domain}:${cardIds.join(".")}`,
    text,
    brief,
    traditional: null,
    composition: text,
    provenance: `original compositional interpretation from two adjacent ordered pair meanings (each with its documented traditional pair note where available); interpreted for ${DOMAIN_LABELS[domain]}`,
  };
}

export function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function joinNatural(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
