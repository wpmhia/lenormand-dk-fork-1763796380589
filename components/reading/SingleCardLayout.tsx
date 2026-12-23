"use client";

import { Card } from "@/lib/types";
import { getPositionInfo } from "./SpreadPositions";
import { CardCell } from "./CardCell";

interface SingleCardLayoutProps {
  validCards: Array<{ card: Card; index: number }>;
  onCardClick: (card: Card) => void;
  spreadId?: string;
  selectedCardId?: number | null;
}

export function SingleCardLayout({ validCards, onCardClick, spreadId, selectedCardId = null }: SingleCardLayoutProps) {
  return (
    <div className="flex justify-center py-2">
      {validCards.map(({ card, index }) => {
        const positionInfo = getPositionInfo(index, spreadId);
        return (
          <div key={index}>
            <CardCell
              card={card!}
              onCardClick={onCardClick}
              size="lg"
              className="cursor-pointer"
              positionLabel={positionInfo.label}
              positionDescription={positionInfo.meaning}
              selected={selectedCardId === card.id}
              revealDelay={0}
            />
          </div>
        );
      })}
    </div>
  );
}
