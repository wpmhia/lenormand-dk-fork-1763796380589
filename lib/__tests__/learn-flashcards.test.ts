import { describe, expect, it } from "vitest";
import {
  createFlashcardProgress,
  FLASHCARD_INTERVALS_DAYS,
  getFlashcardStats,
  isFlashcardDifficult,
  isFlashcardDue,
  isFlashcardMastered,
  scheduleFlashcardReview,
  selectFlashcardIds,
} from "@/lib/learn/flashcards";
import { CARD_CATALOG } from "@/lib/card-catalog";

const ALL_IDS = CARD_CATALOG.map((card) => card.id);
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = 1_700_000_000_000;

describe("local spaced repetition scheduler", () => {
  it("schedules known cards progressively further out", () => {
    let entry = createFlashcardProgress();
    let now = NOW;
    expect(isFlashcardDue(entry, now)).toBe(true);

    entry = scheduleFlashcardReview(entry, "known", now);
    expect(entry.familiarity).toBe(1);
    expect(entry.intervalDays).toBe(FLASHCARD_INTERVALS_DAYS[1]);
    expect(entry.nextReviewAt).toBe(now + entry.intervalDays * DAY_MS);
    expect(isFlashcardMastered(entry)).toBe(false);
    expect(isFlashcardDue(entry, now)).toBe(false);
    expect(isFlashcardDue(entry, entry.nextReviewAt! + 1)).toBe(true);

    now = entry.nextReviewAt! + 1;
    entry = scheduleFlashcardReview(entry, "known", now);
    expect(entry.familiarity).toBe(2);
    expect(entry.intervalDays).toBeGreaterThan(FLASHCARD_INTERVALS_DAYS[1]);
  });

  it("marks mastered only after repeated successful reviews", () => {
    let entry = createFlashcardProgress();
    for (let i = 1; i <= 4; i += 1) {
      entry = scheduleFlashcardReview(entry, "known", NOW + i * DAY_MS);
      expect(isFlashcardMastered(entry)).toBe(i >= 4);
    }
    expect(entry.familiarity).toBe(4);
    expect(isFlashcardMastered(entry)).toBe(true);
  });

  it("keeps learning cards due and difficult", () => {
    const learned = scheduleFlashcardReview(createFlashcardProgress(), "learning", NOW);
    expect(learned.familiarity).toBe(0);
    expect(learned.difficult).toBe(true);
    expect(learned.nextReviewAt).toBe(NOW);
    expect(learned.intervalDays).toBe(0);
    expect(isFlashcardDifficult(learned)).toBe(true);
    expect(isFlashcardDue(learned, NOW)).toBe(true);

    // A previously known card drops familiarity and stays difficult until recovered.
    let entry = scheduleFlashcardReview(createFlashcardProgress(), "known", NOW);
    entry = scheduleFlashcardReview(entry, "known", NOW + DAY_MS);
    entry = scheduleFlashcardReview(entry, "learning", NOW + 2 * DAY_MS);
    expect(entry.familiarity).toBe(1);
    expect(entry.difficult).toBe(true);
  });

  it("splits due, difficult and all-36 study modes", () => {
    const progress = {
      "1": scheduleFlashcardReview(undefined, "known", NOW), // future, not due
      "2": scheduleFlashcardReview(undefined, "learning", NOW), // due + difficult
      "3": scheduleFlashcardReview(undefined, "known", NOW - 5 * DAY_MS), // due again
    };
    const due = selectFlashcardIds("due", progress, ALL_IDS, NOW);
    expect(due).toContain(2);
    expect(due).toContain(3);
    expect(due).not.toContain(1);
    expect(due).toHaveLength(35);

    const difficult = selectFlashcardIds("difficult", progress, ALL_IDS, NOW);
    expect(difficult).toEqual([2]);

    const all = selectFlashcardIds("all", progress, ALL_IDS, NOW);
    expect(all).toEqual(ALL_IDS);
  });

  it("distinguishes reviewed cards from mastered cards in statistics", () => {
    const progress = {
      "1": scheduleFlashcardReview(createFlashcardProgress(), "known", NOW),
      "2": (() => {
        let entry = createFlashcardProgress();
        for (let i = 0; i < 4; i += 1) {
          entry = scheduleFlashcardReview(entry, "known", NOW + i * DAY_MS);
        }
        return entry;
      })(),
    };
    const stats = getFlashcardStats(progress, ALL_IDS, NOW);
    expect(stats.total).toBe(36);
    expect(stats.reviewed).toBe(2);
    expect(stats.mastered).toBe(1);
    expect(stats.due).toBe(34);
  });
});
