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

/** Natural-language relation phrase used only when order adds something to the documented meaning. */
const ORDER_PHRASES: Record<string, string> = {
  "adverse-resolved": "an opening answers the earlier difficulty",
  "closure-then-renewal": "an ending clears the way for a new beginning",
  "clarity-after-doubt": "doubt gives way to clearer understanding",
  reopening: "what was closed begins to open again",
  "resolution-blocked": "a possible opening is held back",
  "closure-threat": "what was moving forward is cut short",
  contradiction: "the two themes pull against one another",
  "adverse-standing": "the difficulty remains active",
  "obstruction-standing": "the blockage stays in place",
  transformation: "the situation changes form",
  escalation: "the pressure builds",
  diminishment: "the loss grows gradually",
  "support-under-strain": "support is tested by strain",
  "adverse-mitigated": "the difficulty is softened but not erased",
  reinforcement: "the two cards strengthen one another",
  "opportunity-firming": "what begins as a chance becomes more certain",
  "person-context": "the person card places someone in the situation",
  "persons-meet": "the two people are brought into the same frame",
  continuation: "the same theme continues into the next card",
  modification: "the next card colours how the first lands, without cancelling it",
};

function orderPhrase(relation: string): string {
  return ORDER_PHRASES[relation] ?? "the two cards are read in sequence";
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
  const composition = `${A} leads into ${B}: ${orderPhrase(relation)}`;
  const text = traditional ? `${traditional} In sequence, ${composition}.` : `${composition}.`;
  return {
    relation,
    direction,
    proposition: `${relation}:${direction}:${domain}:${cardA}.${cardB}`,
    text,
    traditional,
    composition,
    provenance: provenanceForPair(cardA, cardB, domain),
  };
}

function tripleClosure(semantics: TripleSemantics, mode: "sequence" | "grid"): string {
  const [first, second] = semantics.adjacentRelations;
  const d1 = relationDirection(first);
  const d2 = relationDirection(second);
  if (d1 === "unfavourable" && d2 === "favourable") {
    return mode === "grid"
      ? "One part of the line carries strain while another opens a way forward; both belong together."
      : "The difficulty comes first and is answered by what follows; both belong to the line.";
  }
  if (d1 === "favourable" && d2 === "unfavourable") {
    return mode === "grid"
      ? "An opening and a strain share this line, so the promise is qualified rather than complete."
      : "The opening is real, but what follows interrupts it rather than completing it.";
  }
  if (d1 === "favourable" && d2 === "favourable") {
    return mode === "grid"
      ? "The three cards support one another across this line without an opposing weight."
      : "The cards support one another through the sequence without an opposing weight.";
  }
  if (d1 === "unfavourable" && d2 === "unfavourable") {
    return mode === "grid"
      ? "The pressure carries across all three positions without relief."
      : "The pressure carries through all three positions without relief.";
  }
  if (semantics.direction === "mixed") {
    return mode === "grid"
      ? "Support and strain both remain in this line without settling into one outcome."
      : "Support and strain both remain in the sequence without settling into one outcome.";
  }
  if (semantics.direction === "favourable") {
    return mode === "grid"
      ? "One pair is constructive while the other stays open, so the line is hopeful without being settled."
      : "One pair is constructive while the other stays open, so the sequence is hopeful without being settled.";
  }
  if (semantics.direction === "unfavourable") {
    return mode === "grid"
      ? "One pair carries strain while the other stays open, so the line remains guarded rather than settled."
      : "One pair carries strain while the other stays open, so the sequence remains guarded rather than settled.";
  }
  return mode === "grid"
    ? "The line develops through all three cards without settling into a clear outcome."
    : "The sequence develops through all three cards without settling into a clear outcome.";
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
