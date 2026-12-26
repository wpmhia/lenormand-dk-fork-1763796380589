"use client";

import { useRef, useState } from "react";
import { Card } from "@/lib/types";
import {
  getGrandTableauPosition,
  GRAND_TABLEAU_CORNERS,
  GRAND_TABLEAU_CENTER_CARDS,
} from "@/lib/spreads";
import { CardCell } from "./CardCell";
import { ChevronDown, ChevronUp } from "lucide-react";

interface GrandTableauLayoutProps {
  validCards: Array<{ card: Card; index: number }>;
  showAdvancedAnalysis: boolean;
  significatorIndices: number[];
  onToggleAnalysis: () => void;
  onCardClick: (card: Card) => void;
  selectedCardId?: number | null;
}

export function GrandTableauLayout({
  validCards,
  showAdvancedAnalysis,
  significatorIndices,
  onToggleAnalysis,
  onCardClick,
  selectedCardId = null,
}: GrandTableauLayoutProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeRow, setActiveRow] = useState<number | null>(null);
  const significatorSet = new Set(significatorIndices);
  const significators = significatorIndices
    .map((index) => ({ index, card: validCards[index]?.card }))
    .filter((entry): entry is { index: number; card: Card } => Boolean(entry.card));

  const jumpToRow = (row: number) => {
    setActiveRow(row);
    const target = scrollerRef.current?.querySelector<HTMLElement>(`[data-gt-row="${row}"]`);
    if (!target) return;
    const calm = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center", inline: "center" });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleAnalysis}
          className="focus-ring inline-flex min-h-9 items-center gap-1.5 rounded-full border border-transparent px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground aria-expanded:border-selected-border/60 aria-expanded:bg-selected aria-expanded:text-selected-foreground"
          aria-expanded={showAdvancedAnalysis}
        >
          {showAdvancedAnalysis ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          Grid geometry
        </button>
        <div className="segmented grid-cols-4 rounded-full sm:hidden" role="group" aria-label="Jump to row">
          {[1, 2, 3, 4].map((row) => (
            <button
              key={row}
              type="button"
              onClick={() => jumpToRow(row)}
              aria-label={`Go to row ${row}`}
              aria-pressed={activeRow === row}
              className="segmented-item rounded-full px-2 text-[10px]"
            >
              R{row}
            </button>
          ))}
        </div>
      </div>

      <p className="text-center text-[11px] text-muted-foreground sm:hidden" role="note">
        Swipe sideways to explore all 36 cards
      </p>
      <div
        ref={scrollerRef}
        className="scrollbar-themed -mx-4 overflow-x-auto px-4 pb-2 [-webkit-overflow-scrolling:touch] [overscroll-behavior-x:contain] sm:mx-0 sm:px-0"
        aria-label="Grand Tableau, horizontally scrollable"
      >
        <div className="grid min-w-[744px] grid-cols-9 gap-1">
          {validCards.map(({ card, index }) => {
            const pos = getGrandTableauPosition(index);
            const row = pos.row + 1;
            const isSignificator = significatorSet.has(index);
            const isCorner = GRAND_TABLEAU_CORNERS.includes(index);
            const isCenter = GRAND_TABLEAU_CENTER_CARDS.includes(index);

            let borderClass = "border-transparent";
            if (isSignificator) borderClass = "border-primary/70 bg-primary/[0.06]";
            else if (activeRow === row) borderClass = "border-primary/45 bg-primary/[0.03]";
            else if (showAdvancedAnalysis && isCorner) borderClass = "gt-context";
            else if (showAdvancedAnalysis && isCenter) borderClass = "gt-center";

            return (
              <div
                key={index}
                data-gt-row={row}
                className={`flex flex-col items-center rounded-lg border p-0.5 transition-colors sm:p-1 ${borderClass}`}
              >
                {showAdvancedAnalysis ? (
                  <div className="flex w-full items-center justify-between px-0.5 pb-0.5 text-[9px] leading-none text-muted-foreground">
                    <span>{row}-{pos.col + 1}</span>
                    {isCorner || isCenter ? (
                      <span
                        aria-label={isCorner ? "Corner card" : "Centre card"}
                        title={isCorner ? "Corner card" : "Centre card"}
                        className={`h-1.5 w-1.5 rounded-full ${isCorner ? "bg-primary/50" : "bg-primary/80"}`}
                      />
                    ) : null}
                  </div>
                ) : null}

                <CardCell
                  card={card!}
                  onCardClick={onCardClick}
                  size="responsive"
                  className="w-full cursor-pointer"
                  selected={selectedCardId === card!.id}
                  revealDelay={index * 16}
                  positionLabel={isSignificator ? `Significator (${card!.name})` : undefined}
                  positionDescription={
                    isSignificator
                      ? "Significator in the drawn cards; no person identity is assigned"
                      : undefined
                  }
                />
              </div>
            );
          })}
        </div>
      </div>

      {showAdvancedAnalysis && (
        <div className="grid gap-2 sm:grid-cols-2">
          {significators.length > 0 && (
            <div className="rounded-lg border border-primary/30 bg-primary/[0.03] px-3 py-2.5">
              <h4 className="text-xs font-medium text-primary">
                {significators.length === 1 ? "Significator" : "Significators"}
              </h4>
              <p className="mt-1 text-xs text-muted-foreground">
                {significators
                  .map(({ index, card }) => `${card.name} at position ${index + 1}`)
                  .join(", ")}
              </p>
            </div>
          )}
          <div className="rounded-lg border border-border/50 bg-card/30 px-3 py-2.5">
            <h4 className="text-xs font-medium text-muted-foreground">Corners</h4>
            <p className="mt-1 text-xs text-muted-foreground">
              {GRAND_TABLEAU_CORNERS.map((i) => validCards[i]?.card.name).filter(Boolean).join(", ")}
            </p>
          </div>
          <div className="rounded-lg border border-border/50 bg-card/30 px-3 py-2.5 sm:col-span-2">
            <h4 className="text-xs font-medium text-muted-foreground">Centre four</h4>
            <p className="mt-1 text-xs text-muted-foreground">
              {GRAND_TABLEAU_CENTER_CARDS.map((i) => validCards[i]?.card.name).filter(Boolean).join(", ")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
