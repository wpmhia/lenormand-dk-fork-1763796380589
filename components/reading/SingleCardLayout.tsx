"use client";

import { Card } from "@/lib/types";
import { MemoizedAnimatedCard } from "@/components/AnimatedCard";
import { getPositionInfo } from "./SpreadPositions";
import { CardCell } from "./CardCell";

interface SingleCardLayoutProps {
  validCards: Array<{ card: Card; index: number }>;
  setCardRef?: (index: number) => (el: HTMLElement | null) => void;
  hideCardsDuringTransition?: boolean;
  onCardClick: (card: Card) => void;
  spreadId?: string;
  selectedCardId?: number | null;
}

export function SingleCardLayout({ validCards, setCardRef, hideCardsDuringTransition, onCardClick, spreadId, selectedCardId = null }: SingleCardLayoutProps) {
  return (
    <div className="flex justify-center py-2">
      {validCards.map(({ card, index }) => {
        const positionInfo = getPositionInfo(index, spreadId);
        return (
          <div
            key={index}
            ref={setCardRef ? setCardRef(index) : undefined}
            className={hideCardsDuringTransition ? "opacity-0" : undefined}
          >
            <MemoizedAnimatedCard delay={0} className="flex flex-col items-center gap-2">
              <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                {positionInfo.label}
              </div>
              <CardCell
                card={card!}
                onCardClick={onCardClick}
                size="lg"
                className="cursor-pointer"
                positionLabel={positionInfo.label}
                positionDescription={positionInfo.meaning}
                selected={selectedCardId === card.id}
              />
            </MemoizedAnimatedCard>
          </div>
        );
      })}
    </div>
  );
}
