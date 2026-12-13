"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { ReadingViewer } from "@/components/ReadingViewer";
import { ClassicAnalysisWithInterpretation } from "@/components/ClassicAnalysisPanel";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { XCircle } from "lucide-react";
import { Card as CardType, Reading, ReadingCard } from "@/lib/types";
import { decodeReadingFromUrl, getCardById, getCards } from "@/lib/data";
import { buildClassicAnalysis } from "@/lib/classic-analysis";
import { buildNativeReading, type NativeReading } from "@/lib/interpretation/narrative";
import { ReadingMarkdown } from "@/lib/reading-parser";
import { AIThinkingIndicator } from "@/components/ui/loading";

interface PageProps {
  params: {
    encoded: string;
  };
}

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

export default function SharedReadingPage({ params }: PageProps) {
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

  useEffect(() => {
    const loadData = async () => {
      try {
        const decodedData = await decodeReadingFromUrl(params.encoded);

        if (!decodedData || !decodedData.cards || !decodedData.layoutType) {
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
  }, [params.encoded]);

  // The native interpretation runs on this device from the shared cards; nothing is fetched.
  const startSharedReading = useCallback(async () => {
    if (!reading?.cards?.length) return;
    const spreadId = getSpreadIdFromLayoutType(reading.layoutType);
    if (!spreadId) return;
    setNativeAttempted(true);
    setNativePending(true);
    setNativeError(null);
    try {
      const result = await buildNativeReading({
        spreadId: spreadId as never,
        question: reading.question ?? "",
        cardIds: reading.cards.map((card) => card.id),
      });
      setNativeReading(result);
    } catch {
      setNativeError("The reading could not be interpreted. Please try again.");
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
      try {
        await navigator.clipboard.writeText(window.location.href);
      } catch (err) {
        // Clipboard is best-effort - silently fail
      }
    }
  };

  if (loading) {
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-background"
        aria-busy="true"
      >
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!reading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="max-w-md px-4 text-center">
          <XCircle className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <h1 className="mb-2 text-2xl font-bold text-foreground">
            Reading Not Found
          </h1>
          <p className="mb-6 text-muted-foreground">
            {error || "This shared reading link is invalid or has expired."}
          </p>
          <Button onClick={() => (window.location.href = "/")}>Go Home</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-6xl px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">
            Shared Lenormand Reading
          </h1>
          <p className="text-muted-foreground">{reading.title}</p>
        </div>

        <ReadingViewer
          reading={reading}
          allCards={allCards}
          showShareButton={true}
          onShare={handleShare}
          showReadingHeader={false}
          significatorType="none"
          onSignificatorChange={() => {}}
        />

        {/* Card meanings now accessed via hover on spread cards - removed redundant section */}

        {/* Classic analysis and optional AI: AI starts only on the visitor's explicit press */}
        <div className="mt-6">
          {!nativeAttempted && sharedClassicAnalysis && (
            <Card>
              <CardContent className="space-y-6 p-6">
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
            <Card>
              <CardContent className="space-y-6 p-6">
                <section aria-label="Answer">
                  <h2 className="mb-2 text-lg font-semibold text-foreground">Answer</h2>
                  <ReadingMarkdown>{nativeReading.answer}</ReadingMarkdown>
                </section>
                <section aria-label="Your reading">
                  <h2 className="mb-2 text-lg font-semibold text-foreground">Your reading</h2>
                  <ReadingMarkdown>{nativeReading.reading}</ReadingMarkdown>
                </section>
              </CardContent>
            </Card>
          )}

          {nativeError && !nativePending && (
            <div className="space-y-4 rounded-lg border border-border bg-card p-6 text-center">
              <div className="font-medium text-foreground">
                We couldn&apos;t interpret this spread
              </div>
              <div className="text-sm text-muted-foreground">{nativeError}</div>
              <Button onClick={() => reading?.cards && startSharedReading()}>
                Try Again
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
