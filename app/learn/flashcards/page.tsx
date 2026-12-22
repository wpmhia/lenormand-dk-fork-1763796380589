"use client";

import { useState, useCallback, useEffect } from "react";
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
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Club,
  Trophy,
  Shuffle,
} from "lucide-react";

// Flashcards consume the same source-reviewed core meanings as readings and card pages.
const FLASHCARDS = CARD_CATALOG.map((card) => ({
  id: card.id,
  name: `The ${card.name}`,
  keywords: card.keywords.map((keyword) => keyword.charAt(0).toUpperCase() + keyword.slice(1)),
  meaning: card.uprightMeaning,
}));

function getCardImageUrl(cardId: number): string {
  return getCardFaceUrl(cardId);
}

interface FlashcardProgress {
  known: number[];
  learning: number[];
  currentIndex: number;
}

export default function FlashcardsPage() {
  const [cards, setCards] = useState(FLASHCARDS);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [knownCards, setKnownCards] = useState<number[]>([]);
  const [learningCards, setLearningCards] = useState<number[]>([]);
  const [showComplete, setShowComplete] = useState(false);

  const currentCard = cards[currentIndex];
  const progress = ((knownCards.length / FLASHCARDS.length) * 100).toFixed(0);

  // Shuffle cards (Fisher–Yates for a uniform shuffle, matching Deck.tsx)
  const shuffleCards = useCallback(() => {
    const shuffled = [...FLASHCARDS];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    setCards(shuffled);
    setCurrentIndex(0);
    setIsFlipped(false);
  }, []);

  // Next card
  const nextCard = useCallback(() => {
    setIsFlipped(false);
    if (currentIndex < cards.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setShowComplete(true);
    }
  }, [currentIndex, cards.length]);

  // Mark card as known
  const markKnown = useCallback(() => {
    if (!knownCards.includes(currentCard.id)) {
      setKnownCards((prev) => [...prev, currentCard.id]);
      setLearningCards((prev) => prev.filter((id) => id !== currentCard.id));
    }
    nextCard();
  }, [currentCard, knownCards, nextCard]);

  // Mark card as learning
  const markLearning = useCallback(() => {
    if (!learningCards.includes(currentCard.id)) {
      setLearningCards((prev) => [...prev, currentCard.id]);
    }
    setKnownCards((prev) => prev.filter((id) => id !== currentCard.id));
    nextCard();
  }, [currentCard, learningCards, nextCard]);

  // Previous card
  const prevCard = useCallback(() => {
    setIsFlipped(false);
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  }, [currentIndex]);

  // Reset progress
  const resetProgress = useCallback(() => {
    setKnownCards([]);
    setLearningCards([]);
    setCurrentIndex(0);
    setIsFlipped(false);
    setShowComplete(false);
    shuffleCards();
  }, [shuffleCards]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showComplete) return;
      // Never hijack Space/Enter/arrow keys from focused buttons, links or form controls.
      const target = e.target as HTMLElement | null;
      const isActivationKey = e.key === " " || e.key === "Enter";
      if (
        isActivationKey &&
        target?.closest(
          'button, a, input, textarea, select, [role="button"], [contenteditable="true"]',
        )
      ) {
        return;
      }
      
      switch (e.key) {
        case " ":
        case "Enter":
          e.preventDefault();
          setIsFlipped((prev) => !prev);
          break;
        case "ArrowRight":
          e.preventDefault();
          markKnown();
          break;
        case "ArrowLeft":
          e.preventDefault();
          markLearning();
          break;
        case "ArrowUp":
        case "ArrowDown":
          e.preventDefault();
          if (!isFlipped) {
            setIsFlipped(true);
          }
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFlipped, markKnown, markLearning, showComplete]);

  if (showComplete) {
    return (
      <div className="min-h-screen bg-background">
        <div className="border-b border-border bg-card/50 backdrop-blur">
          <div className="container mx-auto max-w-4xl px-4 py-4">
            <BreadcrumbNav
              items={[
                { name: "Home", url: "/" },
                { name: "Learn", url: "/learn" },
                { name: "Flashcards", url: "/learn/flashcards" },
              ]}
            />
          </div>
        </div>

        <div className="container mx-auto max-w-2xl px-4 py-10">
          <BackLink href="/learn" className="mb-3">
            Back to Learn
          </BackLink>
          <Card className="border-border bg-card p-8 text-center">
            <div className="mb-6 flex justify-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full border border-primary/35 bg-primary/15 text-primary">
                <Trophy className="h-10 w-10" aria-hidden="true" />
              </div>
            </div>
            <h1 className="mb-4 font-display text-3xl font-medium text-foreground">
              Deck Complete!
            </h1>
            <p className="mb-6 text-lg text-muted-foreground">
              You&apos;ve reviewed all 36 Lenormand cards
            </p>
            
            <div className="mb-8 grid grid-cols-2 gap-4">
              <div className="status-success p-4">
                <div className="font-display text-3xl font-medium">{knownCards.length}</div>
                <div className="text-sm text-muted-foreground">Cards known</div>
              </div>
              <div className="status-warning p-4">
                <div className="font-display text-3xl font-medium">{learningCards.length}</div>
                <div className="text-sm text-muted-foreground">Still learning</div>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Button onClick={resetProgress} className="gap-2">
                <RotateCcw className="h-4 w-4" />
                Start Over
              </Button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Breadcrumb */}
      <div className="border-b border-border bg-card/50 backdrop-blur">
        <div className="container mx-auto max-w-4xl px-4 py-4">
          <BreadcrumbNav
            items={[
              { name: "Home", url: "/" },
              { name: "Learn", url: "/learn" },
              { name: "Flashcards", url: "/learn/flashcards" },
            ]}
          />
        </div>
      </div>

      <div className="container mx-auto max-w-2xl px-4 py-6">
        <header className="mb-5 border-b border-border/60 pb-4">
          <BackLink href="/learn" className="mb-1.5">
            Back to Course
          </BackLink>
          <p className="section-kicker mb-1.5">Memorization mode</p>
          <h1 className="font-display text-3xl font-medium text-foreground">Flashcards</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Review all 36 core card meanings and mark what you know.
          </p>
        </header>
        {/* Progress */}
        <div className="mb-6 flex items-center justify-between">
          <div className="text-sm text-muted-foreground">
            Card {currentIndex + 1} of {cards.length}
          </div>
          <div className="flex items-center gap-4">
            <div className="text-sm text-muted-foreground">
              {knownCards.length} known · {learningCards.length} learning
            </div>
            <div className="w-32">
              <div className="h-2 rounded-full bg-muted">
                <div
                  className="h-2 rounded-full bg-primary transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Flashcard */}
        <div className="mb-6">
          <div
            role="button"
            tabIndex={0}
            aria-label={isFlipped ? `Hide meaning of ${currentCard.name}` : `Reveal meaning of ${currentCard.name}`}
            className="focus-ring relative h-80 cursor-pointer rounded-xl"
            onClick={() => setIsFlipped(!isFlipped)}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                setIsFlipped((prev) => !prev);
              }
            }}
          >
            <div
              className={cn(
                "relative h-full w-full transition-all duration-500",
                "transform-style-3d",
                isFlipped && "rotate-y-180"
              )}
              style={{
                transformStyle: "preserve-3d",
                transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
              }}
            >
              {/* Front */}
              <Card
                className={cn(
                  "absolute inset-0 flex flex-col items-center justify-center border-2 p-6",
                  "backface-hidden",
                  knownCards.includes(currentCard.id) && "border-success/55 bg-success/10",
                  learningCards.includes(currentCard.id) && "border-warning/55 bg-warning/10"
                )}
                style={{ backfaceVisibility: "hidden" }}
              >
                <CardArtworkButton
                  card={currentCard}
                  cards={[currentCard]}
                  className="relative mb-3 block aspect-[2/3] w-24 overflow-hidden rounded-[4px] shadow-md sm:w-32"
                >
                  <CardImage
                    src={getCardImageUrl(currentCard.id)}
                    alt={`${currentCard.name} Lenormand card, number ${currentCard.id}`}
                    fill
                    className="object-contain"
                    sizes="(max-width: 640px) 96px, 128px"
                  />
                </CardArtworkButton>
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
                  <Eye className="h-4 w-4" />
                  Click or press Space to reveal meaning
                </div>
                {knownCards.includes(currentCard.id) && (
                  <Badge variant="success" className="mt-4">
                    <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
                    Known
                  </Badge>
                )}
                {learningCards.includes(currentCard.id) && (
                  <Badge variant="warning" className="mt-4">
                    <Club className="mr-1 h-3 w-3" aria-hidden="true" />
                    Learning
                  </Badge>
                )}
              </Card>

              {/* Back */}
              <Card
                className="absolute inset-0 flex flex-col items-center justify-center border-2 border-selected-border/70 bg-selected p-6 text-selected-foreground shadow-elevation-2"
                style={{
                  backfaceVisibility: "hidden",
                  transform: "rotateY(180deg)",
                }}
              >
                <CardArtworkButton
                  card={currentCard}
                  cards={[currentCard]}
                  className="relative mb-3 block aspect-[2/3] w-24 overflow-hidden rounded-[4px] shadow-md sm:w-32"
                >
                  <CardImage
                    src={getCardImageUrl(currentCard.id)}
                    alt={`${currentCard.name} Lenormand card, number ${currentCard.id}`}
                    fill
                    className="object-contain"
                    sizes="(max-width: 640px) 96px, 128px"
                  />
                </CardArtworkButton>
                <h3 className="mb-3 text-lg font-semibold text-foreground">
                  {currentCard.name}
                </h3>
                <p className="mb-4 text-center text-base text-muted-foreground">
                  {currentCard.meaning}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {currentCard.keywords.map((keyword) => (
                    <Badge key={keyword} variant="outline">
                      {keyword}
                    </Badge>
                  ))}
                </div>
                <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
                  <EyeOff className="h-4 w-4" />
                  Click or press Space to hide
                </div>
              </Card>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="mb-6 grid grid-cols-2 gap-4">
          <Button
            variant="outline"
            className="h-16 gap-2 border-warning/45 text-warning hover:border-warning/70 hover:bg-warning/10 hover:text-warning"
            onClick={markLearning}
          >
            <XCircle className="h-5 w-5" aria-hidden="true" />
            <div className="flex flex-col items-start">
              <span className="text-sm">Still Learning</span>
              <span className="text-xs opacity-75">← Arrow Left</span>
            </div>
          </Button>
          <Button
            variant="success"
            className="h-16 gap-2"
            onClick={markKnown}
          >
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            <div className="flex flex-col items-start">
              <span className="text-sm">I Know This</span>
              <span className="text-xs opacity-75">→ Arrow Right</span>
            </div>
          </Button>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={shuffleCards}>
            <Shuffle className="mr-2 h-4 w-4" />
            Shuffle
          </Button>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={prevCard}
              disabled={currentIndex === 0}
            >
              Previous
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={nextCard}
            >
              Skip
            </Button>
          </div>
        </div>

        {/* Instructions */}
        <div className="surface-muted mt-8 p-4">
          <h4 className="mb-2 font-medium text-foreground">Keyboard shortcuts</h4>
          <div className="grid grid-cols-2 gap-2 text-sm text-muted-foreground">
            <div>Space / Enter - Flip card</div>
            <div>← Left Arrow - Still learning</div>
            <div>→ Right Arrow - I know this</div>
            <div>↑↓ Arrows - Reveal/Hide</div>
          </div>
        </div>
      </div>

      <BackToTop />
    </div>
  );
}
