"use client";

import { useState, useEffect, useRef, useCallback, memo } from "react";
import { Card as CardType } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Play } from "lucide-react";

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
  const drawTimeoutRef = useRef<number | null>(null);

  const canDraw = cards.length >= drawCount && !isDrawing && !isProcessing;

  const drawCards = useCallback(() => {
    if (!canDraw) return;
    setIsDrawing(true);

    const shuffled = [...cards];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const array = new Uint32Array(1);
      crypto.getRandomValues(array);
      const j = Math.floor((array[0] / (0xffffffff + 1)) * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const drawnCards = shuffled.slice(0, drawCount);

    if (drawTimeoutRef.current) clearTimeout(drawTimeoutRef.current);
    drawTimeoutRef.current = window.setTimeout(() => {
      setIsDrawing(false);
      onDraw?.(drawnCards);
    }, 450);
  }, [canDraw, cards, drawCount, onDraw]);

  useEffect(() => {
    return () => {
      if (drawTimeoutRef.current) clearTimeout(drawTimeoutRef.current);
    };
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex justify-center">
        <button
          onClick={drawCards}
          disabled={!canDraw}
          className={`relative h-[168px] w-[116px] rounded-xl p-0 transition-[transform,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
            !canDraw
              ? "cursor-not-allowed opacity-60"
              : "cursor-pointer hover:-translate-y-1 hover:shadow-elevation-4 active:translate-y-0"
          }`}
          aria-label={
            isDrawing
              ? "Drawing cards..."
              : `Click to draw ${drawCount} cards from deck of ${cards.length}`
          }
          aria-disabled={!canDraw}
        >
          <div
            className="lenormand-card h-full w-full overflow-hidden !rounded-xl shadow-elevation-3"
            style={{
              backgroundImage: "url(/images/card-back.png)",
              backgroundSize: "cover",
              backgroundPosition: "center",
              backgroundColor: "hsl(var(--card))",
            }}
          />
          {isDrawing && (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/40">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          )}
        </button>
      </div>

      <div className="flex flex-col items-center gap-2">
        <Button
          onClick={drawCards}
          disabled={!canDraw}
          loading={isDrawing || isProcessing}
          loadingText={isProcessing ? "Processing..." : `Drawing ${drawCount}...`}
          size="lg"
          className="min-h-[48px] rounded-full px-6"
        >
          <Play className="mr-2 h-4 w-4" aria-hidden="true" />
          Draw {drawCount} Cards
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          {canDraw
            ? `Click the deck or the button to reveal ${drawCount} cards`
            : isProcessing
              ? "Processing your reading..."
              : "Deck empty"}
        </p>
      </div>
    </div>
  );
}

export const Deck = memo(DeckComponent);
