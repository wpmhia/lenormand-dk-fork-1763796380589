import {
  COURSE_MODULE_IDS,
  countCompletedCourseModules,
  getNextIncompleteModule,
  type CourseModule,
} from "./course";
import {
  createFlashcardProgress,
  normalizeFlashcardProgress,
  type FlashcardProgressEntry,
} from "./flashcards";

export const LEARNING_PROGRESS_STORAGE_KEY = "lenormand_learning_progress";
export const LEARNING_PROGRESS_VERSION = 2 as const;
export const LEARNING_PROGRESS_EVENT = "lenormand-learning-progress-change";

export interface ModuleProgress {
  completed: boolean;
  completedAt?: number;
}

export interface ExerciseProgress {
  completed: boolean;
  completedAt?: number;
  response?: string;
}

export interface LearningProgressState {
  version: typeof LEARNING_PROGRESS_VERSION;
  modules: Record<string, ModuleProgress>;
  latestModuleId: string | null;
  latestModuleAt: number | null;
  exercises: Record<string, ExerciseProgress>;
  flashcards: Record<string, FlashcardProgressEntry>;
  updatedAt: number | null;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function createEmptyLearningProgress(): LearningProgressState {
  return {
    version: LEARNING_PROGRESS_VERSION,
    modules: {},
    latestModuleId: null,
    latestModuleAt: null,
    exercises: {},
    flashcards: {},
    updatedAt: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function isValidModuleLegacyEntry(
  value: unknown,
): value is ModuleProgress {
  return (
    isRecord(value) &&
    typeof (value as { completed?: unknown }).completed === "boolean"
  );
}

function sanitizeModules(value: unknown): Record<string, ModuleProgress> {
  if (!isRecord(value)) return {};
  const modules: Record<string, ModuleProgress> = {};
  for (const [moduleId, entry] of Object.entries(value)) {
    if (!isValidModuleLegacyEntry(entry)) continue;
    modules[moduleId] = {
      completed: entry.completed,
      completedAt:
        typeof entry.completedAt === "number" &&
        Number.isFinite(entry.completedAt)
          ? entry.completedAt
          : undefined,
    };
  }
  return modules;
}

function sanitizeExercises(value: unknown): Record<string, ExerciseProgress> {
  if (!isRecord(value)) return {};
  const exercises: Record<string, ExerciseProgress> = {};
  for (const [exerciseId, entry] of Object.entries(value)) {
    if (!isRecord(entry) || typeof entry.completed !== "boolean") continue;
    const response =
      typeof entry.response === "string"
        ? entry.response.slice(0, 4000)
        : undefined;
    exercises[exerciseId] = {
      completed: entry.completed,
      completedAt:
        typeof entry.completedAt === "number" &&
        Number.isFinite(entry.completedAt)
          ? entry.completedAt
          : undefined,
      ...(response !== undefined ? { response } : {}),
    };
  }
  return exercises;
}

function sanitizeFlashcards(
  value: unknown,
): Record<string, FlashcardProgressEntry> {
  if (!isRecord(value)) return {};
  const flashcards: Record<string, FlashcardProgressEntry> = {};
  for (const [cardId, entry] of Object.entries(value)) {
    if (!isRecord(entry)) continue;
    flashcards[cardId] = normalizeFlashcardProgress(entry);
  }
  return flashcards;
}

function sanitizeTimestamp(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Converts any previously saved shape into the versioned store.
 * Existing installs stored a bare map of moduleId -> { completed, completedAt };
 * those entries are preserved during migration.
 */
export function migrateLearningProgress(input: unknown): LearningProgressState {
  if (!isRecord(input)) return createEmptyLearningProgress();

  const looksVersioned =
    input.version === LEARNING_PROGRESS_VERSION ||
    isRecord(input.modules) ||
    isRecord(input.flashcards) ||
    isRecord(input.exercises) ||
    "latestModuleId" in input;

  if (!looksVersioned) {
    // Legacy flat module map. Preserve every valid module entry, including supplemental ones.
    const modules = sanitizeModules(input);
    return {
      ...createEmptyLearningProgress(),
      modules,
      updatedAt: null,
    };
  }

  const latestModuleId =
    typeof input.latestModuleId === "string" ? input.latestModuleId : null;

  return {
    version: LEARNING_PROGRESS_VERSION,
    modules: sanitizeModules(input.modules),
    latestModuleId:
      latestModuleId && isKnownOrSupplementalModule(latestModuleId)
        ? latestModuleId
        : null,
    latestModuleAt: sanitizeTimestamp(input.latestModuleAt),
    exercises: sanitizeExercises(input.exercises),
    flashcards: sanitizeFlashcards(input.flashcards),
    updatedAt: sanitizeTimestamp(input.updatedAt),
  };
}

function isKnownOrSupplementalModule(moduleId: string): boolean {
  return (
    COURSE_MODULE_IDS.includes(moduleId as (typeof COURSE_MODULE_IDS)[number]) ||
    moduleId === "ethics"
  );
}

export function parseLearningProgress(
  raw: string | null,
): LearningProgressState {
  if (!raw) return createEmptyLearningProgress();
  try {
    return migrateLearningProgress(JSON.parse(raw));
  } catch {
    return createEmptyLearningProgress();
  }
}

export function serializeLearningProgress(
  state: LearningProgressState,
): string {
  return JSON.stringify(state);
}

export function isCurrentProgressFormat(raw: string | null): boolean {
  if (!raw) return true;
  try {
    const parsed = JSON.parse(raw);
    return (
      isRecord(parsed) &&
      parsed.version === LEARNING_PROGRESS_VERSION &&
      isRecord(parsed.modules)
    );
  } catch {
    return true;
  }
}

export function readLearningProgress(
  storage?: StorageLike | null,
): LearningProgressState {
  try {
    const target =
      storage ??
      (typeof window !== "undefined" ? window.localStorage : null);
    if (!target) return createEmptyLearningProgress();
    return parseLearningProgress(target.getItem(LEARNING_PROGRESS_STORAGE_KEY));
  } catch {
    return createEmptyLearningProgress();
  }
}

export function writeLearningProgress(
  state: LearningProgressState,
  storage?: StorageLike | null,
  notify: boolean = true,
): void {
  try {
    const target =
      storage ??
      (typeof window !== "undefined" ? window.localStorage : null);
    if (!target) return;
    target.setItem(
      LEARNING_PROGRESS_STORAGE_KEY,
      serializeLearningProgress(state),
    );
  } catch {
    // Storage unavailable (private mode, quota): progress stays in memory for this visit.
  }
  if (notify && typeof window !== "undefined") {
    try {
      window.dispatchEvent(new Event(LEARNING_PROGRESS_EVENT));
    } catch {
      // Dispatch is best-effort; UI state still updates in the calling component.
    }
  }
}

export function updateLearningProgressInStorage(
  updater: (current: LearningProgressState) => LearningProgressState,
  storage?: StorageLike | null,
): LearningProgressState {
  const current = readLearningProgress(storage);
  const next = updater(current);
  writeLearningProgress(next, storage);
  return next;
}

export function subscribeLearningProgress(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === LEARNING_PROGRESS_STORAGE_KEY
    ) {
      listener();
    }
  };
  window.addEventListener(LEARNING_PROGRESS_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(LEARNING_PROGRESS_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function markModuleComplete(
  state: LearningProgressState,
  moduleId: string,
  now: number = Date.now(),
): LearningProgressState {
  return {
    ...state,
    modules: {
      ...state.modules,
      [moduleId]: {
        completed: true,
        completedAt: state.modules[moduleId]?.completedAt ?? now,
      },
    },
    updatedAt: now,
  };
}

export function setLatestModule(
  state: LearningProgressState,
  moduleId: string,
  now: number = Date.now(),
): LearningProgressState {
  if (state.latestModuleId === moduleId && state.latestModuleAt !== null) {
    return state;
  }
  return {
    ...state,
    latestModuleId: moduleId,
    latestModuleAt: now,
    updatedAt: now,
  };
}

export function markExerciseComplete(
  state: LearningProgressState,
  exerciseId: string,
  now: number = Date.now(),
  response?: string,
): LearningProgressState {
  const previous = state.exercises[exerciseId];
  const savedResponse =
    response !== undefined ? response.slice(0, 4000) : previous?.response;
  return {
    ...state,
    exercises: {
      ...state.exercises,
      [exerciseId]: {
        completed: true,
        completedAt: previous?.completedAt ?? now,
        ...(savedResponse !== undefined ? { response: savedResponse } : {}),
      },
    },
    updatedAt: now,
  };
}

export function saveExerciseResponse(
  state: LearningProgressState,
  exerciseId: string,
  response: string,
  now: number = Date.now(),
): LearningProgressState {
  const previous = state.exercises[exerciseId];
  return {
    ...state,
    exercises: {
      ...state.exercises,
      [exerciseId]: {
        completed: previous?.completed ?? false,
        completedAt: previous?.completedAt,
        response: response.slice(0, 4000),
      },
    },
    updatedAt: now,
  };
}

export function setFlashcardProgress(
  state: LearningProgressState,
  cardId: number,
  entry: FlashcardProgressEntry,
  now: number = Date.now(),
): LearningProgressState {
  return {
    ...state,
    flashcards: {
      ...state.flashcards,
      [String(cardId)]: normalizeFlashcardProgress(entry),
    },
    updatedAt: now,
  };
}

export function ensureFlashcardEntry(
  state: LearningProgressState,
  cardId: number,
  now: number = Date.now(),
): LearningProgressState {
  if (state.flashcards[String(cardId)]) return state;
  return setFlashcardProgress(
    state,
    cardId,
    createFlashcardProgress(),
    now,
  );
}

export interface ModuleSummary {
  completedCount: number;
  total: number;
  nextModule: CourseModule | null;
  progressPercentage: number;
}

export function getModuleProgressSummary(
  modules: Record<string, ModuleProgress | undefined>,
): ModuleSummary {
  const completedCount = countCompletedCourseModules(modules);
  const total = COURSE_MODULE_IDS.length;
  return {
    completedCount,
    total,
    nextModule: getNextIncompleteModule(modules),
    progressPercentage: Math.min(100, (completedCount / total) * 100),
  };
}
