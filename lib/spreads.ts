import { SPREAD_DEFINITIONS, type SpreadId } from "@/lib/spread-definitions";
import {
  GRAND_TABLEAU_COLUMNS,
  GRAND_TABLEAU_CENTRE_AXIS_INDICES,
  GRAND_TABLEAU_CENTRE_CONVENTION_INDICES,
  GRAND_TABLEAU_CORNERS,
  GRAND_TABLEAU_ROWS,
} from "@/lib/grand-tableau-geometry";

export interface Spread {
  id: SpreadId;
  cards: number;
  label: string;
  description: string;
  tradition?: "traditional" | "modern";
}

function defToSpread(id: string): Spread {
  const d = SPREAD_DEFINITIONS[id as keyof typeof SPREAD_DEFINITIONS];
  return { id: d.id, cards: d.cardCount, label: d.label, description: d.description, tradition: d.tradition };
}

/** Spreads with established Lenormand usage, as opposed to modern constructs. */
export const TRADITIONAL_SPREADS: Spread[] = Object.values(SPREAD_DEFINITIONS)
  .filter((definition) => definition.tradition === "traditional")
  .sort((a, b) => a.order - b.order)
  .map((definition) => defToSpread(definition.id));

/** Every selectable reading spread, excluding the standalone Daily Card flow. */
export const COMPREHENSIVE_SPREADS: Spread[] = Object.values(SPREAD_DEFINITIONS)
  .filter((definition) => definition.id !== "daily-card")
  .sort((a, b) => a.order - b.order)
  .map((definition) => defToSpread(definition.id));

/** Shared website default for initial setup and explicit reading reset. */
export const DEFAULT_SPREAD_ID = "sentence-5" as const;

export function getSpreadById(id: string): Spread | undefined {
  return COMPREHENSIVE_SPREADS.find((spread) => spread.id === id);
}

const defaultSpread = getSpreadById(DEFAULT_SPREAD_ID);
if (!defaultSpread) {
  throw new Error(`Default spread ${DEFAULT_SPREAD_ID} is not available.`);
}

export const DEFAULT_SPREAD: Spread = defaultSpread;

export type SignificatorType = "anima" | "animus" | "none";

export interface GrandTableauPosition {
  index: number;
  row: number;
  col: number;
  isCorner: boolean;
  /** Compatibility flag for the documented four-card reference convention. */
  isCenter: boolean;
  isCentreAxis: boolean;
  isCentreConvention: boolean;
}

export interface DirectionalZone {
  name: string;
  description: string;
  color: string;
}

export { GRAND_TABLEAU_CORNERS };

/** Mathematical centre axis: middle column in the two middle rows (positions 14 and 23). */
export const GRAND_TABLEAU_CENTRE_AXIS_CARDS = [...GRAND_TABLEAU_CENTRE_AXIS_INDICES];

/** Documented four-card reference convention (positions 14, 15, 23 and 24 for 4x9). */
export const GRAND_TABLEAU_CENTRE_CONVENTION_CARDS = [
  ...GRAND_TABLEAU_CENTRE_CONVENTION_INDICES,
];

/** Compatibility alias for the documented four-card reference convention. */
export const GRAND_TABLEAU_CENTER_CARDS = GRAND_TABLEAU_CENTRE_CONVENTION_CARDS;

export const DIRECTIONAL_ZONES: Record<string, DirectionalZone> = {
  left: {
    name: "Left",
    description: "This card is left of the selected focus in its row",
    color: "text-primary",
  },
  right: {
    name: "Right",
    description: "This card is right of the selected focus in its row",
    color: "text-info",
  },
  above: {
    name: "Above",
    description: "This card is above the selected focus",
    color: "text-warning",
  },
  below: {
    name: "Below",
    description: "This card is below the selected focus",
    color: "text-success",
  },
  "top-left": {
    name: "Upper left",
    description: "This card is diagonally upper-left of the selected focus",
    color: "text-foreground",
  },
  "bottom-left": {
    name: "Lower left",
    description: "This card is diagonally lower-left of the selected focus",
    color: "text-secondary",
  },
  "top-right": {
    name: "Upper right",
    description: "This card is diagonally upper-right of the selected focus",
    color: "text-primary/80",
  },
  "bottom-right": {
    name: "Lower right",
    description: "This card is diagonally lower-right of the selected focus",
    color: "text-info/80",
  },
};

export const SIGNIFICATOR_CARDS = { anima: 29, animus: 28 } as const;

export function getGrandTableauPosition(index: number): GrandTableauPosition {
  const row = Math.floor(index / GRAND_TABLEAU_COLUMNS);
  const col = index % GRAND_TABLEAU_COLUMNS;
  const isCorner = GRAND_TABLEAU_CORNERS.includes(index);
  const isCentreAxis = GRAND_TABLEAU_CENTRE_AXIS_CARDS.includes(index);
  const isCentreConvention = GRAND_TABLEAU_CENTRE_CONVENTION_CARDS.includes(index);

  return {
    index,
    row,
    col,
    isCorner,
    isCenter: isCentreConvention,
    isCentreAxis,
    isCentreConvention,
  };
}

export function getPositionZone(
  significatorIndex: number,
  cardIndex: number,
): { zone: string; distance: number; direction: string } {
  if (significatorIndex === -1) {
    return { zone: "general", distance: 0, direction: "" };
  }

  const sigPos = getGrandTableauPosition(significatorIndex);
  const cardPos = getGrandTableauPosition(cardIndex);

  const rowDiff = cardPos.row - sigPos.row;
  const colDiff = cardPos.col - sigPos.col;
  const distance = Math.sqrt(rowDiff * rowDiff + colDiff * colDiff);

  let direction = "";
  let zone = "surrounding";

  const isDiagonal = Math.abs(rowDiff) === Math.abs(colDiff) && rowDiff !== 0;

  if (colDiff < 0) direction += "left";
  else if (colDiff > 0) direction += "right";

  if (rowDiff < 0) direction += direction ? "-above" : "above";
  else if (rowDiff > 0) direction += direction ? "-below" : "below";

  if (isDiagonal) {
    zone = rowDiff < 0
      ? (colDiff < 0 ? "top-left" : "top-right")
      : (colDiff < 0 ? "bottom-left" : "bottom-right");
  } else if (colDiff < 0) {
    zone = "left";
  } else if (colDiff > 0) {
    zone = "right";
  } else if (rowDiff < 0) {
    zone = "above";
  } else if (rowDiff > 0) {
    zone = "below";
  }

  return {
    zone,
    distance: Math.round(distance * 10) / 10,
    direction: direction.replace("-", " "),
  };
}

export function getDiagonalCards(
  significatorIndex: number,
  cards: number[],
): {
  topLeft: number[];
  bottomLeft: number[];
  topRight: number[];
  bottomRight: number[];
} {
  if (significatorIndex === -1) {
    return { topLeft: [], bottomLeft: [], topRight: [], bottomRight: [] };
  }

  const sigPos = getGrandTableauPosition(significatorIndex);
  const sigRow = sigPos.row;
  const sigCol = sigPos.col;

  const result = {
    topLeft: [] as number[],
    bottomLeft: [] as number[],
    topRight: [] as number[],
    bottomRight: [] as number[],
  };

  cards.forEach((cardId, cardIndex) => {
    const pos = getGrandTableauPosition(cardIndex);
    const rowDiff = pos.row - sigRow;
    const colDiff = pos.col - sigCol;

    if (Math.abs(rowDiff) === Math.abs(colDiff) && rowDiff !== 0) {
      if (rowDiff < 0 && colDiff < 0) result.topLeft.push(cardIndex);
      else if (rowDiff > 0 && colDiff < 0) result.bottomLeft.push(cardIndex);
      else if (rowDiff < 0 && colDiff > 0) result.topRight.push(cardIndex);
      else if (rowDiff > 0 && colDiff > 0) result.bottomRight.push(cardIndex);
    }
  });

  return result;
}
