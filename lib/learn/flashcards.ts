export interface FlashcardProgressEntry {
  familiarity: number;
  reviews: number;
  correct: number;
  incorrect: number;
  difficult: boolean;
  lastReviewedAt: number | null;
  nextReviewAt: number | null;
  intervalDays: number;
}

export type FlashcardRating = "known" | "learning";

export type FlashcardStudyMode = "due" | "difficult" | "all";

export const FLASHCARD_INTERVALS_DAYS = [0, 1, 3, 7, 16, 35] as const;
export const FLASHCARD_MAX_FAMILIARITY = FLASHCARD_INTERVALS_DAYS.length - 1;
export const FLASHCARD_MASTERY_THRESHOLD = 4;

const DAY_MS = 24 * 60 * 60 * 1000;

export function createFlashcardProgress(): FlashcardProgressEntry {
  return {
    familiarity: 0,
    reviews: 0,
    correct: 0,
    incorrect: 0,
    difficult: false,
    lastReviewedAt: null,
    nextReviewAt: null,
    intervalDays: 0,
  };
}

export function normalizeFlashcardProgress(
  value: unknown,
): FlashcardProgressEntry {
  const fallback = createFlashcardProgress();
  if (!value || typeof value !== "object" || Array.isArray(value)) return fallback;
  const raw = value as Partial<Record<keyof FlashcardProgressEntry, unknown>>;
  const numberOr = (key: keyof FlashcardProgressEntry, min = 0) => {
    const n = Number(raw[key]);
    return Number.isFinite(n) ? Math.max(min, Math.trunc(n)) : 0;
  };
  const familiarity = Math.min(
    FLASHCARD_MAX_FAMILIARITY,
    numberOr("familiarity"),
  );
  return {
    familiarity,
    reviews: numberOr("reviews"),
    correct: numberOr("correct"),
    incorrect: numberOr("incorrect"),
    difficult: raw.difficult === true,
    lastReviewedAt:
      typeof raw.lastReviewedAt === "number" && Number.isFinite(raw.lastReviewedAt)
        ? raw.lastReviewedAt
        : null,
    nextReviewAt:
      typeof raw.nextReviewAt === "number" && Number.isFinite(raw.nextReviewAt)
        ? raw.nextReviewAt
        : null,
    intervalDays: numberOr("intervalDays"),
  };
}

/**
 * Lightweight, deterministic spaced repetition.
 * - "known" raises familiarity and schedules the next review further out.
 * - "learning" lowers familiarity, flags the card as difficult and keeps it due.
 */
export function scheduleFlashcardReview(
  entry: FlashcardProgressEntry | undefined,
  rating: FlashcardRating,
  now: number = Date.now(),
): FlashcardProgressEntry {
  const current = entry ? normalizeFlashcardProgress(entry) : createFlashcardProgress();
  if (rating === "known") {
    const familiarity = Math.min(
      FLASHCARD_MAX_FAMILIARITY,
      current.familiarity + 1,
    );
    const intervalDays = FLASHCARD_INTERVALS_DAYS[familiarity] ?? 35;
    return {
      ...current,
      familiarity,
      reviews: current.reviews + 1,
      correct: current.correct + 1,
      difficult: familiarity < 2 ? current.difficult : false,
      lastReviewedAt: now,
      nextReviewAt: now + intervalDays * DAY_MS,
      intervalDays,
    };
  }
  const familiarity = Math.max(0, current.familiarity - 1);
  return {
    ...current,
    familiarity,
    reviews: current.reviews + 1,
    incorrect: current.incorrect + 1,
    difficult: true,
    lastReviewedAt: now,
    nextReviewAt: now,
    intervalDays: 0,
  };
}

export function isFlashcardDue(
  entry: FlashcardProgressEntry | undefined,
  now: number = Date.now(),
): boolean {
  if (!entry) return true;
  const normalized = normalizeFlashcardProgress(entry);
  if (normalized.reviews === 0) return true;
  return normalized.nextReviewAt === null || normalized.nextReviewAt <= now;
}

export function isFlashcardMastered(
  entry: FlashcardProgressEntry | undefined,
): boolean {
  if (!entry) return false;
  const normalized = normalizeFlashcardProgress(entry);
  return (
    normalized.familiarity >= FLASHCARD_MASTERY_THRESHOLD &&
    !normalized.difficult
  );
}

export function isFlashcardDifficult(
  entry: FlashcardProgressEntry | undefined,
): boolean {
  return Boolean(entry && normalizeFlashcardProgress(entry).difficult);
}

export interface FlashcardStats {
  total: number;
  reviewed: number;
  newCards: number;
  mastered: number;
  difficult: number;
  due: number;
}

export function getFlashcardStats(
  progress: Record<string, FlashcardProgressEntry | undefined>,
  allCardIds: readonly number[],
  now: number = Date.now(),
): FlashcardStats {
  let reviewed = 0;
  let mastered = 0;
  let difficult = 0;
  let due = 0;
  for (const id of allCardIds) {
    const entry = progress[String(id)];
    if (entry && normalizeFlashcardProgress(entry).reviews > 0) reviewed += 1;
    if (isFlashcardMastered(entry)) mastered += 1;
    if (isFlashcardDifficult(entry)) difficult += 1;
    if (isFlashcardDue(entry, now)) due += 1;
  }
  return {
    total: allCardIds.length,
    reviewed,
    newCards: allCardIds.length - reviewed,
    mastered,
    difficult,
    due,
  };
}

export function selectFlashcardIds(
  mode: FlashcardStudyMode,
  progress: Record<string, FlashcardProgressEntry | undefined>,
  allCardIds: readonly number[],
  now: number = Date.now(),
): number[] {
  const ids = allCardIds.filter((id) => {
    const entry = progress[String(id)];
    if (mode === "all") return true;
    if (mode === "difficult") return isFlashcardDifficult(entry);
    return isFlashcardDue(entry, now);
  });

  if (mode === "all") return [...ids].sort((a, b) => a - b);

  return [...ids].sort((a, b) => {
    const aEntry = progress[String(a)];
    const bEntry = progress[String(b)];
    const aNext = aEntry?.nextReviewAt ?? 0;
    const bNext = bEntry?.nextReviewAt ?? 0;
    if (aNext !== bNext) return aNext - bNext;
    return a - b;
  });
}
