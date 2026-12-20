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
  const [understanding, setUnderstanding] = useState<QuestionUnderstanding | null>(null);
  const runIdRef = useRef(0);
  const followUpRunIdRef = useRef(0);

  useEffect(() => {
    if (!enabled || drawnCards.length === 0) {
      setReading(null);
      setUnderstanding(null);
      setError(null);
      setIsPending(false);
      return;
    }
    const runId = ++runIdRef.current;
    let cancelled = false;
    const controller = new AbortController();
    setIsPending(true);
    setError(null);
    setReading(null);
    setUnderstanding(null);
    const cardIds = drawnCards.map((card) => card.id);

    (async () => {
      const shouldUnderstand =
        question.trim().length > 0 && selectedSpreadId !== "daily-card";
      try {
        // Non-empty questions always get exactly one provider understanding call.
        // Blank questions and the fixed daily-card prompt stay entirely native.
        let usedUnderstanding: QuestionUnderstanding | null = null;
        if (shouldUnderstand) {
          const requested = await requestQuestionUnderstanding(question, controller.signal);
          if (requested.source !== "ai") {
            throw new Error("Question understanding unavailable");
          }
          usedUnderstanding = requested;
        }
        if (cancelled || runId !== runIdRef.current) return;
        const result = await buildNativeReading({
          spreadId: selectedSpreadId as never,
          question,
          cardIds,
          significatorPreference: significatorToPreference(significatorType),
          focus,
          understanding: usedUnderstanding,
        });
        if (cancelled || runId !== runIdRef.current) return;
        setUnderstanding(usedUnderstanding);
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
      controller.abort();
    };
    // allCards is deliberately not a dependency: only drawn cards matter to the interpretation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, drawnCards, selectedSpreadId, question, significatorType, focus, retryToken]);

  const retry = useCallback(() => {
    setError(null);
    setRetryToken((token) => token + 1);
  }, []);

  const reset = useCallback(() => {
    runIdRef.current += 1;
    followUpRunIdRef.current += 1;
    setReading(null);
    setUnderstanding(null);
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
      (async () => {
        const shouldUnderstandFollowUp =
          trimmed.length > 0 && selectedSpreadId !== "daily-card";
        try {
          let followUpUnderstanding: QuestionUnderstanding | null = null;
          const originalQuestion = understanding?.normalizedQuestion ?? question;
          if (shouldUnderstandFollowUp) {
            const requested = await requestQuestionUnderstanding(
              trimmed,
              undefined,
              originalQuestion,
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
    [reading, question, drawnCards, selectedSpreadId, significatorType, focus, understanding],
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
    understanding,
  };
}
