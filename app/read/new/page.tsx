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
import { useEditorialReading } from "@/hooks/useEditorialReading";
import { useReadingHistory } from "@/hooks/useReadingHistory";
import { useAutoSaveReading } from "@/hooks/useAutoSaveReading";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { useToast } from "@/hooks/use-toast";

import {
  ReadingSetup,
} from "@/components/reading";
import { ClassicAnalysisDisclosure } from "@/components/ClassicAnalysisPanel";
import { ReadingDiagnostics } from "@/components/ReadingDiagnostics";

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
import {
  clearQuestionValidationError,
  previousStep,
  resolveDrawingMethod,
  validateQuestionForReading,
  type DrawingMethod,
  type ReadingStep,
} from "@/lib/reading-flow";

type Step = ReadingStep;
type Method = DrawingMethod | null;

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
  // Optional manual correction available after the reading; never a prerequisite.
  const [focus, setFocus] = useState<{ subject?: import("@/lib/interpretation/schema").QuestionSubject; intent?: import("@/lib/interpretation/schema").QuestionIntent } | null>(null);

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
    understanding: questionUnderstanding,
  } = useNativeReading(
    question,
    drawnCards,
    allCards,
    selectedSpread.id,
    step === "results",
    significatorType,
    focus,
  );

  const {
    editorial,
    isPending: editorialPending,
    diagnostic: editorialDiagnostic,
  } = useEditorialReading({
    reading: nativeReading,
    question,
    drawnCards,
    spreadId: selectedSpread.id,
    significatorPreference: significatorToPreference(significatorType),
    focus,
    understanding: questionUnderstanding,
  });

  const displayReading = useMemo(() => {
    if (!nativeReading) return null;
    if (!editorial) return nativeReading;
    return {
      ...nativeReading,
      answer: editorial.answer,
      reading: editorial.reading,
    };
  }, [nativeReading, editorial]);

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
      setFocus(null);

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

  // Handle back navigation. The selected drawing method survives going back to setup;
  // only an explicit new reading or redraw clears the drawn cards.
  const handleBack = useCallback(() => {
    if (step === "drawing") {
      setStep(previousStep(step));
      setError("");
    } else if (step === "results") {
      setStep(previousStep(step));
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
    setReadingSaved(false);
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
      setReadingSaved(false);
      setStep("results");
    },
    [allCards],
  );

  // Selecting a drawing method only changes the selection; it never navigates.
  const handleMethodChange = useCallback((selectedMethod: DrawingMethod) => {
    setMethod(selectedMethod);
  }, []);

  // The primary action independently validates the question, then advances to the drawing
  // step with the currently selected method (Virtual deck by default).
  const handleContinue = useCallback(() => {
    const validationError = validateQuestionForReading(question);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError("");
    setMethod(resolveDrawingMethod(method));
    setStep("drawing");
  }, [question, method]);

  return (
      <div className="bg-ambience min-h-screen text-foreground">
        <div className="container-narrow relative z-10 pb-10 pt-5 md:pb-14 md:pt-8">
          <div className="mb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                {step !== "setup" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleBack}
                    className="h-9 gap-1.5 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Back
                  </Button>
                )}
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-primary">
                    {step === "setup" ? "New reading" : step === "drawing" ? "Draw your cards" : "Your reading"}
                  </p>
                  <h1 className="font-display text-2xl font-medium leading-tight text-foreground md:text-[2rem]">
                    {step === "setup" ? "Ask the cards" : step === "drawing" ? "Draw the cards" : "New Lenormand Reading"}
                  </h1>
                </div>
              </div>
              {step === "drawing" && (
                <span className="text-xs text-muted-foreground">
                  {selectedSpread.cards} card{selectedSpread.cards !== 1 ? "s" : ""} · {selectedSpread.label}
                </span>
              )}
            </div>
            {step === "setup" && (
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                Ask your question. Let the cards tell their story.
              </p>
            )}
          </div>

          {/* Error Alert */}
          {error && (
            <Alert className="border-destructive/30 bg-destructive/10 mb-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="text-destructive mt-0.5 h-5 w-5 flex-shrink-0" aria-hidden="true" />
                  <AlertDescription className="text-destructive mt-0.5">
                    {error}
                  </AlertDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setError("")}
                  aria-label="Dismiss error"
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
                onQuestionChange={(value) => {
                  setQuestion(value);
                  setFocus(null);
                  setError((current) => clearQuestionValidationError(current));
                }}
                spread={selectedSpread}
                onSpreadChange={setSelectedSpread}
                method={method}
                onMethodChange={handleMethodChange}
                onContinue={handleContinue}
              />
            </div>
          )}

          {/* Step 2: Drawing */}
          {step === "drawing" && (
            <div className="step-enter">
              {method === "virtual" ? (
                <div className="rounded-xl border border-border/70 bg-card/55 p-5 sm:p-7">
                  <div className="mb-5 text-center">
                    <h2 className="font-display text-xl font-medium text-foreground">
                      Draw Virtual Cards
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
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
                <div className="rounded-xl border border-border/70 bg-card/55 p-5 sm:p-7">
                  <div className="mb-5 text-center">
                    <h2 className="font-display text-xl font-medium text-foreground">
                      Enter Your Cards
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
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
              {question.trim() ? (
                <p className="rounded-xl border border-border/50 bg-card/40 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
                  <span className="mr-2 text-[10px] font-medium uppercase tracking-[0.18em] text-primary">Question</span>
                  {question}
                </p>
              ) : null}

              {/* Required reading order: question, drawn cards, answer, reading, actions, follow-up, details. */}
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

              <ErrorBoundary>
                <NativeReadingDisplay
                  reading={displayReading}
                  isPending={nativePending}
                  error={nativeError}
                  editorialEnhanced={Boolean(editorial)}
                  editorialPending={editorialPending}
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
                  focus={focus}
                  onFocusChange={setFocus}
                />
              </ErrorBoundary>

              {/* Traditional meanings and geometry, collapsed by default. */}
              {classicAnalysis && (
                <ErrorBoundary>
                  <div className="rounded-xl border border-border/60 bg-card/50 p-4">
                    <ClassicAnalysisDisclosure analysis={classicAnalysis} />
                  </div>
                </ErrorBoundary>
              )}

              {process.env.NODE_ENV !== "production" ? (
                <ReadingDiagnostics
                  question={question}
                  reading={nativeReading}
                  understanding={questionUnderstanding}
                  editorialDiagnostic={editorialDiagnostic}
                  finalSource={editorial ? "enhanced" : nativeReading ? "native" : "pending"}
                />
              ) : null}

              <div className="flex justify-center pt-1">
                <Button
                  onClick={() => performReset(true)}
                  variant="ghost"
                  size="sm"
                  className="gap-2 rounded-full text-muted-foreground hover:text-foreground"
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
