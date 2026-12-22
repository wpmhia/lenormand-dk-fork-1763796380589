"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ExternalLink, ZoomIn, ZoomOut } from "lucide-react";
import { CardImage } from "@/components/CardImage";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { getCardFaceUrl } from "@/lib/card-assets";
import { cn } from "@/lib/utils";

export interface LightboxCard {
  id: number;
  name: string;
}

export interface LightboxPortrait {
  src: string;
  alt: string;
  width: number;
  height: number;
  title: string;
  description?: string;
}

export interface CardLightboxProps {
  cards: LightboxCard[];
  index: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  portrait?: LightboxPortrait | null;
}

export const LIGHTBOX_MIN_ZOOM = 1;
export const LIGHTBOX_MAX_ZOOM = 2.5;
export const LIGHTBOX_ZOOM_STEP = 0.5;

export function wrapCardIndex(index: number, delta: number, count: number): number {
  if (count <= 0) return 0;
  return ((index + delta) % count + count) % count;
}

export function getSwipeDirection(
  start: { x: number; y: number },
  end: { x: number; y: number },
): -1 | 0 | 1 {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

export function CardLightbox({ cards, index, onIndexChange, onClose, portrait = null }: CardLightboxProps) {
  const portraitMode = Boolean(portrait);
  const open = portraitMode || (index !== null && cards.length > 0);
  const safeIndex = index !== null && cards.length > 0 ? wrapCardIndex(index, 0, cards.length) : 0;
  const card = open && !portraitMode ? cards[safeIndex] : null;
  const [zoom, setZoom] = useState(LIGHTBOX_MIN_ZOOM);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const goTo = useCallback(
    (delta: number) => {
      if (cards.length <= 1 || index === null) return;
      onIndexChange(wrapCardIndex(index, delta, cards.length));
    },
    [cards.length, index, onIndexChange],
  );

  useEffect(() => {
    if (!open || portraitMode) return;
    setZoom(LIGHTBOX_MIN_ZOOM);
  }, [open, card?.id, portraitMode]);

  useEffect(() => {
    if (!open || portraitMode) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goTo(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goTo(1);
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        setZoom((current) => Math.min(LIGHTBOX_MAX_ZOOM, current + LIGHTBOX_ZOOM_STEP));
      } else if (event.key === "-") {
        event.preventDefault();
        setZoom((current) => Math.max(LIGHTBOX_MIN_ZOOM, current - LIGHTBOX_ZOOM_STEP));
      } else if (event.key === "0") {
        event.preventDefault();
        setZoom(LIGHTBOX_MIN_ZOOM);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goTo, open, portraitMode]);

  const handleTouchStart = (event: React.TouchEvent) => {
    if (portraitMode || zoom > LIGHTBOX_MIN_ZOOM) return;
    const touch = event.touches[0];
    if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (portraitMode || !start || zoom > LIGHTBOX_MIN_ZOOM) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const direction = getSwipeDirection(start, { x: touch.clientX, y: touch.clientY });
    if (direction !== 0) goTo(direction);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent
        data-testid={portraitMode ? "portrait-lightbox" : "card-lightbox"}
        className="fixed inset-0 left-0 top-0 z-[100] flex h-[100dvh] max-h-none w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 bg-background p-0 text-foreground shadow-none sm:rounded-none"
      >
        {portrait ? (
          <div className="portrait-lightbox flex h-[100dvh] w-full flex-col bg-background/95">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-primary/20 px-4 py-3 pr-16 sm:px-6 sm:pr-20">
              <div className="min-w-0 text-left">
                <p className="section-kicker">Portrait</p>
                <DialogTitle className="truncate font-display text-xl font-medium text-foreground sm:text-2xl">
                  {portrait.title}
                </DialogTitle>
                <DialogDescription className="sr-only">
                  {portrait.description ?? "Full-resolution uncropped reader portrait. Press Escape or click outside the image to close."}
                </DialogDescription>
              </div>
            </div>
            <div
              className="relative flex min-h-0 flex-1 cursor-zoom-out items-center justify-center overflow-hidden p-4 sm:p-8"
              onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
              }}
              data-testid="portrait-lightbox-stage"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={portrait.src}
                alt={portrait.alt}
                width={portrait.width}
                height={portrait.height}
                className="portrait-lightbox__image block h-auto max-h-full w-auto max-w-full object-contain shadow-elevation-4 shadow-primary/15"
                data-testid="portrait-lightbox-image"
              />
            </div>
          </div>
        ) : card ? (
          <>
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-primary/20 px-4 py-3 pr-16 sm:px-6 sm:pr-20">
              <div className="min-w-0">
                <p className="section-kicker">Card {card.id.toString().padStart(2, "0")}</p>
                <DialogTitle className="truncate font-display text-xl font-medium text-foreground sm:text-2xl">
                  {card.name}
                </DialogTitle>
                <DialogDescription className="sr-only">
                  Enlarged Victorian Lenormand card artwork. Use the arrow keys to browse cards, plus and minus to zoom, and Escape to close.
                </DialogDescription>
              </div>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="hidden shrink-0 rounded-full sm:inline-flex"
              >
                <Link href={`/cards/${card.id}`} onClick={onClose}>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Card details
                </Link>
              </Button>
            </div>

            <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
              {cards.length > 1 ? (
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => goTo(-1)}
                  aria-label="Previous card"
                  className="absolute left-2 z-20 rounded-full border-primary/30 bg-background/85 shadow-elevation-2 sm:left-4"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </Button>
              ) : null}

              <div
                className="scrollbar-themed h-full w-full touch-pan-y overflow-auto overscroll-contain"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
                data-testid="card-lightbox-stage"
              >
                <div
                  className={cn(
                    "flex min-h-full min-w-full items-center justify-center p-4 sm:p-6",
                    zoom > LIGHTBOX_MIN_ZOOM && "items-start justify-start",
                  )}
                  style={
                    zoom > LIGHTBOX_MIN_ZOOM
                      ? { width: `${zoom * 100}%`, minWidth: `${zoom * 100}%` }
                      : undefined
                  }
                >
                  <CardImage
                    src={getCardFaceUrl(card.id)}
                    alt={`${card.name} Lenormand card, number ${card.id}`}
                    width={340}
                    height={510}
                    sizes="(max-width: 640px) 90vw, 60vw"
                    data-card-artwork-lightbox="true"
                    className={cn(
                      "block h-auto object-contain shadow-elevation-4 shadow-primary/15",
                      zoom > LIGHTBOX_MIN_ZOOM
                        ? "w-full max-w-none"
                        : "w-[min(50dvh,88vw,460px)] max-w-full",
                    )}
                  />
                </div>
              </div>

              {cards.length > 1 ? (
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => goTo(1)}
                  aria-label="Next card"
                  className="absolute right-2 z-20 rounded-full border-primary/30 bg-background/85 shadow-elevation-2 sm:right-4"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </Button>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-primary/20 px-4 py-2.5 sm:px-6">
              <div className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
                {cards.length > 1 ? `${safeIndex + 1} / ${cards.length}` : "Full artwork"}
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Zoom out"
                  disabled={zoom <= LIGHTBOX_MIN_ZOOM}
                  onClick={() => setZoom((current) => Math.max(LIGHTBOX_MIN_ZOOM, current - LIGHTBOX_ZOOM_STEP))}
                  className="h-9 w-9 rounded-full"
                >
                  <ZoomOut className="h-4 w-4" aria-hidden="true" />
                </Button>
                <span className="min-w-[3.25rem] text-center text-xs tabular-nums text-muted-foreground">
                  {Math.round(zoom * 100)}%
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Zoom in"
                  disabled={zoom >= LIGHTBOX_MAX_ZOOM}
                  onClick={() => setZoom((current) => Math.min(LIGHTBOX_MAX_ZOOM, current + LIGHTBOX_ZOOM_STEP))}
                  className="h-9 w-9 rounded-full"
                >
                  <ZoomIn className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
