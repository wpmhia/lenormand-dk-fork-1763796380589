import { Reading, Card } from "@/lib/types";
import { SignificatorType } from "@/lib/spreads";
import { SingleCardLayout } from "./SingleCardLayout";
import { GrandTableauLayout } from "./GrandTableauLayout";
import { LinearCardLayout } from "./LinearCardLayout";

interface ReadingLayoutProps {
  reading: Reading;
  spreadId?: string;
  showAdvancedAnalysis: boolean;
  significatorType: SignificatorType;
  onToggleAnalysis: () => void;
  onCardClick: (card: Card) => void;
  significatorIndex: number;
  diagonals: {
    topLeft: number[];
    bottomLeft: number[];
    topRight: number[];
    bottomRight: number[];
  } | null;
  getCardByIdMemo: (id: number) => Card | undefined;
  selectedCardId?: number | null;
}

export function ReadingLayout({
  reading,
  spreadId,
  showAdvancedAnalysis,
  significatorType,
  onToggleAnalysis,
  onCardClick,
  significatorIndex,
  diagonals,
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
        significatorIndex={significatorIndex}
        onToggleAnalysis={onToggleAnalysis}
        onCardClick={onCardClick}
        diagonals={diagonals}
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
