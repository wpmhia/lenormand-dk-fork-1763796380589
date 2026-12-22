import { CARD_CATALOG, getCardCatalogMap } from "@/lib/card-catalog";
import { classifyPairRelation, RELATION_DIRECTION } from "@/lib/interpretation/engine-relations";
import { interpretPairContext } from "@/lib/interpretation/contextual";
import {
  DOMAIN_LABELS,
  type MeaningDomain,
} from "@/lib/interpretation/knowledge/context";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";
import { pairKey } from "@/lib/interpretation/structured-facts";
import type { QuestionSubject, SymbolicDirection } from "@/lib/interpretation/schema";
import type { Card } from "@/lib/types";

export interface CombinationContext {
  id: string;
  label: string;
  description: string;
  domain: MeaningDomain;
  subjects: QuestionSubject[];
}

export const COMBINATION_CONTEXTS: readonly CombinationContext[] = [
  {
    id: "general",
    label: "General situation",
    description: "Everyday questions without a narrower life domain.",
    domain: "general",
    subjects: [],
  },
  {
    id: "relationships",
    label: "Love & relationships",
    description: "Questions about a bond, attraction or emotional connection.",
    domain: "relationships",
    subjects: ["love", "attraction"],
  },
  {
    id: "marriage",
    label: "Marriage & commitment",
    description: "Questions about partnership, agreements or cycles.",
    domain: "marriage",
    subjects: ["marriage"],
  },
  {
    id: "career",
    label: "Work & career",
    description: "Questions about a role, workplace or professional direction.",
    domain: "career",
    subjects: ["career"],
  },
  {
    id: "business",
    label: "Business & trade",
    description: "Questions about ventures, clients or commerce.",
    domain: "business",
    subjects: ["business"],
  },
  {
    id: "money",
    label: "Money & resources",
    description: "Questions about income, costs or material resources.",
    domain: "money",
    subjects: ["money"],
  },
  {
    id: "housing",
    label: "Home & housing",
    description: "Questions about a home, property or move.",
    domain: "housing",
    subjects: ["housing"],
  },
  {
    id: "communication",
    label: "Communication",
    description: "Questions about messages, conversations or news.",
    domain: "communication",
    subjects: ["communication"],
  },
  {
    id: "decisions",
    label: "Choices & decisions",
    description: "Questions weighing options or facing a fork.",
    domain: "decisions",
    subjects: ["decisions"],
  },
  {
    id: "wellbeing",
    label: "Health & wellbeing",
    description: "Reflection on energy, rest and everyday wellbeing.",
    domain: "wellbeing",
    subjects: ["health"],
  },
  {
    id: "travel",
    label: "Travel & distance",
    description: "Questions about a journey, departure or distance.",
    domain: "travel",
    subjects: ["travel"],
  },
  {
    id: "education",
    label: "Study & learning",
    description: "Questions about study, training or research.",
    domain: "education",
    subjects: ["education"],
  },
] as const;

export const COMBINATION_CONTEXT_BY_ID = new Map(
  COMBINATION_CONTEXTS.map((context) => [context.id, context]),
);

export const RELATION_LABELS: Record<string, string> = {
  "adverse-resolved": "Difficulty met by a resolution",
  "closure-then-renewal": "Closure followed by renewal",
  "clarity-after-doubt": "Clarity following doubt",
  reopening: "Reopening",
  "resolution-blocked": "Resolution held back",
  "closure-threat": "Closure or interruption",
  contradiction: "Tension or contradiction",
  "adverse-standing": "Difficulty left standing",
  "obstruction-standing": "Obstruction left in place",
  transformation: "Transformation",
  escalation: "Escalation",
  diminishment: "Gradual diminishment",
  "support-under-strain": "Support under strain",
  "adverse-mitigated": "Difficulty softened",
  reinforcement: "Reinforcement",
  "opportunity-firming": "Opportunity made firmer",
  "persons-meet": "Two person cards meet",
  "person-context": "Person in context",
  continuation: "Continuation",
  modification: "Modification",
};

export function getRelationLabel(relation: string): string {
  return RELATION_LABELS[relation] ?? "Contextual relationship";
}

export function getDirectionLabel(direction: SymbolicDirection): string {
  switch (direction) {
    case "favourable":
      return "Constructive emphasis";
    case "unfavourable":
      return "Difficult emphasis";
    case "mixed":
      return "Mixed emphasis";
    default:
      return "Open emphasis";
  }
}

export interface KnowledgeBankPairNote {
  /** The bank stores each pair once, with the lower card number first. */
  firstCard: Card;
  secondCard: Card;
  text: string;
}

export interface CombinationReading {
  first: Card;
  second: Card;
  context: CombinationContext;
  relation: string;
  relationLabel: string;
  direction: SymbolicDirection;
  directionLabel: string;
  interpretation: string;
  knowledgeBank: KnowledgeBankPairNote | null;
  reversed: {
    relation: string;
    relationLabel: string;
    direction: SymbolicDirection;
    directionLabel: string;
    interpretation: string;
    differs: boolean;
  };
}

export function getKnowledgeBankPairNote(
  firstCardId: number,
  secondCardId: number,
): KnowledgeBankPairNote | null {
  const map = getCardCatalogMap();
  const canonicalFirstId = Math.min(firstCardId, secondCardId);
  const canonicalSecondId = Math.max(firstCardId, secondCardId);
  const canonicalFirst = map.get(canonicalFirstId);
  const canonicalSecond = map.get(canonicalSecondId);
  if (!canonicalFirst || !canonicalSecond) return null;
  const text = KNOWLEDGE_BANK[`pair.${pairKey(canonicalFirstId, canonicalSecondId)}`];
  if (!text) return null;
  return {
    firstCard: canonicalFirst,
    secondCard: canonicalSecond,
    text,
  };
}

function buildDirectedReading(
  firstId: number,
  secondId: number,
  context: CombinationContext,
): {
  relation: string;
  relationLabel: string;
  direction: SymbolicDirection;
  directionLabel: string;
  interpretation: string;
} {
  const relation = classifyPairRelation(firstId, secondId, context.subjects);
  const direction = RELATION_DIRECTION[relation] ?? "unclear";
  const reading = interpretPairContext(
    firstId,
    secondId,
    relation,
    context.domain,
  );
  return {
    relation,
    relationLabel: getRelationLabel(relation),
    direction,
    directionLabel: getDirectionLabel(direction),
    interpretation: reading.text,
  };
}

/**
 * Ordered, contextual combination reading from the native interpretation engine.
 * No AI calls: the relation comes from classifyPairRelation and the prose from
 * interpretPairContext. The native knowledge bank note is source-labelled separately.
 */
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
    COMBINATION_CONTEXT_BY_ID.get(contextId) ??
    COMBINATION_CONTEXT_BY_ID.get("general")!;

  const forward = buildDirectedReading(firstCardId, secondCardId, context);
  const reverse = buildDirectedReading(secondCardId, firstCardId, context);

  return {
    first,
    second,
    context,
    ...forward,
    knowledgeBank: getKnowledgeBankPairNote(firstCardId, secondCardId),
    reversed: {
      ...reverse,
      differs:
        reverse.relation !== forward.relation ||
        reverse.direction !== forward.direction ||
        reverse.interpretation !== forward.interpretation,
    },
  };
}

export function getCombinationContextDescription(
  context: CombinationContext,
): string {
  return `${context.label}: ${context.description} The contextual wording is drawn for ${DOMAIN_LABELS[context.domain]}.`;
}

export const ALL_CARD_IDS: readonly number[] = CARD_CATALOG.map((card) => card.id);
