"use client";

import { CardImage } from "@/components/CardImage";
import Link from "next/link";
import { Card as CardType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { memo, useCallback, useState, useEffect } from "react";

interface CardProps {
  card: CardType;
  onClick?: () => void;
  showBack?: boolean;
  size?: "sm" | "md" | "lg" | "responsive";
  className?: string;
  selected?: boolean;
  priority?: boolean;
  showLabel?: boolean;
}

const sizeClasses: Record<string, string> = {
  sm: "w-20 aspect-[5/7] text-xs",
  md: "w-28 aspect-[5/7] text-sm sm:text-base",
  lg: "w-36 aspect-[5/7] text-base",
  responsive: "w-full aspect-[2.5/3.5] text-xs",
};

const sizeToPixels: Record<string, string> = {
  sm: "80px",
  md: "112px",
  lg: "144px",
  responsive: "clamp(72px, 22vw, 130px)",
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
}: CardProps) {
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setIsLoaded(false);
  }, [card.imageUrl]);
  
  const handleClick = useCallback(() => {
    onClick?.();
  }, [onClick]);

  if (showBack) {
    const CardFace = onClick ? "button" : "div";
    return (
      <CardFace
        type={onClick ? "button" : undefined}
        className={cn(
           "lenormand-card group relative flex cursor-pointer items-center justify-center overflow-hidden will-change-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          selected && "border-2 border-selected-border ring-2 ring-selected-border/70 ring-offset-2 ring-offset-background shadow-elevation-3",
          sizeClasses[size],
          className,
        )}
        onClick={handleClick}
        aria-label={selected ? "Selected card" : "Lenormand card back. Click to draw or select card"}
        aria-pressed={selected}
        style={{
          backgroundImage: "url(/images/card-back.png)",
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundColor: "#1a1a1a", // Fallback color
        }}
      />
    );
  }

  const cardFace = (
    <>
      <div
        className={cn(
            "lenormand-card group relative cursor-pointer overflow-hidden transition-[transform,box-shadow,border-color] duration-200 will-change-transform hover:-translate-y-0.5 hover:border-selected-border/50 hover:shadow-elevation-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          selected && "border-2 border-selected-border ring-2 ring-selected-border/70 ring-offset-2 ring-offset-background shadow-elevation-3",
          sizeClasses[size],
          className,
        )}
        aria-label={`${card.name} card${selected ? " (selected)" : ""}. Click to ${onClick ? "select" : "view details"}`}
        aria-pressed={selected}
      >
        <div className="relative h-full w-full overflow-hidden rounded-lg bg-muted">
          {/* Skeleton placeholder to prevent layout shift */}
          {!isLoaded && (
            <div className="absolute inset-0 animate-pulse bg-muted" />
          )}
          <CardImage
            src={card.imageUrl || "/images/cards-placeholder.jpg"}
            alt={card.name}
            fill
            className={cn(
              "h-full w-full object-cover transition-opacity duration-300",
              isLoaded ? "opacity-100" : "opacity-0"
            )}
            sizes={sizeToPixels[size]}
            loading={priority ? "eager" : "lazy"}
            priority={priority}
            onLoad={() => setIsLoaded(true)}
          />
        </div>
      </div>

      {showLabel ? (
        <div className="mt-1.5 text-center leading-tight">
          <div className="truncate text-[11px] font-medium text-foreground">{card.name}</div>
          <div className="text-[10px] text-muted-foreground/80">#{card.id}</div>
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

  return <Link href={`/cards/${card.id}`}>{cardFace}</Link>;
}

export const Card = CardInner;
export const MemoizedCard = memo(CardInner);
