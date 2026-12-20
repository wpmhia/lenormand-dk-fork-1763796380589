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


/**
 * Thematic relevance uses the card's own concepts and subjects, not just a short hard-coded
 * card list. This keeps cards such as Ring (commitment) and Mice (erosion/worry) relevant to
 * relationship questions and to communication questions where anxiety or friction matters.
 */
const SUBJECT_CONCEPT_RELEVANCE: Partial<Record<QuestionSubject, string[]>> = {
  love: [
    "connection-emotional", "affection", "desire", "commitment", "agreement", "couple", "loyalty",
    "support", "person-female", "person-male", "erosion", "anxiety", "loss-small", "uncertainty",
    "doubt", "conflict", "repetition", "ending", "withdrawal", "distance", "boundaries", "obstacle",
    "delay", "burden", "obstruction",
  ],
  marriage: [
    "commitment", "agreement", "cycle", "couple", "connection-emotional", "loyalty", "person-female",
    "person-male", "erosion", "conflict", "repetition", "uncertainty", "ending", "burden",
  ],
  attraction: [
    "affection", "desire", "connection-emotional", "recognition", "mood", "person-female",
    "person-male", "erosion", "uncertainty", "doubt",
  ],
  communication: [
    "news", "arrival", "movement", "conversation", "couple", "message-written", "information",
    "document", "secret", "knowledge", "uncertainty", "doubt", "conflict", "repetition", "anxiety",
    "erosion", "distance", "boundaries", "obstacle", "delay",
  ],
  family: [
    "home", "household", "family", "child", "loyalty", "support", "growth", "person-child",
    "person-female", "person-male", "conflict", "repetition", "burden",
  ],
  friendship: ["loyalty", "support", "friendship", "gathering", "community", "public", "conflict", "repetition"],
  career: [
    "work", "employment", "contract", "agreement", "authority", "resources", "success",
    "recognition", "institution", "conflict", "repetition", "obstacle", "delay", "burden",
  ],
  business: [
    "business", "trade", "market", "clients", "agreement", "partnership", "resources", "money-flow",
    "success", "recognition", "conflict", "obstacle", "delay",
  ],
  money: [
    "money-flow", "resources", "flow", "abundance", "gain", "loss-small", "erosion", "debt",
    "agreement", "work", "obstacle", "delay",
  ],
  housing: [
    "home", "property", "relocation", "journey", "security", "stability", "boundaries",
    "obstacle", "delay", "agreement",
  ],
  education: [
    "learning", "knowledge", "study", "document", "information", "recognition", "success",
    "uncertainty", "doubt", "obstacle", "delay",
  ],
  travel: [
    "journey", "distance", "departure", "arrival", "movement", "relocation", "news",
    "obstacle", "delay", "boundaries",
  ],
  development: [
    "growth", "hope", "clarity", "success", "recognition", "vitality", "support",
    "uncertainty", "doubt", "obstacle", "burden", "erosion",
  ],
  health: [
    "health-vitality", "growth", "rest", "vitality", "erosion", "anxiety", "loss-small",
    "uncertainty", "doubt", "burden", "delay", "obstruction",
  ],
  decisions: [
    "choice", "alternatives", "sudden-cut", "decision", "certainty", "uncertainty", "doubt",
    "obstacle", "delay", "complication", "risk",
  ],
};

export function isCardRelevantToSubjects(cardId: number, subjects: QuestionSubject[]): boolean {
  if (subjects.length === 0) return false;
  const profile = CARD_PROFILES[cardId];
  for (const subject of subjects) {
    if (SUBJECT_CARD_RELEVANCE[subject].includes(cardId)) return true;
    if (profile?.subjects.includes(subject)) return true;
    const concepts = SUBJECT_CONCEPT_RELEVANCE[subject];
    if (concepts && profile?.concepts.some((concept) => concepts.includes(concept))) return true;
  }
  return false;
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
  const primarySignificatorPosition = facts.significator?.position ?? null;
  const isRelevant = (cardId: number) => relevantCards.has(cardId) || isCardRelevantToSubjects(cardId, subjects);
  const significatorFocal = (position: number) =>
    primarySignificatorPosition === position ? 2.5 : significatorPositions.has(position) ? 1.5 : 0;

  for (const card of facts.cards) {
    graph.addNode(`card:${card.position}`, {
      cardId: card.cardId,
      position: card.position,
      focal: centrePositions.has(card.position) ? 2 : significatorFocal(card.position) || (conventionPositions.has(card.position) ? 1 : 0),
      relevant: isRelevant(card.cardId) ? 1 : 0,
    });
  }

  const edges: ClassifiedEdge[] = facts.pairs.map((pair) => {
    const relation = classifyPairRelation(pair.cardA, pair.cardB, subjects);
    const direction = band(relation);
    const focal =
      (centrePositions.has(pair.positionA) || centrePositions.has(pair.positionB) ? 1 : 0) +
      Math.max(significatorFocal(pair.positionA), significatorFocal(pair.positionB)) +
      (conventionPositions.has(pair.positionA) || conventionPositions.has(pair.positionB) ? 0.5 : 0);
    const relevance = (isRelevant(pair.cardA) ? 1 : 0) + (isRelevant(pair.cardB) ? 1 : 0);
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
    const classification = classifyTriple(triple.cardIds, subjects);
    const throughCentre = triple.positions.some((p) => centrePositions.has(p));
    const throughConvention = triple.positions.some((p) => conventionPositions.has(p));
    const throughSignificator = triple.positions.some((p) => significatorPositions.has(p));
    const throughPrimarySignificator = primarySignificatorPosition !== null && triple.positions.includes(primarySignificatorPosition);
    const evidence: RelationEvidence = {
      cardIds: triple.cardIds,
      positions: triple.positions,
      scope: `positions ${triple.positions.join("-")}`,
      relation: classification.relation,
      direction: classification.direction,
      focal: throughPrimarySignificator ? 2.5 : throughCentre ? 2 : throughSignificator ? 1.5 : throughConvention ? 1 : 0,
      relevance: triple.cardIds.filter((id) => isRelevant(id)).length,
    };
    return { ...triple, label: `positions ${triple.positions.join("-")}`, ...classification, evidence };
  });

  const houses = facts.houses.map((house) => {
    const cardProfile = CARD_PROFILES[house.cardId];
    const affinity = houseAffinity(house.house, cardProfile, subjects);
    const text = houseRelationText(house.house, cardProfile?.name ?? "", cardProfile?.concepts ?? [], affinity);
    const focal = significatorFocal(house.position) || (house.position === centrePos ? 1 : 0);
    const relevance = isRelevant(house.cardId) ? 1 : 0;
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
function houseAffinity(
  house: number,
  cardProfile: CardProfile | undefined,
  subjects: QuestionSubject[] = [],
): CardInHouseRelation["affinity"] {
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
  if (isAdverseCard(card, subjects)) return "adverse";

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
