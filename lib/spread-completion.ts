"use client";

import { trackEvent } from "@/lib/analytics";

/**
 * Reports one completed spread to the public counter and the existing self-hosted Umami
 * integration. The id is a random value generated when the spread is first created; the question,
 * cards and every other spread detail never travel. Success is only recorded once the server
 * confirms the count, and a network failure allows later retries - a fresh visit simply posts the
 * same id again, and the server-side marker keeps the total from growing.
 */

/** When set, the completion was confirmed and must never be sent again in this browser session. */
function successKey(id: string): string {
  return `spread_counted:${id}`;
}

function analyticsKey(id: string): string {
  return `reading_completed_tracked:${id}`;
}

/** Guard so the same id is not posted twice at the same moment by two mounted panels. */
const inFlight = new Set<string>();

export interface SpreadCompletionAnalytics {
  spreadId: string;
  cardCount: number;
}

export interface SpreadCompletionDeps {
  fetchImpl?: typeof fetch;
  storage?: Pick<Storage, "getItem" | "setItem">;
  /** Waits for the given number of milliseconds between retries. Defaults to a real timeout. */
  sleep?: (ms: number) => Promise<void>;
  /** Maximum attempts per report, including the first one. */
  maxAttempts?: number;
  /** Coarse analytics metadata only: never a question, card list or reading text. */
  analytics?: SpreadCompletionAnalytics;
}

function readMarker(storage: Pick<Storage, "getItem">, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeMarker(storage: Pick<Storage, "setItem">, key: string): void {
  try {
    storage.setItem(key, "1");
  } catch {
    // Storage may be blocked; the server-side completion marker still prevents double counts.
  }
}

export async function reportCompletion(id: string, deps: SpreadCompletionDeps = {}): Promise<void> {
  const doFetch = deps.fetchImpl ?? fetch;
  const storage = deps.storage ?? (typeof sessionStorage !== "undefined" ? sessionStorage : undefined);
  const ms = deps.sleep ?? ((duration) => new Promise((resolve) => setTimeout(resolve, duration)));
  const maxAttempts = deps.maxAttempts ?? 4;
  const key = successKey(id);

  if (!storage) return;
  if (readMarker(storage, key)) return;
  if (inFlight.has(id)) return;
  inFlight.add(id);

  try {
    if (deps.analytics && !readMarker(storage, analyticsKey(id))) {
      writeMarker(storage, analyticsKey(id));
      trackEvent("reading_completed", {
        spreadId: deps.analytics.spreadId,
        cardCount: deps.analytics.cardCount,
      });
    }

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (attempt > 0) {
        try {
          await ms(500 * 2 ** (attempt - 1));
        } catch {
          return;
        }
      }
      try {
        const response = await doFetch("/api/readings/completed", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        });
        if (response.ok) {
          writeMarker(storage, key);
          return;
        }
        // A rejected request means the client was wrong and will not be retried. A server-side
        // failure or throttling response is temporary and falls through to the next attempt.
        if (response.status < 500 && response.status !== 408 && response.status !== 429) return;
      } catch {
        /* network failure: allow a retry */
      }
    }
  } finally {
    // Not marked means a later visit retries with the same id, and the server stays consistent.
    inFlight.delete(id);
  }
}
