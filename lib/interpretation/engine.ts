import { CARD_PROFILES } from "./knowledge/cards";
import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { createQuestionAnalysis, resolveQuestionAnalysis, type QuestionAnalysis } from "./question-router";
import { SUBJECT_CARD_RELEVANCE, SIGNIFICATOR_CARDS } from "./card-subjects";
import type { QuestionUnderstandingHint } from "./question-understanding";
import { SUBJECT_PHRASES } from "./knowledge/answers";
import { buildSpreadFacts, pairKey, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, isCardRelevantToSubjects, type RelationGraph } from "./relation-graph";
import { classifyPairRelation, classifyTriple, combineDirections } from "./engine-relations";
import { contextualMeaning, DOMAIN_LABELS, meaningDomain, type MeaningDomain } from "./knowledge/context";
import {
  type QuestionSubject,
  type QuestionIntent,
  type PlannedCombination,
  type InterpretationPlan,
  type SymbolicDirection,
  type EvidenceRef,
  type PlanSynthesis,
} from "./schema";
import type { SpreadId } from "@/lib/spread-definitions";

interface EngineInput {
  spreadId: SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  originalQuestion?: string;
  /** Manual focus chosen by the reader when automatic recognition could not classify. */
  focus?: { subject?: QuestionSubject; intent?: QuestionIntent } | null;
  /** English-normalised understanding from the understanding service or a neutral fallback for non-English input. */
  understanding?: QuestionUnderstandingHint | null;
}

export interface PlannedUnit {
  key: string;
  cardIds: number[];
  positions: number[];
  relationType: PlannedCombination["relationType"];
  relation: string;
  direction: SymbolicDirection;
  role: "core" | "movement" | "tension" | "houses";
  /** Authoritative meaning copied from the semantic combination; never re-interpreted later. */
  meaning: string;
  brief: string;
  provenance: string;
  evidence: EvidenceRef;
}

function toCombination(unit: PlannedUnit): PlannedCombination {
  return {
    key: unit.key,
    cardIds: unit.cardIds,
    positions: unit.positions,
    relationType: unit.relationType,
    relation: unit.relation,
    direction: unit.direction,
    priority: unit.role === "core" ? 0 : unit.role === "movement" ? 1 : 2,
    group: unit.role === "houses" ? "houses" : null,
    domain: unit.role,
    meaning: unit.meaning,
    provenance: unit.provenance,
    evidence: unit.evidence,
  };
}

function cardMeaningText(cardId: number, domain: MeaningDomain): string {
  const profile = CARD_PROFILES[cardId];
  const meaning = contextualMeaning(cardId, domain);
  const documented = KNOWLEDGE_BANK[`card.${cardId}`];
  return `${profile?.name ?? "The card"}: ${documented ?? ""} Contextual reading for ${DOMAIN_LABELS[domain]}: ${meaning.clause}.`.trim();
}

function cardBrief(cardId: number, domain: MeaningDomain): string {
  const profile = CARD_PROFILES[cardId];
  const meaning = contextualMeaning(cardId, domain);
  return `${profile?.name ?? "the card"} (${profile?.concepts.slice(0, 3).join(", ") ?? "theme"}; ${meaning.noun})`;
}

function cardProvenance(cardId: number, domain: MeaningDomain): string {
  const sources = CARD_PROFILES[cardId]?.sourceIds.join(", ") ?? "traditional card profile";
  return `documented traditional card meaning (${sources}) + original contextual meaning for ${DOMAIN_LABELS[domain]}`;
}

function tripleRelationType(facts: SpreadFacts, positions: number[]): PlannedCombination["relationType"] {
  const group = facts.groups.find(
    (item) => item.positions.length === positions.length && item.positions.every((p, index) => p === positions[index]),
  );
  if (group?.kind === "row") return "row";
  if (group?.kind === "column") return "column";
  if (group?.kind === "diagonal") return "diagonal";
  return facts.layout === "line" ? "sequence" : "sequence";
}

function pushTripleUnit(
  units: PlannedUnit[],
  facts: SpreadFacts,
  triple: RelationGraph["triples"][number],
  role: PlannedUnit["role"],
  descriptionPrefix: string,
) {
  const relationType = tripleRelationType(facts, triple.positions);
  units.push({
    key: `triple.${triple.positions.join("-")}.${triple.relation}`,
    cardIds: triple.cardIds,
    positions: triple.positions,
    relationType,
    relation: triple.relation,
    direction: triple.direction,
    role,
    meaning: triple.meaning,
    brief: triple.brief,
    provenance: triple.provenance,
    evidence: {
      cards: triple.cardIds,
      positions: triple.positions,
      relationType,
      description: `${descriptionPrefix} positions ${triple.positions.join("-")}, read as ${triple.relation}`,
    },
  });
}

function pushPairUnit(
  units: PlannedUnit[],
  edge: RelationGraph["edges"][number],
  role: PlannedUnit["role"],
  relationType: PlannedCombination["relationType"],
  descriptionPrefix: string,
) {
  units.push({
    key: `pair.${edge.evidence.positions.join("-")}.${pairKey(edge.pair.cardA, edge.pair.cardB)}`,
    cardIds: edge.evidence.cardIds,
    positions: edge.evidence.positions,
    relationType,
    relation: edge.relation,
    direction: edge.direction,
    role,
    meaning: edge.meaning,
    brief: edge.brief,
    provenance: edge.provenance,
    evidence: {
      cards: edge.evidence.cardIds,
      positions: edge.evidence.positions,
      relationType,
      description: `${descriptionPrefix} positions ${edge.evidence.positions.join(" and ")}, read as ${edge.relation}`,
    },
  });
}

function isTensionRelation(relation: string): boolean {
  return relation === "contradiction" || relation === "escalation";
}

function buildUnits(
  input: EngineInput,
  facts: SpreadFacts,
  rel: RelationGraph,
  intent: QuestionIntent | null,
  domain: MeaningDomain,
  relevantCards: Set<number>,
): PlannedUnit[] {
  const guidanceIntent = intent === "behavioral-guidance" || intent === "communication-guidance";
  const units: PlannedUnit[] = [];

  if (facts.layout === "single") {
    const cardId = input.cardIds[0]!;
    units.push({
      key: `card.${cardId}`,
      cardIds: [cardId],
      positions: [1],
      relationType: "single-card",
      relation: "single-card",
      direction: "unclear",
      role: "core",
      meaning: cardMeaningText(cardId, domain),
      brief: cardBrief(cardId, domain),
      provenance: cardProvenance(cardId, domain),
      evidence: { cards: [cardId], positions: [1], relationType: "single-card", description: "the single drawn card" },
    });
    return units;
  }

  if (facts.layout === "line") {
    const centralPosition = facts.centre?.position ?? Math.ceil(input.cardIds.length / 2);
    const centralTriple = rel.triples.find((triple) => triple.positions[1] === centralPosition);
    if (centralTriple) {
      pushTripleUnit(units, facts, centralTriple, "core", "the three-card sequence at");
    }
    for (const triple of rel.triples) {
      if (triple === centralTriple) continue;
      pushTripleUnit(
        units,
        facts,
        triple,
        triple.direction === "unfavourable" ? "tension" : "movement",
        "the three-card sequence at",
      );
    }
    for (const edge of rel.edges) {
      pushPairUnit(
        units,
        edge,
        guidanceIntent ? "core" : isTensionRelation(edge.relation) ? "tension" : "movement",
        "directed-pair",
        "the adjacent pair at",
      );
    }
    return units;
  }

  if (facts.spreadId === "grand-tableau") {
    const sigPositions = facts.significators.map((sig) => sig.position);
    const anchors = new Set<number>([
      ...sigPositions,
      ...facts.centreAxis.map((card) => card.position),
    ]);
    const outsetRelevant = facts.cards
      .filter((card) => relevantCards.has(card.cardId))
      .map((card) => card.position);
    for (const position of outsetRelevant.slice(0, 6)) anchors.add(position);

    const tripleUnits: PlannedUnit[] = [];
    const pairUnits: PlannedUnit[] = [];
    const houseUnits: PlannedUnit[] = [];
    const columns = facts.columns ?? 9;

    for (const anchor of anchors) {
      const isSig = sigPositions.includes(anchor);
      for (const edge of rel.edges) {
        if (!edge.evidence.positions.includes(anchor)) continue;
        pushPairUnit(
          pairUnits,
          edge,
          isTensionRelation(edge.relation) ? "tension" : isSig ? "core" : "movement",
          "adjacent-pair",
          "the neighbouring pair at",
        );
      }
      for (const kind of ["row", "column"] as const) {
        const windows = rel.triples.filter((triple) => {
          if (!triple.positions.includes(anchor)) return false;
          if (kind === "row") {
            return (
              triple.positions[1] === triple.positions[0]! + 1 &&
              triple.positions[2] === triple.positions[0]! + 2 &&
              Math.floor((triple.positions[0]! - 1) / columns) ===
                Math.floor((triple.positions[1]! - 1) / columns)
            );
          }
          return (
            triple.positions[1] === triple.positions[0]! + columns &&
            triple.positions[2] === triple.positions[0]! + columns * 2
          );
        });
        for (const window of windows.slice(0, 2)) {
          pushTripleUnit(
            tripleUnits,
            facts,
            window,
            isSig && kind === "row" ? "core" : "movement",
            `the ${kind} through position ${anchor} at`,
          );
        }
      }
    }

    const selectedHouses = rel.houses
      .filter((house) => house.focal > 0 || house.relevance > 0)
      .sort((a, b) => b.focal + b.relevance - (a.focal + a.relevance) || a.house - b.house)
      .slice(0, 6);
    for (const house of selectedHouses) {
      houseUnits.push({
        key: `house.relation.${house.house}`,
        cardIds: [house.cardId],
        positions: [house.position],
        relationType: "house-relation",
        relation: `card-in-house-${house.affinity}`,
        direction: "unclear",
        role: "houses",
        meaning: house.text,
        brief: `${house.cardName || CARD_PROFILES[house.cardId]?.name || "The card"} in House ${house.house} (${house.houseTheme})`,
        provenance: house.provenance,
        evidence: {
          cards: [house.cardId],
          positions: [house.position],
          relationType: "house-relation",
          description: house.evidence.scope,
        },
      });
    }

    const dedupe = (items: PlannedUnit[]) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        const key = `${item.key}@${item.positions.join("-")}@${item.cardIds.join(",")}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };
    // Anchors are visited in traditional order: significators, centre axis, then question-relevant
    // cards. Selection keeps that order rather than inventing an outcome score.
    return [
      ...dedupe(tripleUnits).slice(0, 8),
      ...dedupe(pairUnits).slice(0, 12),
      ...houseUnits,
    ];
  }

  const centrePos = facts.centre?.position ?? 5;
  for (const triple of rel.triples) {
    const role: PlannedUnit["role"] = triple.positions.includes(centrePos)
      ? "core"
      : triple.direction === "unfavourable"
        ? "tension"
        : "movement";
    pushTripleUnit(units, facts, triple, role, "the line at");
  }
  for (const edge of rel.edges) {
    pushPairUnit(
      units,
      edge,
      isTensionRelation(edge.relation) ? "tension" : "movement",
      "adjacent-pair",
      "the adjacent pair at",
    );
  }
  return units;
}

function directionOf(units: PlannedUnit[]): SymbolicDirection {
  const semantic = units.filter((unit) => unit.role !== "houses");
  let direction: SymbolicDirection = "unclear";
  for (const unit of semantic) {
    direction = combineDirections(direction, unit.direction);
  }
  return direction;
}

function summaryUnits(units: PlannedUnit[], facts: SpreadFacts): PlannedUnit[] {
  const pairs = units.filter(
    (unit) => unit.relationType === "directed-pair" || unit.relationType === "adjacent-pair",
  );
  if (facts.layout === "single") return units.filter((unit) => unit.role !== "houses");
  if (facts.layout === "line") {
    return pairs.length ? pairs : units.filter((unit) => unit.role !== "houses");
  }
  if (facts.spreadId === "grand-tableau") {
    const triples = units.filter((unit) => ["row", "column", "sequence"].includes(unit.relationType));
    const houses = units.filter((unit) => unit.role === "houses");
    const chosen = triples.length ? triples : pairs;
    return [...chosen, ...houses];
  }
  const triples = units.filter((unit) => ["row", "column", "diagonal", "sequence"].includes(unit.relationType));
  return triples.length ? triples : pairs.length ? pairs : units;
}

function buildSummary(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  units: PlannedUnit[],
  subjectPhrase: string,
): { focus: string; summary: string } {
  const rawQuestion = (analysis.normalizedQuestion ?? analysis.question ?? "").trim();
  const focus = rawQuestion || subjectPhrase;
  const focusRef = rawQuestion ? `the question "${rawQuestion.replace(/[?.!]+$/, "")}"` : focus;
  const seen = new Set<string>();
  const briefs = summaryUnits(units, facts)
    .map((unit) => unit.brief.replace(/[.]+$/, "").trim())
    .filter((brief) => {
      const key = brief.toLowerCase();
      if (!brief || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const body = briefs.length
    ? briefs.join("; ")
    : "the drawn cards offer no separate combination beyond the card itself";
  return { focus, summary: `For ${focusRef}, ${body}.` };
}

function buildSynthesis(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  units: PlannedUnit[],
  direction: SymbolicDirection,
  subjectPhrase: string,
): PlanSynthesis {
  const { focus, summary } = buildSummary(analysis, facts, units, subjectPhrase);
  const seen = new Set<string>();
  const evidence: EvidenceRef[] = [];
  for (const unit of units) {
    const key = `${unit.evidence.relationType}:${unit.evidence.positions.join("-")}:${unit.evidence.cards.join(",")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    evidence.push(unit.evidence);
  }
  return { direction, focus, summary, evidence };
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

function cardDomain(analysis: QuestionAnalysis): MeaningDomain {
  const subject = analysis.subject && analysis.subject !== "general" ? analysis.subject : null;
  return meaningDomain(subject ?? (analysis.intent === "emotional" ? "love" : null));
}

export interface PlanResult {
  plan: InterpretationPlan;
  facts: SpreadFacts;
  rel: RelationGraph;
  /** The complete selected spread interpretation in semantic selection order. */
  units: PlannedUnit[];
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
  const analysisSubject = analysis.understood ? analysis.subject : null;
  const subjects = analysisSubject && analysisSubject !== "general" ? [analysisSubject] : [];
  const domain = cardDomain(analysis);
  const rel = buildRelationGraph(facts, subjects, domain);
  const relevantCards = new Set<number>();
  for (const subject of subjects) {
    for (const id of SUBJECT_CARD_RELEVANCE[subject]) relevantCards.add(id);
  }
  for (const card of facts.cards) {
    if (isCardRelevantToSubjects(card.cardId, subjects)) relevantCards.add(card.cardId);
  }
  const units = buildUnits(input, facts, rel, analysis.intent, domain, relevantCards);
  const direction = directionOf(units);
  const planned: PlannedCombination[] = units.map((unit) => toCombination(unit));
  const questionContext =
    (analysis.normalizedQuestion ?? analysis.question ?? "").trim() ||
    (input.spreadId === "daily-card" ? SUBJECT_PHRASES.daily : SUBJECT_PHRASES.general);
  const unresolved: string[] = [];
  if (!analysis.understood && input.question.trim()) {
    unresolved.push("The question was read without provider understanding.");
  }
  const directions = new Set(units.map((unit) => unit.direction).filter((value) => value !== "unclear"));
  if (direction === "mixed" && directions.has("favourable") && directions.has("unfavourable")) {
    unresolved.push("The spread carries conflicting indications; both are kept in the reading.");
  }
  const synthesis = buildSynthesis(analysis, facts, units, direction, questionContext);
  const gridLines =
    facts.layout === "grid"
      ? units
          .filter((unit) => ["row", "column", "diagonal", "sequence"].includes(unit.relationType))
          .map((unit) => [...unit.positions])
      : undefined;
  const plan: InterpretationPlan = {
    question: input.question,
    spreadId: input.spreadId,
    analysis: {
      subject: analysisSubject,
      intent: analysis.intent,
      originalQuestion: analysis.originalQuestion,
      normalizedQuestion: analysis.normalizedQuestion ?? null,
      focus: analysis.focus ?? null,
      understandingSource: analysis.understandingSource,
      understood: analysis.understood,
    },
    direction,
    combinations: planned.filter((combination) => combination.priority === 0),
    supporting: planned.filter((combination) => combination.priority === 1),
    contradicting: planned.filter(
      (combination) => combination.priority === 2 && combination.group !== "houses",
    ),
    secondary: planned.filter((combination) => combination.group === "houses"),
    unresolved,
    coverage: { selected: planned.length, missingKeys: [] },
    synthesis,
    gridLines,
  };
  return { plan, facts, rel, units };
}

export function pairSelectionKey(cardA: number, cardB: number): string {
  return `pair.${pairKey(cardA, cardB)}`;
}

export function deriveDirectionFromGraph(rel: RelationGraph): SymbolicDirection {
  let direction: SymbolicDirection = "unclear";
  for (const edge of rel.edges) direction = combineDirections(direction, edge.direction);
  for (const triple of rel.triples) direction = combineDirections(direction, triple.direction);
  return direction;
}

export { classifyPairRelation, classifyTriple, SIGNIFICATOR_CARDS };
