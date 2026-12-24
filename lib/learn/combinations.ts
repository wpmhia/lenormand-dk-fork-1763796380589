import { CARD_CATALOG, getCardCatalogMap } from "@/lib/card-catalog";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";
import { pairKey } from "@/lib/interpretation/structured-facts";
import type { QuestionSubject } from "@/lib/interpretation/schema";
import type { Card } from "@/lib/types";

export interface CombinationContext {
  id: string;
  label: string;
  description: string;
  subjects: QuestionSubject[];
}

export const COMBINATION_CONTEXTS: readonly CombinationContext[] = [
  { id: "general", label: "General situation", description: "Everyday questions without a narrower life domain.", subjects: [] },
  { id: "relationships", label: "Love & relationships", description: "Questions about a bond, attraction or emotional connection.", subjects: ["love", "attraction"] },
  { id: "marriage", label: "Marriage & commitment", description: "Questions about partnership, agreements or cycles.", subjects: ["marriage"] },
  { id: "career", label: "Work & career", description: "Questions about a role, workplace or professional direction.", subjects: ["career"] },
  { id: "business", label: "Business & trade", description: "Questions about ventures, clients or commerce.", subjects: ["business"] },
  { id: "money", label: "Money & resources", description: "Questions about income, costs or material resources.", subjects: ["money"] },
  { id: "housing", label: "Home & housing", description: "Questions about a home, property or move.", subjects: ["housing"] },
  { id: "communication", label: "Communication", description: "Questions about messages, conversations or news.", subjects: ["communication"] },
  { id: "decisions", label: "Choices & decisions", description: "Questions weighing options or facing a fork.", subjects: ["decisions"] },
  { id: "wellbeing", label: "Health & wellbeing", description: "Reflection on energy, rest and everyday wellbeing.", subjects: ["health"] },
  { id: "travel", label: "Travel & distance", description: "Questions about a journey, departure or distance.", subjects: ["travel"] },
  { id: "education", label: "Study & learning", description: "Questions about study, training or research.", subjects: ["education"] },
] as const;

export const COMBINATION_CONTEXT_BY_ID = new Map(
  COMBINATION_CONTEXTS.map((context) => [context.id, context]),
);

export interface KnowledgeBankPairNote {
  firstCard: Card;
  secondCard: Card;
  text: string;
}

export interface CombinationReading {
  first: Card;
  second: Card;
  context: CombinationContext;
  interpretation: string;
  provenance: string;
  knowledgeBank: KnowledgeBankPairNote | null;
}

export function getKnowledgeBankPairNote(
  firstCardId: number,
  secondCardId: number,
): KnowledgeBankPairNote | null {
  const map = getCardCatalogMap();
  const canonicalFirstId = Math.min(firstCardId, secondCardId);
  const canonicalSecondId = Math.max(firstCardId, secondCardId);
  const firstCard = map.get(canonicalFirstId);
  const secondCard = map.get(canonicalSecondId);
  if (!firstCard || !secondCard) return null;
  const text = KNOWLEDGE_BANK[`pair.${pairKey(canonicalFirstId, canonicalSecondId)}`];
  if (!text) return null;
  return { firstCard, secondCard, text };
}

export function getCombinationReading(
  firstCardId: number,
  secondCardId: number,
  contextId: string = "general",
): CombinationReading | null {
  if (firstCardId === secondCardId) return null;
  const map = getCardCatalogMap();
  const first = map.get(firstCardId);
  const second = map.get(secondCardId);
  if (!first || !second) return null;
  const context =
    COMBINATION_CONTEXT_BY_ID.get(contextId) ?? COMBINATION_CONTEXT_BY_ID.get("general")!;
  const knowledgeBank = getKnowledgeBankPairNote(firstCardId, secondCardId);
  return {
    first,
    second,
    context,
    interpretation: knowledgeBank?.text ?? "No documented combination note is recorded for this pair.",
    provenance: "Application-authored pair note (original-contextual; no historical source claim).",
    knowledgeBank,
  };
}

export function getCombinationContextDescription(context: CombinationContext): string {
  return `${context.label}: ${context.description}`;
}

export const ALL_CARD_IDS: readonly number[] = CARD_CATALOG.map((card) => card.id);
