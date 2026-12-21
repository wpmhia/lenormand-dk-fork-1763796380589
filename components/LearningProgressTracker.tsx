"use client";

import { useEffect, useState } from "react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Circle } from "lucide-react";

interface ModuleProgress {
  [moduleId: string]: {
    completed: boolean;
    completedAt?: number;
  };
}

interface LearningProgressTrackerProps {
  moduleId: string;
  isOnlyTracking?: boolean;
}

// Standardized 8-module learning path
const MODULES = [
  "history-basics",
  "reading-fundamentals",
  "card-meanings",
  "card-combinations",
  "spreads",
  "grand-tableau-techniques",
  "advanced",
  "marie-annes-system",
];

const STORAGE_KEY = "lenormand_learning_progress";

function useLearningProgress() {
  const [progress, setProgress] = useState<ModuleProgress>({});
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    try {
      const savedProgress = localStorage.getItem(STORAGE_KEY);
      if (savedProgress) {
        try {
          const parsed = JSON.parse(savedProgress);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            const safe: ModuleProgress = {};
            for (const [moduleId, value] of Object.entries(parsed)) {
              if (value && typeof value === "object" && typeof (value as { completed?: unknown }).completed === "boolean") {
                safe[moduleId] = value as ModuleProgress[string];
              }
            }
            setProgress(safe);
          } else {
            setProgress({});
          }
        } catch {
          setProgress({});
        }
      }
    } catch {
      setProgress({});
    }
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Storage unavailable (private mode, quota): progress stays in memory for this visit
    }
  }, [progress, mounted]);

  const markComplete = (moduleId: string) => {
    setProgress((prev) => ({
      ...prev,
      [moduleId]: {
        completed: true,
        completedAt: Date.now(),
      },
    }));
  };

  // Only count the eight course modules. Supplemental pages (e.g. ethics) may store their own
  // completion flag without pushing the course progress above 100%.
  const completedCount = MODULES.filter((moduleId) => progress[moduleId]?.completed).length;
  const progressPercentage = Math.min(100, (completedCount / MODULES.length) * 100);

  return {
    progress,
    mounted,
    markComplete,
    completedCount,
    progressPercentage,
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

      <div className="grid gap-3">
        {MODULES.map((mod) => (
          <div key={mod} className="flex items-center gap-2 text-sm">
            {mounted ? (
              progress[mod]?.completed ? (
                <CheckCircle2 className="h-4 w-4 text-primary" />
              ) : (
                <Circle className="h-4 w-4 text-muted-foreground" />
              )
            ) : (
              <Circle className="h-4 w-4 text-muted-foreground" />
            )}
            <span
              className={
                mounted && progress[mod]?.completed
                  ? "text-foreground line-through opacity-60"
                  : "text-muted-foreground"
              }
            >
              {mod
                .split("-")
                .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                .join(" ")}
            </span>
          </div>
        ))}
      </div>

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
                {isModuleComplete ? "Your progress is saved on this device" : "Track your learning progress"}
              </p>
            </div>
            <CheckCircle2 className={`h-5 w-5 ${isModuleComplete ? "text-primary" : "text-muted-foreground"}`} aria-hidden="true" />
          </div>
        </button>
      )}
    </div>
  );
}

export { useLearningProgress };
