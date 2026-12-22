"use client";

import { useCallback, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { CardLightbox, type LightboxCard } from "@/components/CardLightbox";
import { cn } from "@/lib/utils";

export type { LightboxCard };

interface CardArtworkButtonProps {
  card: LightboxCard;
  /** Cards available for previous/next navigation. The current card is added if missing. */
  cards?: LightboxCard[];
  className?: string;
  children?: ReactNode;
  ariaLabel?: string;
  stopPropagation?: boolean;
}

export function CardArtworkButton({
  card,
  cards = [],
  className,
  children,
  ariaLabel,
  stopPropagation = true,
}: CardArtworkButtonProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const lightboxCards = useMemo(() => {
    if (cards.length === 0) return [card];
    return cards.some((item) => item.id === card.id) ? cards : [card, ...cards];
  }, [card, cards]);

  const currentIndex = Math.max(
    0,
    lightboxCards.findIndex((item) => item.id === card.id),
  );

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (stopPropagation) event.stopPropagation();
      event.preventDefault();
      setOpenIndex(currentIndex);
    },
    [currentIndex, stopPropagation],
  );

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={cn("focus-ring cursor-zoom-in", className)}
        aria-label={ariaLabel ?? `Enlarge ${card.name} card artwork`}
      >
        {children}
      </button>
      <CardLightbox
        cards={lightboxCards}
        index={openIndex}
        onIndexChange={setOpenIndex}
        onClose={() => setOpenIndex(null)}
      />
    </>
  );
}
