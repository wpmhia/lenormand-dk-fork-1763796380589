"use client";

import { useCallback } from "react";
import { Card } from "@/lib/types";
import { MemoizedCardWithTooltip } from "@/components/CardWithTooltip";

interface CardCellProps {
  card: Card;
  onCardClick: (card: Card) => void;
  size: "sm" | "md" | "lg" | "responsive";
  className?: string;
  positionLabel?: string;
  positionDescription?: string;
  selected?: boolean;
}

export function CardCell({ card, onCardClick, size, className, positionLabel, positionDescription, selected = false }: CardCellProps) {
  const handleClick = useCallback(() => onCardClick(card), [onCardClick, card]);
  return (
    <MemoizedCardWithTooltip
      card={card}
      size={size}
      onClick={handleClick}
      className={className}
      positionLabel={positionLabel}
      positionDescription={positionDescription}
      selected={selected}
    />
  );
}
