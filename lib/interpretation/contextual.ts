import { CARD_PROFILES } from "./knowledge/cards";
import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { PAIR_OVERRIDES } from "./knowledge/pairs/overrides";
import { DOMAIN_LABELS, type MeaningDomain } from "./knowledge/context";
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
  /** Original ordered relation composition, added only to preserve order and relation. */
  composition: string;
  /** Clearly separates documented traditional meanings from original composition. */
  provenance: string;
}

function nameOf(cardId: number): string {
  return CARD_PROFILES[cardId]?.name ?? "the card";
}

function conceptsOf(cardId: number, limit = 3): string {
  return (CARD_PROFILES[cardId]?.concepts ?? []).slice(0, limit).join(", ");
}

/** Short original relation phrase; it qualifies the traditional meanings without replacing them. */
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

function relationBrief(relation: string): string {
  return RELATION_BRIEFS[relation] ?? "ordered relationship";
}

function provenanceForPair(cardA: number, cardB: number, domain: MeaningDomain): string {
  const domainLabel = DOMAIN_LABELS[domain];
  const override = PAIR_OVERRIDES[`${cardA}.${cardB}`];
  const traditionalNote = KNOWLEDGE_BANK[`pair.${pairKey(cardA, cardB)}`] ? "knowledge-bank pair note" : "card profiles";
  if (override) {
    const status =
      override.reviewStatus === "source-reviewed"
        ? "source-reviewed ordered pair override"
        : "original-contextual ordered pair override (not a historical source claim)";
    return `${traditionalNote} and documented traditional card meanings remain authoritative; ${status}; applied to ${domainLabel}`;
  }
  const sources = [
    ...new Set([
      ...(CARD_PROFILES[cardA]?.sourceIds ?? []),
      ...(CARD_PROFILES[cardB]?.sourceIds ?? []),
    ]),
  ].join(", ");
  return `${traditionalNote} and documented traditional card meanings (${sources}) remain authoritative; ordered relation composition is an original contextual interpretation (not a historical source claim); applied to ${domainLabel}`;
}

/**
 * Contextual interpretation of an ordered pair. The documented pair note and card meanings
 * remain authoritative; the original composition only adds order and relation. Context selects
 * where the reading applies, never a new meaning for either card.
 */
export function interpretPairContext(
  cardA: number,
  cardB: number,
  relation: string,
  domain: MeaningDomain,
  _variantOffset = 0,
): ContextualCombination {
  const direction = relationDirection(relation);
  const A = nameOf(cardA);
  const B = nameOf(cardB);
  const traditional = KNOWLEDGE_BANK[`pair.${pairKey(cardA, cardB)}`] ?? null;
  const composition = `${A} (${conceptsOf(cardA)}) → ${B} (${conceptsOf(cardB)}): ${relationBrief(relation)}`;
  const text = traditional
    ? `${traditional} Ordered reading: ${composition}.`
    : `${composition}.`;
  return {
    relation,
    direction,
    proposition: `${relation}:${direction}:${domain}:${cardA}.${cardB}`,
    text,
    brief: composition,
    traditional,
    composition,
    provenance: provenanceForPair(cardA, cardB, domain),
  };
}

function tripleClosure(semantics: TripleSemantics, mode: "sequence" | "grid"): string {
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
  const text = `${opening} ${first.text} ${second.text} ${closure}`;
  return {
    relation: semantics.relation,
    direction: semantics.direction,
    proposition: `${semantics.relation}:${semantics.direction}:${domain}:${cardIds.join(".")}`,
    text,
    brief: `${A}–${B}–${C}: ${tripleClosureBrief(semantics)}`,
    traditional: null,
    composition: text,
    provenance: `original compositional interpretation from two adjacent ordered pair meanings (each retaining its documented traditional pair note and card meanings); applied to ${DOMAIN_LABELS[domain]}`,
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
