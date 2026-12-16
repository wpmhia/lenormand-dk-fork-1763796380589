"use client";

import { useRef, useState } from "react";
import { Card } from "@/lib/types";
import {
  getGrandTableauPosition,
  getPositionZone,
  GRAND_TABLEAU_CORNERS,
  GRAND_TABLEAU_CENTER_CARDS,
  DIRECTIONAL_ZONES,
} from "@/lib/spreads";
import { MemoizedAnimatedCard } from "@/components/AnimatedCard";
import { CardCell } from "./CardCell";
import { getZoneIcon } from "./SpreadPositions";
import { ChevronDown, ChevronUp, Target } from "lucide-react";

interface GrandTableauLayoutProps {
  validCards: Array<{ card: Card; index: number }>;
  setCardRef?: (index: number) => (el: HTMLElement | null) => void;
  hideCardsDuringTransition?: boolean;
  showAdvancedAnalysis: boolean;
  significatorIndex: number;
  onToggleAnalysis: () => void;
  onCardClick: (card: Card) => void;
  diagonals: {
    topLeft: number[];
    bottomLeft: number[];
    topRight: number[];
    bottomRight: number[];
  } | null;
  selectedCardId?: number | null;
}

export function GrandTableauLayout({
  validCards,
  setCardRef,
  hideCardsDuringTransition,
  showAdvancedAnalysis,
  significatorIndex,
  onToggleAnalysis,
  onCardClick,
  diagonals,
  selectedCardId = null,
}: GrandTableauLayoutProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeRow, setActiveRow] = useState<number | null>(null);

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
          Reading focus and grid geometry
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

      {showAdvancedAnalysis && significatorIndex !== -1 && (
        <div className="flex items-start gap-2 rounded-lg border border-border/50 bg-muted/30 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
          <Target className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Relative directions describe grid position only; they do not assign chronology or known/hidden facts.</span>
        </div>
      )}

      <p className="text-center text-[11px] text-muted-foreground sm:hidden" role="note">
        Swipe sideways to explore all 36 cards
      </p>
      <div
        ref={scrollerRef}
        className="-mx-4 overflow-x-auto px-4 pb-2 [-webkit-overflow-scrolling:touch] [overscroll-behavior-x:contain] sm:mx-0 sm:px-0"
        aria-label="Grand Tableau, horizontally scrollable"
      >
        <div className="grid min-w-[744px] grid-cols-9 gap-1">
          {validCards.map(({ card, index }) => {
            const pos = getGrandTableauPosition(index);
            const row = pos.row + 1;
            const isSignificator = index === significatorIndex;
            const isCorner = GRAND_TABLEAU_CORNERS.includes(index);
            const isCenter = GRAND_TABLEAU_CENTER_CARDS.includes(index);
            const zoneInfo =
              significatorIndex !== -1
                ? getPositionZone(significatorIndex, index)
                : { zone: "general", distance: 0, direction: "" };
            const zone = DIRECTIONAL_ZONES[zoneInfo.zone];

            let borderClass = "border-border/55";
            if (isSignificator) borderClass = "border-primary/70 bg-primary/[0.06]";
            else if (activeRow === row) borderClass = "border-primary/45 bg-primary/[0.03]";
            else if (showAdvancedAnalysis && isCorner) borderClass = "gt-context";
            else if (showAdvancedAnalysis && isCenter) borderClass = "gt-center";

            return (
              <div
                key={index}
                ref={setCardRef ? setCardRef(index) : undefined}
                data-gt-row={row}
                className={hideCardsDuringTransition ? "opacity-0" : undefined}
              >
                <MemoizedAnimatedCard
                  delay={index * 0.01}
                  className={`flex flex-col items-center rounded-lg border p-1 transition-colors ${borderClass}`}
                >
                  <div className="flex w-full items-center justify-between px-0.5 pb-0.5 text-[9px] leading-none text-muted-foreground">
                    <span>{row}-{pos.col + 1}</span>
                    {isSignificator ? (
                      <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[8px] font-medium uppercase tracking-[0.1em] text-primary">
                        Focus
                      </span>
                    ) : isCorner || isCenter ? (
                      <span
                        aria-label={isCorner ? "Corner card" : "Centre card"}
                        title={isCorner ? "Corner card" : "Centre card"}
                        className={`h-1.5 w-1.5 rounded-full ${isCorner ? "bg-primary/50" : "bg-primary/80"}`}
                      />
                    ) : null}
                  </div>

                  {showAdvancedAnalysis && zone && significatorIndex !== -1 && !isSignificator && (
                    <div className={`flex w-full items-center justify-center gap-0.5 pb-0.5 text-[9px] ${zone.color}`}>
                      {getZoneIcon(zoneInfo.zone)}
                      <span>{zoneInfo.distance}</span>
                    </div>
                  )}

                  <CardCell
                    card={card!}
                    onCardClick={onCardClick}
                    size="responsive"
                    className="w-full cursor-pointer"
                    selected={selectedCardId === card!.id}
                    positionLabel={isSignificator ? `Reading focus (${card!.name})` : zone?.name || undefined}
                    positionDescription={
                      isSignificator
                        ? "Selected focus only; no person identity is assigned"
                        : zone
                          ? `${zone.description}; distance ${zoneInfo.distance}`
                          : zoneInfo.direction
                            ? `Distance ${zoneInfo.distance} from the reading focus`
                            : undefined
                    }
                  />
                </MemoizedAnimatedCard>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {significatorIndex !== -1 && validCards[significatorIndex] && (
          <div className="rounded-lg border border-primary/30 bg-primary/[0.03] px-3 py-2.5">
            <h4 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">Significator</h4>
            <p className="mt-1 text-xs text-muted-foreground">
              {validCards[significatorIndex].card.name} at position {significatorIndex + 1}
            </p>
          </div>
        )}
        <div className="rounded-lg border border-border/50 bg-card/30 px-3 py-2.5">
          <h4 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Corners</h4>
          <p className="mt-1 text-xs text-muted-foreground">
            {GRAND_TABLEAU_CORNERS.map((i) => validCards[i]?.card.name).filter(Boolean).join(", ")}
          </p>
        </div>
        <div className="rounded-lg border border-border/50 bg-card/30 px-3 py-2.5 sm:col-span-2">
          <h4 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Centre four</h4>
          <p className="mt-1 text-xs text-muted-foreground">
            {GRAND_TABLEAU_CENTER_CARDS.map((i) => validCards[i]?.card.name).filter(Boolean).join(", ")}
          </p>
        </div>
      </div>

      {showAdvancedAnalysis && diagonals && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { key: "topLeft", label: "Visible influences", cards: diagonals.topLeft },
            { key: "bottomLeft", label: "Hidden influences", cards: diagonals.bottomLeft },
            { key: "topRight", label: "Visible possibilities", cards: diagonals.topRight },
            { key: "bottomRight", label: "Hidden possibilities", cards: diagonals.bottomRight },
          ].map((diag) => (
            <div key={diag.key} className="rounded-lg border border-border/50 bg-card/30 p-3">
              <div className="text-xs font-medium text-foreground">{diag.label}</div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {diag.cards.length} card{diag.cards.length !== 1 ? "s" : ""}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
