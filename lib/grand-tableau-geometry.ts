import { SPREAD_GEOMETRY } from "@/lib/grid-relations";

const geometry = SPREAD_GEOMETRY[36];

export const GRAND_TABLEAU_ROWS = geometry.rows;
export const GRAND_TABLEAU_COLUMNS = geometry.columns;

export const GRAND_TABLEAU_CORNERS = [
  0,
  GRAND_TABLEAU_COLUMNS - 1,
  (GRAND_TABLEAU_ROWS - 1) * GRAND_TABLEAU_COLUMNS,
  GRAND_TABLEAU_ROWS * GRAND_TABLEAU_COLUMNS - 1,
];

const CENTRE_ROWS =
  GRAND_TABLEAU_ROWS % 2 === 0
    ? [GRAND_TABLEAU_ROWS / 2 - 1, GRAND_TABLEAU_ROWS / 2]
    : [Math.floor(GRAND_TABLEAU_ROWS / 2)];
const CENTRE_COLUMN = Math.floor(GRAND_TABLEAU_COLUMNS / 2);

/** Mathematical centre axis (positions 14 and 23 for the 4x9 grid). */
export const GRAND_TABLEAU_CENTRE_AXIS_INDICES = CENTRE_ROWS.map(
  (row) => row * GRAND_TABLEAU_COLUMNS + CENTRE_COLUMN,
);

/** Documented four-card centre reference convention (positions 14, 15, 23, 24). */
export const GRAND_TABLEAU_CENTRE_CONVENTION_INDICES = CENTRE_ROWS.flatMap((row) => {
  const cells = [row * GRAND_TABLEAU_COLUMNS + CENTRE_COLUMN];
  if (CENTRE_COLUMN + 1 < GRAND_TABLEAU_COLUMNS) {
    cells.push(row * GRAND_TABLEAU_COLUMNS + CENTRE_COLUMN + 1);
  }
  return cells;
});

/** One-based positions for consumers that describe the spread by position. */
export const GRAND_TABLEAU_CENTRE_AXIS_POSITIONS = GRAND_TABLEAU_CENTRE_AXIS_INDICES.map(
  (index) => index + 1,
);
export const GRAND_TABLEAU_CENTRE_CONVENTION_POSITIONS = GRAND_TABLEAU_CENTRE_CONVENTION_INDICES.map(
  (index) => index + 1,
);
