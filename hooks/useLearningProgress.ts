"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  COURSE_MODULE_IDS,
  COURSE_MODULES,
  getCourseModule,
  type CourseModule,
} from "@/lib/learn/course";
import {
  createEmptyLearningProgress,
  markExerciseComplete,
  markModuleComplete,
  type ExerciseProgress,
  type LearningProgressState,
  type ModuleProgress,
  readLearningProgress,
  saveExerciseResponse,
  setFlashcardProgress,
  setLatestModule,
  subscribeLearningProgress,
  updateLearningProgressInStorage,
  writeLearningProgress,
} from "@/lib/learn/progress";
import type { FlashcardProgressEntry } from "@/lib/learn/flashcards";

export interface LearningProgressActions {
  /** Mark a module complete. Supplement pages keep their own flag. */
  markComplete: (moduleId: string) => void;
  /** Record the module the learner is currently viewing. */
  recordModuleVisit: (moduleId: string) => void;
  markExerciseCompleted: (exerciseId: string, response?: string) => void;
  saveExerciseDraft: (exerciseId: string, response: string) => void;
  saveFlashcardEntry: (cardId: number, entry: FlashcardProgressEntry) => void;
}

export interface LearningProgressStore {
  progress: LearningProgressState;
  moduleProgress: Record<string, ModuleProgress>;
  exercises: Record<string, ExerciseProgress>;
  flashcards: Record<string, FlashcardProgressEntry>;
  latestModule: CourseModule | undefined;
  nextModule: CourseModule | null;
  completedCount: number;
  totalModules: number;
  progressPercentage: number;
  mounted: boolean;
  actions: LearningProgressActions;
}

const EMPTY_PROGRESS = createEmptyLearningProgress();

export function useLearningProgressStore(): LearningProgressStore {
  const [progress, setProgress] = useState<LearningProgressState | null>(null);

  useEffect(() => {
    const loaded = readLearningProgress();
    // Write migrated data back once so existing saved progress survives versioning.
    writeLearningProgress(loaded, undefined, false);
    setProgress(loaded);
    return subscribeLearningProgress(() => {
      setProgress(readLearningProgress());
    });
  }, []);

  const apply = useCallback(
    (updater: (current: LearningProgressState) => LearningProgressState) => {
      const next = updateLearningProgressInStorage(updater);
      setProgress(next);
      return next;
    },
    [],
  );

  const actions = useMemo<LearningProgressActions>(
    () => ({
      markComplete: (moduleId: string) => {
        apply((current) => markModuleComplete(current, moduleId));
      },
      recordModuleVisit: (moduleId: string) => {
        apply((current) => setLatestModule(current, moduleId));
      },
      markExerciseCompleted: (exerciseId: string, response?: string) => {
        apply((current) =>
          markExerciseComplete(current, exerciseId, Date.now(), response),
        );
      },
      saveExerciseDraft: (exerciseId: string, response: string) => {
        apply((current) => saveExerciseResponse(current, exerciseId, response));
      },
      saveFlashcardEntry: (cardId: number, entry: FlashcardProgressEntry) => {
        apply((current) => setFlashcardProgress(current, cardId, entry));
      },
    }),
    [apply],
  );

  return useMemo<LearningProgressStore>(() => {
    const state = progress ?? EMPTY_PROGRESS;
    const completedCount = COURSE_MODULE_IDS.filter(
      (moduleId) => state.modules[moduleId]?.completed,
    ).length;
    const totalModules = COURSE_MODULE_IDS.length;
    const nextModule: CourseModule | null =
      COURSE_MODULES.find(
        (module) => !state.modules[module.id]?.completed,
      ) ?? null;
    return {
      progress: state,
      moduleProgress: state.modules,
      exercises: state.exercises,
      flashcards: state.flashcards,
      latestModule: state.latestModuleId
        ? getCourseModule(state.latestModuleId)
        : undefined,
      nextModule,
      completedCount,
      totalModules,
      progressPercentage: Math.min(
        100,
        (completedCount / totalModules) * 100,
      ),
      mounted: progress !== null,
      actions,
    };
  }, [progress, actions]);
}
