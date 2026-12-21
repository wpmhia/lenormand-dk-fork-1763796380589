"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { buildNativeReading, buildFollowUpReading, type NativeReading } from "@/lib/interpretation/narrative";
import type { Card as CardType, ReadingCard } from "@/lib/types";
import type { SignificatorType } from "@/lib/spreads";
import type { QuestionIntent, QuestionSubject } from "@/lib/interpretation/schema";
import { significatorToPreference } from "@/lib/significator";
import { trackEvent } from "@/lib/analytics";
import type { QuestionUnderstanding } from "@/lib/interpretation/question-understanding";
import { requestQuestionUnderstanding } from "@/lib/question-understanding-client";

export interface FollowUpTurn {
  role: "user" | "assistant";
  content: string;
}

interface UseNativeReadingReturn {
  reading: NativeReading | null;
  isPending: boolean;
  error: string | null;
  retry: () => void;
  reset: () => void;
  followUpReading: NativeReading | null;
  followUpPending: boolean;
  followUpError: string | null;
  retryFollowUp: () => void;
  followUpHistory: FollowUpTurn[];
  submitFollowUp: (question: string) => void;
  resetFollowUp: () => void;
  /** English-normalised understanding returned by the question-understanding service. */
  understanding: QuestionUnderstanding | null;
}

type UnderstandingStatus = "idle" | "loading" | "ready" | "error";

interface UnderstandingState {
  key: string;
  status: UnderstandingStatus;
  value: QuestionUnderstanding | null;
}

const IDLE_UNDERSTANDING: UnderstandingState = { key: "", status: "idle", value: null };

export function useNativeReading(
  question: string,
  drawnCards: ReadingCard[],
  allCards: CardType[],
  selectedSpreadId: string,
  enabled: boolean = true,
  significatorType: SignificatorType = "none",
  focus: { subject?: QuestionSubject; intent?: QuestionIntent } | null = null,
): UseNativeReadingReturn {
  const [reading, setReading] = useState<NativeReading | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [followUpReading, setFollowUpReading] = useState<NativeReading | null>(null);
  const [followUpPending, setFollowUpPending] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [followUpRetryQuestion, setFollowUpRetryQuestion] = useState<string | null>(null);
  const [followUpHistory, setFollowUpHistory] = useState<FollowUpTurn[]>([]);
  const [understandingState, setUnderstandingState] = useState<UnderstandingState>(IDLE_UNDERSTANDING);
  const runIdRef = useRef(0);
  const followUpRunIdRef = useRef(0);

  const hasCards = drawnCards.length > 0;
  const shouldUnderstand =
    question.trim().length > 0 && selectedSpreadId !== "daily-card";
  const questionKey = `${selectedSpreadId}\u0000${question}`;

  // Question understanding is cached by question and spread only. Changing the drawn cards,
  // significator or manual focus reuses the same understanding context without another call.
  useEffect(() => {
    if (!enabled || !hasCards) {
      setUnderstandingState(IDLE_UNDERSTANDING);
      return;
    }
    if (!shouldUnderstand) {
      setUnderstandingState({ key: questionKey, status: "ready", value: null });
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setUnderstandingState({ key: questionKey, status: "loading", value: null });
    (async () => {
      try {
        const requested = await requestQuestionUnderstanding(question, controller.signal);
        if (requested.source !== "ai") {
          throw new Error("Question understanding unavailable");
        }
        if (cancelled) return;
        setUnderstandingState({ key: questionKey, status: "ready", value: requested });
      } catch (requestError) {
        if (cancelled) return;
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        setUnderstandingState({ key: questionKey, status: "error", value: null });
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [enabled, hasCards, question, selectedSpreadId, questionKey, shouldUnderstand, retryToken]);

  const understandingMatches = understandingState.key === questionKey;
  const effectiveUnderstandingStatus: UnderstandingStatus = !enabled || !hasCards
    ? "idle"
    : !shouldUnderstand
      ? "ready"
      : understandingMatches
        ? understandingState.status
        : "loading";
  const effectiveUnderstanding =
    shouldUnderstand && understandingMatches && understandingState.status === "ready"
      ? understandingState.value
      : null;

  useEffect(() => {
    if (!enabled || !hasCards) {
      setReading(null);
      setError(null);
      setIsPending(false);
      return;
    }
    if (effectiveUnderstandingStatus === "loading") {
      setReading(null);
      setError(null);
      setIsPending(true);
      return;
    }
    if (effectiveUnderstandingStatus === "error") {
      setReading(null);
      setError(
        shouldUnderstand
          ? "We couldn't understand your question right now. Please try again."
          : "We couldn't generate this reading right now. Please try again.",
      );
      setIsPending(false);
      return;
    }

    const runId = ++runIdRef.current;
    let cancelled = false;
    setIsPending(true);
    setError(null);
    setReading(null);
    const cardIds = drawnCards.map((card) => card.id);

    (async () => {
      try {
        const result = await buildNativeReading({
          spreadId: selectedSpreadId as never,
          question,
          cardIds,
          significatorPreference: significatorToPreference(significatorType),
          focus,
          understanding: effectiveUnderstanding,
        });
        if (cancelled || runId !== runIdRef.current) return;
        setReading(result);
        setIsPending(false);
        trackEvent("native_reading_generated", { spreadId: selectedSpreadId, cardCount: cardIds.length });
      } catch {
        if (cancelled || runId !== runIdRef.current) return;
        setError(
          shouldUnderstand
            ? "We couldn't understand your question right now. Please try again."
            : "We couldn't generate this reading right now. Please try again.",
        );
        setIsPending(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // allCards is deliberately not a dependency: only drawn cards matter to the interpretation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    enabled,
    hasCards,
    drawnCards,
    selectedSpreadId,
    question,
    significatorType,
    focus,
    effectiveUnderstandingStatus,
    effectiveUnderstanding,
    shouldUnderstand,
    retryToken,
  ]);

  const retry = useCallback(() => {
    setError(null);
    setRetryToken((token) => token + 1);
  }, []);

  const reset = useCallback(() => {
    runIdRef.current += 1;
    followUpRunIdRef.current += 1;
    setReading(null);
    setUnderstandingState(IDLE_UNDERSTANDING);
    setIsPending(false);
    setError(null);
    setFollowUpReading(null);
    setFollowUpPending(false);
    setFollowUpError(null);
    setFollowUpRetryQuestion(null);
    setFollowUpHistory([]);
  }, []);

  const submitFollowUp = useCallback(
    (followUpQuestion: string) => {
      const trimmed = followUpQuestion.trim();
      if (!reading || !trimmed) return;
      setFollowUpPending(true);
      setFollowUpError(null);
      setFollowUpRetryQuestion(null);
      const runId = ++followUpRunIdRef.current;
      const understanding = effectiveUnderstanding;
      (async () => {
        const shouldUnderstandFollowUp =
          trimmed.length > 0 && selectedSpreadId !== "daily-card";
        try {
          let followUpUnderstanding: QuestionUnderstanding | null = null;
          const originalQuestion = understanding?.normalizedQuestion ?? question;
          if (shouldUnderstandFollowUp) {
            const recentHistory = followUpHistory.slice(-4).map((turn) => `${turn.role === "user" ? "User" : "Reading"}: ${turn.content.slice(0, 600)}`).join("\n");
            const conversationContext = [question !== originalQuestion ? `Original question: ${question}` : null, recentHistory || null]
              .filter(Boolean)
              .join("\n");
            const requested = await requestQuestionUnderstanding(
              trimmed,
              undefined,
              originalQuestion,
              conversationContext || undefined,
            );
            if (requested.source !== "ai") {
              throw new Error("Question understanding unavailable");
            }
            followUpUnderstanding = requested;
          }
          if (runId !== followUpRunIdRef.current) return;
          const result = await buildFollowUpReading({
            spreadId: selectedSpreadId as never,
            question: trimmed,
            originalQuestion: understanding?.normalizedQuestion ?? question,
            originalUnderstanding: understanding,
            cardIds: drawnCards.map((card) => card.id),
            significatorPreference: significatorToPreference(significatorType),
            focus,
            understanding: followUpUnderstanding,
          });
          if (runId !== followUpRunIdRef.current) return;
          setFollowUpReading(result);
          setFollowUpHistory((history) => [
            ...history,
            { role: "user", content: trimmed },
            { role: "assistant", content: result.answer },
          ]);
          setFollowUpPending(false);
          trackEvent("native_followup_generated", { spreadId: selectedSpreadId });
        } catch {
          if (runId !== followUpRunIdRef.current) return;
          setFollowUpError("We couldn't understand this follow-up right now. Please try again.");
          setFollowUpRetryQuestion(trimmed);
          setFollowUpPending(false);
        }
      })();
    },
    [reading, question, drawnCards, selectedSpreadId, significatorType, focus, effectiveUnderstanding, followUpHistory],
  );

  const retryFollowUp = useCallback(() => {
    if (followUpRetryQuestion) submitFollowUp(followUpRetryQuestion);
  }, [followUpRetryQuestion, submitFollowUp]);

  const resetFollowUp = useCallback(() => {
    followUpRunIdRef.current += 1;
    setFollowUpReading(null);
    setFollowUpPending(false);
    setFollowUpError(null);
    setFollowUpRetryQuestion(null);
    setFollowUpHistory([]);
  }, []);

  return {
    reading,
    isPending,
    error,
    retry,
    reset,
    followUpReading,
    followUpPending,
    followUpError,
    retryFollowUp,
    followUpHistory,
    submitFollowUp,
    resetFollowUp,
    understanding:
      understandingMatches && understandingState.status === "ready" ? understandingState.value : null,
  };
}
