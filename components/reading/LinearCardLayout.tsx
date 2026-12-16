"use client";

import { Card } from "@/lib/types";
import { MemoizedAnimatedCard } from "@/components/AnimatedCard";
import { getPositionInfo } from "./SpreadPositions";
import { CardCell } from "./CardCell";

interface LinearCardLayoutProps {
  validCards: Array<{ card: Card; index: number }>;
  setCardRef?: (index: number) => (el: HTMLElement | null) => void;
  hideCardsDuringTransition?: boolean;
  onCardClick: (card: Card) => void;
  spreadId?: string;
  selectedCardId?: number | null;
}

export function LinearCardLayout({
  validCards,
  setCardRef,
  hideCardsDuringTransition,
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
              ref={setCardRef ? setCardRef(index) : undefined}
              className={`flex flex-col items-center gap-1 ${hideCardsDuringTransition ? "opacity-0" : ""}`}
            >
              <div className="text-center text-[9px] font-medium uppercase tracking-[0.12em] text-muted-foreground sm:text-[10px]">
                {positionInfo.label}
              </div>
              <CardCell
                card={card!}
                onCardClick={onCardClick}
                size="responsive"
                className="w-full cursor-pointer"
                positionLabel={positionInfo.label}
                positionDescription={positionInfo.meaning}
                selected={selectedCardId === card.id}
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
        className={isSingleCard ? "flex justify-center py-2" : "-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"}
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
                ref={setCardRef ? setCardRef(index) : undefined}
                className={hideCardsDuringTransition ? "opacity-0" : undefined}
              >
                <MemoizedAnimatedCard
                  delay={index * 0.08}
                  className="flex min-w-0 flex-col items-center gap-1.5"
                >
                  {!isSingleCard && (
                    <div className="max-w-full truncate text-center text-[9px] font-medium uppercase tracking-[0.12em] text-muted-foreground sm:text-[10px]">
                      {positionInfo.label}
                    </div>
                  )}
                  <CardCell
                    card={card!}
                    onCardClick={onCardClick}
                    size={cardSize}
                    className={`cursor-pointer ${isSingleCard ? "" : "w-[clamp(58px,17vw,108px)]"}`}
                    positionLabel={positionInfo.label}
                    positionDescription={positionInfo.meaning}
                    selected={selectedCardId === card.id}
                  />
                </MemoizedAnimatedCard>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
