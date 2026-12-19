"use client";

import { useEffect } from "react";
import {
  clearChunkReloadParam,
  isChunkLoadError,
  isFailedNextChunkTarget,
  reloadForChunkError,
} from "@/lib/chunk-recovery";

/**
 * Recovers stale sessions whose cached HTML/JS references a chunk retired by a newer deployment.
 * The inline bootstrap script covers initial chunk failures; this listener covers client-side
 * navigations and dynamic imports after hydration.
 */
export function ChunkLoadRecovery() {
  useEffect(() => {
    clearChunkReloadParam();
    const onError = (event: Event) => {
      if (isFailedNextChunkTarget(event.target)) {
        reloadForChunkError();
        return;
      }
      const errorEvent = event as ErrorEvent;
      if (isChunkLoadError(errorEvent.error ?? errorEvent.message)) {
        reloadForChunkError();
      }
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isChunkLoadError(event.reason)) {
        reloadForChunkError();
      }
    };
    window.addEventListener("error", onError, true);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError, true);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
