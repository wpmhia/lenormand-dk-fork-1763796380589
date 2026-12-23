"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import type { NativeReading } from "@/lib/interpretation/narrative";
import {
  applyTraditionalReadingFallback,
  executeReadingStage,
  finalizeReadingWithNarrative,
  isAbortError,
} from "@/lib/reading-orchestration";
import type { ReadingCard } from "@/lib/types";
import type { SignificatorType } from "@/lib/spreads";
import type { SpreadId } from "@/lib/spread-definitions";
import type { QuestionIntent, QuestionSubject } from "@/lib/interpretation/schema";
import { significatorToPreference } from "@/lib/significator";
import { trackEvent } from "@/lib/analytics";
import {
  QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE,
  createNeutralQuestionUnderstanding,
  type QuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";
import {
  QuestionUnderstandingUnavailableError,
  requestQuestionUnderstanding,
} from "@/lib/question-understanding-client";
import { requestResultsNarrativeAttempt } from "@/lib/results-narrative-client";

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
  degradedMode: boolean;
  canContinueTraditional: boolean;
  continueWithTraditionalReading: () => void;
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
type FailureStage = "question-understanding" | "native-interpretation" | null;
const NATIVE_READING_ERROR_MESSAGE = "We couldn't generate this reading right now. Please try again.";
const NATIVE_FOLLOW_UP_ERROR_MESSAGE = "We couldn't generate this follow-up right now. Please try again.";

interface UnderstandingState {
  key: string;
  status: UnderstandingStatus;
  value: QuestionUnderstanding | null;
}

const IDLE_UNDERSTANDING: UnderstandingState = { key: "", status: "idle", value: null };

export function useNativeReading(
  question: string,
  drawnCards: ReadingCard[],
  selectedSpreadId: SpreadId,
  enabled: boolean = true,
  significatorType: SignificatorType = "none",
  focus: { subject?: QuestionSubject; intent?: QuestionIntent } | null = null,
): UseNativeReadingReturn {
  const [reading, setReading] = useState<NativeReading | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorStage, setErrorStage] = useState<FailureStage>(null);
  const [understandingRetryToken, setUnderstandingRetryToken] = useState(0);
  const [readingRetryToken, setReadingRetryToken] = useState(0);
  const [followUpReading, setFollowUpReading] = useState<NativeReading | null>(null);
  const [followUpPending, setFollowUpPending] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [followUpRetryQuestion, setFollowUpRetryQuestion] = useState<string | null>(null);
  const followUpUnderstandingRef = useRef<{ question: string; understanding: QuestionUnderstanding | null } | null>(null);
  const followUpFailureStageRef = useRef<FailureStage>(null);
  const [followUpHistory, setFollowUpHistory] = useState<FollowUpTurn[]>([]);
  const [understandingState, setUnderstandingState] = useState<UnderstandingState>(IDLE_UNDERSTANDING);
  const [degradedMode, setDegradedMode] = useState(false);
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
  const shouldUnderstand =
    question.trim().length > 0 && selectedSpreadId !== "daily-card";

  // Question understanding is reused by question only. Changing the drawn cards, spread,
  // significator or manual focus keeps the validated context and never triggers another request.
  const questionKey = question.trim();

  useEffect(() => {
    if (!enabled || !hasCards) {
      setUnderstandingState(IDLE_UNDERSTANDING);
      return;
    }
    if (!shouldUnderstand || degradedMode) {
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
        const reason =
          requestError instanceof QuestionUnderstandingUnavailableError ? requestError.reason : "unknown";
        const status =
          requestError instanceof QuestionUnderstandingUnavailableError ? requestError.status ?? null : null;
        const failureKind =
          reason === "network-failure"
            ? "transport"
            : reason === "invalid-response"
              ? "contract"
              : "provider";
        console.error(
          "[question-understanding] client request failed",
          JSON.stringify({ stage: "question-understanding", failureKind, reason, status }),
        );
        setUnderstandingState({ key: questionKey, status: "error", value: null });
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [enabled, hasCards, question, questionKey, shouldUnderstand, understandingRetryToken, degradedMode]);

  const understandingMatches = understandingState.key === questionKey;
  const effectiveUnderstandingStatus: UnderstandingStatus = !enabled || !hasCards
    ? "idle"
    : !shouldUnderstand || degradedMode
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
    if (!degradedMode && effectiveUnderstandingStatus === "loading") {
      setReading(null);
      setError(null);
      setErrorStage(null);
      setIsPending(true);
      return;
    }
    if (!degradedMode && effectiveUnderstandingStatus === "error") {
      setReading(null);
      setErrorStage("question-understanding");
      setError(QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE);
      setIsPending(false);
      return;
    }
    if (!degradedMode && shouldUnderstand && !effectiveUnderstanding) {
      setReading(null);
      setError(null);
      setErrorStage(null);
      setIsPending(true);
      return;
    }

    const runId = ++runIdRef.current;
    let cancelled = false;
    const narrativeController = new AbortController();
    setIsPending(true);
    setError(null);
    setErrorStage(null);
    setReading(null);
    const cardIds = drawnCards.map((card) => card.id);
    const significatorPreference = significatorToPreference(significatorType);

    (async () => {
      try {
        const understandingForReading = degradedMode
          ? createNeutralQuestionUnderstanding(question, "traditional-reading")
          : effectiveUnderstanding;
        const nativeResult = await executeReadingStage(
          {
            spreadId: selectedSpreadId,
            question,
            cardIds,
            significatorPreference,
            focus,
            understanding: understandingForReading,
          },
          { signal: narrativeController.signal },
        );
        if (cancelled || runId !== runIdRef.current) return;
        const nativeDisplay = degradedMode
          ? applyTraditionalReadingFallback(nativeResult)
          : nativeResult;
        // The plan is available immediately so the spread can reveal in place, while the
        // native Answer stays internal until answer formulation settles.
        setReading(nativeDisplay);
        setErrorStage(null);
        trackEvent("native_reading_generated", { spreadId: selectedSpreadId, cardCount: cardIds.length });
        if (shouldUnderstand && !degradedMode) {
          try {
            const finalized = await finalizeReadingWithNarrative(
              nativeResult,
              {
                spreadId: selectedSpreadId,
                question,
                cardIds,
                significatorPreference,
                analysis: nativeResult.plan.analysis,
                plan: nativeResult.plan,
              },
              requestResultsNarrativeAttempt,
              {
                signal: narrativeController.signal,
                isActive: () => !cancelled && runId === runIdRef.current,
              },
            );
            if (cancelled || runId !== runIdRef.current) return;
            setReading(finalized.reading);
            setIsPending(false);
          } catch (answerError) {
            if (cancelled || runId !== runIdRef.current || isAbortError(answerError)) return;
            setReading({
              ...nativeResult,
              narrativeSource: "native",
              answerSource: "native",
              explanationSource: "native-deterministic",
              narrativeFallbackReason: "answer-formulation-failed",
            });
            setIsPending(false);
          }
        } else {
          setIsPending(false);
        }
      } catch (nativeError) {
        if (cancelled || runId !== runIdRef.current || isAbortError(nativeError)) return;
        console.error(
          "[native-reading] stage failed",
          JSON.stringify({
            stage: "native-interpretation",
            failureKind: "native-interpretation",
            errorName: nativeError instanceof Error ? nativeError.name : "unknown",
            spreadId: selectedSpreadId,
            cardCount: cardIds.length,
          }),
        );
        setErrorStage("native-interpretation");
        setError(NATIVE_READING_ERROR_MESSAGE);
        setIsPending(false);
      }
    })();

    return () => {
      cancelled = true;
      narrativeController.abort();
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
    degradedMode,
    readingRetryToken,
  ]);

  const retry = useCallback(() => {
    const stage = errorStage;
    setError(null);
    setErrorStage(null);
    if (stage === "question-understanding" || degradedMode) {
      setDegradedMode(false);
      setUnderstandingRetryToken((token) => token + 1);
    } else {
      setReadingRetryToken((token) => token + 1);
    }
  }, [errorStage, degradedMode]);

  const continueWithTraditionalReading = useCallback(() => {
    setDegradedMode(true);
    setError(null);
    setErrorStage(null);
  }, []);

  const reset = useCallback(() => {
    runIdRef.current += 1;
    followUpRunIdRef.current += 1;
    followUpControllerRef.current?.abort();
    followUpControllerRef.current = null;
    setReading(null);
    setUnderstandingState(IDLE_UNDERSTANDING);
    setDegradedMode(false);
    setIsPending(false);
    setError(null);
    setErrorStage(null);
    setFollowUpReading(null);
    setFollowUpPending(false);
    setFollowUpError(null);
    setFollowUpRetryQuestion(null);
    setFollowUpHistory([]);
    followUpUnderstandingRef.current = null;
    followUpFailureStageRef.current = null;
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
      const understanding = effectiveUnderstanding;
      const reuseUnderstanding =
        followUpFailureStageRef.current === "native-interpretation" &&
        followUpUnderstandingRef.current?.question === trimmed;
      (async () => {
        const shouldUnderstandFollowUp = trimmed.length > 0 && selectedSpreadId !== "daily-card";
        let followUpUnderstanding: QuestionUnderstanding | null = reuseUnderstanding
          ? followUpUnderstandingRef.current?.understanding ?? null
          : null;
        if (shouldUnderstandFollowUp && !reuseUnderstanding) {
          try {
            const originalQuestion = understanding?.normalizedQuestion ?? question;
            const recentHistory = followUpHistory
              .slice(-4)
              .map((turn) => `${turn.role === "user" ? "User" : "Reading"}: ${turn.content.slice(0, 600)}`)
              .join("\n");
            const conversationContext = [question !== originalQuestion ? `Original question: ${question}` : null, recentHistory || null]
              .filter(Boolean)
              .join("\n");
            const requested = await requestQuestionUnderstanding(
              trimmed,
              controller.signal,
              originalQuestion,
              conversationContext || undefined,
            );
            if (requested.source !== "ai") {
              throw new Error("Question understanding unavailable");
            }
            followUpUnderstanding = requested;
            followUpUnderstandingRef.current = { question: trimmed, understanding: requested };
          } catch (followUpError) {
            if (runId !== followUpRunIdRef.current) return;
            const reason =
              followUpError instanceof QuestionUnderstandingUnavailableError
                ? followUpError.reason
                : "unknown";
            const status =
              followUpError instanceof QuestionUnderstandingUnavailableError
                ? followUpError.status ?? null
                : null;
            const failureKind =
              reason === "network-failure"
                ? "transport"
                : reason === "invalid-response"
                  ? "contract"
                  : "provider";
            console.error(
              "[question-understanding] follow-up request failed",
              JSON.stringify({ stage: "question-understanding-follow-up", failureKind, reason, status }),
            );
            followUpFailureStageRef.current = "question-understanding";
            setFollowUpError(QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE);
            setFollowUpRetryQuestion(trimmed);
            setFollowUpPending(false);
            return;
          }
        } else if (!shouldUnderstandFollowUp) {
          followUpUnderstanding = null;
        }
        if (runId !== followUpRunIdRef.current) return;
        try {
          const cardIds = drawnCards.map((card) => card.id);
          const significatorPreference = significatorToPreference(significatorType);
          const nativeResult = await executeReadingStage(
            {
              spreadId: selectedSpreadId,
              question: trimmed,
              originalQuestion: understanding?.normalizedQuestion ?? question,
              cardIds,
              significatorPreference,
              focus,
              understanding: followUpUnderstanding,
            },
            { followUp: true, signal: controller.signal },
          );
          if (runId !== followUpRunIdRef.current) return;
          let result = nativeResult;
          if (shouldUnderstandFollowUp) {
            const finalized = await finalizeReadingWithNarrative(
              nativeResult,
              {
                spreadId: selectedSpreadId,
                question: trimmed,
                cardIds,
                significatorPreference,
                analysis: nativeResult.plan.analysis,
                plan: nativeResult.plan,
              },
              requestResultsNarrativeAttempt,
              {
                signal: controller.signal,
                isActive: () => runId === followUpRunIdRef.current,
              },
            );
            if (runId !== followUpRunIdRef.current) return;
            result = finalized.reading;
          }
          if (followUpControllerRef.current === controller) followUpControllerRef.current = null;
          followUpFailureStageRef.current = null;
          setFollowUpReading(result);
          setFollowUpHistory((history) => [
            ...history,
            { role: "user", content: trimmed },
            { role: "assistant", content: result.answer },
          ]);
          setFollowUpPending(false);
          trackEvent("native_followup_generated", { spreadId: selectedSpreadId });
        } catch (followUpNativeError) {
          if (runId !== followUpRunIdRef.current || isAbortError(followUpNativeError)) return;
          console.error(
            "[native-reading] follow-up stage failed",
            JSON.stringify({
              stage: "native-interpretation-follow-up",
              failureKind: "native-interpretation",
              errorName: followUpNativeError instanceof Error ? followUpNativeError.name : "unknown",
              spreadId: selectedSpreadId,
              cardCount: drawnCards.length,
            }),
          );
          followUpFailureStageRef.current = "native-interpretation";
          setFollowUpError(NATIVE_FOLLOW_UP_ERROR_MESSAGE);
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
    followUpControllerRef.current?.abort();
    followUpControllerRef.current = null;
    setFollowUpReading(null);
    setFollowUpPending(false);
    setFollowUpError(null);
    setFollowUpRetryQuestion(null);
    setFollowUpHistory([]);
    followUpUnderstandingRef.current = null;
    followUpFailureStageRef.current = null;
  }, []);

  return {
    reading,
    isPending,
    error,
    retry,
    reset,
    degradedMode,
    canContinueTraditional: errorStage === "question-understanding" && !degradedMode,
    continueWithTraditionalReading,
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
