import { CARD_PROFILES } from "./knowledge/cards";
import { KNOWLEDGE_BANK, KNOWLEDGE_PROVENANCE } from "./knowledge/bank";
import { createQuestionAnalysis, resolveQuestionAnalysis, type QuestionAnalysis } from "./question-router";
import { SIGNIFICATOR_CARDS, TOPIC_CARDS } from "./card-subjects";
import type { QuestionUnderstandingHint } from "./question-understanding";
import { buildSpreadFacts, pairKey, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, type HouseMeaning, type PairMeaning, type RelationGraph } from "./relation-graph";
import {
  type QuestionSubject,
  type QuestionIntent,
  type PlannedCombination,
  type InterpretationPlan,
  type PlanSynthesis,
} from "./schema";
import type { SpreadId } from "@/lib/spread-definitions";

interface EngineInput {
  spreadId: SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  originalQuestion?: string;
  focus?: { subject?: QuestionSubject; intent?: QuestionIntent } | null;
  understanding?: QuestionUnderstandingHint | null;
}

export interface PlanResult {
  plan: InterpretationPlan;
  facts: SpreadFacts;
  rel: RelationGraph;
}

function cardMeaning(cardId: number): string {
  return KNOWLEDGE_BANK[`card.${cardId}`] ?? CARD_PROFILES[cardId]?.name ?? `Card ${cardId}`;
}

function cardProvenance(cardId: number): string {
  return KNOWLEDGE_PROVENANCE.card(CARD_PROFILES[cardId]?.sourceIds ?? []);
}

function pairKeyForPositions(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function labelForPair(edge: PairMeaning): string {
  const a = CARD_PROFILES[edge.pair.cardA]?.name ?? `Card ${edge.pair.cardA}`;
  const b = CARD_PROFILES[edge.pair.cardB]?.name ?? `Card ${edge.pair.cardB}`;
  return `${a} → ${b}`;
}

function pairCombination(edge: PairMeaning): PlannedCombination {
  const { pair } = edge;
  return {
    key: `pair.${pairKeyForPositions(pair.positionA, pair.positionB)}.${pairKey(pair.cardA, pair.cardB)}`,
    cardIds: [pair.cardA, pair.cardB],
    positions: [pair.positionA, pair.positionB],
    relationType: pair.relationType,
    meaning: edge.meaning,
    provenance: edge.provenance,
  };
}

function houseCombination(house: HouseMeaning): PlannedCombination {
  return {
    key: `house.${house.house}.${house.cardId}`,
    cardIds: [house.cardId],
    positions: [house.position],
    relationType: "house-relation",
    meaning: house.meaning,
    provenance: house.provenance,
  };
}

function singleCombination(facts: SpreadFacts): PlannedCombination {
  const card = facts.cards[0]!;
  return {
    key: `card.${card.cardId}`,
    cardIds: [card.cardId],
    positions: [1],
    relationType: "single-card",
    meaning: cardMeaning(card.cardId),
    provenance: cardProvenance(card.cardId),
  };
}

function topicCardIds(analysis: QuestionAnalysis): number[] {
  const subject = analysis.subject;
  if (!subject || subject === "general") return [];
  return TOPIC_CARDS[subject] ?? [];
}

function topicPositions(facts: SpreadFacts, analysis: QuestionAnalysis): Set<number> {
  const topic = new Set(topicCardIds(analysis));
  if (!topic.size) return new Set();
  return new Set(
    facts.cards.filter((card) => topic.has(card.cardId)).map((card) => card.position),
  );
}

function edgeText(edge: PairMeaning): string {
  return `${labelForPair(edge)}: ${edge.meaning}`;
}

function houseText(house: HouseMeaning): string {
  return house.meaning;
}

function lineAnswerEvidence(rel: RelationGraph): PairMeaning[] {
  return [...rel.edges].sort(
    (a, b) => a.pair.positionA - b.pair.positionA || a.pair.positionB - b.pair.positionB,
  );
}

function gridAnswerEvidence(
  facts: SpreadFacts,
  rel: RelationGraph,
  analysis: QuestionAnalysis,
): { pairs: PairMeaning[]; houses: HouseMeaning[] } {
  const focal = new Set<number>([
    ...(facts.centre ? [facts.centre.position] : []),
    ...facts.centreAxis.map((card) => card.position),
    ...facts.significators.map((sig) => sig.position),
    ...topicPositions(facts, analysis),
  ]);
  const edgesByPositions = new Map(
    rel.edges.map((edge) => [pairKeyForPositions(edge.pair.positionA, edge.pair.positionB), edge]),
  );

  if (facts.spreadId === "grand-tableau") {
    const significatorPositions = new Set(facts.significators.map((sig) => sig.position));
    const pairs = rel.edges.filter(
      (edge) =>
        significatorPositions.has(edge.pair.positionA) ||
        significatorPositions.has(edge.pair.positionB),
    );
    const houses = rel.houses.filter((house) => focal.has(house.position));
    return { pairs, houses };
  }

  const triples = facts.triples.filter((triple) =>
    triple.positions.some((position) => focal.has(position)),
  );
  const selectedTriples = triples.length ? triples : facts.triples;
  const keys = new Set<string>();
  for (const triple of selectedTriples) {
    keys.add(pairKeyForPositions(triple.positions[0]!, triple.positions[1]!));
    keys.add(pairKeyForPositions(triple.positions[1]!, triple.positions[2]!));
  }
  const pairs = [...keys]
    .map((key) => edgesByPositions.get(key))
    .filter((edge): edge is PairMeaning => Boolean(edge));
  return { pairs, houses: [] };
}

function answerText(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  rel: RelationGraph,
): { focus: string; summary: string } {
  const question = (analysis.normalizedQuestion ?? analysis.question ?? "").trim();
  const focused = question || analysis.outcome?.trim() || "the situation";
  const options = analysis.options ?? [];
  const lead =
    options.length >= 2
      ? `For the choice between "${options[0]}" and "${options[1]}", the reading for "${focused}" gives:`
      : `For "${focused}", the reading gives:`;

  let pieces: string[] = [];
  if (facts.layout === "single") {
    const card = facts.cards[0]!;
    pieces = [`${card.name}: ${cardMeaning(card.cardId)}`];
  } else if (facts.layout === "line") {
    const centre = facts.cards[Math.floor(facts.cards.length / 2)]!;
    pieces = [
      `Centre card ${centre.name}: ${cardMeaning(centre.cardId)}`,
      ...lineAnswerEvidence(rel).map(edgeText),
    ];
  } else {
    const { pairs, houses } = gridAnswerEvidence(facts, rel, analysis);
    const centreAxis = facts.centreAxis.length > 1 ? facts.centreAxis : facts.centre ? [facts.centre] : [];
    const centreText = centreAxis.length
      ? `Centre${centreAxis.length > 1 ? " axis" : ""}: ${centreAxis.map((card) => `${card.name} at position ${card.position}`).join(", ")}.`
      : "";
    const significatorText = facts.significators.length
      ? `Significators: ${facts.significators.map((sig) => `${CARD_PROFILES[sig.cardId]?.name ?? `Card ${sig.cardId}`} at position ${sig.position}`).join(", ")}.`
      : "";
    const topicIds = topicCardIds(analysis);
    const presentTopics = facts.cards.filter((card) => topicIds.includes(card.cardId));
    const topicText = presentTopics.length
      ? `Topic cards: ${presentTopics.map((card) => `${card.name} at position ${card.position}`).join(", ")}.`
      : "";
    const structure = [significatorText, centreText, topicText].filter(Boolean).join(" ");
    pieces = [structure, ...houses.map(houseText), ...pairs.map(edgeText)].filter(Boolean);
  }

  return {
    focus: focused,
    summary: pieces.length ? `${lead} ${pieces.join(" ")}` : lead,
  };
}

function predefinedNativeAnalysis(question: string, spreadId: string): QuestionAnalysis {
  const daily = spreadId === "daily-card";
  return createQuestionAnalysis(question, {
    subject: daily ? "general" : null,
    intent: daily ? "current" : null,
    understood: Boolean(question.trim()),
    understandingSource: "native-predefined",
  });
}

export function buildInterpretationPlan(input: EngineInput): PlanResult {
  const nativeBoundary = input.spreadId === "daily-card" || !input.question.trim();
  const analysis =
    nativeBoundary && !input.understanding
      ? predefinedNativeAnalysis(input.question, input.spreadId)
      : resolveQuestionAnalysis(input.question, {
          originalQuestion: input.originalQuestion,
          focus: input.focus,
          understanding: input.understanding ?? null,
        });
  const facts = buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  const rel = buildRelationGraph(facts);

  const combinations: PlannedCombination[] = [];
  if (facts.layout === "single") {
    combinations.push(singleCombination(facts));
  } else {
    combinations.push(...rel.edges.map(pairCombination));
    if (facts.layout === "grid") combinations.push(...rel.houses.map(houseCombination));
  }

  const analysisSubject = analysis.understood ? analysis.subject : analysis.subject ?? null;
  const synthesis: PlanSynthesis = answerText(
    { ...analysis, subject: analysisSubject },
    facts,
    rel,
  );
  const plan: InterpretationPlan = {
    question: input.question,
    spreadId: input.spreadId,
    analysis: {
      subject: analysis.subject,
      intent: analysis.intent,
      originalQuestion: analysis.originalQuestion,
      normalizedQuestion: analysis.normalizedQuestion ?? null,
      outcome: analysis.outcome,
      options: analysis.options,
      focus: analysis.focus ?? null,
      understandingSource: analysis.understandingSource,
      understood: analysis.understood,
    },
    combinations,
    synthesis,
  };
  return { plan, facts, rel };
}

export function pairSelectionKey(cardA: number, cardB: number): string {
  return `pair.${pairKey(cardA, cardB)}`;
}

export { SIGNIFICATOR_CARDS };
