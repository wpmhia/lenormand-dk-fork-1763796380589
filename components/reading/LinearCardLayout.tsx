"use client";

import { Card } from "@/lib/types";
import { getPositionInfo } from "./SpreadPositions";
import { CardCell } from "./CardCell";

interface LinearCardLayoutProps {
  validCards: Array<{ card: Card; index: number }>;
  onCardClick: (card: Card) => void;
  spreadId?: string;
  selectedCardId?: number | null;
}

export function LinearCardLayout({
  validCards,
  onCardClick,
  spreadId,
  selectedCardId = null,
}: LinearCardLayoutProps) {
  const cardCount = validCards.length;
  const isPetitTableau = cardCount === 9;

  if (isPetitTableau) {
    return (
      <div className="mx-auto grid w-full max-w-[min(100%,440px)] grid-cols-3 gap-2 sm:gap-3">
        {validCards.map(({ card, index }) => {
          const positionInfo = getPositionInfo(index, spreadId);
          return (
            <div
              key={index}
             
              className="flex flex-col items-center gap-1"
            >
              <CardCell
                card={card!}
                onCardClick={onCardClick}
                size="responsive"
                className="w-full cursor-pointer"
                positionLabel={positionInfo.label}
                positionDescription={positionInfo.meaning}
                selected={selectedCardId === card.id}
                revealDelay={index * 45}
              />
            </div>
          );
        })}
      </div>
    );
  }

  const isSingleCard = cardCount === 1;
  const cardSize = isSingleCard ? "lg" : "responsive";

  return (
    <div>
      <div
        className={isSingleCard ? "flex justify-center py-2" : "scrollbar-themed -mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"}
        role={isSingleCard ? undefined : "region"}
        aria-label={isSingleCard ? undefined : "Drawn cards, horizontally scrollable"}
        tabIndex={isSingleCard ? undefined : 0}
      >
        <div className={isSingleCard ? "flex justify-center gap-4" : "mx-auto flex min-w-[min(100%,fit-content)] justify-center gap-2.5 sm:gap-4"}>
          {validCards.map(({ card, index }) => {
            const positionInfo = getPositionInfo(index, spreadId);
            return (
              <div
                key={index}
               
                className="flex min-w-0 flex-col items-center gap-1.5"
              >
                <CardCell
                  card={card!}
                  onCardClick={onCardClick}
                  size={cardSize}
                  className={`cursor-pointer ${isSingleCard ? "" : "w-[clamp(58px,17vw,108px)]"}`}
                  positionLabel={positionInfo.label}
                  positionDescription={positionInfo.meaning}
                  selected={selectedCardId === card.id}
                  revealDelay={index * 45}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
