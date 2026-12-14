"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { buildNativeReading, buildFollowUpReading, type NativeReading } from "@/lib/interpretation/narrative";
import type { Card as CardType, ReadingCard } from "@/lib/types";
import type { SignificatorType } from "@/lib/spreads";
import type { QuestionIntent, QuestionSubject } from "@/lib/interpretation/schema";
import { significatorToPreference } from "@/lib/significator";
import { trackEvent } from "@/lib/analytics";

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
  const runIdRef = useRef(0);

  useEffect(() => {
    if (!enabled || drawnCards.length === 0) {
      setReading(null);
      setIsPending(false);
      return;
    }
    const runId = ++runIdRef.current;
    let cancelled = false;
    setIsPending(true);
    setError(null);
    const cardIds = drawnCards.map((card) => card.id);
    buildNativeReading({
      spreadId: selectedSpreadId as never,
      question,
      cardIds,
      significatorPreference: significatorToPreference(significatorType),
      focus,
    })
      .then((result) => {
        if (cancelled || runId !== runIdRef.current) return;
        setReading(result);
        setIsPending(false);
        trackEvent("native_reading_generated", { spreadId: selectedSpreadId, cardCount: cardIds.length });
      })
      .catch(() => {
        if (cancelled || runId !== runIdRef.current) return;
        setError("The reading could not be interpreted. Please try again.");
        setIsPending(false);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, drawnCards, selectedSpreadId, question, significatorType, allCards, focus]);

  const reset = useCallback(() => {
    runIdRef.current += 1;
    setReading(null);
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
      const runId = ++runIdRef.current;
      buildFollowUpReading({
        spreadId: selectedSpreadId as never,
        question: followUpQuestion,
        originalQuestion: question,
        cardIds: drawnCards.map((card) => card.id),
        significatorPreference: significatorToPreference(significatorType),
        focus,
      })
        .then((result) => {
          if (runId !== runIdRef.current) return;
          setFollowUpReading(result);
          setFollowUpHistory((history) => [
            ...history,
            { role: "user", content: followUpQuestion },
            { role: "assistant", content: result.answer },
          ]);
          setFollowUpPending(false);
          trackEvent("native_followup_generated", { spreadId: selectedSpreadId });
        })
        .catch(() => {
          if (runId !== runIdRef.current) return;
          setFollowUpError("This follow-up could not be interpreted from the drawn cards. You can copy the full reading context for an external assistant instead.");
          setFollowUpPending(false);
        });
    },
    [reading, question, drawnCards, selectedSpreadId, significatorType],
  );

  const resetFollowUp = useCallback(() => {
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
  };
}
