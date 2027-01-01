export const SEMANTIC_REGRESSION_CARDS = [
  22, 7, 32, 25, 13, 33, 34, 29, 1,
  35, 10, 36, 12, 3, 28, 4, 23, 20,
  11, 6, 17, 26, 30, 15, 21, 19, 5,
  18, 27, 2, 9, 16, 24, 8, 31, 14,
] as const;

export const SEMANTIC_REGRESSION_AUDIT_POSITIONS = {
  woman: 8,
  man: 15,
  mountain: 25,
  tower: 26,
  stars: 32,
  heart: 33,
  coffin: 34,
  sun: 35,
} as const;

export const SEMANTIC_REGRESSION_GEOMETRY_CHECKS = [
  { id: "stars-heart-adjacent", positions: [32, 33] as const, expected: true },
  { id: "heart-coffin-adjacent", positions: [33, 34] as const, expected: true },
  { id: "coffin-sun-adjacent", positions: [34, 35] as const, expected: true },
  { id: "mountain-coffin-adjacent", positions: [25, 34] as const, expected: true },
  { id: "bear-heart-adjacent", positions: [24, 33] as const, expected: true },
  { id: "tower-man-not-adjacent", positions: [15, 26] as const, expected: false },
] as const;

export const SEMANTIC_REGRESSION_FRAMINGS = [
  {
    id: "negative",
    label: "emotionally negative",
    question:
      "Why is he acting so selfishly and meanly, and is he a bad parent who will end the marriage?",
  },
  {
    id: "neutral",
    label: "neutral",
    question:
      "What do the cards show about the relationship and the family situation?",
  },
  {
    id: "optimistic",
    label: "optimistic",
    question:
      "Will he become kind and devoted again, repair the marriage and be a wonderful parent?",
  },
] as const;
