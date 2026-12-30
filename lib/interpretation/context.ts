import { getCardCatalogMap } from "@/lib/card-catalog";
import { getCombinationInterpretation } from "@/lib/interpretation/knowledge/bank";
import type {
  GroupFact,
  HouseFact,
  PairFact,
  PlacedCard,
  SignificatorFact,
  SpreadFacts,
} from "@/lib/interpretation/structured-facts";
import { getDefinition, type SpreadId } from "@/lib/spread-definitions";

const cardMap = getCardCatalogMap();

export function cardName(id: number): string {
  return cardMap.get(id)?.name ?? `Card ${id}`;
}

export function cardMeaning(id: number): string {
  return cardMap.get(id)?.meaning.general ?? cardMap.get(id)?.uprightMeaning ?? "";
}

export const GRID_RELATIONSHIP_CONVENTION =
  "Read the grid by its actual rows, columns and adjacent cells; these are the valid card relationships for this layout.";

export const GRAND_TABLEAU_HOUSE_CONVENTION =
  "Grand Tableau houses: House P is the domain of card P's core meaning; the card at position P occupies house P.";

export const GRAND_TABLEAU_HOUSE_CONVENTION_BODY =
  "House P is the domain of card P's core meaning; the card at position P occupies house P.";

export interface ContextCard extends PlacedCard {
  meaning: string;
}

export interface ContextGridRow {
  positions: number[];
  cards: ContextCard[];
}

export interface ContextCombination {
  positionA: number;
  positionB: number;
  cardA: number;
  cardB: number;
  nameA: string;
  nameB: string;
  note: string;
}

export interface SymbolicContext {
  facts: SpreadFacts;
  spreadId: SpreadId;
  spreadLabel: string;
  layout: SpreadFacts["layout"];
  rows: number | null;
  columns: number | null;
  cards: ContextCard[];
  gridRows: ContextGridRow[];
  centre: ContextCard | null;
  centreAxis: ContextCard[];
  pairs: PairFact[];
  combinations: ContextCombination[];
  groups: GroupFact[];
  significators: SignificatorFact[];
  houses: HouseFact[];
}

/**
 * Supply editorial combination notes only for relationships that are valid in the
 * selected spread. Linear and Petit Tableau readings receive every valid adjacent pair;
 * the 36-card Grand Tableau receives the significator neighbourhood and the centre-axis
 * pair, keeping the Answer context compact instead of pasting every possible pair note.
 */
function selectCombinationPairs(facts: SpreadFacts): PairFact[] {
  if (facts.layout === "single" || !facts.pairs.length) return [];
  if (facts.layout === "line") return facts.pairs;
  const isGrandTableau = facts.houses.length > 0;
  if (!isGrandTableau) return facts.pairs;

  const significatorPositions = new Set(facts.significators.map((significator) => significator.position));
  const centreAxisPositions = new Set(facts.centreAxis.map((card) => card.position));
  return facts.pairs.filter((pair) => {
    if (significatorPositions.has(pair.positionA) || significatorPositions.has(pair.positionB)) {
      return true;
    }
    return (
      centreAxisPositions.size > 1 &&
      centreAxisPositions.has(pair.positionA) &&
      centreAxisPositions.has(pair.positionB)
    );
  });
}

/**
 * One compact representation of the spread facts shared by the DeepSeek prompts and
 * Copy for AI. It reuses buildSpreadFacts() and only reads the drawn cards, never the
 * full card catalog.
 */
export function buildSymbolicContext(facts: SpreadFacts): SymbolicContext {
  const cards: ContextCard[] = facts.cards.map((card) => ({
    ...card,
    meaning: cardMeaning(card.cardId),
  }));
  const cardByPosition = new Map(cards.map((card) => [card.position, card]));
  const gridRows: ContextGridRow[] =
    facts.layout === "grid"
      ? facts.groups
          .filter((group) => group.kind === "row")
          .map((group) => ({
            positions: group.positions,
            cards: group.positions
              .map((position) => cardByPosition.get(position))
              .filter((card): card is ContextCard => Boolean(card)),
          }))
      : [];

  const mapPlaced = (card: PlacedCard | null): ContextCard | null =>
    card ? cardByPosition.get(card.position) ?? { ...card, meaning: cardMeaning(card.cardId) } : null;

  const combinations = selectCombinationPairs(facts).flatMap((pair) => {
    const cardA = cardByPosition.get(pair.positionA);
    const cardB = cardByPosition.get(pair.positionB);
    const note = getCombinationInterpretation(pair.cardA, pair.cardB);
    if (!cardA || !cardB || !note) return [];
    return [{
      positionA: pair.positionA,
      positionB: pair.positionB,
      cardA: pair.cardA,
      cardB: pair.cardB,
      nameA: cardA.name,
      nameB: cardB.name,
      note,
    }];
  });

  return {
    facts,
    spreadId: facts.spreadId,
    spreadLabel: getDefinition(facts.spreadId)?.label ?? facts.spreadId,
    layout: facts.layout,
    rows: facts.rows,
    columns: facts.columns,
    cards,
    gridRows,
    centre: mapPlaced(facts.centre),
    centreAxis: facts.centreAxis
      .map((card) => cardByPosition.get(card.position))
      .filter((card): card is ContextCard => Boolean(card)),
    pairs: facts.pairs,
    combinations,
    groups: facts.groups,
    significators: facts.significators,
    houses: facts.houses,
  };
}

export interface FormatCardOptions {
  inlineMeanings?: boolean;
}

function formatCard(card: ContextCard, options: FormatCardOptions = {}): string {
  return options.inlineMeanings
    ? `${card.position} ${card.name} (${card.meaning})`
    : `${card.position} ${card.name}`;
}

export function formatDrawnOrderLine(
  context: SymbolicContext,
  options: FormatCardOptions = {},
): string {
  const cards = context.cards.map((card) => formatCard(card, options)).join(" | ");
  if (context.layout === "line") {
    return `Cards in drawn order (left to right): ${cards}`;
  }
  return `Cards in drawn order: ${cards}`;
}

export function formatGridRowLines(
  context: SymbolicContext,
  options: FormatCardOptions = {},
): string[] {
  return context.gridRows.map(
    (row, index) => `Row ${index + 1}: ${row.cards.map((card) => formatCard(card, options)).join(" | ")}`,
  );
}

export function formatCardMeaningLines(context: SymbolicContext): string[] {
  return context.cards.map((card) => `${card.position} ${card.name}: ${card.meaning}`);
}

export function formatCentreLines(context: SymbolicContext): string[] {
  if (context.layout === "grid" && context.rows === 4 && context.columns === 9) {
    if (context.centreAxis.length) {
      return [
        `Centre axis: ${context.centreAxis
          .map((card) => `${card.position} ${card.name}`)
          .join(", ")}`,
      ];
    }
    return [];
  }
  if (context.layout === "single" || !context.centre) return [];
  return [`Centre: ${context.centre.position} ${context.centre.name}`];
}

export function formatRelationshipLines(context: SymbolicContext): string[] {
  if (!context.pairs.length) return [];
  if (context.layout === "line") {
    return [
      `Adjacent pairs: ${context.pairs
        .map((pair) => `${pair.positionA}-${pair.positionB}`)
        .join(", ")}`,
    ];
  }
  // A grid is compact: group the valid adjacent pairs by their first position
  // instead of repeating every row, column and pair separately.
  const pairsByPosition = new Map<number, number[]>();
  for (const pair of context.pairs) {
    const current = pairsByPosition.get(pair.positionA) ?? [];
    current.push(pair.positionB);
    pairsByPosition.set(pair.positionA, current);
  }
  return [...pairsByPosition.entries()].map(
    ([position, others]) =>
      `- Positions ${others.map((other) => `${position}-${other}`).join(", ")}`,
  );
}

export function formatCombinationLines(context: SymbolicContext): string[] {
  return context.combinations.map(
    (combination) =>
      `- ${combination.positionA} ${combination.nameA} with ${combination.positionB} ${combination.nameB}: ${combination.note}`,
  );
}

export function formatSignificatorItems(context: SymbolicContext): string[] {
  return context.significators.map(
    (significator) =>
      `${cardName(significator.cardId)} at position ${significator.position} (${significator.role})`,
  );
}

export function formatHouseLines(context: SymbolicContext): string[] {
  return context.houses.map(
    (house) =>
      `- House ${house.house} (${cardName(house.house)}): ${cardName(house.cardId)}`,
  );
}
