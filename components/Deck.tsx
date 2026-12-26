"use client";

import { useState, useEffect, useRef, useCallback, memo } from "react";
import { Card as CardType } from "@/lib/types";
import { CardBack } from "@/components/CardBack";
import { Button } from "@/components/ui/button";

interface DeckProps {
  cards: CardType[];
  onDraw?: (cards: CardType[]) => void;
  drawCount?: number;
  isProcessing?: boolean;
}

function DeckComponent({
  cards,
  onDraw,
  drawCount = 3,
  isProcessing = false,
}: DeckProps) {
  const [isDrawing, setIsDrawing] = useState(false);
  const drawLockRef = useRef(false);

  const canDraw =
    cards.length >= drawCount && !isDrawing && !isProcessing && !drawLockRef.current;
  const countLabel = `${drawCount} ${drawCount === 1 ? "card" : "cards"}`;

  const drawCards = useCallback(() => {
    if (!canDraw || drawLockRef.current) return;
    drawLockRef.current = true;
    setIsDrawing(true);

    const shuffled = [...cards];
    for (let i = shuffled.length - 1; i > 0; i--) {
      let random = Math.random();
      if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
        const array = new Uint32Array(1);
        crypto.getRandomValues(array);
        random = array[0] / (0xffffffff + 1);
      }
      const j = Math.floor(random * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const drawnCards = shuffled.slice(0, drawCount);
    onDraw?.(drawnCards);
  }, [canDraw, cards, drawCount, onDraw]);

  useEffect(() => {
    return () => {
      drawLockRef.current = false;
    };
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex justify-center">
        <button
          type="button"
          data-testid="virtual-deck-button"
          onClick={drawCards}
          disabled={!canDraw}
          className={`deck-stack relative aspect-[2/3] w-[124px] rounded-lg p-0 transition-[transform,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-[136px] lg:w-[144px] ${
            isDrawing ? "deck-shuffling" : ""
          } ${
            !canDraw
              ? "cursor-not-allowed opacity-60"
              : "cursor-pointer hover:-translate-y-1 hover:shadow-elevation-4 active:translate-y-0"
          }`}
          aria-label={
            isDrawing
              ? `Drawing ${countLabel}...`
              : `Click to draw ${countLabel} from deck of ${cards.length}`
          }
          aria-disabled={!canDraw}
        >
          <span className="deck-stack__layer deck-stack__layer--back" aria-hidden="true" />
          <span className="deck-stack__layer deck-stack__layer--middle" aria-hidden="true" />
          <CardBack className="deck-stack__top h-full w-full rounded-lg shadow-elevation-3" decorative />
          {isDrawing && (
            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-background/35">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          )}
        </button>
      </div>

      <div className="flex flex-col items-center gap-2">
        <Button
          type="button"
          data-testid="draw-action"
          onClick={drawCards}
          disabled={!canDraw}
          loading={isDrawing || isProcessing}
          loadingText={isProcessing ? "Dealing cards…" : `Drawing ${drawCount}…`}
          size="lg"
          className="min-h-[48px] rounded-full px-6"
        >
          Draw {countLabel}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          {canDraw
            ? "Tap the deck or use the button."
            : isProcessing
              ? "Dealing cards…"
              : "Deck empty"}
        </p>
      </div>
    </div>
  );
}

export const Deck = memo(DeckComponent);
