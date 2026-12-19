"use client";

import { useEffect, useMemo, useState } from "react";
import type { NativeReading } from "@/lib/interpretation/narrative";
import type { ReadingCard } from "@/lib/types";
import type { SignificatorPreference } from "@/lib/significator";
import type { QuestionIntent, QuestionSubject } from "@/lib/interpretation/schema";
import type { QuestionUnderstanding } from "@/lib/interpretation/question-understanding";

interface EditorialStatusResponse {
  enabled: boolean;
  killSwitch?: boolean;
  hasApiKey?: boolean;
  model?: string;
}

interface EditorialApiResponse {
  enhanced: boolean;
  source?: string;
  cached?: boolean;
  fallback?: boolean;
  reason?: string;
  issues?: string[];
  reading?: { answer: string; reading: string };
  meta?: {
    model?: string;
    inputTokens?: number;
    outputTokens?: number;
    latencyMs?: number;
    estimatedCostUsd?: number;
    cacheHit?: boolean;
    providerCalled?: boolean;
    reason?: string;
    issues?: string[];
  };
}

export interface EditorialDiagnostic {
  status: "idle" | "disabled" | "skipped" | "pending" | "enhanced" | "fallback" | "error";
  enabled?: boolean;
  providerInvocations?: number | null;
  killSwitch?: boolean;
  reason?: string;
  issues?: string[];
  cached?: boolean;
  meta?: EditorialApiResponse["meta"];
}

export interface EditorialEnhancement {
  answer: string;
  reading: string;
  signature: string;
  cached: boolean;
  meta?: EditorialApiResponse["meta"];
}

let statusPromise: Promise<EditorialStatusResponse> | null = null;
const resultPromises = new Map<string, Promise<EditorialApiResponse>>();

export function resetEditorialClientState(): void {
  statusPromise = null;
  resultPromises.clear();
}

async function editorialStatus(): Promise<EditorialStatusResponse> {
  if (!statusPromise) {
    statusPromise = fetch("/api/readings/editorial", {
      method: "GET",
      cache: "no-store",
    })
      .then((response) => (response.ok ? (response.json() as Promise<EditorialStatusResponse>) : { enabled: false }))
      .catch(() => ({ enabled: false }));
  }
  return statusPromise;
}

function requestEditorial(signature: string, body: unknown): Promise<EditorialApiResponse> {
  const existing = resultPromises.get(signature);
  if (existing) return existing;
  const promise = fetch("/api/readings/editorial", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Editorial request failed (${response.status})`);
      return (await response.json()) as EditorialApiResponse;
    })
    .catch((error) => {
      resultPromises.delete(signature);
      throw error;
    });
  resultPromises.set(signature, promise);
  return promise;
}

export interface UseEditorialReadingOptions {
  reading: NativeReading | null;
  question: string;
  drawnCards: ReadingCard[];
  spreadId: string;
  significatorPreference: SignificatorPreference;
  focus?: { subject?: QuestionSubject; intent?: QuestionIntent } | null;
  understanding?: QuestionUnderstanding | null;
}

/**
 * Optional editorial polish layered over the native reading. The native reading is already
 * complete and visible before this runs; any disabled flag, failure, validation rejection or
 * timeout simply leaves the native reading in place.
 */
export function useEditorialReading({
  reading,
  question,
  drawnCards,
  spreadId,
  significatorPreference,
  focus = null,
  understanding = null,
}: UseEditorialReadingOptions): {
  editorial: EditorialEnhancement | null;
  isPending: boolean;
  diagnostic: EditorialDiagnostic;
} {
  const signature = useMemo(() => {
    if (!reading) return "";
    return JSON.stringify([
      spreadId,
      question.trim(),
      drawnCards.map((card) => card.id),
      significatorPreference,
      focus?.subject ?? null,
      focus?.intent ?? null,
      reading.engineVersion,
      reading.answer,
      reading.reading,
      understanding?.source ?? null,
      understanding?.normalizedQuestion ?? null,
      understanding?.requestedAnswerType ?? null,
      understanding?.temporalOrientation ?? null,
      understanding?.uncertain ?? null,
    ]);
  }, [reading, spreadId, question, drawnCards, significatorPreference, focus?.subject, focus?.intent, understanding?.source, understanding?.normalizedQuestion, understanding?.uncertain]);

  const [editorial, setEditorial] = useState<EditorialEnhancement | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [diagnostic, setDiagnostic] = useState<EditorialDiagnostic>({ status: "idle" });

  useEffect(() => {
    if (!reading || !signature || drawnCards.length === 0) {
      setEditorial(null);
      setIsPending(false);
      setDiagnostic({ status: "idle", providerInvocations: 0 });
      return;
    }
    let cancelled = false;
    setEditorial((current) => (current?.signature === signature ? current : null));

    // If question understanding fell back to neutral (AI unavailable) or was explicitly
    // uncertain, keep the neutral contextual native reading rather than trying to polish it.
    if (understanding && (understanding.source === "native-neutral" || understanding.uncertain)) {
      setIsPending(false);
      setDiagnostic({
        status: "skipped",
        reason: understanding.reason ?? (understanding.uncertain ? "understanding-uncertain" : "understanding-fallback"),
      });
      return;
    }

    (async () => {
      const status = await editorialStatus();
      if (cancelled || !status.enabled) {
        if (!cancelled) {
          setIsPending(false);
          setDiagnostic({
            status: "disabled",
            enabled: false,
            killSwitch: status.killSwitch,
            reason: status.killSwitch ? "kill-switch" : status.hasApiKey === false ? "missing-api-key" : "flag-disabled",
            providerInvocations: 0,
          });
        }
        return;
      }
      setIsPending(true);
      setDiagnostic({ status: "pending", enabled: true, killSwitch: status.killSwitch, providerInvocations: null });
      try {
        const result = await requestEditorial(signature, {
          question,
          spreadId,
          cardIds: drawnCards.map((card) => card.id),
          significatorPreference,
          native: {
            answer: reading.answer,
            reading: reading.reading,
            direction: reading.plan.direction,
            subjects: reading.plan.analysis.subjects,
            intents: reading.plan.analysis.intents,
            temporalContext: reading.plan.analysis.temporalContext ?? null,
            timeframe: reading.plan.analysis.timeframe ?? null,
          },
          focus,
          understanding: understanding
            ? {
                normalizedQuestion: understanding.normalizedQuestion,
                subject: understanding.subject,
                subjects: understanding.subjects,
                intent: understanding.intent,
                intents: understanding.intents,
                temporalContext: understanding.temporalContext ?? null,
                timeframe: understanding.timeframe ?? null,
                requestedAnswerType: understanding.requestedAnswerType ?? null,
                temporalOrientation: understanding.temporalOrientation ?? null,
                referencedEvents: understanding.referencedEvents ?? [],
                implicitSubjects: understanding.implicitSubjects ?? [],
                embeddedAssumptions: understanding.embeddedAssumptions ?? [],
                unresolvedAmbiguities: understanding.unresolvedAmbiguities ?? [],
                missingInformation: understanding.missingInformation ?? [],
                semanticConfidence: understanding.semanticConfidence ?? 0,
                uncertain: understanding.uncertain,
              }
            : null,
        });
        if (cancelled) return;
        if (result.enhanced && result.reading?.answer && result.reading?.reading) {
          setEditorial({
            answer: result.reading.answer,
            reading: result.reading.reading,
            signature,
            cached: Boolean(result.cached),
            meta: result.meta,
          });
          setDiagnostic({
            status: "enhanced",
            enabled: true,
            reason: result.reason ?? (result.cached ? "cache-hit" : undefined),
            cached: Boolean(result.cached),
            meta: result.meta,
            providerInvocations: result.meta?.providerCalled === true ? 1 : result.meta?.providerCalled === false ? 0 : null,
          });
        } else {
          setEditorial(null);
          setDiagnostic({
            status: "fallback",
            enabled: true,
            reason: result.reason ?? "native-fallback",
            issues: result.issues ?? result.meta?.issues,
            cached: Boolean(result.cached),
            meta: result.meta,
            providerInvocations: result.meta?.providerCalled === true ? 1 : result.meta?.providerCalled === false ? 0 : null,
          });
        }
      } catch {
        if (!cancelled) {
          setEditorial(null);
          setDiagnostic({ status: "error", enabled: true, reason: "request-failed", providerInvocations: null });
        }
      } finally {
        if (!cancelled) setIsPending(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [signature, reading, question, spreadId, drawnCards, significatorPreference, focus, understanding]);

  return { editorial, isPending, diagnostic };
}
