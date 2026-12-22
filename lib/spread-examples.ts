/**
 * Deterministic shuffled examples used by reading previews and Learn diagrams.
 * These are illustrative draws, not positions or houses.
 */
export const GRAND_TABLEAU_CARDS: readonly number[] = [
  29, 14, 31, 6, 17, 25, 36, 2, 20,
  9, 33, 4, 28, 12, 22, 1, 35, 18,
  26, 11, 32, 5, 21, 15, 3, 30, 24,
  27, 7, 34, 16, 23, 10, 19, 13, 8,
];

export const SPREAD_PREVIEW_CARDS: Record<string, readonly number[]> = {
  "single-card": [31],
  "sentence-3": [1, 27, 33],
  "sentence-5": [1, 27, 29, 33, 31],
  comprehensive: [1, 27, 33, 24, 29, 25, 31, 32, 2],
  "grand-tableau": GRAND_TABLEAU_CARDS,
};
