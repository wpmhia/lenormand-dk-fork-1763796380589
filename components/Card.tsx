"use client";

import { CardImage } from "@/components/CardImage";
import { CardBack } from "@/components/CardBack";
import Link from "next/link";
import { Card as CardType } from "@/lib/types";
import { getCardFaceUrl } from "@/lib/card-assets";
import { cn } from "@/lib/utils";
import { CardArtworkButton, type LightboxCard } from "@/components/CardArtworkButton";
import { ZoomIn } from "lucide-react";
import { memo, useCallback, useState, useEffect, type CSSProperties } from "react";

interface CardProps {
  card: CardType;
  onClick?: () => void;
  showBack?: boolean;
  size?: "sm" | "md" | "lg" | "responsive";
  className?: string;
  selected?: boolean;
  priority?: boolean;
  showLabel?: boolean;
  /** Enables the shared artwork viewer with previous/next navigation across these cards. */
  previewCards?: LightboxCard[];
  /** Staggered stationary reveal delay in milliseconds for a drawn spread card. */
  revealDelay?: number;
}

const sizeClasses: Record<string, string> = {
  sm: "w-20 aspect-[2/3] text-xs",
  md: "w-28 aspect-[2/3] text-sm sm:text-base",
  lg: "w-36 aspect-[2/3] text-base",
  responsive: "w-full aspect-[2/3] text-xs",
};

const sizeToPixels: Record<string, string> = {
  sm: "80px",
  md: "112px",
  lg: "144px",
  responsive: "(max-width: 640px) 22vw, 130px",
};

function CardInner({
  card,
  onClick,
  showBack = false,
  size = "md",
  className,
  selected = false,
  priority = false,
  showLabel = true,
  previewCards,
  revealDelay,
}: CardProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  const faceUrl = getCardFaceUrl(card.id);

  useEffect(() => {
    setIsLoaded(false);
  }, [faceUrl]);

  const handleClick = useCallback(() => {
    onClick?.();
  }, [onClick]);

  if (showBack) {
    const CardFace = onClick ? "button" : "div";
    return (
      <CardFace
        type={onClick ? "button" : undefined}
        className={cn(
          "lenormand-card group relative flex cursor-pointer items-center justify-center overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          selected && "border-2 border-selected-border ring-2 ring-selected-border/70 ring-offset-2 ring-offset-background shadow-elevation-3",
          sizeClasses[size],
          className,
        )}
        onClick={handleClick}
        aria-label={selected ? "Selected card" : "Lenormand card back. Click to draw or select card"}
        aria-pressed={selected}
      >
        <CardBack className="h-full w-full" decorative />
      </CardFace>
    );
  }

  const facePanel = (
    <div
      className={cn(
        "lenormand-card group relative cursor-pointer overflow-hidden transition-[transform,box-shadow] duration-200 will-change-transform hover:-translate-y-0.5 hover:shadow-elevation-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        selected && "border-2 border-selected-border ring-2 ring-selected-border/70 ring-offset-2 ring-offset-background shadow-elevation-3",
        revealDelay === undefined ? sizeClasses[size] : "h-full w-full",
        revealDelay === undefined ? className : undefined,
      )}
      aria-label={`${card.name} card${selected ? " (selected)" : ""}. Click to ${onClick ? "select" : "view details"}`}
      aria-pressed={selected}
    >
      <div className="relative h-full w-full overflow-hidden bg-muted">
        {!isLoaded && (
          <div className="absolute inset-0 animate-pulse bg-muted" />
        )}
        <CardImage
          src={faceUrl}
          alt={`${card.name} Lenormand card, number ${card.id}`}
          fill
          className={cn(
            "h-full w-full object-contain transition-opacity duration-300",
            isLoaded ? "opacity-100" : "opacity-0"
          )}
          sizes={sizeToPixels[size]}
          loading={priority || revealDelay !== undefined ? "eager" : "lazy"}
          priority={priority || revealDelay !== undefined}
          onLoad={() => setIsLoaded(true)}
        />
      </div>
    </div>
  );

  const revealedFace =
    revealDelay === undefined ? (
      facePanel
    ) : (
      <div
        className={cn("card-flip-container card-reveal relative", sizeClasses[size], className)}
        style={{ "--card-reveal-delay": `${Math.max(0, revealDelay)}ms` } as CSSProperties}
        data-testid="card-reveal"
        data-reveal-delay={Math.max(0, revealDelay)}
      >
        <div className="card-flip-inner">
          <div className="card-flip-front">{facePanel}</div>
          <div className="card-flip-back">
            <CardBack className="h-full w-full rounded-lg" decorative />
          </div>
        </div>
      </div>
    );

  const cardFace = (
    <>
      {revealedFace}
      {showLabel ? (
        <div
          className={cn("mt-1.5 text-center leading-tight", revealDelay !== undefined && "card-reveal-label")}
          style={
            revealDelay === undefined
              ? undefined
              : ({ "--card-reveal-label-delay": `${Math.max(0, revealDelay) + 420}ms` } as CSSProperties)
          }
        >
          <div className="truncate text-[11px] font-medium text-foreground">{card.name}</div>
        </div>
      ) : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={cn("focus-ring rounded-lg p-0 text-left", size === "responsive" && "w-full")}
        aria-label={`${card.name} card${selected ? " (selected)" : ""}`}
      >
        {cardFace}
      </button>
    );
  }

  if (previewCards && previewCards.length > 0) {
    const widthClass = sizeClasses[size]?.split(/\s+/).find((item) => item.startsWith("w-")) ?? "";
    return (
      <div className={cn("group relative", size === "responsive" && "w-full", widthClass, className)}>
        <Link
          href={`/cards/${card.id}`}
          aria-label={`${card.name} card details`}
          className={cn("focus-ring block rounded-lg text-left", size === "responsive" && "w-full")}
        >
          {cardFace}
        </Link>
        <CardArtworkButton
          card={card}
          cards={previewCards}
          className="absolute inset-x-0 top-0 z-10 flex aspect-[2/3] items-center justify-center rounded-[4px] bg-transparent"
        >
          <span className="sr-only">Enlarge {card.name} card artwork</span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full border border-primary/30 bg-background/85 text-primary opacity-0 shadow-elevation-2 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </span>
        </CardArtworkButton>
      </div>
    );
  }

  return <Link href={`/cards/${card.id}`}>{cardFace}</Link>;
}

export const Card = CardInner;
export const MemoizedCard = memo(CardInner);
