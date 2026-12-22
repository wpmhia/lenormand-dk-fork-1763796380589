import { gridRelations, SPREAD_GEOMETRY, type Direction } from "@/lib/grid-relations";
import { getDefinition, type SpreadId } from "@/lib/spread-definitions";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import {
  GRAND_TABLEAU_CENTRE_AXIS_INDICES,
  GRAND_TABLEAU_CENTRE_CONVENTION_INDICES,
} from "@/lib/grand-tableau-geometry";
import { SIGNIFICATOR_CARDS } from "@/lib/interpretation/card-subjects";
import type { RelationType } from "@/lib/interpretation/schema";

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
  /** Literal geometric direction (left/right/above/below or forward on a line). */
  direction: string | null;
  /** How card order is used: draw-order sequence on a line, spatial neighbourhood on a grid. */
  order: "sequential" | "spatial";
  /** Geometry never asserts chronological progression by itself. */
  temporal: "not-temporal";
  relationType: RelationType;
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
  houseConcepts: string[];
  houseEffects: string[];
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
  hasHouses: boolean;
  cards: PlacedCard[];
  orderModel: {
    geometry: "line" | "grid" | "single";
    semanticOrder: "draw-order" | "spatial-neighbourhood" | "none";
    temporal: "not-implied";
  };
  pairs: PairFact[];
  triples: { positions: number[]; cardIds: number[] }[];
  groups: GroupFact[];
  /** Mathematical centre: one card (3x3/line) or the exact centre-axis cards (positions 14 and 23 for 4x9). */
  centre: PlacedCard | null;
  centreAxis: PlacedCard[];
  /** Separately documented 4-cell reference convention (positions 14, 15, 23, 24) — not the mathematical centre. */
  centreConvention: PlacedCard[];
  houses: HouseFact[];
  /** Every significator present in the draw; the primary one first. */
  significators: SignificatorFact[];
  significator: SignificatorFact | null;
}

function nameOf(cardId: number): string {
  return CARD_PROFILES[cardId]?.name ?? `Card ${cardId}`;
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
  const addPair = (a: number, b: number, relationType: RelationType, direction: string | null) => {
    pairs.push({
      cardA: cardIds[a - 1],
      cardB: cardIds[b - 1],
      positionA: a,
      positionB: b,
      direction,
      order: geometry.kind === "line" ? "sequential" : "spatial",
      temporal: "not-temporal",
      relationType,
    });
  };

  if (geometry.kind === "line") {
    for (let i = 0; i < cardIds.length - 1; i++) {
      addPair(i + 1, i + 2, "adjacent-pair", "forward");
    }
  } else if (isGrid) {
    for (const cell of relations) {
      for (const direction of Object.keys(cell.neighbours) as Direction[]) {
        const neighbour = cell.neighbours[direction];
        if (!neighbour) continue;
        if (neighbour.position < cell.position) continue;
        const reverse: Record<Direction, string> = {
          left: "to the left of",
          right: "to the right of",
          above: "above",
          below: "below",
          upperLeft: "lower right of",
          upperRight: "lower left of",
          lowerLeft: "upper right of",
          lowerRight: "upper left of",
        };
        const forward: Record<Direction, string> = {
          left: "has to its left",
          right: "has to its right",
          above: "has above it",
          below: "has below it",
          upperLeft: "has upper left",
          upperRight: "has upper right",
          lowerLeft: "has lower left",
          lowerRight: "has lower right",
        };
        addPair(cell.position, neighbour.position, "adjacent-pair", `${forward[direction]} / ${reverse[direction]}`);
      }
    }
  }

  const groups: GroupFact[] = [];
  if (geometry.kind === "line") {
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

  // Every methodologically valid three-card line of the spread. These same objects drive the
  // semantic aggregation and the narrative: one interpretation process, not two.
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
  const centreConvention =
    geometry.kind === "grid" && geometry.rows === 4 && geometry.columns === 9
      ? GRAND_TABLEAU_CENTRE_CONVENTION_INDICES
          .map((index) => cards[index])
          .filter((card): card is PlacedCard => Boolean(card))
      : centreAxis;
  const centre = centreAxis[0] ?? null;

  const houses: HouseFact[] = "houses" in geometry && geometry.houses
    ? cardIds.map((cardId, index) => {
        const houseCard = index + 1;
        const profile = CARD_PROFILES[houseCard];
        return {
          position: index + 1,
          cardId,
          house: houseCard,
          houseConcepts: profile?.concepts ?? [],
          houseEffects: profile?.effects ?? [],
        };
      })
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
    hasHouses: "houses" in geometry && Boolean(geometry.houses),
    cards,
    orderModel: {
      geometry: geometry.kind,
      semanticOrder: geometry.kind === "line" ? "draw-order" : geometry.kind === "grid" ? "spatial-neighbourhood" : "none",
      temporal: "not-implied",
    },
    pairs,
    triples,
    groups,
    centre,
    centreAxis,
    centreConvention,
    houses,
    significators,
    significator,
  };
}

/** Canonical key of an unordered pair, lower card id first. */
export function pairKey(a: number, b: number): string {
  return a < b ? `${a}.${b}` : `${b}.${a}`;
}
