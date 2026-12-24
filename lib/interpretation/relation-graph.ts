import { getCardCatalogMap } from "@/lib/card-catalog";
import { KNOWLEDGE_BANK, KNOWLEDGE_PROVENANCE } from "./knowledge/bank";
import { HOUSE_DEFINITIONS } from "./knowledge/houses";
import { pairKey, type SpreadFacts } from "./structured-facts";

/** A geometrically valid ordered pair with its documented knowledge-bank meaning. */
export interface PairMeaning {
  pair: SpreadFacts["pairs"][number];
  meaning: string;
  provenance: string;
}

/** A card's occupation of a Grand Tableau house, preserving both documented texts. */
export interface HouseMeaning {
  position: number;
  cardId: number;
  house: number;
  houseTheme: string;
  cardName: string;
  meaning: string;
  provenance: string;
}

export interface RelationGraph {
  edges: PairMeaning[];
  houses: HouseMeaning[];
}

const cardCatalog = getCardCatalogMap();

function pairMeaning(cardA: number, cardB: number): string {
  const key = pairKey(cardA, cardB);
  return (
    KNOWLEDGE_BANK[`pair.${key}`] ??
    `${KNOWLEDGE_BANK[`card.${cardA}`] ?? ""} ${KNOWLEDGE_BANK[`card.${cardB}`] ?? ""}`.trim()
  );
}

/**
 * Attach the authoritative knowledge-bank meaning to each valid geometric pair
 * and house placement. No relation classes, directions or affinity verdicts are added.
 */
export function buildRelationGraph(facts: SpreadFacts): RelationGraph {
  const edges: PairMeaning[] = facts.pairs.map((pair) => ({
    pair,
    meaning: pairMeaning(pair.cardA, pair.cardB),
    provenance: KNOWLEDGE_PROVENANCE.pair,
  }));

  const houses: HouseMeaning[] = facts.houses.map((house) => {
    const definition = HOUSE_DEFINITIONS[house.house - 1]!;
    const cardName = cardCatalog.get(house.cardId)?.name ?? `Card ${house.cardId}`;
    const cardMeaning = KNOWLEDGE_BANK[`card.${house.cardId}`] ?? "";
    return {
      position: house.position,
      cardId: house.cardId,
      house: house.house,
      houseTheme: definition.theme,
      cardName,
      meaning: `House ${house.house} (${definition.theme}): ${cardName} — ${definition.text} ${cardMeaning}`.trim(),
      provenance: KNOWLEDGE_PROVENANCE.house,
    };
  });

  return { edges, houses };
}
