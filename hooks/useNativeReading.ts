"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { buildNativeReading, buildFollowUpReading, type NativeReading } from "@/lib/interpretation/narrative";
import type { Card as CardType, ReadingCard } from "@/lib/types";
import type { SignificatorType } from "@/lib/spreads";
import type { QuestionIntent, QuestionSubject } from "@/lib/interpretation/schema";
import { significatorToPreference } from "@/lib/significator";
import { trackEvent } from "@/lib/analytics";
import {
  createNeutralQuestionUnderstanding,
  isReliablyNonEnglishQuestion,
  questionNeedsNormalization,
  type QuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";
import { requestQuestionUnderstanding } from "@/lib/question-understanding-client";

export interface FollowUpTurn {
  role: "user" | "assistant";
  content: string;
}

interface UseNativeReadingReturn {
  reading: NativeReading | null;
  isPending: boolean;
  error: string | null;
  reset: () => void;
  followUpReading: NativeReading | null;
  followUpPending: boolean;
  followUpError: string | null;
  followUpHistory: FollowUpTurn[];
  submitFollowUp: (question: string) => void;
  resetFollowUp: () => void;
  /** English-normalised question understanding from the understanding service (or neutral fallback). */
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
  const [followUpReading, setFollowUpReading] = useState<NativeReading | null>(null);
  const [followUpPending, setFollowUpPending] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [followUpHistory, setFollowUpHistory] = useState<FollowUpTurn[]>([]);
  const [understanding, setUnderstanding] = useState<QuestionUnderstanding | null>(null);
  const runIdRef = useRef(0);
  const followUpRunIdRef = useRef(0);

  useEffect(() => {
    if (!enabled || drawnCards.length === 0) {
      setReading(null);
      setUnderstanding(null);
      setIsPending(false);
      return;
    }
    const runId = ++runIdRef.current;
    let cancelled = false;
    const controller = new AbortController();
    setIsPending(true);
    setError(null);
    const cardIds = drawnCards.map((card) => card.id);

    (async () => {
      try {
        // Questions the English rules cannot classify wait for multilingual
        // understanding before native interpretation. Other questions stay fully local.
        let usedUnderstanding: QuestionUnderstanding | null = null;
        if (questionNeedsNormalization(question)) {
          const requested = await requestQuestionUnderstanding(question, controller.signal);
          // If the service is unavailable for an English question, keep the existing native
          // English pipeline as the fallback. Non-English input stays neutral and skips NLP.js.
          usedUnderstanding =
            requested.source === "native-neutral" && !isReliablyNonEnglishQuestion(question)
              ? null
              : requested;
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
        const neutral = isReliablyNonEnglishQuestion(question)
          ? createNeutralQuestionUnderstanding(question, "client-fallback")
          : null;
        try {
          const result = await buildNativeReading({
            spreadId: selectedSpreadId as never,
            question,
            cardIds,
            significatorPreference: significatorToPreference(significatorType),
            focus,
            understanding: neutral,
          });
          if (cancelled || runId !== runIdRef.current) return;
          setUnderstanding(neutral);
          setReading(result);
          setIsPending(false);
        } catch {
          if (cancelled || runId !== runIdRef.current) return;
          setError("The reading could not be interpreted. Please try again.");
          setIsPending(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [enabled, drawnCards, selectedSpreadId, question, significatorType, allCards, focus]);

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
    setFollowUpHistory([]);
  }, []);

  const submitFollowUp = useCallback(
    (followUpQuestion: string) => {
      if (!reading || !followUpQuestion.trim()) return;
      setFollowUpPending(true);
      setFollowUpError(null);
      const runId = ++followUpRunIdRef.current;
      (async () => {
        try {
          let followUpUnderstanding: QuestionUnderstanding | null = null;
          if (questionNeedsNormalization(followUpQuestion)) {
            const requested = await requestQuestionUnderstanding(followUpQuestion);
            followUpUnderstanding =
              requested.source === "native-neutral" && !isReliablyNonEnglishQuestion(followUpQuestion)
                ? null
                : requested;
          }
          if (runId !== followUpRunIdRef.current) return;
          const result = await buildFollowUpReading({
            spreadId: selectedSpreadId as never,
            question: followUpQuestion,
            originalQuestion: understanding?.normalizedQuestion ?? question,
            cardIds: drawnCards.map((card) => card.id),
            significatorPreference: significatorToPreference(significatorType),
            focus,
            understanding: followUpUnderstanding,
          });
          if (runId !== followUpRunIdRef.current) return;
          setFollowUpReading(result);
          setFollowUpHistory((history) => [
            ...history,
            { role: "user", content: followUpQuestion },
            { role: "assistant", content: result.answer },
          ]);
          setFollowUpPending(false);
          trackEvent("native_followup_generated", { spreadId: selectedSpreadId });
        } catch {
          if (runId !== followUpRunIdRef.current) return;
          setFollowUpError("This follow-up could not be interpreted from the drawn cards. You can copy the full reading context for an external assistant instead.");
          setFollowUpPending(false);
        }
      })();
    },
    [reading, question, drawnCards, selectedSpreadId, significatorType, focus, understanding],
  );

  const resetFollowUp = useCallback(() => {
    followUpRunIdRef.current += 1;
    setFollowUpReading(null);
    setFollowUpPending(false);
    setFollowUpError(null);
    setFollowUpHistory([]);
  }, []);

  return {
    reading,
    isPending,
    error,
    reset,
    followUpReading,
    followUpPending,
    followUpError,
    followUpHistory,
    submitFollowUp,
    resetFollowUp,
    understanding,
  };
}
