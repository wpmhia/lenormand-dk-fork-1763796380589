"use client";

import { useState, useMemo, useCallback, memo } from "react";
import { Reading, ReadingCard, Card as CardType } from "@/lib/types";
import {
  getLinearAdjacentCards,
  getGrandTableauAdjacentCards,
} from "@/lib/data";
import {
  buildContextualCombinationMeanings,
  type ContextualCombinationMeaning,
} from "@/lib/interpretation/ai-context";
import type { InterpretationPlan, QuestionSubject } from "@/lib/interpretation/schema";
import { getDefinition } from "@/lib/spread-definitions";
import type { SpreadId } from "@/lib/spread-definitions";
import { getDiagonalCards, SignificatorType, SIGNIFICATOR_CARDS } from "@/lib/spreads";
import { MemoizedCard } from "./Card";
import { CardImage } from "./CardImage";
import { CardArtworkButton } from "./CardArtworkButton";
import { getCardFaceUrl } from "@/lib/card-assets";
import { ReadingLayout } from "./reading/ReadingLayout";
import { ReadingHeader } from "./reading/ReadingHeader";
import { getPositionInfo } from "./reading/SpreadPositions";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ReadingViewerProps {
  reading: Reading;
  allCards: CardType[];
  showShareButton?: boolean;
  onShare?: () => void;
  showReadingHeader?: boolean;
  spreadId?: SpreadId;
  disableAnimations?: boolean;
  setCardRef?: (index: number) => (el: HTMLElement | null) => void;
  hideCardsDuringTransition?: boolean;
  significatorType: SignificatorType;
  onSignificatorChange: (value: SignificatorType) => void;
  /** Authoritative native interpretation plan, when attached to the reading. */
  plan?: InterpretationPlan | null;
  /** Authoritative question analysis, used for effective meaning domain and relevance. */
  analysis?: { subject?: QuestionSubject | null; subjects?: QuestionSubject[] } | null;
  facts?: import("@/lib/interpretation/structured-facts").SpreadFacts | null;
  relationGraph?: import("@/lib/interpretation/relation-graph").RelationGraph | null;
}

export const ReadingViewer = memo(function ReadingViewer({
  reading,
  allCards,
  showShareButton = true,
  onShare,
  showReadingHeader = true,
  spreadId,
  disableAnimations = false,
  setCardRef,
  hideCardsDuringTransition = false,
  significatorType,
  onSignificatorChange,
  plan = null,
  analysis = null,
  facts = null,
  relationGraph = null,
}: ReadingViewerProps) {
  const [selectedCard, setSelectedCard] = useState<CardType | null>(null);
  const [shareClicked, setShareClicked] = useState(false);
  const [showAdvancedAnalysis, setShowAdvancedAnalysis] = useState(false);

  const cardIndex = useMemo(() => new Map(allCards.map((c) => [c.id, c])), [allCards]);
  const getCardByIdMemo = useCallback((id: number) => cardIndex.get(id), [cardIndex]);

  const significatorCardId = significatorType !== "none" ? SIGNIFICATOR_CARDS[significatorType] : -1;
  const significatorIndex = reading.cards.findIndex((c) => c.id === significatorCardId);

  const diagonals = useMemo(() => {
    if (reading.layoutType !== 36 || significatorIndex === -1) return null;
    return getDiagonalCards(significatorIndex, reading.cards.map((c) => c.id));
  }, [reading, significatorIndex]);

  const getAdjacentCards = (currentCard: ReadingCard): ReadingCard[] => {
    if (reading.layoutType === 36) {
      return getGrandTableauAdjacentCards(reading.cards, currentCard.position);
    }
    const index = reading.cards.findIndex((c) => c.position === currentCard.position);
    return getLinearAdjacentCards(reading.cards, index);
  };

  const effectiveSpreadId = useMemo<SpreadId | null>(() => {
    if (spreadId && getDefinition(spreadId)) return spreadId;
    return (
      {
        1: "single-card",
        3: "sentence-3",
        5: "sentence-5",
        9: "comprehensive",
        36: "grand-tableau",
      } as Record<number, SpreadId>
    )[reading.layoutType] ?? null;
  }, [reading.layoutType, spreadId]);

  const significatorPreference = significatorType === "anima" ? "woman" : significatorType === "animus" ? "man" : "both";

  const orderedReadingCards = useMemo(
    () => [...reading.cards].sort((a, b) => a.position - b.position),
    [reading.cards],
  );

  const combinationMeanings = useMemo(() => {
    if (!effectiveSpreadId || orderedReadingCards.length === 0) return [] as ContextualCombinationMeaning[];
    try {
      return buildContextualCombinationMeanings({
        spreadId: effectiveSpreadId,
        cardIds: orderedReadingCards.map((card) => card.id),
        question: reading.question ?? "",
        analysis,
        plan,
        facts,
        relationGraph,
        significatorPreference,
      });
    } catch {
      return [] as ContextualCombinationMeaning[];
    }
  }, [analysis, effectiveSpreadId, orderedReadingCards, plan, facts, relationGraph, reading.question, significatorPreference]);

  const combinationByOrdinalPair = useMemo(() => {
    const map = new Map<string, ContextualCombinationMeaning>();
    for (const combination of combinationMeanings) {
      const [a, b] = combination.positions.split("-").map(Number);
      if (!Number.isInteger(a) || !Number.isInteger(b)) continue;
      map.set(`${a}-${b}`, combination);
      map.set(`${b}-${a}`, combination);
    }
    return map;
  }, [combinationMeanings]);

  const ordinalByCardPosition = useMemo(() => {
    return new Map(orderedReadingCards.map((card, index) => [card.position, index + 1]));
  }, [orderedReadingCards]);

  const spreadLightboxCards = useMemo(
    () =>
      orderedReadingCards
        .map((card) => getCardByIdMemo(card.id))
        .filter((card): card is CardType => Boolean(card)),
    [orderedReadingCards, getCardByIdMemo],
  );

  return (
    <div className="space-y-3 sm:space-y-4">
      <ReadingHeader
        reading={reading}
        spreadId={spreadId}
        significatorType={significatorType}
        onSignificatorChange={onSignificatorChange}
        onShare={onShare}
        showShareButton={showShareButton}
        showReadingHeader={showReadingHeader}
        shareClicked={shareClicked}
        setShareClicked={setShareClicked}
      />

      <section
        aria-label="Drawn cards"
        className={`rr-block ${disableAnimations ? "" : "fade-in-animation"}`}
      >
        <ReadingLayout
          reading={reading}
          spreadId={spreadId}
          setCardRef={setCardRef}
          hideCardsDuringTransition={hideCardsDuringTransition}
          showAdvancedAnalysis={showAdvancedAnalysis}
          significatorType={significatorType}
          onToggleAnalysis={() => setShowAdvancedAnalysis(!showAdvancedAnalysis)}
          onCardClick={setSelectedCard}
          significatorIndex={significatorIndex}
          diagonals={diagonals}
          getCardByIdMemo={getCardByIdMemo}
          selectedCardId={selectedCard?.id ?? null}
        />
      </section>

      <Dialog
        open={!!selectedCard}
        onOpenChange={(open) => {
          if (!open) setSelectedCard(null);
        }}
      >
        <DialogContent className="scrollbar-themed rr-block max-h-[86vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
          {selectedCard &&
            (() => {
              const readingCard = reading.cards.find((c) => c.id === selectedCard.id);
              const posInfo = spreadId ? getPositionInfo(readingCard?.position ?? 0, spreadId) : null;
              const adjacentCards = readingCard ? getAdjacentCards(readingCard) : [];

              return (
                <div className="space-y-4">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-3 font-display text-2xl font-medium">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-primary/30 text-xs font-medium text-primary">
                        {selectedCard.id}
                      </span>
                      {selectedCard.name}
                    </DialogTitle>
                  </DialogHeader>

                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    <CardArtworkButton
                      card={selectedCard}
                      cards={spreadLightboxCards}
                      className="mx-auto w-36 shrink-0 rounded-md sm:mx-0 sm:w-40"
                    >
                      <div className="relative aspect-[2/3] overflow-hidden rounded-[4px] border border-primary/20 bg-muted/20 shadow-elevation-2">
                        <CardImage
                          src={getCardFaceUrl(selectedCard.id)}
                          alt={`${selectedCard.name} Lenormand card, number ${selectedCard.id}`}
                          fill
                          className="object-contain"
                          sizes="160px"
                        />
                      </div>
                    </CardArtworkButton>

                    <div className="min-w-0 flex-1 space-y-3">
                      {posInfo && (
                        <div>
                          <div className="text-xs text-muted-foreground">{posInfo.label}</div>
                          <div className="mt-0.5 text-sm text-foreground/85">{posInfo.meaning}</div>
                        </div>
                      )}

                      <p className="text-sm leading-relaxed text-foreground/90">
                        {selectedCard.meaning?.general || selectedCard.uprightMeaning}
                      </p>

                      {selectedCard.keywords?.length > 0 && (
                        <div>
                          <h4 className="mb-1.5 text-xs font-medium text-muted-foreground">
                            Keywords
                          </h4>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedCard.keywords.slice(0, 5).map((keyword) => (
                              <span key={keyword} className="rounded-full border border-border/60 bg-muted/40 px-2.5 py-0.5 text-xs text-foreground/80">
                                {keyword}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {adjacentCards.length > 0 && (
                    <div>
                      <h4 className="mb-2 text-xs font-medium text-muted-foreground">
                        Adjacent combinations · contextual interpretations
                      </h4>
                      <div className="space-y-2">
                        {adjacentCards.map((adjCard, index) => {
                          const card = getCardByIdMemo(adjCard.id);
                          if (!card) return null;
                          const selectedOrdinal = ordinalByCardPosition.get(readingCard?.position ?? -1);
                          const adjacentOrdinal = ordinalByCardPosition.get(adjCard.position);
                          const combination =
                            selectedOrdinal !== undefined && adjacentOrdinal !== undefined
                              ? combinationByOrdinalPair.get(`${selectedOrdinal}-${adjacentOrdinal}`)
                              : undefined;
                          const [firstPosition, secondPosition] = combination
                            ? combination.positions.split("-").map(Number)
                            : [undefined, undefined];
                          const firstCard = getCardByIdMemo(
                            (firstPosition !== undefined ? orderedReadingCards[firstPosition - 1]?.id : undefined) ??
                              selectedCard.id,
                          ) ?? selectedCard;
                          const secondCard = getCardByIdMemo(
                            (secondPosition !== undefined ? orderedReadingCards[secondPosition - 1]?.id : undefined) ??
                              adjCard.id,
                          ) ?? card;
                          return (
                            <div
                              key={index}
                              className="flex items-center gap-3 rounded-lg border border-border/50 bg-card/50 p-2.5"
                            >
                              <div className="flex shrink-0 items-center gap-1">
                                <MemoizedCard card={firstCard} size="sm" showLabel={false} />
                                <span className="text-sm font-medium text-primary">→</span>
                                <MemoizedCard card={secondCard} size="sm" showLabel={false} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-medium text-foreground">
                                  {combination?.cards ?? `${selectedCard.name} → ${card.name}`}
                                </div>
                                <div className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-primary/80">
                                  Contextual interpretation
                                  {combination?.contextualDomain ? ` · ${combination.contextualDomain}` : ""}
                                </div>
                                <div
                                  className="mt-0.5 text-xs leading-relaxed text-muted-foreground"
                                  title={combination?.provenance}
                                >
                                  {combination?.meaning ??
                                    "Contextual interpretation unavailable for this pair."}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <a
                    href={`/learn/card-meanings/${selectedCard.id}`}
                    className="block border-t border-border/50 pt-3 text-sm text-primary hover:underline"
                    onClick={() => setSelectedCard(null)}
                  >
                    View full meaning of {selectedCard.name} →
                  </a>
                </div>
              );
            })()}
        </DialogContent>
      </Dialog>
    </div>
  );
});
