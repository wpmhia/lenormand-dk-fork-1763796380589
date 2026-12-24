import { CARD_PROFILES } from "./knowledge/cards";
import { PAIR_OVERRIDES } from "./knowledge/pairs/overrides";
import type { CardProfile, QuestionSubject, SymbolicDirection } from "./schema";

/**
 * Relational semantics derive from explicit ordered pair combinations and card concepts.
 * Traditional card polarity/effects are metadata only; they never decide whether a card or
 * combination is favourable or adverse to the question.
 */
export const RELATION_DIRECTION: Record<string, SymbolicDirection> = {
  "triple-resolves": "favourable",
  "triple-confirms": "favourable",
  "triple-reinforces": "favourable",
  "triple-interrupted-renewal": "mixed",
  "triple-fragile-renewal": "mixed",
  "triple-adverse-mitigated": "mixed",
  "triple-closure": "unfavourable",
  "triple-compounds": "unfavourable",
  "triple-develops": "unclear",
  "adverse-resolved": "favourable",
  "closure-then-renewal": "favourable",
  "clarity-after-doubt": "favourable",
  "reinforcement": "favourable",
  "opportunity-firming": "favourable",
  "persons-meet": "favourable",
  "person-context": "unclear",
  "resolution-blocked": "mixed",
  "contradiction": "mixed",
  "support-under-strain": "mixed",
  "adverse-mitigated": "mixed",
  "closure-threat": "unfavourable",
  "escalation": "unfavourable",
  "diminishment": "unfavourable",
  "adverse-standing": "unfavourable",
  "obstruction-standing": "unfavourable",
  "reopening": "favourable",
  "transformation": "unclear",
  "continuation": "unclear",
  "modification": "unclear",
};

export const RELATION_PROVENANCE: Record<string, string> = Object.fromEntries(
  Object.keys(RELATION_DIRECTION).map((relation) => [relation, relation.startsWith("triple-") ? "contextual-triple" : "ordered-combination"]),
);

export const RELATION_PRIORITY: string[] = [
  "adverse-resolved",
  "closure-then-renewal",
  "clarity-after-doubt",
  "reopening",
  "obstruction-standing",
  "transformation",
  "resolution-blocked",
  "closure-threat",
  "contradiction",
  "adverse-standing",
  "escalation",
  "diminishment",
  "support-under-strain",
  "adverse-mitigated",
  "reinforcement",
  "opportunity-firming",
  "persons-meet",
  "person-context",
  "continuation",
  "modification",
];

const ADVERSE_RELATIONS = new Set([
  "escalation",
  "diminishment",
  "adverse-standing",
  "obstruction-standing",
  "closure-threat",
  "resolution-blocked",
  "adverse-mitigated",
  "support-under-strain",
  "contradiction",
]);
const RESOLUTION_RELATIONS = new Set([
  "adverse-resolved",
  "clarity-after-doubt",
  "closure-then-renewal",
  "reopening",
]);
const SUPPORT_RELATIONS = new Set(["reinforcement", "opportunity-firming", "persons-meet"]);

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

export interface TripleSemantics {
  relation: string;
  direction: SymbolicDirection;
  difficultyAt: number | null;
  adverseAt: number[];
  resolutionAt: number | null;
  resolutionIndexes: number[];
  renewalAt: number | null;
  hasMitigation: boolean;
  closureAt: number | null;
  adjacentRelations: [string, string];
  difficultyConcept: string | null;
  resolutionConcept: string | null;
  sharedConcept: string | null;
  hasDifficulty: boolean;
  hasResolution: boolean;
  allSupportive: boolean;
}

/**
 * A triple is composed from its two ordered adjacent pair relations. No card is treated as
 * intrinsically positive or negative; only the ordered relations and shared concepts speak.
 */
export function classifyTriple(cardIds: number[], subjects: QuestionSubject[] = []): TripleSemantics {
  const profiles = cardIds.map((id) => CARD_PROFILES[id]);
  const empty: TripleSemantics = {
    relation: "triple-develops",
    direction: "unclear",
    difficultyAt: null,
    adverseAt: [],
    resolutionAt: null,
    resolutionIndexes: [],
    renewalAt: null,
    hasMitigation: false,
    closureAt: null,
    adjacentRelations: ["modification", "modification"],
    difficultyConcept: null,
    resolutionConcept: null,
    sharedConcept: null,
    hasDifficulty: false,
    hasResolution: false,
    allSupportive: false,
  };
  if (cardIds.length !== 3 || profiles.some((profile) => !profile)) return empty;
  const [a, b, c] = profiles as [CardProfile, CardProfile, CardProfile];
  const adjacentRelations: [string, string] = [
    classifyPairRelation(cardIds[0]!, cardIds[1]!, subjects),
    classifyPairRelation(cardIds[1]!, cardIds[2]!, subjects),
  ];
  const adverse = new Set<number>();
  const resolutions = new Set<number>();
  let closureAt: number | null = null;
  let renewalAt: number | null = null;

  adjacentRelations.forEach((relation, edge) => {
    const left = edge;
    const right = edge + 1;
    if (relation === "adverse-resolved") {
      adverse.add(left);
      resolutions.add(right);
    } else if (relation === "resolution-blocked") {
      resolutions.add(left);
      adverse.add(right);
    } else if (relation === "closure-then-renewal" || relation === "reopening") {
      if (relation === "closure-then-renewal") closureAt = left;
      renewalAt = right;
      resolutions.add(right);
    } else if (relation === "clarification-after-doubt" || relation === "clarity-after-doubt") {
      adverse.add(left);
      resolutions.add(right);
    } else if (relation === "closure-threat") {
      closureAt = left;
      adverse.add(right);
    } else if (relation === "support-under-strain" || relation === "adverse-mitigated") {
      adverse.add(right);
    } else if (relation === "opportunity-firming") {
      renewalAt = right;
      resolutions.add(right);
    } else if (ADVERSE_RELATIONS.has(relation)) {
      adverse.add(left);
      adverse.add(right);
    }
  });

  const adverseAt = [...adverse].sort((x, y) => x - y);
  const resolutionIndexes = [...resolutions].sort((x, y) => x - y);
  const adverseEdges = adjacentRelations.filter((relation) => ADVERSE_RELATIONS.has(relation)).length;
  const resolutionEdges = adjacentRelations.filter((relation) => RESOLUTION_RELATIONS.has(relation)).length;
  const supportEdges = adjacentRelations.filter((relation) => SUPPORT_RELATIONS.has(relation)).length;
  let relation = "triple-develops";
  let direction: SymbolicDirection = "unclear";

  if (adverseEdges > 0 && resolutionEdges > 0) {
    if (RESOLUTION_RELATIONS.has(adjacentRelations[0]) && ADVERSE_RELATIONS.has(adjacentRelations[1])) {
      relation = "triple-interrupted-renewal";
      direction = "mixed";
    } else {
      relation = "triple-resolves";
      direction = "favourable";
    }
  } else if (resolutionEdges > 0) {
    relation = resolutionEdges >= 2 ? "triple-reinforces" : "triple-confirms";
    direction = "favourable";
  } else if (adverseEdges > 0) {
    if (adjacentRelations.includes("support-under-strain") || adjacentRelations.includes("adverse-mitigated")) {
      relation = "triple-adverse-mitigated";
      direction = "mixed";
    } else if (adjacentRelations[1] === "closure-threat" || closureAt !== null) {
      relation = "triple-closure";
      direction = "unfavourable";
    } else {
      relation = "triple-compounds";
      direction = "unfavourable";
    }
  } else if (supportEdges > 0) {
    relation = supportEdges >= 2 ? "triple-reinforces" : "triple-confirms";
    direction = "favourable";
  }

  const difficultyAt = adverseAt.length ? adverseAt[0]! : null;
  const resolutionAt = resolutionIndexes.length ? resolutionIndexes[resolutionIndexes.length - 1]! : null;
  const sharedConcept =
    a.concepts.find((concept) => b.concepts.includes(concept) || c.concepts.includes(concept)) ??
    b.concepts.find((concept) => c.concepts.includes(concept)) ??
    null;

  return {
    relation,
    direction,
    difficultyAt,
    adverseAt,
    resolutionAt,
    resolutionIndexes,
    renewalAt,
    hasMitigation: relation === "triple-adverse-mitigated",
    closureAt,
    adjacentRelations,
    difficultyConcept: difficultyAt !== null ? CARD_PROFILES[cardIds[difficultyAt]!]?.concepts[0] ?? null : null,
    resolutionConcept: resolutionAt !== null ? CARD_PROFILES[cardIds[resolutionAt]!]?.concepts[0] ?? null : null,
    sharedConcept,
    hasDifficulty: adverseAt.length > 0,
    hasResolution: resolutionIndexes.length > 0,
    allSupportive: supportEdges === 2,
  };
}

function namesFor(cardIds: number[]): string[] {
  return cardIds.map((id) => CARD_PROFILES[id]?.name ?? "the card");
}

function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const PLURAL_CARD_NAMES = /^(?:Birds|Crossroads|Mice)$/;
const PLURAL_VERBS: Record<string, string> = {
  brings: "bring", leaves: "leave", follows: "follow", adds: "add", offers: "offer",
  gives: "give", closes: "close", opens: "open", keeps: "keep", holds: "hold",
  makes: "make", takes: "take", turns: "turn", points: "point", supplies: "supply",
  meets: "meet", introduces: "introduce", answers: "answer", marks: "mark", shows: "show",
  has: "have", is: "are", was: "were", does: "do", sets: "set", comes: "come",
  enters: "enter", reinforces: "reinforce", presses: "press", reaches: "reach",
  sits: "sit", tells: "tell", cuts: "cut", carries: "carry", creates: "create",
};

function agreePluralCardNames(text: string): string {
  return text.replace(/\b(Birds|Crossroads|Mice)\s+([a-z]+)\b/g, (match, name: string, verb: string) => {
    const replacement = PLURAL_VERBS[verb];
    return replacement && PLURAL_CARD_NAMES.test(name) ? `${name} ${replacement}` : match;
  });
}

export function tripleText(semantics: TripleSemantics, cardIds: number[]): string {
  const names = namesFor(cardIds);
  const concepts = cardIds.map((id) => CARD_PROFILES[id]?.concepts[0] ?? "theme");
  const [a, b, c] = names as [string, string, string];
  const [ca, cb, cc] = concepts as [string, string, string];
  const adverseNames = semantics.adverseAt.map((index) => names[index]!);
  const resolutionName = semantics.resolutionAt !== null ? names[semantics.resolutionAt]! : null;
  const text = (() => {
    switch (semantics.relation) {
      case "triple-resolves":
      case "triple-confirms":
      case "triple-reinforces":
        return `${listNames(adverseNames.length ? adverseNames : [a])} and ${listNames(names.filter((name) => name !== resolutionName))} bring ${joinConcepts(concepts)} together, and ${resolutionName ?? c} supplies ${semantics.resolutionConcept ?? cc}.`;
      case "triple-interrupted-renewal":
      case "triple-fragile-renewal":
        return `${a} brings ${ca}, ${b} adds ${cb}, and ${c} brings ${cc}; the opening is real but qualified by the surrounding pressure.`;
      case "triple-adverse-mitigated":
        return `${a} brings ${ca}, ${b} adds ${cb}, and ${c} brings ${cc}; the pressure meets a partial counterweight rather than a clean resolution.`;
      case "triple-closure":
        return `${a} brings ${ca}, ${b} adds ${cb}, and ${c} brings ${cc}; the sequence closes rather than reopening.`;
      case "triple-compounds":
        return `${a} brings ${ca}, ${b} adds ${cb}, and ${c} brings ${cc}; the pressure carries through without a counterweight.`;
      default:
        return `${a} brings ${ca}, ${b} brings ${cb}, and ${c} brings ${cc}; the sequence develops without a fixed verdict.`;
    }
  })();
  return agreePluralCardNames(text);
}

function joinConcepts(concepts: string[]): string {
  return concepts.join(", ");
}
