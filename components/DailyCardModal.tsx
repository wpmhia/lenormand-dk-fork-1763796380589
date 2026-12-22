"use client";

import { useState, useEffect, useRef } from "react";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { CardImage } from "@/components/CardImage";
import { CardArtworkButton } from "@/components/CardArtworkButton";
import { CardBack } from "@/components/CardBack";
import { getCardFaceUrl } from "@/lib/card-assets";
import Link from "next/link";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import {
  getDailyCardCache,
  setDailyCardCache,
  drawRandomCardId,
  getTodayDateString,
} from "@/lib/daily-card";
import { reportCompletion } from "@/lib/spread-completion";
import { Card as CardType } from "@/lib/types";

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

  // Generate the local reading for whichever card is on screen, including a cached card
  // reopened later the same day.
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

  const renderDrawState = () => (
    <div className="space-y-6 p-8 text-center">
      <div>
        <p className="text-sm font-medium text-muted-foreground">
          {getTodayDateString()}
        </p>
        <h3 className="mt-1 font-display text-2xl font-medium text-foreground">
          Your daily card
        </h3>
      </div>

      <button
        onClick={handleDraw}
        className="focus-ring deck-stack relative mx-auto block rounded-lg transition-transform duration-300 hover:scale-[1.03] active:scale-[0.98]"
        aria-label="Draw your daily card"
      >
        <CardBack
          className="w-[140px] rounded-lg shadow-2xl shadow-primary/20"
          decorative
        />
      </button>

      <p className="text-xs text-muted-foreground">Tap the deck to draw</p>
    </div>
  );

  const renderDrawingState = () => (
    <div className="flex items-center justify-center p-16">
      <div className="space-y-4 text-center">
        <div className="relative">
          <CardBack className="mx-auto w-[140px] animate-pulse rounded-lg" decorative />
        </div>
        <p className="animate-pulse text-sm text-muted-foreground">
          Drawing…
        </p>
      </div>
    </div>
  );

  const renderResultState = () => {
    if (!card) return null;

    return (
      <div className="space-y-4 p-5 sm:p-6">
        <div className="text-center">
          <p className="text-xs font-medium text-muted-foreground">
            {getTodayDateString()}
          </p>
        </div>

        <CardArtworkButton
          card={card}
          cards={[card]}
          className="card-reveal relative mx-auto block w-32 rounded-md sm:w-40"
        >
          <div className="relative aspect-[2/3] overflow-hidden rounded-md shadow-elevation-3 shadow-primary/10">
            <CardImage
              src={getCardFaceUrl(card.id)}
              alt={`${card.name} Lenormand card, number ${card.id}`}
              fill
              className="object-contain"
              sizes="(max-width: 640px) 128px, 160px"
              priority
            />
          </div>
        </CardArtworkButton>

        <div className="text-center">
          <h3 className="font-display text-2xl font-medium text-foreground">{card.name}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {card.keywords.slice(0, 2).join(" · ")}
          </p>
        </div>

        <p className="rr-mask text-sm leading-relaxed text-foreground/90">
          {card.meaning?.general}
        </p>

        {dailyReading && dailyReading.cardId === card.id && (
          <div className="rr-mask space-y-1.5 border-t border-border/40 pt-3" data-testid="daily-reading">
            <h4 className="text-xs font-medium text-primary">Today</h4>
            <div className="text-sm leading-relaxed text-foreground/90">
              {dailyReading.reading || dailyReading.answer}
            </div>
          </div>
        )}

        <Link href="/read/new" onClick={handleClose}>
          <Button className="h-10 w-full gap-1.5 text-sm" size="sm">
            Full Reading
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="scrollbar-themed max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-sm overflow-y-auto border-border/70 bg-card p-0 sm:max-w-md">
        {viewState === "draw" && renderDrawState()}
        {viewState === "drawing" && renderDrawingState()}
        {viewState === "result" && renderResultState()}
      </DialogContent>
    </Dialog>
  );
}
