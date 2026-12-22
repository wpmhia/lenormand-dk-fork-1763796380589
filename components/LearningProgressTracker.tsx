"use client";

import { useLearningProgressStore } from "@/hooks/useLearningProgress";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Circle } from "lucide-react";
import {
  COURSE_MODULE_IDS,
  COURSE_MODULES,
} from "@/lib/learn/course";
import type { ModuleProgress } from "@/lib/learn/progress";

interface LearningProgressTrackerProps {
  moduleId: string;
  isOnlyTracking?: boolean;
}

// Derived from the central course registry so numbering and order cannot drift.
const MODULES = COURSE_MODULE_IDS;

function isModuleProgressEntry(value: unknown): value is ModuleProgress {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    typeof (value as { completed?: unknown }).completed === "boolean"
  );
}

function useLearningProgress() {
  const store = useLearningProgressStore();
  // Compatibility shape for existing consumers: { moduleId: { completed } }.
  const progress: Record<string, ModuleProgress> = {};
  for (const [moduleId, value] of Object.entries(store.moduleProgress)) {
    if (isModuleProgressEntry(value)) progress[moduleId] = value;
  }

  const completedCount = MODULES.filter((moduleId) => progress[moduleId]?.completed).length;
  const progressPercentage = Math.min(100, (completedCount / MODULES.length) * 100);

  return {
    progress,
    mounted: store.mounted,
    markComplete: store.actions.markComplete,
    completedCount,
    progressPercentage,
    latestModule: store.latestModule,
    nextModule: store.nextModule,
  };
}

export function LearningProgressTracker({
  moduleId,
  isOnlyTracking = false,
}: LearningProgressTrackerProps) {
  const {
    progress,
    mounted,
    markComplete,
    completedCount,
    progressPercentage,
  } = useLearningProgress();

  const isModuleComplete = mounted && Boolean(progress[moduleId]?.completed);

  const handleMarkComplete = (e: React.MouseEvent) => {
    e.preventDefault();
    markComplete(moduleId);
  };

  return (
    <div className="surface space-y-4 p-5 md:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-medium text-foreground">
            Your learning progress
          </h3>
          <p className="text-sm text-muted-foreground">
            {mounted ? (
              `${completedCount} of ${MODULES.length} modules completed`
            ) : (
              <span className="inline-block h-4 w-20 animate-pulse rounded bg-muted" />
            )}
          </p>
        </div>
        <Badge variant="secondary" className="px-3 py-1 text-xs tabular-nums">
          {mounted ? (
            `${Math.round(progressPercentage)}%`
          ) : (
            <span className="inline-block h-4 w-8 animate-pulse rounded bg-muted" />
          )}
        </Badge>
      </div>

      <Progress value={progressPercentage} className="h-2" />

      <ol className="grid gap-2 sm:grid-cols-2">
        {COURSE_MODULES.map((courseModule) => (
          <li key={courseModule.id} className="flex items-center gap-2 text-sm">
            {mounted ? (
              progress[courseModule.id]?.completed ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />
              )
            ) : (
              <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <span
              className={
                mounted && progress[courseModule.id]?.completed
                  ? "text-foreground line-through opacity-60"
                  : "text-muted-foreground"
              }
            >
              {courseModule.order}. {courseModule.title}
            </span>
          </li>
        ))}
      </ol>

      {!isOnlyTracking && mounted && (
        <button
          type="button"
          onClick={handleMarkComplete}
          aria-pressed={isModuleComplete}
          data-selected={isModuleComplete ? "true" : "false"}
          className="interactive-card focus-ring mt-4 w-full p-4 text-left"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium text-foreground">
                {isModuleComplete ? "Module completed" : "Mark as complete"}
              </p>
              <p className="text-sm text-muted-foreground">
                {isModuleComplete
                  ? "Your progress is saved on this device"
                  : "Track your learning progress"}
              </p>
            </div>
            <CheckCircle2
              className={`h-5 w-5 ${
                isModuleComplete ? "text-primary" : "text-muted-foreground"
              }`}
              aria-hidden="true"
            />
          </div>
        </button>
      )}
    </div>
  );
}

export { useLearningProgress };
