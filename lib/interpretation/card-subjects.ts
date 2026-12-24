import type { QuestionSubject } from "./schema";

/**
 * Explicit traditional topic cards for a question subject. This is a topic-card
 * lookup, not a score: it identifies cards whose documented core theme speaks
 * directly to the life area named in the question.
 */
export const TOPIC_CARDS: Record<QuestionSubject, number[]> = {
  love: [24, 28, 29, 12],
  marriage: [25, 24, 28, 29],
  attraction: [24, 9, 32, 28, 29],
  communication: [27, 12, 11, 26],
  family: [4, 13, 15, 30],
  friendship: [18, 20, 12],
  career: [35, 14, 15, 16, 19],
  business: [34, 3, 15, 14, 22],
  money: [34, 2, 23, 15, 14],
  housing: [4, 17, 22],
  education: [26, 16, 13, 5],
  travel: [3, 22, 1, 27],
  development: [5, 16, 13, 31, 32],
  health: [5, 8, 23, 6, 36, 31],
  decisions: [22, 2, 33, 8, 10, 17],
  general: [],
};

export const SIGNIFICATOR_CARDS = { anima: 29, animus: 28 } as const;
