import Graph from "graphology";
import { CARD_PROFILES } from "./knowledge/cards";
import { classifyPairRelation, classifyTriple, RELATION_DIRECTION } from "./engine-relations";
import type { SpreadFacts, PairFact, HouseFact } from "./structured-facts";
import type { QuestionSubject } from "./schema";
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

export interface ClassifiedTriple {
  cardIds: number[];
  positions: number[];
  label: string;
  relation: string;
  roles: string[];
  direction: Band;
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
  28: "the man in the matter", 29: "the woman in the matter", 30: "peace and maturity",
  31: "success and vitality", 32: "recognition and mood", 33: "solutions and importance",
  34: "money and flow", 35: "stability and work", 36: "burdens and duty",
};

const band = (relation: string): Band => RELATION_DIRECTION[relation] ?? "unclear";

export function buildRelationGraph(facts: SpreadFacts, subjects: QuestionSubject[]): RelationGraph {
  const graph = new Graph({ multi: true, type: "undirected" });
  const relevantCards = new Set<number>();
  for (const s of subjects) for (const id of SUBJECT_CARD_RELEVANCE[s]) relevantCards.add(id);

  const centrePos = facts.centre?.position ?? Math.ceil(facts.cardCount / 2);
  const significatorPositions = new Set(facts.significators.map((s) => s.position));

  for (const card of facts.cards) {
    graph.addNode(`card:${card.position}`, {
      cardId: card.cardId,
      position: card.position,
      focal: card.position === centrePos ? 2 : significatorPositions.has(card.position) ? 2 : 0,
      relevant: relevantCards.has(card.cardId) ? 1 : 0,
    });
  }

  const edges: ClassifiedEdge[] = facts.pairs.map((pair) => {
    const relation = classifyPairRelation(pair.cardA, pair.cardB);
    const direction = band(relation);
    const focal =
      (pair.positionA === centrePos || pair.positionB === centrePos ? 1 : 0) +
      (significatorPositions.has(pair.positionA) || significatorPositions.has(pair.positionB) ? 1 : 0);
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
    const throughCentre = triple.positions.includes(centrePos);
    const throughSignificator = triple.positions.some((p) => significatorPositions.has(p));
    const evidence: RelationEvidence = {
      cardIds: triple.cardIds,
      positions: triple.positions,
      scope: `positions ${triple.positions.join("-")}`,
      relation: classification.relation,
      direction: classification.direction,
      focal: throughCentre ? 2 : throughSignificator ? 1 : 0,
      relevance: triple.cardIds.filter((id) => relevantCards.has(id)).length,
    };
    return { ...triple, label: `positions ${triple.positions.join("-")}`, ...classification, evidence };
  });

  const houses = facts.houses.map((house) => {
    const cardProfile = CARD_PROFILES[house.cardId];
    const affinity = houseAffinity(cardProfile?.polarity ?? "neutral", cardProfile?.person ?? false);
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

function houseAffinity(polarity: string, person: boolean): CardInHouseRelation["affinity"] {
  if (person) return "person";
  if (polarity === "supportive") return "favourable";
  if (polarity === "challenging") return "adverse";
  return "neutral";
}

function houseRelationText(house: number, cardName: string, concepts: string[], affinity: CardInHouseRelation["affinity"]): string {
  const theme = HOUSE_THEMES[house] ?? "";
  const affinityText: Record<CardInHouseRelation["affinity"], string> = {
    favourable: "sits comfortably here: the house gives the card room to work",
    adverse: "works against the grain of the house: the card's theme meets resistance exactly where it lands",
    neutral: "moves through the house without being strengthened or blocked by it",
    person: "stands at the centre of this house's affairs: the person and this life area belong together in this spread",
  };
  const concept = concepts[0] ?? "its theme";
  return `${cardName} falls in house ${house}, the house of ${theme}: ${affinityText[affinity]}. What the card brings into this area is ${concept}.`;
}
