"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { ReadingViewer } from "@/components/ReadingViewer";
import { ClassicAnalysisDisclosure, ClassicAnalysisWithInterpretation } from "@/components/ClassicAnalysisPanel";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { BackLink } from "@/components/BackLink";
import { XCircle } from "lucide-react";
import { Card as CardType, Reading, ReadingCard } from "@/lib/types";
import { decodeReadingFromUrl, getCardById, getCards } from "@/lib/data";
import { buildClassicAnalysis } from "@/lib/classic-analysis";
import type { NativeReading } from "@/lib/interpretation/narrative";
import {
  applyTraditionalReadingFallback,
  executeReadingStage,
  finalizeReadingWithNarrative,
  isAbortError,
} from "@/lib/reading-orchestration";
import { requestResultsNarrativeAttempt } from "@/lib/results-narrative-client";
import {
  QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE,
  createNeutralQuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";
import { requestQuestionUnderstanding } from "@/lib/question-understanding-client";
import { NativeReadingDisplay } from "@/components/NativeReadingDisplay";
import { copyTextToClipboard } from "@/lib/clipboard";
import type { SpreadId } from "@/lib/spread-definitions";

// Map layoutType (number of cards) to primary spread ID
/** The spread for a shared layout, or null when the layout is not a supported spread. */
function getSpreadIdFromLayoutType(layoutType: number): SpreadId | null {
  switch (layoutType) {
    case 1:
      return "single-card";
    case 3:
      return "sentence-3";
    case 5:
      return "sentence-5";
    case 9:
      return "comprehensive";
    case 36:
      return "grand-tableau";
    default:
      return null;
  }
}

export default function SharedReadingClient({ encoded }: { encoded: string }) {
  const cardsData = getCards();
  const [reading, setReading] = useState<Reading | null>(null);
  const [allCards, setAllCards] = useState<CardType[]>(cardsData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const sharedRunIdRef = useRef(0);
  const sharedAbortRef = useRef<AbortController | null>(null);

  // Native interpretation state: the engine runs on this device, so "loading" is one tick.
  const [nativeReading, setNativeReading] = useState<NativeReading | null>(null);
  const [nativePending, setNativePending] = useState(false);
  const [nativeError, setNativeError] = useState<string | null>(null);
  const [nativeAttempted, setNativeAttempted] = useState(false);
  const [nativeDegradedMode, setNativeDegradedMode] = useState(false);
  const [sharedUnderstandingFailed, setSharedUnderstandingFailed] = useState(false);
  const [storedCompletion, setStoredCompletion] = useState<{
    answer: string;
    reading: string;
    answerSource?: "native" | "ai";
    spreadId?: string;
    understanding?: Record<string, unknown>;
  } | null>(null);
  const storedLoadedRef = useRef(false);

  useEffect(() => {
    storedLoadedRef.current = false;
    sharedRunIdRef.current += 1;
    sharedAbortRef.current?.abort();
    sharedAbortRef.current = null;
    setReading(null);
    setError(null);
    setLoading(true);
    setStoredCompletion(null);
    setNativeReading(null);
    setNativeAttempted(false);
    setNativePending(false);
    setNativeError(null);
    setNativeDegradedMode(false);
    setSharedUnderstandingFailed(false);

    let cancelled = false;
    const loadData = async () => {
      try {
        const decodedData = await decodeReadingFromUrl(encoded);
        if (cancelled) return;

        if (
          !decodedData ||
          !decodedData.cards ||
          !decodedData.layoutType ||
          !getSpreadIdFromLayoutType(decodedData.layoutType)
        ) {
          setError("This shared reading link is invalid or has expired.");
          setLoading(false);
          return;
        }

        // Create a complete reading object
        const reading: Reading = {
          id: "shared",
          title: decodedData.title || "Shared Reading",
          question: decodedData.question,
          layoutType: decodedData.layoutType,
          cards: decodedData.cards,
          slug: "shared",
          isPublic: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        setReading(reading);
        const storedAnswer = decodedData.answer?.trim() ?? "";
        const storedReading = decodedData.reading?.trim() ?? "";
        if (storedAnswer || storedReading) {
          setStoredCompletion({
            answer: storedAnswer,
            reading: storedReading,
            answerSource: decodedData.answerSource,
            spreadId: decodedData.spreadId,
            understanding: decodedData.understanding,
          });
          setNativeAttempted(true);
          setNativePending(true);
        }
      } catch (error) {
        if (cancelled) return;
        setError("This shared reading link is invalid or has expired.");
        setLoading(false);
        return;
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadData();
    return () => {
      cancelled = true;
    };
  }, [encoded]);

  // A shared link that already carries its completed native Answer is displayed as stored.
  // Local reconstruction is deterministic and makes no question-understanding or rewrite call.
  useEffect(() => {
    if (!reading || !storedCompletion || storedLoadedRef.current) return;
    storedLoadedRef.current = true;
    const spreadId =
      (storedCompletion.spreadId &&
        (["single-card", "sentence-3", "sentence-5", "comprehensive", "grand-tableau"] as string[]).includes(storedCompletion.spreadId)
        ? (storedCompletion.spreadId as SpreadId)
        : getSpreadIdFromLayoutType(reading.layoutType)) ?? null;
    if (!spreadId) return;
    let cancelled = false;
    const question = reading.question ?? "";
    const understanding = storedCompletion.understanding
      ? (storedCompletion.understanding as never)
      : createNeutralQuestionUnderstanding(question, "shared-stored");
    executeReadingStage(
      {
        spreadId,
        question,
        cardIds: reading.cards.map((card) => card.id),
        understanding,
      },
      {},
    )
      .then((result) => {
        if (cancelled) return;
        setNativeReading({
          ...result,
          answer: storedCompletion.answer || result.answer,
          reading: storedCompletion.reading || result.reading,
          narrativeSource: storedCompletion.answerSource ?? "native",
          answerSource: storedCompletion.answerSource ?? "native",
          explanationSource: "native-deterministic",
          narrativeFallbackReason: null,
        });
        setNativeAttempted(true);
        setNativePending(false);
      })
      .catch(() => {
        if (cancelled) return;
        setNativePending(false);
        setNativeError("We couldn't display this shared reading right now.");
      });
    return () => {
      cancelled = true;
    };
  }, [reading, storedCompletion]);

  // The native interpretation runs on this device from the shared cards. Only a non-blank
  // question calls the question-understanding endpoint; cards and the reading stay local.
  const startSharedReading = useCallback(async (options?: { traditional?: boolean }) => {
    if (!reading?.cards?.length) return;
    const spreadId = getSpreadIdFromLayoutType(reading.layoutType);
    if (!spreadId) return;
    const traditional = options?.traditional === true;
    sharedAbortRef.current?.abort();
    const controller = new AbortController();
    sharedAbortRef.current = controller;
    const runId = ++sharedRunIdRef.current;
    const isActive = () => runId === sharedRunIdRef.current && !controller.signal.aborted;

    setNativeAttempted(true);
    setNativePending(true);
    setNativeError(null);
    setSharedUnderstandingFailed(false);
    setNativeDegradedMode(traditional);
    try {
      const questionText = reading.question?.trim() ?? "";
      const readingQuestion = questionText;
      let understanding = null;
      if (questionText) {
        if (traditional) {
          understanding = createNeutralQuestionUnderstanding(questionText, "traditional-reading");
        } else {
          try {
            understanding = await requestQuestionUnderstanding(questionText, controller.signal);
            if (!understanding || understanding.source !== "ai") {
              throw new Error("Question understanding unavailable");
            }
          } catch (error) {
            if (!isActive() || isAbortError(error)) return;
            setNativeReading(null);
            setSharedUnderstandingFailed(true);
            setNativeError(QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE);
            setNativePending(false);
            return;
          }
        }
      }
      const cardIds = reading.cards.map((card) => card.id);
      const result = await executeReadingStage(
        {
          spreadId,
          question: readingQuestion,
          cardIds,
          understanding,
        },
        { signal: controller.signal },
      );
      if (!isActive()) return;
      const displayed = traditional ? applyTraditionalReadingFallback(result) : result;
      // The plan is available immediately for the in-place card reveal; the final Answer
      // and extended explanation are revealed together once the text rewrite settles.
      setNativeReading(displayed);
      if (questionText && !traditional) {
        try {
          const finalized = await finalizeReadingWithNarrative(
            result,
            requestResultsNarrativeAttempt,
            { signal: controller.signal, isActive },
          );
          if (!isActive()) return;
          setNativeReading(finalized.reading);
        } catch (answerError) {
          if (!isActive() || isAbortError(answerError)) return;
          setNativeReading({
            ...result,
            narrativeSource: "native",
            answerSource: "native",
            explanationSource: "native-deterministic",
            narrativeFallbackReason: "answer-rewrite-failed",
          });
        }
      }
    } catch (error) {
      if (!isActive() || isAbortError(error)) return;
      setNativeError(
        reading.question?.trim()
          ? QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE
          : "We couldn't interpret this spread right now. Please try again.",
      );
    } finally {
      if (sharedAbortRef.current === controller) sharedAbortRef.current = null;
      if (isActive()) setNativePending(false);
    }
  }, [reading]);

  // The classic analysis for the shared spread: deterministic, no model call.
  const sharedClassicAnalysis = useMemo(() => {
    if (!reading?.cards?.length || typeof reading.layoutType !== "number") return null;
    const spreadId = getSpreadIdFromLayoutType(reading.layoutType);
    if (!spreadId) return null;
    return buildClassicAnalysis(spreadId, reading.question ?? "", reading.cards, allCards);
  }, [reading, allCards]);

  // Cleanup on unmount. Re-arm on mount: React strict mode runs this cleanup once during the first
  // mount, which would otherwise leave mountedRef false and silently block the AI request.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sharedRunIdRef.current += 1;
      sharedAbortRef.current?.abort();
      sharedAbortRef.current = null;
    };
  }, []);

  const handleShare = async () => {
    if (typeof window !== "undefined") {
      const copied = await copyTextToClipboard(window.location.href);
      if (!copied) throw new Error("Clipboard unavailable");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center bg-background" aria-busy="true">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent"></div>
      </div>
    );
  }

  if (!reading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-background">
        <div className="max-w-md px-4 text-center">
          <XCircle className="mx-auto mb-4 h-10 w-10 text-muted-foreground" />
          <h1 className="mb-2 font-display text-2xl font-medium text-foreground">Reading Not Found</h1>
          <p className="mb-6 text-sm text-muted-foreground">
            {error || "This shared reading link is invalid or has expired."}
          </p>
          <Button onClick={() => (window.location.href = "/")} className="rounded-full">Go Home</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container-narrow py-6 md:py-10">
        <div className="mb-5">
          <BackLink href="/" className="mb-1.5">
            Back
          </BackLink>
          <h1 className="font-display text-2xl font-medium text-foreground sm:text-3xl">
            Shared reading
          </h1>
          {getSpreadIdFromLayoutType(reading.layoutType) && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              {getSpreadIdFromLayoutType(reading.layoutType) === "single-card" ? "Single Card" : getSpreadIdFromLayoutType(reading.layoutType) === "sentence-3" ? "3-Card Sentence" : getSpreadIdFromLayoutType(reading.layoutType) === "sentence-5" ? "5-Card Sentence" : getSpreadIdFromLayoutType(reading.layoutType) === "comprehensive" ? "Petit Tableau" : "Grand Tableau"}
            </p>
          )}
          {reading.question ? (
            <p className="rr-mask mt-3 max-w-[46rem] font-display text-xl leading-snug text-foreground/95">{reading.question}</p>
          ) : null}
        </div>

        <ReadingViewer
          reading={reading}
          allCards={allCards}
          spreadId={getSpreadIdFromLayoutType(reading.layoutType) ?? undefined}
          showShareButton={true}
          onShare={handleShare}
          showReadingHeader={false}
          significatorType="none"
          onSignificatorChange={() => {}}
          plan={nativeReading?.plan ?? null}
          analysis={nativeReading?.plan.analysis ?? null}
        />

        {/* Card meanings now accessed via hover on spread cards - removed redundant section */}

        {/* Classic analysis and optional interpretation: starts only on the visitor's explicit press */}
        <div className="mt-5">
          {!nativeAttempted && sharedClassicAnalysis && (
            <Card className="border-border/60 bg-card/50">
              <CardContent className="space-y-5 p-5">
                <ClassicAnalysisWithInterpretation
                  analysis={sharedClassicAnalysis}
                  onInterpret={startSharedReading}
                  // Reopening an existing spread must never count it again.
                  countCompletion={false}
                />
              </CardContent>
            </Card>
          )}

          {(nativePending || nativeReading) && (
            <div className="mt-6">
              <NativeReadingDisplay
                reading={nativeReading}
                isPending={nativePending}
                error={null}
                degradedMode={nativeDegradedMode}
                onRetry={() => startSharedReading()}
                followUpReading={null}
                followUpPending={false}
                followUpError={null}
                followUpHistory={[]}
                onFollowUp={() => {}}
                spreadId={getSpreadIdFromLayoutType(reading.layoutType) ?? "sentence-3"}
                question={reading.question ?? ""}
                drawnCards={reading.cards}
                significatorPreference="both"
                completionId={null}
              />
            </div>
          )}

          {nativeReading && sharedClassicAnalysis ? (
            <div className="mt-4">
              <ClassicAnalysisDisclosure analysis={sharedClassicAnalysis} />
            </div>
          ) : null}

          {nativeError && !nativePending && (
            <div className="space-y-4 rounded-xl border border-border/60 bg-card/50 p-6 text-center">
              <div className="font-medium text-foreground">
                We couldn&apos;t interpret this spread
              </div>
              <div className="text-sm text-muted-foreground">{nativeError}</div>
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => reading?.cards && startSharedReading()}>
                  Try Again
                </Button>
                {sharedUnderstandingFailed && (
                  <Button
                    variant="outline"
                    data-testid="continue-traditional-reading"
                    onClick={() => reading?.cards && startSharedReading({ traditional: true })}
                  >
                    Continue with a traditional reading
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
