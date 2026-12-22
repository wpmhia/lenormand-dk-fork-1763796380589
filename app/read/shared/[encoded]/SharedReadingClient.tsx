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
import { applyResultsNarrative, buildNativeReading, type NativeReading } from "@/lib/interpretation/narrative";
import { requestResultsNarrativeAttempt } from "@/lib/results-narrative-client";
import {
  QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE,
  createNeutralQuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";
import { requestQuestionUnderstanding } from "@/lib/question-understanding-client";
import { AIThinkingIndicator } from "@/components/ui/loading";
import { NativeReadingDisplay } from "@/components/NativeReadingDisplay";
import { copyTextToClipboard } from "@/lib/clipboard";

// Map layoutType (number of cards) to primary spread ID
/** The spread for a shared layout, or null when the layout is not a supported spread. */
function getSpreadIdFromLayoutType(layoutType: number): string | null {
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

  // Native interpretation state: the engine runs on this device, so "loading" is one tick.
  const [nativeReading, setNativeReading] = useState<NativeReading | null>(null);
  const [nativePending, setNativePending] = useState(false);
  const [nativeError, setNativeError] = useState<string | null>(null);
  const [nativeAttempted, setNativeAttempted] = useState(false);
  const [nativeDegradedMode, setNativeDegradedMode] = useState(false);
  const [sharedUnderstandingFailed, setSharedUnderstandingFailed] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      try {
        const decodedData = await decodeReadingFromUrl(encoded);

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
      } catch (error) {
        setError("This shared reading link is invalid or has expired.");
        setLoading(false);
        return;
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [encoded]);

  // The native interpretation runs on this device from the shared cards. Only a non-blank
  // question calls the question-understanding endpoint; cards and the reading stay local.
  const startSharedReading = useCallback(async (options?: { traditional?: boolean }) => {
    if (!reading?.cards?.length) return;
    const spreadId = getSpreadIdFromLayoutType(reading.layoutType);
    if (!spreadId) return;
    const traditional = options?.traditional === true;
    setNativeAttempted(true);
    setNativePending(true);
    setNativeError(null);
    setSharedUnderstandingFailed(false);
    setNativeDegradedMode(traditional);
    try {
      const questionText = reading.question?.trim() ?? "";
      let understanding = null;
      if (questionText) {
        if (traditional) {
          understanding = createNeutralQuestionUnderstanding(questionText, "traditional-reading");
        } else {
          try {
            understanding = await requestQuestionUnderstanding(questionText);
            if (!understanding || understanding.source !== "ai") {
              throw new Error("Question understanding unavailable");
            }
          } catch {
            setNativeReading(null);
            setSharedUnderstandingFailed(true);
            setNativeError(QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE);
            setNativePending(false);
            return;
          }
        }
      }
      const result = await buildNativeReading({
        spreadId: spreadId as never,
        question: reading.question ?? "",
        cardIds: reading.cards.map((card) => card.id),
        understanding,
      });
      let displayed = result;
      if (questionText && !traditional) {
        const attempt = await requestResultsNarrativeAttempt({
          spreadId: spreadId as never,
          question: questionText,
          cardIds: reading.cards.map((card) => card.id),
          analysis: result.plan.analysis,
          plan: result.plan,
        });
        displayed = attempt.narrative
          ? applyResultsNarrative(result, attempt.narrative)
          : {
              ...result,
              narrativeSource: "native" as const,
              narrativeFallbackReason: attempt.fallbackReason ?? "narrative-unavailable",
              technical: [
                ...result.technical,
                `Narrative renderer fallback: ${attempt.fallbackReason ?? "narrative-unavailable"}.`,
              ],
            };
      } else if (traditional) {
        displayed = {
          ...result,
          narrativeSource: "native" as const,
          narrativeFallbackReason: "question-understanding-unavailable",
          technical: [
            ...result.technical,
            "Degraded mode: traditional question-independent reading; question understanding unavailable.",
          ],
        };
      }
      setNativeReading(displayed);
    } catch {
      setNativeError(
        reading.question?.trim()
          ? QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE
          : "We couldn't interpret this spread right now. Please try again.",
      );
    } finally {
      setNativePending(false);
    }
  }, [reading]);

  // The classic analysis for the shared spread: deterministic, no model call.
  const sharedClassicAnalysis = useMemo(() => {
    if (!reading?.cards?.length || typeof reading.layoutType !== "number") return null;
    const spreadId = getSpreadIdFromLayoutType(reading.layoutType);
    if (!spreadId) return null;
    return buildClassicAnalysis(spreadId as never, reading.question ?? "", reading.cards, allCards);
  }, [reading, allCards]);

  // Cleanup on unmount. Re-arm on mount: React strict mode runs this cleanup once during the first
  // mount, which would otherwise leave mountedRef false and silently block the AI request.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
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

          {nativePending && (
            <AIThinkingIndicator
              message="Reading the cards..."
              subtext="The spread is being interpreted on your device"
            />
          )}

          {nativeReading && (
            <div className="mt-6">
              <NativeReadingDisplay
                reading={nativeReading}
                isPending={false}
                error={null}
                degradedMode={nativeDegradedMode}
                onRetry={() => startSharedReading()}
                followUpReading={null}
                followUpPending={false}
                followUpError={null}
                followUpHistory={[]}
                onFollowUp={() => {}}
                spreadId={(getSpreadIdFromLayoutType(reading.layoutType) ?? "sentence-3") as never}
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
