"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { ReadingViewer } from "@/components/ReadingViewer";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { BackLink } from "@/components/BackLink";
import { XCircle } from "lucide-react";
import { Card as CardType, Reading, ReadingCard } from "@/lib/types";
import { decodeReadingFromUrl, getCardById, getCards } from "@/lib/data";
import { requestInterpretation } from "@/lib/interpretation/client";
import { createModelReading, createStoredModelReading } from "@/lib/interpretation/reading";
import {
  INTERPRETATION_UNAVAILABLE_MESSAGE,
  type ModelReading,
} from "@/lib/interpretation/types";
import { NativeReadingDisplay } from "@/components/NativeReadingDisplay";
import { copyTextToClipboard } from "@/lib/clipboard";
import { CopyForAIButton } from "@/components/CopyForAIButton";
import { ActionInfoTooltip } from "@/components/ActionInfoTooltip";
import { trackEvent } from "@/lib/analytics";
import { getDefinition, type SpreadId } from "@/lib/spread-definitions";
import { DEFAULT_SUBJECT_GENDER, normalizeSubjectGender, type SubjectGender } from "@/lib/subject-gender";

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
  const [subjectGender, setSubjectGender] = useState<SubjectGender>(DEFAULT_SUBJECT_GENDER);
  const [allCards, setAllCards] = useState<CardType[]>(cardsData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const sharedRunIdRef = useRef(0);
  const sharedAbortRef = useRef<AbortController | null>(null);

  // Interpretation result for the shared spread. Stored readings need no provider call.
  const [nativeReading, setNativeReading] = useState<ModelReading | null>(null);
  const [nativePending, setNativePending] = useState(false);
  const [nativeError, setNativeError] = useState<string | null>(null);
  const [nativeAttempted, setNativeAttempted] = useState(false);
  const [storedCompletion, setStoredCompletion] = useState<{
    answer: string;
    reading: string;
    spreadId?: string;
  } | null>(null);
  const storedLoadedRef = useRef(false);

  useEffect(() => {
    storedLoadedRef.current = false;
    sharedRunIdRef.current += 1;
    sharedAbortRef.current?.abort();
    sharedAbortRef.current = null;
    setReading(null);
    setSubjectGender(DEFAULT_SUBJECT_GENDER);
    setError(null);
    setLoading(true);
    setStoredCompletion(null);
    setNativeReading(null);
    setNativeAttempted(false);
    setNativePending(false);
    setNativeError(null);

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
        setSubjectGender(normalizeSubjectGender(decodedData.subjectGender));
        const storedAnswer = decodedData.answer?.trim() ?? "";
        const storedReading = decodedData.reading?.trim() ?? "";
        if (storedAnswer || storedReading) {
          setStoredCompletion({
            answer: storedAnswer,
            reading: storedReading,
            spreadId: decodedData.spreadId,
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

  // A shared link that carries its completed Answer is displayed as saved, with local
  // geometry rebuilt from the cards. No provider call is made.
  useEffect(() => {
    if (!reading || !storedCompletion || storedLoadedRef.current) return;
    storedLoadedRef.current = true;
    const storedSpreadId =
      storedCompletion.spreadId &&
      (["single-card", "sentence-3", "sentence-5", "comprehensive", "grand-tableau"] as string[]).includes(storedCompletion.spreadId) &&
      getDefinition(storedCompletion.spreadId)?.cardCount === reading.cards.length
        ? (storedCompletion.spreadId as SpreadId)
        : null;
    const spreadId = storedSpreadId ?? getSpreadIdFromLayoutType(reading.layoutType);
    if (!spreadId) return;
    setNativeReading(
      createStoredModelReading({
        spreadId,
        cardIds: reading.cards.map((card) => card.id),
        answer: storedCompletion.answer,
        reading: storedCompletion.reading,
      }),
    );
    setNativeAttempted(true);
    setNativePending(false);
  }, [reading, storedCompletion]);

  const startSharedReading = useCallback(async () => {
    if (!reading?.cards?.length) return;
    const spreadId = getSpreadIdFromLayoutType(reading.layoutType);
    if (!spreadId) return;
    const questionText = reading.question?.trim() ?? "";
    if (!questionText) {
      setNativeError("This shared reading has no question to interpret.");
      return;
    }
    sharedAbortRef.current?.abort();
    const controller = new AbortController();
    sharedAbortRef.current = controller;
    const runId = ++sharedRunIdRef.current;
    const isActive = () => runId === sharedRunIdRef.current && !controller.signal.aborted;

    setNativeAttempted(true);
    setNativePending(true);
    setNativeError(null);
    const input = {
      spreadId,
      question: questionText,
      cardIds: reading.cards.map((card) => card.id),
      significatorPreference: "both" as const,
      subjectGender,
    };
    try {
      const result = await requestInterpretation(input, controller.signal);
      if (!isActive()) return;
      setNativeReading(createModelReading(input, result));
    } catch (error) {
      if (!isActive() || (error instanceof Error && error.name === "AbortError")) return;
      setNativeError(INTERPRETATION_UNAVAILABLE_MESSAGE);
    } finally {
      if (sharedAbortRef.current === controller) sharedAbortRef.current = null;
      if (isActive()) setNativePending(false);
    }
  }, [reading, subjectGender]);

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
        />

        {/* Card meanings now accessed via hover on spread cards - removed redundant section */}

        {/* Optional interpretation starts only on the visitor's explicit press. */}
        <div className="mt-5">
          {!nativeAttempted && reading && getSpreadIdFromLayoutType(reading.layoutType) && (
            <Card className="border-border/60 bg-card/50">
              <CardContent className="space-y-5 p-5">
                <div className="flex flex-col gap-6">
                  <CopyForAIButton
                    spreadId={getSpreadIdFromLayoutType(reading.layoutType)!}
                    question={reading.question ?? ""}
                    drawn={reading.cards}
                    significatorPreference="both"
                    subjectGender={subjectGender}
                  />
                  <div className="flex items-center justify-center gap-1 pt-1">
                    <Button
                      variant="outline"
                      onClick={() => {
                        const spreadId = getSpreadIdFromLayoutType(reading.layoutType);
                        if (spreadId) {
                          trackEvent("interpretation_requested", { spreadId });
                        }
                        void startSharedReading();
                      }}
                      className="h-10 text-sm"
                    >
                      Interpret these cards
                    </Button>
                    <ActionInfoTooltip
                      action="Interpret these cards"
                      text="Get a complete Lenormand reading that connects your cards, positions and question into a concise DeepSeek Answer and a native deterministic Reading."
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {(nativePending || nativeReading) && (
            <div className="mt-6">
              <NativeReadingDisplay
                reading={nativeReading}
                isPending={nativePending}
                error={nativeError}
                onRetry={() => startSharedReading()}
                followUpPending={false}
                followUpError={null}
                followUpHistory={[]}
                onFollowUp={() => {}}
                spreadId={getSpreadIdFromLayoutType(reading.layoutType) ?? "sentence-3"}
                question={reading.question ?? ""}
                drawnCards={reading.cards}
                significatorPreference="both"
                subjectGender={subjectGender}
                completionId={null}
                showFollowUp={false}
              />
            </div>
          )}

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
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
