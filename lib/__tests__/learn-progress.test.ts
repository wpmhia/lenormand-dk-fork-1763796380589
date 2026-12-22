import { describe, expect, it } from "vitest";
import {
  createEmptyLearningProgress,
  getModuleProgressSummary,
  LEARNING_PROGRESS_STORAGE_KEY,
  LEARNING_PROGRESS_VERSION,
  markExerciseComplete,
  markModuleComplete,
  migrateLearningProgress,
  parseLearningProgress,
  readLearningProgress,
  saveExerciseResponse,
  serializeLearningProgress,
  setLatestModule,
  writeLearningProgress,
} from "@/lib/learn/progress";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    data,
  };
}

describe("versioned local learning progress", () => {
  it("starts empty with version 2", () => {
    const empty = parseLearningProgress(null);
    expect(empty.version).toBe(LEARNING_PROGRESS_VERSION);
    expect(empty.version).toBe(2);
    expect(empty.modules).toEqual({});
    expect(empty.exercises).toEqual({});
    expect(empty.flashcards).toEqual({});
    expect(empty.latestModuleId).toBeNull();
  });

  it("migrates the legacy flat module map without losing completion data", () => {
    const legacy = JSON.stringify({
      "history-basics": { completed: true, completedAt: 111 },
      "card-meanings": { completed: true, completedAt: 222 },
      ethics: { completed: true },
    });
    const migrated = parseLearningProgress(legacy);
    expect(migrated.version).toBe(2);
    expect(migrated.modules["history-basics"]).toEqual({
      completed: true,
      completedAt: 111,
    });
    expect(migrated.modules["card-meanings"]?.completed).toBe(true);
    expect(migrated.modules.ethics?.completed).toBe(true);
    expect(migrated.exercises).toEqual({});
    expect(migrated.flashcards).toEqual({});
  });

  it("rejects malformed progress safely while preserving valid entries", () => {
    expect(parseLearningProgress("not json")).toEqual(createEmptyLearningProgress());
    expect(parseLearningProgress("[]")).toEqual(createEmptyLearningProgress());
    expect(parseLearningProgress("null")).toEqual(createEmptyLearningProgress());

    const migrated = migrateLearningProgress({
      "history-basics": { completed: true },
      broken: { completed: "yes" },
      "reading-fundamentals": null,
    });
    expect(migrated.modules["history-basics"]?.completed).toBe(true);
    expect(migrated.modules.broken).toBeUndefined();
    expect(migrated.modules["reading-fundamentals"]).toBeUndefined();
  });

  it("round-trips through localStorage under the existing key", () => {
    const storage = memoryStorage();
    let state = createEmptyLearningProgress();
    state = markModuleComplete(state, "history-basics", 1000);
    state = setLatestModule(state, "history-basics", 1001);
    state = markExerciseComplete(state, "single-card-focus", 1002, "My reading");
    state = saveExerciseResponse(state, "three-card-career-decision", "Draft notes");

    writeLearningProgress(state, storage);
    expect(storage.data.has(LEARNING_PROGRESS_STORAGE_KEY)).toBe(true);
    expect(JSON.parse(storage.data.get(LEARNING_PROGRESS_STORAGE_KEY)!)).toEqual(
      JSON.parse(serializeLearningProgress(state)),
    );
    const readBack = readLearningProgress(storage);
    expect(readBack.modules["history-basics"]?.completed).toBe(true);
    expect(readBack.latestModuleId).toBe("history-basics");
    expect(readBack.exercises["single-card-focus"]).toMatchObject({
      completed: true,
      completedAt: 1002,
      response: "My reading",
    });
    expect(readBack.exercises["three-card-career-decision"]).toMatchObject({
      completed: false,
      response: "Draft notes",
    });
  });

  it("computes the next incomplete module for Continue learning", () => {
    const state = markModuleComplete(
      markModuleComplete(createEmptyLearningProgress(), "history-basics"),
      "card-meanings",
    );
    const summary = getModuleProgressSummary(state.modules);
    expect(summary.completedCount).toBe(2);
    expect(summary.total).toBe(8);
    expect(summary.nextModule?.id).toBe("reading-fundamentals");
    expect(summary.progressPercentage).toBeCloseTo(25);
  });

  it("handles unavailable storage without throwing", () => {
    const brokenStorage = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("quota");
      },
    };
    expect(() => readLearningProgress(brokenStorage)).not.toThrow();
    expect(() => writeLearningProgress(createEmptyLearningProgress(), brokenStorage)).not.toThrow();
    expect(readLearningProgress(brokenStorage)).toEqual(createEmptyLearningProgress());
  });
});
