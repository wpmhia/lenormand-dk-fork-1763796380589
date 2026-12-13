"use client";

import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { Deck } from "@/components/Deck";
import { Card as CardType, ReadingCard } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertTriangle, Spade, ArrowLeft } from "lucide-react";
import { getCards } from "@/lib/data";
import { buildClassicAnalysis } from "@/lib/classic-analysis";
import { significatorToPreference } from "@/lib/significator";
import {
  TRADITIONAL_SPREADS,
  COMPREHENSIVE_SPREADS,
  Spread,
  SignificatorType,
} from "@/lib/spreads";
import { useNativeReading } from "@/hooks/useNativeReading";
import { routeQuestion } from "@/lib/interpretation/question-router";
import { SUBJECT_LABELS, INTENT_LABELS } from "@/lib/interpretation/schema";
import type { QuestionIntent, QuestionSubject } from "@/lib/interpretation/schema";
import { useReadingHistory } from "@/hooks/useReadingHistory";
import { useAutoSaveReading } from "@/hooks/useAutoSaveReading";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { useToast } from "@/hooks/use-toast";

import {
  ReadingSetup,
} from "@/components/reading";
import { ClassicAnalysisDisclosure } from "@/components/ClassicAnalysisPanel";

const PhysicalCardInput = dynamic(() =>
  import("@/components/reading").then((mod) => ({ default: mod.PhysicalCardInput })),
  { ssr: false }
);
const ReadingViewer = dynamic(() =>
  import("@/components/ReadingViewer").then((mod) => ({ default: mod.ReadingViewer })),
  { ssr: false }
);
const NativeReadingDisplay = dynamic(() =>
  import("@/components/NativeReadingDisplay").then((mod) => ({ default: mod.NativeReadingDisplay })),
  { ssr: false }
);

import { ErrorBoundary } from "@/components/ErrorBoundary";

type Step = "setup" | "drawing" | "results";
type Method = "virtual" | "physical" | null;

function NewReadingPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Data state
  const [allCards, setAllCards] = useState<CardType[]>([]);
  const [loadingCards, setLoadingCards] = useState(true);
  const [error, setError] = useState("");

  // Flow state
  const [step, setStep] = useState<Step>("setup");
  const [method, setMethod] = useState<Method>("virtual");
  const [question, setQuestion] = useState("");
  const [selectedSpread, setSelectedSpread] = useState<Spread>(
    TRADITIONAL_SPREADS.find((spread) => spread.id === "sentence-5") ?? TRADITIONAL_SPREADS[1],
  );

  // Card state
  const [drawnCards, setDrawnCards] = useState<ReadingCard[]>([]);
  const [drawnCardTypes, setDrawnCardTypes] = useState<CardType[]>([]);

  // Dialog state
  const [lastResetParam, setLastResetParam] = useState<string | null>(null);
  const [readingSaved, setReadingSaved] = useState(false);
  const [significatorType, setSignificatorType] = useState<SignificatorType>("none");
  // Manual reading focus, used when the question cannot be classified automatically.
  const [focus, setFocus] = useState<{ subject: QuestionSubject; intent: QuestionIntent } | null>(null);

  // Native reading: deterministic, generated on this device as soon as the cards are placed.
  const {
    reading: nativeReading,
    isPending: nativePending,
    error: nativeError,
    reset: resetNativeReading,
    followUpReading,
    followUpPending,
    followUpError,
    followUpHistory,
    submitFollowUp,
  } = useNativeReading(
    question,
    drawnCards,
    allCards,
    selectedSpread.id,
    step === "results",
    significatorType,
    focus,
  );

  // What the engine could recognise in the question, shown next to the manual override.
  const recognition = useMemo(() => {
    const analysis = routeQuestion(question);
    return {
      subject: analysis.subject ? SUBJECT_LABELS[analysis.subject] : null,
      intent: analysis.intent ? INTENT_LABELS[analysis.intent] : null,
      understood: analysis.understood,
    };
  }, [question]);

  // Classic analysis: deterministic, computed from the drawn cards and the existing catalogue.
  const classicAnalysis = useMemo(() => {
    if (step !== "results" || drawnCards.length === 0) return null;
    return buildClassicAnalysis(selectedSpread.id as never, question, drawnCards, allCards);
  }, [step, drawnCards, selectedSpread.id, question, allCards]);

  // A random id for the completed spread. It is created the first time these drawn cards are
  // shown and is reused on every later display of the same spread, so repeat visits never count
  // again. A new draw creates a new array, and therefore a new id: two identical spreads each
  // count. The id never encodes the question, cards or spread contents.
  const completionIdRef = useRef<{ cards: unknown; id: string } | null>(null);
  const completionId = useMemo(() => {
    if (step !== "results" || drawnCards.length === 0) return completionIdRef.current?.id ?? null;
    const existing = completionIdRef.current;
    if (existing && existing.cards === drawnCards) return existing.id;
    const random =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    completionIdRef.current = { cards: drawnCards, id: random };
    return random;
    // The intent is identity-tracking of the drawn cards array; extra deps would mint new ids on
    // unrelated input changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, drawnCards]);

  // Reading history
  const { saveReading } = useReadingHistory();
  const { toast } = useToast();
  const { showInstallPrompt } = useInstallPrompt();

  useAutoSaveReading(nativeReading, nativePending, step, drawnCardTypes, readingSaved, question, selectedSpread.label, setReadingSaved);

  // Ask about installing only after a completed reading, once per session, never during
  // the first seconds of page load or before cards exist.
  const installPromptShownRef = useRef(false);
  useEffect(() => {
    if (step === "results" && drawnCardTypes.length > 0 && !installPromptShownRef.current) {
      installPromptShownRef.current = true;
      showInstallPrompt();
    }
  }, [step, drawnCardTypes, showInstallPrompt]);

  // Reset function - defined before effects that use it
  const performReset = useCallback(
    (keepUrlParams = false) => {
      setStep("setup");
      setMethod("virtual");
      setDrawnCards([]);
      setDrawnCardTypes([]);
      setQuestion("");
      setSelectedSpread(TRADITIONAL_SPREADS[1]);
      setError("");
      setReadingSaved(false);
      setSignificatorType("none");

      resetNativeReading();

      if (!keepUrlParams) {
        const newUrl = new URL(window.location.href);
        newUrl.search = "";
        router.replace(newUrl.toString(), { scroll: false });
      }
    },
    [router, resetNativeReading],
  );

  const cards = useMemo(() => getCards(), []);

  // Load cards in useEffect to avoid setState during render
  useEffect(() => {
    if (cards.length > 0) {
      setAllCards(cards);
    } else {
      setError("Failed to load cards. Please try refreshing the page.");
    }
    setLoadingCards(false);
  }, [cards]);

  // Handle reset parameter
  useEffect(() => {
    const resetParam = searchParams.get("reset");
    if (resetParam && resetParam !== lastResetParam) {
      setLastResetParam(resetParam);
      performReset(false);
    }
  }, [searchParams, lastResetParam, performReset]);

  // Handle spread parameter from URL
  useEffect(() => {
    const spreadParam = searchParams.get("spread");
    if (spreadParam) {
      const spread = COMPREHENSIVE_SPREADS.find((s) => s.id === spreadParam);
      if (spread) setSelectedSpread(spread);
    }
  }, [searchParams]);

  // Stable reading object to preserve ReadingViewer memo
  const readingObj = useMemo(() => ({
    id: "temp",
    title: "Your Reading",
    question,
    layoutType: selectedSpread.cards,
    cards: drawnCards,
    slug: "temp",
    isPublic: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  }), [question, selectedSpread.cards, drawnCards]);

  // Handle back navigation. Going back to card entry keeps the drawn cards so a manual
  // Grand Tableau or a virtual draw is not thrown away; only an explicit new reading or
  // redraw clears them.
  const handleBack = useCallback(() => {
    if (step === "drawing") {
      setStep("setup");
      setMethod("virtual");
    } else if (step === "results") {
      setStep("drawing");
      resetNativeReading();
    }
  }, [step, resetNativeReading]);

  // Handle virtual deck draw - simplified, no complex animations
  const handleVirtualDraw = useCallback((cards: CardType[]) => {
    const readingCards = cards.map((card, index) => ({
      id: card.id,
      position: index,
    }));
    setDrawnCardTypes(cards);
    setDrawnCards(readingCards);
    setStep("results");
  }, []);

  // Handle physical card submit
  const handlePhysicalSubmit = useCallback(
    (cards: ReadingCard[]) => {
      const cardTypes = cards
        .map((rc) => allCards.find((c) => c.id === rc.id))
        .filter(Boolean) as CardType[];

      setDrawnCardTypes(cardTypes);
      setDrawnCards(cards);
      setStep("results");
    },
    [allCards],
  );

  // The primary "Draw the Cards" action. Validates the question, then opens the drawing
  // step with the currently selected method.
  const handleMethodChange = useCallback(
    (selectedMethod: "virtual" | "physical") => {
      if (!question.trim()) {
        setError("Please enter a question to guide your reading.");
        return;
      }
      setMethod(selectedMethod);
      setStep("drawing");
    },
    [question],
  );

  return (
      <div className="bg-ambience min-h-screen text-foreground">
        <div className="container-narrow relative z-10 pb-8 pt-4 md:pb-12 md:pt-8">
          {/* Header: a compact strip on setup (the interaction starts high on the page) and
              once cards are in play, so the reading and the Copy for AI action are reached
              without heavy scrolling. */}
          <div className={step === "setup" ? "mb-5 text-center" : "mb-4 text-center"}>
            <h1 className={`relative mb-1.5 font-bold text-foreground ${step === "setup" ? "text-2xl md:text-3xl" : "text-xl md:text-2xl"}`}>
              New Lenormand Reading
            </h1>
            {step === "setup" && (
              <p className="text-sm italic text-muted-foreground md:text-base">
                Ask your question. Let the cards tell their story.
              </p>
            )}

            {/* Back Button */}
            {step !== "setup" && (
              <div className="mt-3 flex justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleBack}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to {step === "drawing" ? "Setup" : "Card Entry"}
                </Button>
              </div>
            )}
          </div>

          {/* Error Alert */}
          {error && (
            <Alert className="border-destructive/30 bg-destructive/10 mb-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="text-destructive mt-0.5 h-5 w-5 flex-shrink-0" />
                  <AlertDescription className="text-destructive-foreground mt-0.5">
                    {error}
                  </AlertDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setError("")}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive/80 h-auto p-1"
                >
                  ✕
                </Button>
              </div>
            </Alert>
          )}

          {/* Step 1: Setup */}
          {step === "setup" && (
            <div className="step-enter">
              <ReadingSetup
                question={question}
                onQuestionChange={setQuestion}
                focus={focus}
                onFocusChange={setFocus}
                recognition={recognition}
                spread={selectedSpread}
                onSpreadChange={setSelectedSpread}
                method={method}
                onMethodChange={handleMethodChange}
                onContinue={() => handleMethodChange(method as "virtual" | "physical")}
              />
            </div>
          )}

          {/* Step 2: Drawing */}
          {step === "drawing" && (
            <div className="step-enter">
              {method === "virtual" ? (
                <div className="rounded-2xl border border-border bg-card p-8 shadow-lg">
                  <div className="mb-6 text-center">
                    <h2 className="relative mb-2 text-2xl font-semibold text-foreground">
                      Draw Virtual Cards
                      <div className="absolute -bottom-1 left-1/2 h-0.5 w-20 -translate-x-1/2 transform rounded-full bg-gradient-to-r from-primary to-primary/60"></div>
                    </h2>
                    <p className="text-muted-foreground">
                      Drawing {selectedSpread.cards} cards from the 36-card Lenormand deck
                    </p>
                  </div>
                  {loadingCards ? (
                    <div className="flex justify-center p-8">
                      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary"></div>
                    </div>
                  ) : (
                    <Deck
                      cards={allCards}
                      drawCount={selectedSpread.cards}
                      onDraw={handleVirtualDraw}
                    />
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-border bg-card p-8 shadow-lg">
                  <div className="mb-6 text-center">
                    <h2 className="relative mb-2 text-2xl font-semibold text-foreground">
                      Enter Your Cards
                      <div className="absolute -bottom-1 left-1/2 h-0.5 w-20 -translate-x-1/2 transform rounded-full bg-gradient-to-r from-primary to-primary/60"></div>
                    </h2>
                    <p className="text-muted-foreground">
                      Enter {selectedSpread.cards} cards from your physical deck
                    </p>
                  </div>
                  <PhysicalCardInput
                    allCards={allCards}
                    targetCount={selectedSpread.cards}
                    onSubmit={handlePhysicalSubmit}
                    initialCards={drawnCards}
                  />
                </div>
              )}
            </div>
          )}

          {/* Step 3: Results */}
          {step === "results" && drawnCards.length > 0 && (
            <div className="step-enter space-y-6">
              {allCards.length > 0 ? (
                <ReadingViewer
                  reading={readingObj}
                  allCards={allCards}
                  spreadId={selectedSpread.id}
                  significatorType={significatorType}
                  onSignificatorChange={setSignificatorType}
                />
              ) : (
                <div className="p-4 text-center text-muted-foreground">
                  Loading cards...
                </div>
              )}

              {/* Native interpretation */}
              <ErrorBoundary>
                <NativeReadingDisplay
                  reading={nativeReading}
                  isPending={nativePending}
                  error={nativeError}
                  followUpReading={followUpReading}
                  followUpPending={followUpPending}
                  followUpError={followUpError}
                  followUpHistory={followUpHistory}
                  onFollowUp={submitFollowUp}
                  spreadId={selectedSpread.id as never}
                  question={question}
                  drawnCards={drawnCards}
                  significatorPreference={significatorToPreference(significatorType)}
                  completionId={completionId}
                />
              </ErrorBoundary>

              {/* Traditional meanings and geometry, collapsed by default. */}
              {classicAnalysis && (
                <ErrorBoundary>
                  <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                    <ClassicAnalysisDisclosure analysis={classicAnalysis} />
                  </div>
                </ErrorBoundary>
              )}

               {/* Start New Reading */}
                <div className="flex justify-center pt-2">
                  <Button
                    onClick={() => performReset(true)}
                    variant="ghost"
                    size="sm"
                    className="gap-2 text-muted-foreground hover:text-foreground"
                 >
                   <Spade className="h-4 w-4" />
                   Start New Reading
                 </Button>
                </div>
              </div>
           )}
        </div>
      </div>
  );
}

export default function NewReadingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
          <div className="text-center">
            <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-b-2 border-primary"></div>
            <p className="text-muted-foreground">Loading your reading...</p>
          </div>
        </div>
      }
    >
      <NewReadingPageContent />
    </Suspense>
  );
}
