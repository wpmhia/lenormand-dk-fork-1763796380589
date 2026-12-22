"use client";

import { Deck } from "@/components/Deck";
import { ReaderDrawIllustration } from "@/components/ReaderDrawIllustration";
import type { Card as CardType } from "@/lib/types";

interface DrawStageProps {
  cards: CardType[];
  spreadLabel: string;
  drawCount: number;
  onDraw: (cards: CardType[]) => void;
  isProcessing?: boolean;
}

export function DrawStage({
  cards,
  spreadLabel,
  drawCount,
  onDraw,
  isProcessing = false,
}: DrawStageProps) {
  return (
    <section
      className="reading-surface p-4 sm:p-6 lg:p-7"
      aria-label="Draw the cards"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-7">
        <ReaderDrawIllustration />

        <div className="mx-auto flex w-full max-w-sm flex-col gap-4 lg:mx-0 lg:max-w-none">
          <div className="space-y-1 text-center lg:text-left">
            <p className="section-kicker">Your spread</p>
            <p
              className="font-display text-xl font-medium leading-tight text-foreground sm:text-[1.35rem]"
              data-testid="draw-spread-name"
            >
              {spreadLabel}
            </p>
          </div>

          <Deck
            cards={cards}
            drawCount={drawCount}
            onDraw={onDraw}
            isProcessing={isProcessing}
          />
        </div>
      </div>
    </section>
  );
}
