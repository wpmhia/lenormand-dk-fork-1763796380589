import Graph from "graphology";
import { CARD_PROFILES } from "./knowledge/cards";
import { classifyPairRelation, classifyTriple, isAdverseCard, RELATION_DIRECTION, type TripleSemantics } from "./engine-relations";
import type { SpreadFacts, PairFact, HouseFact } from "./structured-facts";
import type { QuestionSubject, CardProfile } from "./schema";
import { SUBJECT_CARD_RELEVANCE } from "./question-router";

/**
 * The relational layer between geometry and interpretation: every valid spatial
 * relationship becomes a typed, evidence-carrying edge in a graph. Nothing here
 * understands prose; nothing downstream invents geometry.
 */

type Band = "favourable" | "mixed" | "unfavourable" | "unclear";

export interface RelationEvidence {
  cardIds: number[];
  positions: number[];
  scope: string;
  relation: string;
  direction: Band;
  /** Positional weight: centre and significator neighbourhoods weigh heavier. */
  focal: number;
  /** Question relevance: edges between subject-relevant cards weigh heavier. */
  relevance: number;
}

export interface ClassifiedEdge {
  pair: PairFact;
  relation: string;
  direction: Band;
  evidence: RelationEvidence;
}

export interface ClassifiedTriple extends TripleSemantics {
  cardIds: number[];
  positions: number[];
  label: string;
  evidence: RelationEvidence;
}

export interface CardInHouseRelation {
  cardId: number;
  cardName: string;
  position: number;
  house: number;
  houseName: string;
  houseTheme: string;
  affinity: "favourable" | "adverse" | "neutral" | "person";
  text: string;
  direction: Band;
  focal: number;
  relevance: number;
  evidence: RelationEvidence;
}

export interface RelationGraph {
  graph: Graph;
  edges: ClassifiedEdge[];
  triples: ClassifiedTriple[];
  houses: CardInHouseRelation[];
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

const band = (relation: string): Band => RELATION_DIRECTION[relation] ?? "unclear";

export function buildRelationGraph(facts: SpreadFacts, subjects: QuestionSubject[]): RelationGraph {
  const graph = new Graph({ multi: true, type: "undirected" });
  const relevantCards = new Set<number>();
  for (const s of subjects) for (const id of SUBJECT_CARD_RELEVANCE[s]) relevantCards.add(id);

  const centrePositions = new Set(facts.centreAxis.map((card) => card.position));
  const conventionPositions = new Set(facts.centreConvention.map((card) => card.position));
  const centrePos = facts.centre?.position ?? Math.ceil(facts.cardCount / 2);
  const significatorPositions = new Set(facts.significators.map((s) => s.position));

  for (const card of facts.cards) {
    graph.addNode(`card:${card.position}`, {
      cardId: card.cardId,
      position: card.position,
      focal: centrePositions.has(card.position) ? 2 : significatorPositions.has(card.position) ? 2 : conventionPositions.has(card.position) ? 1 : 0,
      relevant: relevantCards.has(card.cardId) ? 1 : 0,
    });
  }

  const edges: ClassifiedEdge[] = facts.pairs.map((pair) => {
    const relation = classifyPairRelation(pair.cardA, pair.cardB);
    const direction = band(relation);
    const focal =
      (centrePositions.has(pair.positionA) || centrePositions.has(pair.positionB) ? 1 : 0) +
      (significatorPositions.has(pair.positionA) || significatorPositions.has(pair.positionB) ? 1 : 0) +
      (conventionPositions.has(pair.positionA) || conventionPositions.has(pair.positionB) ? 0.5 : 0);
    const relevance = (relevantCards.has(pair.cardA) ? 1 : 0) + (relevantCards.has(pair.cardB) ? 1 : 0);
    const evidence: RelationEvidence = {
      cardIds: [pair.cardA, pair.cardB],
      positions: [pair.positionA, pair.positionB],
      scope: `positions ${pair.positionA} and ${pair.positionB}`,
      relation,
      direction,
      focal,
      relevance,
    };
    graph.addEdge(`card:${pair.positionA}`, `card:${pair.positionB}`, { type: "adjacent", relation, direction });
    return { pair, relation, direction, evidence };
  });

  const triples: ClassifiedTriple[] = facts.triples.map((triple) => {
    const classification = classifyTriple(triple.cardIds);
    const throughCentre = triple.positions.some((p) => centrePositions.has(p));
    const throughConvention = triple.positions.some((p) => conventionPositions.has(p));
    const throughSignificator = triple.positions.some((p) => significatorPositions.has(p));
    const evidence: RelationEvidence = {
      cardIds: triple.cardIds,
      positions: triple.positions,
      scope: `positions ${triple.positions.join("-")}`,
      relation: classification.relation,
      direction: classification.direction,
      focal: throughCentre ? 2 : throughSignificator ? 1.5 : throughConvention ? 1 : 0,
      relevance: triple.cardIds.filter((id) => relevantCards.has(id)).length,
    };
    return { ...triple, label: `positions ${triple.positions.join("-")}`, ...classification, evidence };
  });

  const houses = facts.houses.map((house) => {
    const cardProfile = CARD_PROFILES[house.cardId];
    const affinity = houseAffinity(house.house, cardProfile);
    const text = houseRelationText(house.house, cardProfile?.name ?? "", cardProfile?.concepts ?? [], affinity);
    const focal = significatorPositions.has(house.position) ? 2 : house.position === centrePos ? 1 : 0;
    const relevance = relevantCards.has(house.cardId) ? 1 : 0;
    graph.addNode(`house:${house.house}`, { house: house.house });
    graph.addEdge(`card:${house.position}`, `house:${house.house}`, { type: "house", affinity });
    const direction: Band = affinity === "favourable" ? "favourable" : affinity === "adverse" ? "unfavourable" : "unclear";
    return {
      cardId: house.cardId,
      cardName: cardProfile?.name ?? "",
      position: house.position,
      house: house.house,
      houseName: CARD_PROFILES[house.house]?.name ?? "",
      houseTheme: HOUSE_THEMES[house.house] ?? "",
      affinity,
      text,
      direction,
      focal,
      relevance,
      evidence: {
        cardIds: [house.cardId],
        positions: [house.position],
        scope: `card at position ${house.position} in house ${house.house}`,
        relation: `card-in-house-${affinity}`,
        direction,
        focal,
        relevance,
      },
    } satisfies CardInHouseRelation;
  });

  return { graph, edges, triples, houses };
}

/**
 * How an occupying card sits in a house. The house's own theme decides this: a favourable
 * card in the house of obstacles is not a favourable placement, and a difficult card in the
 * house of endings may be exactly what that house is for. Card polarity alone never decides.
 */
function houseAffinity(house: number, cardProfile: CardProfile | undefined): CardInHouseRelation["affinity"] {
  if (cardProfile?.person) return "person";
  const card = cardProfile;
  if (!card) return "neutral";

  const houseConcept = HOUSE_CONCEPT[house] ?? "";
  const cardConcept = card.concepts[0] ?? "";

  // The card expresses the house's own theme: it belongs here.
  if (houseConcept && card.concepts.includes(houseConcept)) return "favourable";

  // The card works against what the house represents.
  const againstHouse = HOUSE_OPPOSES[house]?.some((concept) => card.concepts.includes(concept));
  if (againstHouse) return "adverse";

  // The card is adverse in itself and the house does not soften it.
  if (isAdverseCard(card)) return "adverse";

  // The card supports the house's context.
  if (card.polarity === "supportive" && HOUSE_SUPPORTS[house]?.some((concept) => card.concepts.includes(concept))) {
    return "favourable";
  }

  return "neutral";
}

/** The concept a house stands for. */
const HOUSE_CONCEPT: Record<number, string> = {
  1: "news", 2: "opportunity", 3: "journey", 4: "home", 5: "growth", 6: "uncertainty",
  7: "complication", 8: "ending", 9: "affection", 10: "decision", 11: "conflict",
  12: "conversation", 13: "beginning", 14: "work", 15: "strength", 16: "hope",
  17: "change", 18: "loyalty", 19: "isolation", 20: "gathering", 21: "obstacle",
  22: "choice", 23: "erosion", 24: "connection-emotional", 25: "commitment",
  26: "knowledge", 27: "message-written", 28: "person-male", 29: "person-female",
  30: "peace", 31: "success", 32: "recognition", 33: "certainty", 34: "money-flow",
  35: "stability", 36: "burden",
};

/** Concepts that work against what a house represents. */
const HOUSE_OPPOSES: Record<number, string[]> = {
  4: ["uncertainty", "obstacle", "conflict"],
  6: ["certainty", "hope", "success"],
  8: ["beginning", "opportunity", "reopening"],
  13: ["ending", "closure"],
  16: ["uncertainty", "conflict"],
  18: ["conflict", "complication"],
  21: ["success", "certainty", "hope", "opportunity"],
  24: ["conflict", "uncertainty", "erosion"],
  25: ["conflict", "ending", "obstacle"],
  30: ["conflict", "escalation"],
  31: ["uncertainty", "obstacle", "erosion"],
  33: ["uncertainty", "obstacle"],
  36: ["success", "opportunity", "hope"],
};

/** Concepts a house amplifies when a supportive card occupies it. */
const HOUSE_SUPPORTS: Record<number, string[]> = {
  1: ["news"], 2: ["opportunity"], 3: ["journey"], 4: ["home"], 5: ["growth"],
  9: ["affection"], 12: ["conversation"], 14: ["work"], 15: ["strength"], 16: ["hope"],
  17: ["change"], 18: ["loyalty"], 20: ["gathering"], 24: ["connection-emotional"],
  25: ["commitment"], 27: ["message-written"], 31: ["success"], 32: ["recognition"],
  33: ["certainty"], 34: ["money-flow"], 35: ["stability"],
};

function houseRelationText(house: number, cardName: string, concepts: string[], affinity: CardInHouseRelation["affinity"]): string {
  const theme = HOUSE_THEMES[house] ?? "";
  const affinityText: Record<CardInHouseRelation["affinity"], string> = {
    favourable: "speaks the same language as this house: what the card brings is exactly what this area of life is about, and the two reinforce each other",
    adverse: "meets the grain of this house: what the card brings works against what this area of life represents, and the friction belongs to the placement",
    neutral: "passes through this house without being shaped by it: the card's theme is its own here, neither strengthened nor blocked by the house",
    person: "stands at the centre of this house's affairs: the person and this life area belong together in this spread",
  };
  const concept = concepts[0] ?? "its theme";
  return `${cardName} falls in house ${house}, the house of ${theme}, and there ${affinityText[affinity]}. What it brings into this area is ${concept}.`;
}
