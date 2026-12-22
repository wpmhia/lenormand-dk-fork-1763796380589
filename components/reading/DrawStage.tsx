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
      className="reading-surface p-4 sm:p-6 lg:p-7 [@media(max-height:540px)]:!p-2 [@media(max-height:540px)]:[&_[data-testid=virtual-deck-button]]:!w-[96px] [@media(max-height:700px)]:py-3"
      aria-label="Draw the cards"
    >
      <div className="grid gap-3 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:items-center md:gap-7 [@media(max-height:540px)]:!grid-cols-1 [@media(max-height:540px)]:gap-2">
        <ReaderDrawIllustration />

        <div className="mx-auto flex w-full max-w-sm flex-col gap-4 md:mx-0 md:max-w-none [@media(max-height:540px)]:gap-2 [@media(max-height:540px)]:md:!mx-auto [@media(max-height:540px)]:md:!max-w-sm">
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
