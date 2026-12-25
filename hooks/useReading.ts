"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { requestInterpretation } from "@/lib/interpretation/client";
import { createModelReading } from "@/lib/interpretation/reading";
import {
  INTERPRETATION_UNAVAILABLE_MESSAGE,
  normalizeFollowUpContext,
  type InterpretationRequest,
  type ModelReading,
} from "@/lib/interpretation/types";
import type { SignificatorType } from "@/lib/spreads";
import type { SpreadId } from "@/lib/spread-definitions";
import { significatorToPreference } from "@/lib/significator";
import { DEFAULT_SUBJECT_GENDER, type SubjectGender } from "@/lib/subject-gender";
import type { ReadingCard } from "@/lib/types";

export interface FollowUpTurn {
  role: "user" | "assistant";
  content: string;
}

interface UseReadingReturn {
  reading: ModelReading | null;
  isPending: boolean;
  error: string | null;
  retry: () => void;
  reset: () => void;
  followUpPending: boolean;
  followUpError: string | null;
  retryFollowUp: () => void;
  followUpHistory: FollowUpTurn[];
  submitFollowUp: (question: string) => void;
  resetFollowUp: () => void;
}

const READING_ERROR_MESSAGE = INTERPRETATION_UNAVAILABLE_MESSAGE;
const FOLLOW_UP_ERROR_MESSAGE =
  "We couldn't generate this follow-up right now. Please try again.";

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

export function useReading(
  question: string,
  drawnCards: ReadingCard[],
  selectedSpreadId: SpreadId,
  enabled: boolean = true,
  significatorType: SignificatorType = "none",
  subjectGender: SubjectGender = DEFAULT_SUBJECT_GENDER,
): UseReadingReturn {
  const [reading, setReading] = useState<ModelReading | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [followUpPending, setFollowUpPending] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [followUpRetryQuestion, setFollowUpRetryQuestion] = useState<string | null>(null);
  const [followUpHistory, setFollowUpHistory] = useState<FollowUpTurn[]>([]);
  const runIdRef = useRef(0);
  const followUpRunIdRef = useRef(0);
  const followUpControllerRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      runIdRef.current += 1;
      followUpRunIdRef.current += 1;
      followUpControllerRef.current?.abort();
      followUpControllerRef.current = null;
    },
    [],
  );

  const hasCards = drawnCards.length > 0;
  const trimmedQuestion = question.trim();

  useEffect(() => {
    if (!enabled || !hasCards || !trimmedQuestion) {
      setReading(null);
      setError(null);
      setIsPending(false);
      return;
    }
    const runId = ++runIdRef.current;
    const controller = new AbortController();
    let cancelled = false;
    setIsPending(true);
    setError(null);
    setReading(null);
    const input = {
      spreadId: selectedSpreadId,
      question: trimmedQuestion,
      cardIds: drawnCards.map((card) => card.id),
      significatorPreference: significatorToPreference(significatorType),
      subjectGender,
    };

    requestInterpretation(input, controller.signal)
      .then((result) => {
        if (cancelled || runId !== runIdRef.current) return;
        setReading(createModelReading(input, result));
        setIsPending(false);
        trackEvent("native_reading_generated", {
          spreadId: selectedSpreadId,
          cardCount: input.cardIds.length,
        });
      })
      .catch((requestError) => {
        if (cancelled || runId !== runIdRef.current || isAbortError(requestError)) return;
        console.error(
          "[interpretation] client request failed",
          JSON.stringify({
            stage: "interpretation",
            reason:
              requestError instanceof Error && "reason" in requestError
                ? String((requestError as { reason?: unknown }).reason ?? "unknown")
                : "unknown",
            spreadId: selectedSpreadId,
            cardCount: input.cardIds.length,
          }),
        );
        setError(READING_ERROR_MESSAGE);
        setIsPending(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [enabled, hasCards, drawnCards, selectedSpreadId, trimmedQuestion, significatorType, subjectGender, retryToken]);

  const retry = useCallback(() => {
    setError(null);
    setRetryToken((token) => token + 1);
  }, []);

  const reset = useCallback(() => {
    runIdRef.current += 1;
    followUpRunIdRef.current += 1;
    followUpControllerRef.current?.abort();
    followUpControllerRef.current = null;
    setReading(null);
    setIsPending(false);
    setError(null);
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
      followUpControllerRef.current?.abort();
      const controller = new AbortController();
      followUpControllerRef.current = controller;
      const runId = ++followUpRunIdRef.current;
      const priorFollowUps = normalizeFollowUpContext(followUpHistory);
      const input: InterpretationRequest = {
        spreadId: selectedSpreadId,
        question: trimmed,
        originalQuestion: trimmedQuestion,
        cardIds: drawnCards.map((card) => card.id),
        significatorPreference: significatorToPreference(significatorType),
        subjectGender,
        followUps: priorFollowUps,
      };

      requestInterpretation(input, controller.signal)
        .then((result) => {
          if (runId !== followUpRunIdRef.current) return;
          if (followUpControllerRef.current === controller) followUpControllerRef.current = null;
          setFollowUpHistory((history) => [
            ...history,
            { role: "user", content: trimmed },
            { role: "assistant", content: result.answer },
          ]);
          setFollowUpPending(false);
          trackEvent("native_followup_generated", { spreadId: selectedSpreadId });
        })
        .catch((requestError) => {
          if (runId !== followUpRunIdRef.current || isAbortError(requestError)) return;
          if (followUpControllerRef.current === controller) followUpControllerRef.current = null;
          console.error(
            "[interpretation] follow-up request failed",
            JSON.stringify({
              stage: "interpretation-follow-up",
              spreadId: selectedSpreadId,
              cardCount: drawnCards.length,
            }),
          );
          setFollowUpError(FOLLOW_UP_ERROR_MESSAGE);
          setFollowUpRetryQuestion(trimmed);
          setFollowUpPending(false);
        });
    },
    [reading, selectedSpreadId, trimmedQuestion, drawnCards, significatorType, subjectGender, followUpHistory],
  );

  const retryFollowUp = useCallback(() => {
    if (followUpRetryQuestion) submitFollowUp(followUpRetryQuestion);
  }, [followUpRetryQuestion, submitFollowUp]);

  const resetFollowUp = useCallback(() => {
    followUpRunIdRef.current += 1;
    followUpControllerRef.current?.abort();
    followUpControllerRef.current = null;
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
    followUpPending,
    followUpError,
    retryFollowUp,
    followUpHistory,
    submitFollowUp,
    resetFollowUp,
  };
}
