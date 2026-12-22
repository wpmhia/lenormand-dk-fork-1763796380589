"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { CardImage } from "@/components/CardImage";
import { CardArtworkButton } from "@/components/CardArtworkButton";
import { CardBack } from "@/components/CardBack";
import { getCardFaceUrl } from "@/lib/card-assets";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { getDailyCardContent } from "@/lib/daily-card-content";
import {
  getDailyCardCache,
  setDailyCardCache,
  drawRandomCardId,
  getTodayDateString,
} from "@/lib/daily-card";
import { reportCompletion } from "@/lib/spread-completion";
import { Card as CardType } from "@/lib/types";
import { cn } from "@/lib/utils";

function createCompletionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

interface DailyCardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cards: CardType[];
}

type ViewState = "draw" | "drawing" | "result";

export function DailyCardModal({
  open,
  onOpenChange,
  cards,
}: DailyCardModalProps) {
  const [viewState, setViewState] = useState<ViewState>("draw");
  const [card, setCard] = useState<CardType | null>(null);
  const [dailyReading, setDailyReading] = useState<{ cardId: number; answer: string; reading: string } | null>(null);
  const drawTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drawResolveRef = useRef<(() => void) | null>(null);
  const drawTokenRef = useRef<symbol | null>(null);
  const completionIdRef = useRef<string | null>(null);
  const completionReportedRef = useRef(false);

  const cancelPendingDraw = () => {
    if (drawTimeoutRef.current) clearTimeout(drawTimeoutRef.current);
    drawTimeoutRef.current = null;
    drawResolveRef.current?.();
    drawResolveRef.current = null;
    drawTokenRef.current = null;
  };

  useEffect(() => () => {
    cancelPendingDraw();
  }, []);

  useEffect(() => {
    if (!open) {
      // Closing mid-"drawing" cancels the pending draw so the day is not marked drawn unseen
      cancelPendingDraw();
      setDailyReading(null);
      completionIdRef.current = null;
      completionReportedRef.current = false;
      return;
    }

    const cached = getDailyCardCache();
    if (cached?.drawn && cached.cardId) {
      const foundCard = cards.find((c) => c.id === cached.cardId);
      if (foundCard) {
        setCard(foundCard);
        setViewState("result");
        return;
      }
    }

    setViewState("draw");
    setCard(null);
    completionIdRef.current = null;
    completionReportedRef.current = false;
  }, [open, cards]);

  // Keep the native daily-card path aligned with the shared daily content source for
  // whichever card is on screen, including a cached card reopened later the same day.
  useEffect(() => {
    if (!open || viewState !== "result" || !card) return;
    if (dailyReading?.cardId === card.id) return;
    let cancelled = false;
    buildNativeReading({
      spreadId: "daily-card",
      question: "What does today hold for me?",
      cardIds: [card.id],
    })
      .then((result) => {
        if (!cancelled) {
          setDailyReading({ cardId: card.id, answer: result.answer, reading: result.reading });
        }
      })
      .catch(() => {
        if (!cancelled) setDailyReading(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, viewState, card, dailyReading?.cardId]);

  // A newly drawn daily card is one completed new spread. Reopening the cached card of the day
  // leaves completionIdRef empty, so refreshes and revisits are never counted again.
  useEffect(() => {
    if (!open || viewState !== "result" || !card) return;
    const completionId = completionIdRef.current;
    if (!completionId || completionReportedRef.current) return;
    completionReportedRef.current = true;
    void reportCompletion(completionId, {
      analytics: { spreadId: "daily-card", cardCount: 1 },
    });
  }, [open, viewState, card]);

  const handleDraw = async () => {
    // Ignore a second tap while the current draw is pending.
    if (drawTokenRef.current) return;
    setViewState("drawing");

    const token = Symbol();
    drawTokenRef.current = token;
    await new Promise<void>((resolve) => {
      drawResolveRef.current = resolve;
      drawTimeoutRef.current = setTimeout(() => {
        drawResolveRef.current = null;
        resolve();
      }, 800);
    });
    drawTimeoutRef.current = null;

    if (drawTokenRef.current !== token) return;

    const cardId = drawRandomCardId();
    const drawnCard = cards.find((c) => c.id === cardId);

    if (!drawnCard) {
      setViewState("draw");
      return;
    }

    drawTokenRef.current = null;
    setDailyReading(null);
    completionIdRef.current = createCompletionId();
    completionReportedRef.current = false;
    setCard(drawnCard);
    setDailyCardCache(cardId);
    setViewState("result");
  };

  const handleClose = () => {
    onOpenChange(false);
  };

  if (!open) return null;

  const content = card ? getDailyCardContent(card.id) : null;

  const renderDrawState = () => (
    <div className="px-6 py-8 text-center sm:px-8 sm:py-10">
      <p className="text-[0.64rem] font-medium uppercase tracking-[0.28em] text-primary/80">
        Your daily card
      </p>
      <DialogTitle className="mt-2 font-display text-3xl font-medium leading-tight text-foreground">
        A card for today
      </DialogTitle>
      <DialogDescription className="mt-1.5 text-xs text-muted-foreground">
        {getTodayDateString()}
      </DialogDescription>

      <button
        type="button"
        onClick={handleDraw}
        className="focus-ring deck-stack relative mx-auto my-7 block rounded-xl transition-transform duration-300 hover:-translate-y-1 hover:scale-[1.02] active:scale-[0.98]"
        aria-label="Draw your daily card"
      >
        <CardBack
          className="w-[138px] rounded-xl shadow-[0_22px_42px_-18px_rgba(0,0,0,0.9)]"
          decorative
        />
      </button>

      <Button
        type="button"
        onClick={handleDraw}
        size="lg"
        className="h-12 w-full max-w-[240px] rounded-full text-sm font-medium"
        data-testid="daily-card-reveal"
      >
        Reveal my card
      </Button>
      <p className="mx-auto mt-3 max-w-[18rem] text-xs leading-5 text-muted-foreground">
        One card for the day. It stays with you in this browser until tomorrow.
      </p>
    </div>
  );

  const renderDrawingState = () => (
    <div className="flex flex-col items-center justify-center gap-5 px-6 py-14 text-center">
      <DialogTitle className="sr-only">Revealing your daily card</DialogTitle>
      <DialogDescription className="sr-only">
        Turning over today&apos;s card.
      </DialogDescription>
      <div className="relative">
        <CardBack className="mx-auto w-[138px] rounded-xl shadow-[0_22px_42px_-18px_rgba(0,0,0,0.9)] motion-safe:animate-pulse" decorative />
      </div>
      <p className="font-display text-lg text-foreground/85" role="status" aria-live="polite">
        Turning the card…
      </p>
    </div>
  );

  const renderResultState = () => {
    if (!card) return null;
    const fallbackReading =
      dailyReading && dailyReading.cardId === card.id
        ? dailyReading.reading || dailyReading.answer
        : "";

    return (
      <div className="p-5 sm:p-7 md:p-8" data-testid="daily-card-result">
        <div className="grid gap-5 sm:grid-cols-[minmax(0,168px)_minmax(0,1fr)] sm:gap-7 md:grid-cols-[minmax(0,188px)_minmax(0,1fr)] md:gap-8">
          <div className="flex flex-col items-center">
            <div className="daily-card-turn w-full max-w-[164px] sm:max-w-[176px] md:max-w-[190px]">
              <CardArtworkButton
                card={card}
                cards={[card]}
                className="relative block w-full rounded-lg"
                ariaLabel={`Enlarge ${card.name} card artwork`}
              >
                <div className="relative aspect-[2/3] overflow-hidden rounded-lg border border-primary/25 bg-midnight shadow-[0_22px_45px_-18px_rgba(0,0,0,0.85),0_0_0_1px_hsl(var(--gold)/0.18)]">
                  <CardImage
                    src={getCardFaceUrl(card.id)}
                    alt={`${card.name} Lenormand card, number ${card.id}`}
                    fill
                    className="object-contain"
                    sizes="(min-width: 768px) 190px, (min-width: 640px) 176px, 164px"
                    priority
                  />
                </div>
              </CardArtworkButton>
            </div>
            <p className="mt-2 hidden text-center text-[0.62rem] uppercase tracking-[0.18em] text-muted-foreground/70 sm:block">
              Tap the card to enlarge
            </p>
          </div>

          <div className="min-w-0 text-center sm:text-left" data-testid="daily-reading">
            <p className="text-[0.64rem] font-medium uppercase tracking-[0.28em] text-primary/80">
              Your daily card · {String(card.id).padStart(2, "0")}
            </p>
            <DialogTitle
              className="mt-2 font-display text-[2rem] font-medium leading-none tracking-[-0.01em] text-ivory sm:text-[2.15rem]"
              data-testid="daily-card-title"
            >
              {content?.title ?? `The ${card.name}`}
            </DialogTitle>
            <DialogDescription
              className="mt-2 font-display text-sm italic text-primary/80"
              data-testid="daily-card-keywords"
            >
              {content?.keywords.join(" · ") ?? card.keywords.slice(0, 3).join(" · ")}
            </DialogDescription>

            {content ? (
              <>
                <p
                  className="mt-5 font-display text-[1.45rem] font-medium italic leading-snug text-foreground sm:text-[1.55rem]"
                  data-testid="daily-card-headline"
                >
                  {content.headline}
                </p>
                <p
                  className="mt-3 text-sm leading-7 text-foreground/85"
                  data-testid="daily-card-interpretation"
                >
                  {content.interpretation}
                </p>
                <div
                  className="mt-5 border-t border-primary/15 pt-4"
                  data-testid="daily-card-focus"
                >
                  <h4 className="text-[0.64rem] font-medium uppercase tracking-[0.22em] text-primary/85">
                    Your focus today
                  </h4>
                  <p className="mt-1.5 font-display text-lg leading-snug text-foreground/95">
                    {content.focus}
                  </p>
                </div>
              </>
            ) : fallbackReading ? (
              <p className="rr-mask mt-5 text-sm leading-7 text-foreground/85">
                {fallbackReading}
              </p>
            ) : null}

            <div className="mt-5 flex justify-center sm:justify-start">
              <Link
                href="/read/new"
                onClick={handleClose}
                className="focus-ring group inline-flex items-center gap-1.5 rounded-md text-sm text-primary/80 transition-colors hover:text-primary"
                data-testid="daily-card-deeper-reading"
              >
                <span className="border-b border-primary/25 pb-0.5">
                  Explore a deeper reading
                </span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        data-testid="daily-card-dialog"
        className={cn(
          "scrollbar-themed daily-card-dialog max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] overflow-y-auto border-primary/20 bg-background p-0 text-foreground shadow-elevation-4",
          viewState === "result"
            ? "max-w-[calc(100vw-1.5rem)] sm:max-w-[min(42rem,calc(100vw-2rem))]"
            : "max-w-[min(25rem,calc(100vw-1.5rem))] sm:max-w-[27rem]",
        )}
      >
        {viewState === "draw" && renderDrawState()}
        {viewState === "drawing" && renderDrawingState()}
        {viewState === "result" && renderResultState()}
      </DialogContent>
    </Dialog>
  );
}
