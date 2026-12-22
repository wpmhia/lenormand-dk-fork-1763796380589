"use client";

import { useEffect, useMemo, useState } from "react";
import { CardImage } from "@/components/CardImage";
import { CardArtworkButton } from "@/components/CardArtworkButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BreadcrumbNav } from "@/components/BreadcrumbNav";
import { BackLink } from "@/components/BackLink";
import { BackToTop } from "@/components/BackToTop";
import { getCardFaceUrl } from "@/lib/card-assets";
import { getDefinition } from "@/lib/spread-definitions";
import {
  getCardName,
  getPracticeAnalysis,
  PRACTICE_EXERCISES,
  type PracticeAnalysis,
} from "@/lib/learn/practice";
import { useLearningProgressStore } from "@/hooks/useLearningProgress";
import { cn } from "@/lib/utils";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Heart,
  Lightbulb,
  PenLine,
} from "lucide-react";

function PracticeSpread({
  exercise,
  analysis,
  lightboxCards,
}: {
  exercise: (typeof PRACTICE_EXERCISES)[number];
  analysis: PracticeAnalysis;
  lightboxCards: Array<{ id: number; name: string }>;
}) {
  const cards = analysis.facts.cards;
  const spreadId = exercise.spreadId;
  const isGrand = spreadId === "grand-tableau";
  const isPetit = spreadId === "comprehensive";
  const isLine = analysis.facts.layout === "line";

  const gridClass = isGrand
    ? "grid-cols-9 gap-[2px] sm:gap-1"
    : isPetit
      ? "mx-auto max-w-[270px] grid-cols-3 gap-2 sm:max-w-[320px] sm:gap-2.5"
      : analysis.facts.cardCount === 1
        ? "mx-auto max-w-[120px] grid-cols-1"
        : analysis.facts.cardCount === 3
          ? "mx-auto max-w-[270px] grid-cols-3 gap-2 sm:max-w-[330px] sm:gap-3"
          : "grid-cols-5 gap-1.5 sm:gap-2";

  return (
    <div>
      <div className={cn("grid w-full items-start", gridClass)}>
        {cards.map((placed) => {
          const isFocus = analysis.focusPosition === placed.position;
          return (
            <div key={`${placed.cardId}-${placed.position}`} className="min-w-0">
              <CardArtworkButton
                card={{ id: placed.cardId, name: getCardName(placed.cardId) }}
                cards={lightboxCards}
                className={cn(
                  "block w-full overflow-hidden rounded-[3px] text-left",
                  isFocus && "ring-2 ring-primary ring-offset-1 ring-offset-background",
                )}
              >
                <div
                  className={cn(
                    "relative aspect-[2/3] w-full overflow-hidden rounded-[3px] border bg-midnight shadow-elevation-1",
                    isFocus ? "border-primary" : "border-primary/30",
                  )}
                >
                  <CardImage
                    src={getCardFaceUrl(placed.cardId)}
                    alt={`${getCardName(placed.cardId)} Lenormand card, number ${placed.cardId}, position ${placed.position}`}
                    fill
                    className="object-contain"
                    sizes={
                      isGrand
                        ? "(max-width: 640px) 10vw, 74px"
                        : "(max-width: 640px) 28vw, 120px"
                    }
                  />
                </div>
              </CardArtworkButton>
              {!isGrand ? (
                <div className="mt-1.5 text-center">
                  <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-primary/80">
                    {isPetit ? `Position ${placed.position}` : `Card ${placed.position}`}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground sm:text-xs">
                    {getCardName(placed.cardId)}
                  </p>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {isGrand ? (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          {analysis.focusPosition
            ? `Selected focus: ${getCardName(exercise.focusCardId ?? 28)} at position ${analysis.focusPosition} (highlighted).`
            : "All 36 cards in drawn order."}
        </p>
      ) : null}
      {isPetit ? (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Numbering gives position only. The centre is a geometric focal point,
          not a fixed outcome.
        </p>
      ) : null}
      {isLine && analysis.facts.cardCount > 1 ? (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Read the line left to right as one connected whole.
          {analysis.facts.centre
            ? ` Card ${analysis.facts.centre.position} (${analysis.facts.centre.name}) is the focal point.`
            : ""}
        </p>
      ) : null}
    </div>
  );
}

export default function PracticeReadingsPage() {
  const { mounted, exercises, actions } = useLearningProgressStore();
  const [currentExercise, setCurrentExercise] = useState(0);
  const [showInterpretation, setShowInterpretation] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [response, setResponse] = useState("");

  const exercise = PRACTICE_EXERCISES[currentExercise]!;
  const definition = getDefinition(exercise.spreadId);
  const analysis = useMemo(() => getPracticeAnalysis(exercise), [exercise]);
  const lightboxCards = useMemo(
    () =>
      exercise.cardIds.map((cardId) => ({
        id: cardId,
        name: getCardName(cardId),
      })),
    [exercise.cardIds],
  );
  const completedIds = useMemo(
    () =>
      Object.entries(exercises)
        .filter(([, entry]) => entry.completed)
        .map(([id]) => id),
    [exercises],
  );
  const isCompleted = mounted && Boolean(exercises[exercise.id]?.completed);

  useEffect(() => {
    setResponse(exercises[exercise.id]?.response ?? "");
    setShowInterpretation(Boolean(exercises[exercise.id]?.completed));
    setShowHints(false);
    // Load the saved draft/completion when the selected exercise or store load changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id, mounted]);

  const persistResponse = (value: string) => {
    actions.saveExerciseDraft(exercise.id, value);
  };

  const selectExercise = (index: number) => {
    if (response.trim().length > 0) persistResponse(response);
    setCurrentExercise(index);
  };

  const revealInterpretation = () => {
    const next = !showInterpretation;
    setShowInterpretation(next);
    if (next) {
      actions.markExerciseCompleted(exercise.id, response);
    }
  };

  const goPrevious = () => {
    if (currentExercise > 0) {
      if (response.trim().length > 0) persistResponse(response);
      setCurrentExercise((prev) => prev - 1);
    }
  };

  const goNext = () => {
    if (currentExercise < PRACTICE_EXERCISES.length - 1) {
      if (response.trim().length > 0) persistResponse(response);
      setCurrentExercise((prev) => prev + 1);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border/60 bg-card/30">
        <div className="container-narrow py-3">
          <BreadcrumbNav
            items={[
              { name: "Home", url: "/" },
              { name: "Learn", url: "/learn" },
              { name: "Practice Readings", url: "/learn/practice" },
            ]}
          />
        </div>
      </div>

      <div className="container-narrow py-6 md:py-8">
        <header className="mb-6 border-b border-border/60 pb-5">
          <BackLink href="/learn" className="mb-1.5">
            Back to Course
          </BackLink>
          <p className="section-kicker mb-1.5">Practice with Élise</p>
          <h1 className="font-display text-3xl font-medium text-foreground sm:text-4xl">
            Practice readings
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Work through five fictional spreads: a single card, both linear
            sentences, the 3×3 Petit Tableau and the full Grand Tableau. Write
            your own reading first, then compare it with the example.
          </p>
        </header>

        <div className="mb-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="section-kicker mb-1">Practice set</p>
              <p className="text-sm text-muted-foreground">
                Exercise {currentExercise + 1} of {PRACTICE_EXERCISES.length} ·{" "}
                {completedIds.length} completed
              </p>
            </div>
            <div className="w-36">
              <div className="h-2 overflow-hidden rounded-full border border-border/60 bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{
                    width: `${
                      (completedIds.length / PRACTICE_EXERCISES.length) * 100
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>
          <div
            className="segmented grid-cols-5"
            role="group"
            aria-label="Choose practice exercise"
          >
            {PRACTICE_EXERCISES.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectExercise(index)}
                aria-pressed={currentExercise === index}
                className="segmented-item"
                title={item.title}
              >
                {completedIds.includes(item.id) ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : null}
                {index + 1}
              </button>
            ))}
          </div>
        </div>

        <Card className="mb-6 border-border bg-card">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="mb-2 text-2xl">{exercise.title}</CardTitle>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <Badge variant="outline">{definition?.label}</Badge>
                  <span>•</span>
                  <span>{exercise.question}</span>
                </div>
              </div>
              {isCompleted ? (
                <Badge variant="success">
                  <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
                  Completed
                </Badge>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <PracticeSpread
              exercise={exercise}
              analysis={analysis}
              lightboxCards={lightboxCards}
            />

            <div className="interactive-card" data-selected={showHints ? "true" : "false"}>
              <button
                type="button"
                onClick={() => setShowHints(!showHints)}
                aria-expanded={showHints}
                className="focus-ring flex w-full items-center justify-between gap-3 rounded-xl p-4 text-left"
              >
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-warning" aria-hidden="true" />
                  <span className="font-medium text-foreground">Reading hints</span>
                </div>
                {showHints ? (
                  <EyeOff className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                )}
              </button>
              {showHints ? (
                <ul className="space-y-2 border-t border-border/50 px-4 pb-4 pt-3 text-sm text-muted-foreground">
                  {exercise.hints.map((hint) => (
                    <li key={hint} className="flex items-start gap-2">
                      <span className="selection-dot mt-2 shrink-0" aria-hidden="true" />
                      {hint}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div>
              <label
                htmlFor={`practice-response-${exercise.id}`}
                className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground"
              >
                <PenLine className="h-4 w-4 text-primary" aria-hidden="true" />
                Your interpretation (optional)
              </label>
              <textarea
                id={`practice-response-${exercise.id}`}
                value={response}
                onChange={(event) => setResponse(event.target.value)}
                onBlur={(event) => persistResponse(event.target.value)}
                rows={4}
                placeholder="Read the cards and their relationships in your own words before revealing the example…"
                className="form-control min-h-[7rem] w-full resize-y text-sm leading-relaxed"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                Saved on this device. The example stays hidden until you reveal
                it.
              </p>
            </div>

            <div className="interactive-card" data-selected={showInterpretation ? "true" : "false"}>
              <button
                type="button"
                onClick={revealInterpretation}
                aria-expanded={showInterpretation}
                className="focus-ring flex w-full items-center justify-between gap-3 rounded-xl p-4 text-left"
              >
                <div className="flex items-center gap-2">
                  <Heart className="h-5 w-5 text-primary" aria-hidden="true" />
                  <span className="font-medium text-foreground">
                    {isCompleted ? "Review sample interpretation" : "Reveal sample interpretation"}
                  </span>
                </div>
                {showInterpretation ? (
                  <EyeOff className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                )}
              </button>
              {showInterpretation ? (
                <div className="space-y-4 border-t border-border/50 px-4 pb-4 pt-3">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {exercise.sampleInterpretation}
                  </p>
                </div>
              ) : null}
            </div>

            {analysis.notes.length > 0 ? (
              <details
                className="rounded-xl border border-border/60 bg-muted/25 p-4"
                open={analysis.notes.length <= 6}
              >
                <summary className="focus-ring cursor-pointer text-sm font-medium text-foreground">
                  Engine-derived relationship notes ({analysis.notes.length})
                </summary>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  These notes come from the same native engine used in readings.
                  They are contextual interpretations, not source-reviewed pair
                  doctrine.
                </p>
                <div className="mt-3 space-y-3">
                  {analysis.notes.map((note) => (
                    <div
                      key={note.key}
                      className="rounded-lg border border-border/50 bg-card/50 p-3"
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <p className="text-xs font-medium text-foreground">
                          {note.label}
                        </p>
                        <Badge variant="outline" className="text-[10px]">
                          {note.relationLabel}
                        </Badge>
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {note.text}
                      </p>
                    </div>
                  ))}
                </div>
              </details>
            ) : null}

            {analysis.houseNote ? (
              <div className="rounded-xl border border-border/60 bg-muted/25 p-4">
                <p className="mb-1 text-xs font-medium uppercase tracking-[0.14em] text-primary/80">
                  House of the selected focus
                </p>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {analysis.houseNote}
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <div className="flex items-center justify-between gap-3">
          <Button
            variant="outline"
            onClick={goPrevious}
            disabled={currentExercise === 0}
          >
            Previous
          </Button>
          <Button
            onClick={goNext}
            disabled={currentExercise === PRACTICE_EXERCISES.length - 1}
          >
            Next Exercise
          </Button>
        </div>

        <div className="surface-muted mt-8 p-4">
          <h2 className="mb-2 text-sm font-medium text-foreground">How to practice</h2>
          <ol className="list-inside list-decimal space-y-1 text-sm text-muted-foreground">
            <li>Read the question and note the spread shape.</li>
            <li>Look at the drawn cards and their positions.</li>
            <li>Write your own reading, using hints only if needed.</li>
            <li>Reveal the sample interpretation and compare your reasoning.</li>
            <li>Study the relationship notes to see how the spread fits together.</li>
            <li>Complete all five exercises to build confidence.</li>
          </ol>
        </div>
      </div>

      <BackToTop />
    </div>
  );
}
