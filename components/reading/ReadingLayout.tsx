import { Reading, Card } from "@/lib/types";
import { SingleCardLayout } from "./SingleCardLayout";
import { GrandTableauLayout } from "./GrandTableauLayout";
import { LinearCardLayout } from "./LinearCardLayout";

interface ReadingLayoutProps {
  reading: Reading;
  spreadId?: string;
  showAdvancedAnalysis: boolean;
  onToggleAnalysis: () => void;
  onCardClick: (card: Card) => void;
  significatorIndices: number[];
  getCardByIdMemo: (id: number) => Card | undefined;
  selectedCardId?: number | null;
}

export function ReadingLayout({
  reading,
  spreadId,
  showAdvancedAnalysis,
  onToggleAnalysis,
  onCardClick,
  significatorIndices,
  getCardByIdMemo,
  selectedCardId = null,
}: ReadingLayoutProps) {
  const validCards = reading.cards
    .map((readingCard, index) => ({
      card: getCardByIdMemo(readingCard.id),
      index,
    }))
    .filter((item): item is { card: Card; index: number } => item.card !== undefined);

  if (reading.layoutType === 1) {
    return (
      <SingleCardLayout
        validCards={validCards}
        onCardClick={onCardClick}
        spreadId={spreadId}
        selectedCardId={selectedCardId}
      />
    );
  }

  if (reading.layoutType === 36) {
    return (
      <GrandTableauLayout
        validCards={validCards}
        showAdvancedAnalysis={showAdvancedAnalysis}
        significatorIndices={significatorIndices}
        onToggleAnalysis={onToggleAnalysis}
        onCardClick={onCardClick}
        selectedCardId={selectedCardId}
      />
    );
  }

  return (
    <LinearCardLayout
      validCards={validCards}
      onCardClick={onCardClick}
      spreadId={spreadId}
      selectedCardId={selectedCardId}
    />
  );
}
