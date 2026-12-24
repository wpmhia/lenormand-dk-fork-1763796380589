import { CARD_PROFILES } from "./knowledge/cards";
import { PAIR_OVERRIDES } from "./knowledge/pairs/overrides";
import type { CardProfile, QuestionSubject, SymbolicDirection } from "./schema";

/**
 * One authoritative table for ordered pair relations. Geometry creates valid pairs; this table
 * gives each pair its semantic relation, direction and provenance. Nothing here interprets a
 * full reading, and nothing downstream reclassifies a relation into a separate outcome bucket.
 */
export interface RelationDefinition {
  direction: SymbolicDirection;
  label: string;
}

export const RELATION_DEFINITIONS: Record<string, RelationDefinition> = {
  "adverse-resolved": { direction: "favourable", label: "Difficulty met by a resolution" },
  "closure-then-renewal": { direction: "favourable", label: "Closure followed by renewal" },
  "clarity-after-doubt": { direction: "favourable", label: "Clarity following doubt" },
  reopening: { direction: "favourable", label: "Reopening" },
  "resolution-blocked": { direction: "mixed", label: "Resolution held back" },
  "closure-threat": { direction: "unfavourable", label: "Closure or interruption" },
  contradiction: { direction: "mixed", label: "Tension or contradiction" },
  "adverse-standing": { direction: "unfavourable", label: "Difficulty left standing" },
  "obstruction-standing": { direction: "unfavourable", label: "Obstruction left in place" },
  transformation: { direction: "unclear", label: "Transformation" },
  escalation: { direction: "unfavourable", label: "Escalation" },
  diminishment: { direction: "unfavourable", label: "Gradual diminishment" },
  "support-under-strain": { direction: "mixed", label: "Support under strain" },
  "adverse-mitigated": { direction: "mixed", label: "Difficulty softened" },
  reinforcement: { direction: "favourable", label: "Reinforcement" },
  "opportunity-firming": { direction: "favourable", label: "Opportunity made firmer" },
  "persons-meet": { direction: "favourable", label: "Two person cards meet" },
  "person-context": { direction: "unclear", label: "Person in context" },
  continuation: { direction: "unclear", label: "Continuation" },
  modification: { direction: "unclear", label: "Modification" },
};

export const RELATION_DIRECTION: Record<string, SymbolicDirection> = Object.fromEntries(
  Object.entries(RELATION_DEFINITIONS).map(([relation, definition]) => [relation, definition.direction]),
);

export const RELATION_PROVENANCE: Record<string, string> = Object.fromEntries(
  Object.keys(RELATION_DEFINITIONS).map((relation) => [relation, "ordered-combination"]),
);

export const RELATION_LABELS: Record<string, string> = Object.fromEntries(
  Object.entries(RELATION_DEFINITIONS).map(([relation, definition]) => [relation, definition.label]),
);

export function relationDirection(relation: string): SymbolicDirection {
  return RELATION_DIRECTION[relation] ?? "unclear";
}

function sharesConcept(a: CardProfile, b: CardProfile): boolean {
  return a.concepts.some((concept) => b.concepts.includes(concept));
}

export function classifyPairRelation(
  cardA: number,
  cardB: number,
  _subjects: QuestionSubject[] = [],
): string {
  const a = CARD_PROFILES[cardA];
  const b = CARD_PROFILES[cardB];
  if (!a || !b) return "modification";
  const directed = PAIR_OVERRIDES[`${cardA}.${cardB}`];
  if (directed?.relation && RELATION_DIRECTION[directed.relation]) return directed.relation;
  if (a.person && b.person) return "persons-meet";
  if (a.person || b.person) return "person-context";
  if (sharesConcept(a, b)) return "continuation";
  if (
    a.concepts.some((concept) => ["ending", "rest", "withdrawal"].includes(concept)) &&
    b.concepts.some((concept) => ["beginning", "opportunity", "relief", "change", "new-cycle"].includes(concept))
  ) {
    return "closure-then-renewal";
  }
  if (
    a.concepts.some((concept) => ["uncertainty", "doubt", "secret"].includes(concept)) &&
    b.concepts.some((concept) => ["clarity", "certainty", "breakthrough"].includes(concept))
  ) {
    return "clarity-after-doubt";
  }
  if (
    a.concepts.some((concept) => ["ending", "rest", "withdrawal"].includes(concept)) &&
    !b.concepts.some((concept) => ["beginning", "opportunity", "relief", "change", "new-cycle"].includes(concept))
  ) {
    return "closure-threat";
  }
  return "modification";
}

export function combineDirections(
  left: SymbolicDirection,
  right: SymbolicDirection,
): SymbolicDirection {
  if (left === "unclear") return right;
  if (right === "unclear") return left;
  if (left === right) return left;
  return "mixed";
}

export interface TripleSemantics {
  /** Ordered composition of the two adjacent pair relations, never a separate polarity count. */
  relation: string;
  direction: SymbolicDirection;
  adjacentRelations: [string, string];
}

/**
 * A triple has no independent classification of its cards. It is composed from the two
 * ordered adjacent pair relations that geometry already established.
 */
export function classifyTriple(cardIds: number[], subjects: QuestionSubject[] = []): TripleSemantics {
  const valid = cardIds.length === 3 && cardIds.every((id) => Boolean(CARD_PROFILES[id]));
  if (!valid) {
    return { relation: "modification+modification", direction: "unclear", adjacentRelations: ["modification", "modification"] };
  }
  const adjacentRelations: [string, string] = [
    classifyPairRelation(cardIds[0]!, cardIds[1]!, subjects),
    classifyPairRelation(cardIds[1]!, cardIds[2]!, subjects),
  ];
  const direction = combineDirections(
    relationDirection(adjacentRelations[0]),
    relationDirection(adjacentRelations[1]),
  );
  return {
    relation: adjacentRelations.join("+"),
    direction,
    adjacentRelations,
  };
}
