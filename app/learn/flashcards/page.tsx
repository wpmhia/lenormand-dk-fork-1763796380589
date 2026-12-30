"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CardImage } from "@/components/CardImage";
import { CardArtworkButton } from "@/components/CardArtworkButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BreadcrumbNav } from "@/components/BreadcrumbNav";
import { BackLink } from "@/components/BackLink";
import { BackToTop } from "@/components/BackToTop";
import { cn } from "@/lib/utils";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { getCardFaceUrl } from "@/lib/card-assets";
import {
  createFlashcardProgress,
  getFlashcardStats,
  isFlashcardDifficult,
  scheduleFlashcardReview,
  selectFlashcardIds,
  type FlashcardStudyMode,
} from "@/lib/learn/flashcards";
import { readLearningProgress } from "@/lib/learn/progress";
import { useLearningProgressStore } from "@/hooks/useLearningProgress";
import {
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Club,
  Trophy,
  Shuffle,
} from "lucide-react";

const ALL_CARD_IDS = CARD_CATALOG.map((card) => card.id);
const CARD_MAP = new Map(CARD_CATALOG.map((card) => [card.id, card]));

const MODES: Array<{
  id: FlashcardStudyMode;
  label: string;
  description: string;
}> = [
  {
    id: "due",
    label: "Due now",
    description: "New cards and cards whose next review date has arrived.",
  },
  {
    id: "difficult",
    label: "Difficult",
    description: "Cards marked as still learning.",
  },
  {
    id: "all",
    label: "All 36",
    description: "Study the whole deck in deck order.",
  },
];

export default function FlashcardsPage() {
  const { mounted, flashcards, actions } = useLearningProgressStore();
  const [mode, setMode] = useState<FlashcardStudyMode>("due");
  const [queue, setQueue] = useState<number[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [sessionComplete, setSessionComplete] = useState(false);

  const stats = useMemo(
    () => getFlashcardStats(flashcards, ALL_CARD_IDS),
    [flashcards],
  );

  const currentCardId = queue[currentIndex];
  const currentCard = currentCardId ? CARD_MAP.get(currentCardId) : undefined;
  const currentEntry = currentCardId
    ? flashcards[String(currentCardId)]
    : undefined;

  const startSession = useCallback(
    (nextMode: FlashcardStudyMode) => {
      const stored = readLearningProgress();
      setQueue(selectFlashcardIds(nextMode, stored.flashcards, ALL_CARD_IDS));
      setCurrentIndex(0);
      setIsFlipped(false);
      setSessionComplete(false);
    },
    [],
  );

  useEffect(() => {
    if (!mounted) return;
    startSession(mode);
  }, [mounted, mode, startSession]);

  const reviewCard = useCallback(
    (rating: "known" | "learning") => {
      if (!currentCardId) return;
      const storedEntry =
        readLearningProgress().flashcards[String(currentCardId)] ??
        createFlashcardProgress();
      const nextEntry = scheduleFlashcardReview(storedEntry, rating);
      actions.saveFlashcardEntry(currentCardId, nextEntry);
      setIsFlipped(false);
      if (currentIndex + 1 < queue.length) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        setSessionComplete(true);
      }
    },
    [actions, currentCardId, currentIndex, queue.length],
  );

  const markKnown = useCallback(() => {
    reviewCard("known");
  }, [reviewCard]);

  const markLearning = useCallback(() => {
    reviewCard("learning");
  }, [reviewCard]);

  const flipCard = useCallback(() => {
    setIsFlipped((previous) => !previous);
  }, []);

  // Keyboard shortcuts never hijack focused links, buttons, form fields or the card itself.
  useEffect(() => {
    if (!mounted || sessionComplete || !currentCardId) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          'a, button, input, textarea, select, [role="button"], [contenteditable="true"]',
        )
      ) {
        return;
      }

      switch (event.key) {
        case " ":
        case "Enter":
          event.preventDefault();
          flipCard();
          break;
        case "ArrowRight":
          event.preventDefault();
          markKnown();
          break;
        case "ArrowLeft":
          event.preventDefault();
          markLearning();
          break;
        case "ArrowUp":
        case "ArrowDown":
          event.preventDefault();
          if (!isFlipped) setIsFlipped(true);
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    mounted,
    sessionComplete,
    currentCardId,
    isFlipped,
    flipCard,
    markKnown,
    markLearning,
  ]);

  const resetSession = () => {
    startSession(mode);
  };

  const shuffleSession = () => {
    const next = [...queue];
    for (let i = next.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j]!, next[i]!];
    }
    setQueue(next);
    setCurrentIndex(0);
    setIsFlipped(false);
    setSessionComplete(false);
  };

  const selectedMode = MODES.find((item) => item.id === mode) ?? MODES[0]!;

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border/60 bg-card/30">
        <div className="container-narrow py-3">
          <BreadcrumbNav
            items={[
              { name: "Home", url: "/" },
              { name: "Learn", url: "/learn" },
              { name: "Flashcards", url: "/learn/flashcards" },
            ]}
          />
        </div>
      </div>

      <div className="educational-layout lesson-layout container-narrow max-w-3xl py-6 md:py-8">
        <header className="mb-5 border-b border-border/60 pb-4">
          <BackLink href="/learn" className="mb-1.5">
            Back to Course
          </BackLink>
          <p className="section-kicker mb-1.5">Spaced repetition</p>
          <h1 className="font-display text-3xl font-medium text-foreground sm:text-4xl">
            Flashcards
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Review due cards, revisit difficult ones and study all 36. Familiarity
            and the next review date are saved on this device.
          </p>
        </header>

        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border border-border/60 bg-card/45 p-3">
            <p className="text-lg font-semibold tabular-nums text-foreground">
              {mounted ? stats.reviewed : "-"}
            </p>
            <p className="text-[11px] text-muted-foreground">Reviewed</p>
          </div>
          <div className="rounded-lg border border-border/60 bg-card/45 p-3">
            <p className="text-lg font-semibold tabular-nums text-foreground">
              {mounted ? stats.mastered : "-"}
            </p>
            <p className="text-[11px] text-muted-foreground">Mastered</p>
          </div>
          <div className="rounded-lg border border-border/60 bg-card/45 p-3">
            <p className="text-lg font-semibold tabular-nums text-foreground">
              {mounted ? stats.difficult : "-"}
            </p>
            <p className="text-[11px] text-muted-foreground">Difficult</p>
          </div>
          <div className="rounded-lg border border-border/60 bg-card/45 p-3">
            <p className="text-lg font-semibold tabular-nums text-foreground">
              {mounted ? stats.due : "-"}
            </p>
            <p className="text-[11px] text-muted-foreground">Due now</p>
          </div>
        </div>

        <div className="segmented mb-3 grid-cols-3" role="group" aria-label="Flashcard study mode">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              aria-pressed={mode === item.id}
              className="segmented-item"
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="mb-6 text-xs leading-relaxed text-muted-foreground">
          {selectedMode.description}
        </p>

        {!mounted ? (
          <Card className="border-border/60 bg-card/45 p-8 text-center">
            <p className="text-sm text-muted-foreground">Loading saved progress…</p>
          </Card>
        ) : sessionComplete ? (
          <Card className="border-border bg-card p-6 text-center sm:p-8">
            <div className="mb-4 flex justify-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border border-primary/35 bg-primary/15 text-primary">
                <Trophy className="h-8 w-8" aria-hidden="true" />
              </div>
            </div>
            <h2 className="mb-2 font-display text-2xl font-medium text-foreground">
              Session complete
            </h2>
            <p className="mb-5 text-sm text-muted-foreground">
              You worked through {queue.length} card{queue.length === 1 ? "" : "s"} in this session.
            </p>
            <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="status-info p-3">
                <div className="font-display text-2xl font-medium">{stats.reviewed}</div>
                <div className="text-xs">Reviewed</div>
              </div>
              <div className="status-success p-3">
                <div className="font-display text-2xl font-medium">{stats.mastered}</div>
                <div className="text-xs">Mastered</div>
              </div>
              <div className="status-warning p-3">
                <div className="font-display text-2xl font-medium">{stats.difficult}</div>
                <div className="text-xs">Difficult</div>
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/40 p-3 text-foreground">
                <div className="font-display text-2xl font-medium">{stats.due}</div>
                <div className="text-xs">Due now</div>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button onClick={resetSession} className="gap-2">
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Review {selectedMode.label.toLowerCase()} again
              </Button>
              <Button
                variant="outline"
                onClick={() => setMode("all")}
                className="gap-2"
              >
                Study all 36
              </Button>
            </div>
          </Card>
        ) : queue.length === 0 ? (
          <Card className="border-border/60 bg-card/45 p-6 text-center">
            <h2 className="mb-2 font-display text-xl font-medium text-foreground">
              {mode === "due" ? "All caught up" : "No difficult cards"}
            </h2>
            <p className="mx-auto mb-4 max-w-md text-sm leading-relaxed text-muted-foreground">
              {mode === "due"
                ? "No cards are due for review right now. You can still study the full deck or revisit difficult cards."
                : "Cards marked as still learning will appear here. Study all 36 to review the whole deck."}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button onClick={() => setMode("all")} variant="outline">
                Study all 36 cards
              </Button>
              {mode !== "difficult" ? (
                <Button onClick={() => setMode("difficult")} variant="ghost">
                  Review difficult cards
                </Button>
              ) : null}
            </div>
          </Card>
        ) : currentCard ? (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <div>
                Card {currentIndex + 1} of {queue.length}
                {isFlashcardDifficult(currentEntry) ? (
                  <Badge variant="warning" className="ml-2">
                    <Club className="mr-1 h-3 w-3" aria-hidden="true" />
                    Difficult
                  </Badge>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                {stats.mastered > 0 ? (
                  <span className="text-xs">{stats.mastered} mastered</span>
                ) : null}
                {stats.reviewed > 0 ? (
                  <span className="text-xs">{stats.reviewed} reviewed</span>
                ) : null}
              </div>
            </div>

            <div className="mb-6">
              <div
                role="button"
                tabIndex={0}
                aria-label={
                  isFlipped
                    ? `Hide meaning of ${currentCard.name}`
                    : `Reveal meaning of ${currentCard.name}`
                }
                className="focus-ring relative h-80 cursor-pointer rounded-xl sm:h-96"
                onClick={flipCard}
                onKeyDown={(event) => {
                  if (event.key === " " || event.key === "Enter") {
                    event.preventDefault();
                    event.stopPropagation();
                    flipCard();
                  }
                }}
              >
                <div
                  className="relative h-full w-full transition-all duration-500"
                  style={{
                    transformStyle: "preserve-3d",
                    transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
                  }}
                >
                  <Card
                    className="absolute inset-0 flex flex-col items-center justify-center border-2 border-border/70 bg-card/70 p-6"
                    style={{ backfaceVisibility: "hidden" }}
                  >
                    <div className="relative mb-3 aspect-[2/3] w-24 overflow-hidden rounded-[4px] shadow-md sm:w-32">
                      <CardImage
                        src={getCardFaceUrl(currentCard.id)}
                        alt={`${currentCard.name} Lenormand card, number ${currentCard.id}`}
                        fill
                        className="object-contain"
                        sizes="(max-width: 640px) 96px, 128px"
                      />
                    </div>
                    <div className="mb-2 text-sm text-muted-foreground">
                      Card #{currentCard.id}
                    </div>
                    <h2 className="mb-2 text-center font-display text-xl font-medium text-foreground">
                      {currentCard.name}
                    </h2>
                    <div className="flex flex-wrap justify-center gap-2">
                      {currentCard.keywords.map((keyword) => (
                        <Badge key={keyword} variant="secondary">
                          {keyword}
                        </Badge>
                      ))}
                    </div>
                    <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      Click or press Space to reveal meaning
                    </div>
                  </Card>

                  <Card
                    className="absolute inset-0 flex flex-col items-center justify-center border-2 border-selected-border/70 bg-selected p-6 text-selected-foreground shadow-elevation-2"
                    style={{
                      backfaceVisibility: "hidden",
                      transform: "rotateY(180deg)",
                    }}
                  >
                    <div className="relative mb-3 aspect-[2/3] w-24 overflow-hidden rounded-[4px] shadow-md sm:w-32">
                      <CardImage
                        src={getCardFaceUrl(currentCard.id)}
                        alt={`${currentCard.name} Lenormand card, number ${currentCard.id}`}
                        fill
                        className="object-contain"
                        sizes="(max-width: 640px) 96px, 128px"
                      />
                    </div>
                    <h3 className="mb-3 text-lg font-semibold text-foreground">
                      {currentCard.name}
                    </h3>
                    <p className="mb-4 text-center text-base text-muted-foreground">
                      {currentCard.uprightMeaning}
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                      Click or press Space to hide
                    </div>
                  </Card>
                </div>
              </div>
            </div>

            <div className="mb-6 flex justify-center">
              <CardArtworkButton
                card={currentCard}
                cards={CARD_CATALOG}
                ariaLabel={`Enlarge ${currentCard.name} card artwork`}
                className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-full border border-border/60 bg-card/40 px-4 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
              >
                Enlarge artwork
              </CardArtworkButton>
            </div>

            <div className="mb-6 grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                className="h-16 gap-2 border-warning/45 text-warning hover:border-warning/70 hover:bg-warning/10 hover:text-warning"
                onClick={markLearning}
              >
                <XCircle className="h-5 w-5" aria-hidden="true" />
                <span className="flex flex-col items-start">
                  <span className="text-sm">Still Learning</span>
                  <span className="text-xs opacity-75">← Arrow Left</span>
                </span>
              </Button>
              <Button variant="success" className="h-16 gap-2" onClick={markKnown}>
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <span className="flex flex-col items-start">
                  <span className="text-sm">I Know This</span>
                  <span className="text-xs opacity-75">→ Arrow Right</span>
                </span>
              </Button>
            </div>

            <div className="flex items-center justify-between">
              <Button variant="ghost" size="sm" onClick={shuffleSession}>
                <Shuffle className="mr-2 h-4 w-4" aria-hidden="true" />
                Shuffle
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (currentIndex > 0) {
                      setCurrentIndex((prev) => prev - 1);
                      setIsFlipped(false);
                    }
                  }}
                  disabled={currentIndex === 0}
                >
                  Previous
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (currentIndex + 1 < queue.length) {
                      setCurrentIndex((prev) => prev + 1);
                      setIsFlipped(false);
                    } else {
                      setSessionComplete(true);
                    }
                  }}
                >
                  Skip
                </Button>
              </div>
            </div>
          </>
        ) : null}

        <div className="surface-muted lesson-panel p-4">
          <h2 className="mb-2 text-sm font-medium text-foreground">
            Keyboard shortcuts
          </h2>
          <div className="grid grid-cols-1 gap-1.5 text-sm text-muted-foreground sm:grid-cols-2">
            <div>Space / Enter: Flip card</div>
            <div>← Left Arrow: Still learning</div>
            <div>→ Right Arrow: I know this</div>
            <div>↑ / ↓: Reveal meaning</div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground/85">
            Shortcuts are paused while a link, button or form control has focus,
            so normal keyboard navigation keeps working.
          </p>
        </div>

        <div className="mt-4 flex justify-end">
          <Button variant="ghost" size="sm" onClick={resetSession} className="gap-2">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restart this session
          </Button>
        </div>
      </div>

      <BackToTop />
    </div>
  );
}
