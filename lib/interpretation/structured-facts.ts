import { gridRelations, SPREAD_GEOMETRY } from "@/lib/grid-relations";
import { getDefinition, type SpreadId } from "@/lib/spread-definitions";
import { getCardCatalogMap } from "@/lib/card-catalog";
import { GRAND_TABLEAU_CENTRE_AXIS_INDICES } from "@/lib/grand-tableau-geometry";
import { SIGNIFICATOR_CARDS } from "@/lib/spreads";

export interface PlacedCard {
  position: number;
  cardId: number;
  name: string;
  row: number | null;
  column: number | null;
}

export interface PairFact {
  cardA: number;
  cardB: number;
  positionA: number;
  positionB: number;
}

export interface GroupFact {
  id: string;
  kind: "line" | "row" | "column" | "diagonal";
  label: string;
  positions: number[];
  cardIds: number[];
}

export interface HouseFact {
  position: number;
  cardId: number;
  house: number;
}

export interface SignificatorFact {
  position: number;
  cardId: number;
  role: "anima" | "animus";
}

export interface SpreadFacts {
  spreadId: SpreadId;
  cardCount: number;
  layout: "single" | "line" | "grid";
  rows: number | null;
  columns: number | null;
  cards: PlacedCard[];
  pairs: PairFact[];
  triples: { positions: number[]; cardIds: number[] }[];
  groups: GroupFact[];
  /** Mathematical centre: one card (3x3/line) or the exact centre-axis cards (positions 14 and 23 for 4x9). */
  centre: PlacedCard | null;
  centreAxis: PlacedCard[];
  houses: HouseFact[];
  /** Every significator present in the draw; the primary one first. */
  significators: SignificatorFact[];
  significator: SignificatorFact | null;
}

const cardCatalog = getCardCatalogMap();

function nameOf(cardId: number): string {
  return cardCatalog.get(cardId)?.name ?? `Card ${cardId}`;
}

export function buildSpreadFacts(
  spreadId: SpreadId,
  cardIds: number[],
  significatorPreference: "woman" | "man" | "both" = "both",
): SpreadFacts {
  const def = getDefinition(spreadId);
  if (!def) throw new Error(`Unknown spread: ${spreadId}`);
  const geometry = SPREAD_GEOMETRY[cardIds.length as keyof typeof SPREAD_GEOMETRY];
  if (!geometry || cardIds.length !== def.cardCount) {
    throw new Error(`Spread ${spreadId} requires ${def.cardCount} cards, got ${cardIds.length}`);
  }

  const isGrid = geometry.kind === "grid";
  const rows = isGrid ? geometry.rows : geometry.kind === "line" ? 1 : null;
  const columns = isGrid ? geometry.columns : geometry.kind === "line" ? geometry.length : null;

  const relations = isGrid ? gridRelations(cardIds.map((id) => nameOf(id)), geometry.rows, geometry.columns) : [];

  const cards: PlacedCard[] = cardIds.map((cardId, index) => ({
    position: index + 1,
    cardId,
    name: nameOf(cardId),
    row: relations[index]?.row ?? (geometry.kind === "line" ? 1 : null),
    column: relations[index]?.column ?? (geometry.kind === "line" ? index + 1 : null),
  }));

  const pairs: PairFact[] = [];
  const addPair = (a: number, b: number) => {
    pairs.push({
      cardA: cardIds[a - 1],
      cardB: cardIds[b - 1],
      positionA: a,
      positionB: b,
    });
  };

  if (geometry.kind === "line") {
    for (let i = 0; i < cardIds.length - 1; i++) {
      addPair(i + 1, i + 2);
    }
  } else if (isGrid) {
    for (const cell of relations) {
      for (const neighbour of Object.values(cell.neighbours)) {
        if (!neighbour || neighbour.position < cell.position) continue;
        addPair(cell.position, neighbour.position);
      }
    }
  }

  const groups: GroupFact[] = [];
  if (geometry.kind === "single") {
    groups.push({ id: "the-card", kind: "line", label: "The single card", positions: [1], cardIds });
  } else if (geometry.kind === "line") {
    groups.push({ id: "the-line", kind: "line", label: "The whole line, in draw order", positions: cardIds.map((_, i) => i + 1), cardIds });
  } else if (isGrid) {
    const rowNames = ["top", "middle", "bottom", "fourth", "fifth"];
    const columnNames = ["left", "middle", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "right"];
    for (let r = 0; r < geometry.rows; r++) {
      const positions = Array.from({ length: geometry.columns }, (_, c) => r * geometry.columns + c + 1);
      const label = geometry.rows === 3 ? `${rowNames[r]} row` : `Row ${r + 1}`;
      groups.push({ id: `row-${r + 1}`, kind: "row", label, positions, cardIds: positions.map((p) => cardIds[p - 1]) });
    }
    for (let c = 0; c < geometry.columns; c++) {
      const positions = Array.from({ length: geometry.rows }, (_, r) => r * geometry.columns + c + 1);
      const label = geometry.columns === 3 ? `${columnNames[c]} column` : `Column ${c + 1}`;
      groups.push({ id: `column-${c + 1}`, kind: "column", label, positions, cardIds: positions.map((p) => cardIds[p - 1]) });
    }
    if (geometry.rows === geometry.columns) {
      const size = geometry.rows;
      const main = Array.from({ length: size }, (_, i) => i * size + i + 1);
      const anti = Array.from({ length: size }, (_, i) => i * size + (size - i));
      groups.push({ id: "diagonal-main", kind: "diagonal", label: "Diagonal from top left to bottom right", positions: main, cardIds: main.map((p) => cardIds[p - 1]) });
      groups.push({ id: "diagonal-anti", kind: "diagonal", label: "Diagonal from top right to bottom left", positions: anti, cardIds: anti.map((p) => cardIds[p - 1]) });
    }
  }

  // Every methodologically valid three-card line of the spread, used by study material.
  const triples: SpreadFacts["triples"] = [];
  if (geometry.kind === "line") {
    for (let i = 0; i < cardIds.length - 2; i++) {
      triples.push({ positions: [i + 1, i + 2, i + 3], cardIds: [cardIds[i], cardIds[i + 1], cardIds[i + 2]] });
    }
  } else if (isGrid) {
    for (const group of groups) {
      if (group.positions.length !== 3) continue;
      triples.push({ positions: [...group.positions], cardIds: [...group.cardIds] });
    }
    if ("houses" in geometry && geometry.houses) {
      // Grand Tableau: the methodologically valid sequences are the three-card windows that
      // run along each row and each column. Diagonals are not established practice for a
      // 36-card tableau, so they are not generated here.
      for (let r = 0; r < geometry.rows; r++) {
        for (let c = 0; c + 2 < geometry.columns; c++) {
          const positions = [r * geometry.columns + c + 1, r * geometry.columns + c + 2, r * geometry.columns + c + 3];
          triples.push({ positions, cardIds: positions.map((p) => cardIds[p - 1]) });
        }
      }
      for (let c = 0; c < geometry.columns; c++) {
        for (let r = 0; r + 2 < geometry.rows; r++) {
          const positions = [
            r * geometry.columns + c + 1,
            (r + 1) * geometry.columns + c + 1,
            (r + 2) * geometry.columns + c + 1,
          ];
          triples.push({ positions, cardIds: positions.map((p) => cardIds[p - 1]) });
        }
      }
    }
  }


  const centreAxis: PlacedCard[] =
    geometry.kind === "grid" && geometry.rows === 4 && geometry.columns === 9
      ? GRAND_TABLEAU_CENTRE_AXIS_INDICES
          .map((index) => cards[index])
          .filter((card): card is PlacedCard => Boolean(card))
      : geometry.kind === "line"
        ? [cards[Math.floor(cardIds.length / 2)]].filter((card): card is PlacedCard => Boolean(card))
        : geometry.kind === "grid"
          ? [cards[Math.floor((geometry.rows * geometry.columns) / 2)]].filter((card): card is PlacedCard => Boolean(card))
          : [];
  const centre = centreAxis[0] ?? null;

  const houses: HouseFact[] = "houses" in geometry && geometry.houses
    ? cardIds.map((cardId, index) => ({
        position: index + 1,
        cardId,
        house: index + 1,
      }))
    : [];

  const significators: SignificatorFact[] = [];
  const wantWoman = significatorPreference === "woman" || significatorPreference === "both";
  const wantMan = significatorPreference === "man" || significatorPreference === "both";
  const womanPos = wantWoman ? cardIds.indexOf(SIGNIFICATOR_CARDS.anima) + 1 : 0;
  const manPos = wantMan ? cardIds.indexOf(SIGNIFICATOR_CARDS.animus) + 1 : 0;
  if (womanPos) significators.push({ position: womanPos, cardId: SIGNIFICATOR_CARDS.anima, role: "anima" });
  if (manPos) significators.push({ position: manPos, cardId: SIGNIFICATOR_CARDS.animus, role: "animus" });
  // When both are present, neither gender defaults to primary: reading order decides.
  significators.sort((a, b) => a.position - b.position);
  const significator = significators[0] ?? null;

  return {
    spreadId,
    cardCount: cardIds.length,
    layout: geometry.kind,
    rows,
    columns,
    cards,
    pairs,
    triples,
    groups,
    centre,
    centreAxis,
    houses,
    significators,
    significator,
  };
}

/** Canonical key of an unordered pair, lower card id first. */
export function pairKey(a: number, b: number): string {
  return a < b ? `${a}.${b}` : `${b}.${a}`;
}
