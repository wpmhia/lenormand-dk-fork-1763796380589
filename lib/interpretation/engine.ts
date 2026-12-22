import { CARD_PROFILES } from "./knowledge/cards";
import { resolveQuestionAnalysis, type QuestionAnalysis } from "./question-router";
import { SUBJECT_CARD_RELEVANCE, SIGNIFICATOR_CARDS } from "./card-subjects";
import type { QuestionUnderstandingHint } from "./question-understanding";
import { SUBJECT_PHRASES, STAKES_TEXTS, STORY_TEXTS } from "./knowledge/answers";
import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { buildSpreadFacts, pairKey, type PlacedCard, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, isCardRelevantToSubjects, type RelationGraph, type RelationEvidence } from "./relation-graph";
import { classifyPairRelation, classifyTriple, isAdverseCard, isRenewalCard, isResolvingCard, hasEffect, tripleText, RELATION_PRIORITY } from "./engine-relations";
import { matchingPattern, genericPatternKey, type PatternDefinition } from "./knowledge/patterns";
import { extractNamedEntities } from "./entities";
import { contextualMeaning, meaningDomain, type MeaningDomain } from "./knowledge/context";
import { analyzeQuestionParts, isCompoundQuestion, isFutureTemporalClause, isPresentTemporalClause, type QuestionPart } from "./question-parts";
import { SUBJECT_LABELS, INTENT_LABELS, type QuestionSubject, type QuestionIntent, type PlannedCombination, type InterpretationPlan, type SymbolicDirection, type EvidenceRef, type CardProfile, type SemanticRoles, type PlanSynthesis, type SynthesisCard, type PlanAnswerShape, type PlanGuidance, type SupportAssessment, type ActionOutcomeAssessment } from "./schema";

/**
 * Contextual evidence aggregation. Direction is not decided by one winning relation and
 * not by counting positive cards: relations are clustered into semantic stories (an
 * obstacle and the resolution that touches it belong together), each cluster is weighted
 * by positional focus and question relevance, and the pools compete.
 */

type Band = SymbolicDirection;

function relationWeight(evidence: RelationEvidence): number {
  const rank = RELATION_PRIORITY.indexOf(evidence.relation);
  const decisiveness = rank === -1 ? 1 : Math.max(1, RELATION_PRIORITY.length - rank);
  return decisiveness * (1 + evidence.focal) * (1 + evidence.relevance);
}

function toEvidenceRef(evidence: RelationEvidence): EvidenceRef {
  return {
    cards: evidence.cardIds,
    positions: evidence.positions,
    relationType: evidence.positions.length >= 3 ? "sequence" : "adjacent-pair",
    description: `${evidence.scope}, read as ${evidence.relation}`,
  };
}

interface EvidenceCluster {
  id: string;
  kind: "resolved-adversity" | "standing-adversity" | "mitigation" | "renewal" | "support" | "qualified" | "process";
  direction: Band;
  evidence: RelationEvidence[];
  /** The unique semantic proposition this cluster states, for deduplication. */
  proposition: string;
}

const MITIGATION_RELATIONS = new Set(["adverse-mitigated", "support-under-strain", "contradiction", "resolution-blocked"]);
const RESOLUTION_RELATIONS = new Set(["adverse-resolved", "clarity-after-doubt"]);
const RENEWAL_RELATIONS = new Set(["closure-then-renewal", "reopening", "opportunity-firming"]);
const OBSTRUCTION_RELATIONS = new Set(["escalation", "diminishment", "adverse-standing", "obstruction-standing", "closure-threat"]);
const SUPPORT_RELATIONS = new Set(["reinforcement", "persons-meet"]);
const PROCESS_RELATIONS = new Set(["continuation", "modification", "person-context", "transformation"]);

function tripleOutcome(relation: string, direction: Band): Pick<EvidenceCluster, "kind" | "direction"> {
  if (relation === "triple-resolves") return { kind: "resolved-adversity", direction: "favourable" };
  if (relation === "triple-compounds" || relation === "triple-closure") return { kind: "standing-adversity", direction: "unfavourable" };
  if (relation === "triple-adverse-mitigated") return { kind: "mitigation", direction };
  if (relation === "triple-interrupted-renewal" || relation === "triple-fragile-renewal") {
    return { kind: "qualified", direction: "mixed" };
  }
  if (relation === "triple-confirms" || relation === "triple-reinforces") return { kind: "support", direction: "favourable" };
  return { kind: "process", direction: "unclear" };
}

function pairOutcome(relation: string): Pick<EvidenceCluster, "kind" | "direction"> {
  if (RESOLUTION_RELATIONS.has(relation)) return { kind: "resolved-adversity", direction: "favourable" };
  if (RENEWAL_RELATIONS.has(relation)) return { kind: "renewal", direction: "favourable" };
  if (MITIGATION_RELATIONS.has(relation)) return { kind: "mitigation", direction: "mixed" };
  if (OBSTRUCTION_RELATIONS.has(relation)) return { kind: "standing-adversity", direction: "unfavourable" };
  if (SUPPORT_RELATIONS.has(relation)) return { kind: "support", direction: "favourable" };
  void PROCESS_RELATIONS;
  return { kind: "process", direction: "unclear" };
}

function evidencePriority(cluster: EvidenceCluster): number[] {
  const focal = Math.max(...cluster.evidence.map((item) => item.focal), 0);
  const relevance = Math.max(...cluster.evidence.map((item) => item.relevance), 0);
  const isSequence = cluster.evidence.some((item) => item.positions.length >= 3) ? 1 : 0;
  const decisive = cluster.kind !== "process" ? 1 : 0;
  return [focal, relevance, isSequence, decisive, -Math.min(...cluster.evidence.map((item) => item.positions[0] ?? 99))];
}

/**
 * Explainable, spread-specific evidence selection.
 *
 * Whole sequences are selected first and absorb their internal pairs; remaining adjacent pairs
 * become standalone propositions only when no selected sequence covers them. For the Grand
 * Tableau only lines touching a focal/relevant position enter; houses are contextual placement,
 * not sentiment votes. Direction is decided from the distinct outcome classes (resolution,
 * support, obstruction, mitigation) with no arbitrary weights or ratios.
 */
export function aggregateEvidence(rel: RelationGraph): { direction: Band; clusters: EvidenceCluster[]; dominant: EvidenceCluster | null } {
  const clusters: EvidenceCluster[] = [];
  const consumed = new Set<string>();
  const edgeKey = (edge: RelationGraph["edges"][number]) => edge.evidence.positions.join("-");
  const isGrand = rel.houses.length === 36;
  const inGrandFocus = (evidence: RelationEvidence) => evidence.focal > 0 || evidence.relevance >= 2;

  for (const triple of rel.triples) {
    if (isGrand && !inGrandFocus(triple.evidence)) continue;
    const inside = rel.edges.filter((edge) => edge.evidence.positions.every((position) => triple.positions.includes(position)));
    for (const edge of inside) consumed.add(edgeKey(edge));
    const outcome = tripleOutcome(triple.relation, triple.direction);
    clusters.push({
      id: `sequence-${triple.positions.join("-")}`,
      ...outcome,
      evidence: [triple.evidence, ...inside.map((edge) => edge.evidence)],
      proposition: `sequence:${triple.relation}:${triple.positions.join("-")}:${triple.cardIds.slice().sort((a, b) => a - b).join(".")}`,
    });
  }

  for (const edge of rel.edges) {
    const key = edgeKey(edge);
    if (consumed.has(key)) continue;
    if (isGrand && !inGrandFocus(edge.evidence)) continue;
    const outcome = pairOutcome(edge.relation);
    clusters.push({
      id: `pair-${key}`,
      ...outcome,
      evidence: [edge.evidence],
      proposition: `pair:${edge.relation}:${edge.evidence.positions.join("-")}:${[edge.pair.cardA, edge.pair.cardB].sort((a, b) => a - b).join(".")}`,
    });
  }

  const uniqueClusters = [...new Map(clusters.map((cluster) => [cluster.proposition, cluster])).values()];
  const positive = uniqueClusters.filter((cluster) => cluster.direction === "favourable").length;
  const negative = uniqueClusters.filter((cluster) => cluster.direction === "unfavourable").length;
  const mixed = uniqueClusters.filter((cluster) => cluster.direction === "mixed").length;
  const mitigatedStrain = uniqueClusters.filter((cluster) => cluster.kind === "mitigation" && cluster.direction === "unfavourable").length;

  let direction: Band = "unclear";
  if (positive + negative + mixed > 0) {
    if (mixed > 0) {
      direction =
        positive > negative + mixed && !(negative > 0 && mixed >= 2)
          ? "favourable"
          : negative > positive + mixed
            ? "unfavourable"
            : "mixed";
    } else if (positive > negative) {
      direction = "favourable";
    } else if (negative > positive) {
      direction = "unfavourable";
    } else {
      direction = "mixed";
    }
    // A real obstruction softened by support is mixed evidence, unless obstruction stands alone.
    if (mitigatedStrain > 0 && positive > 0) direction = "mixed";
  }

  const dominant = uniqueClusters.length
    ? [...uniqueClusters].sort((a, b) => {
        const pa = evidencePriority(a);
        const pb = evidencePriority(b);
        for (let index = 0; index < pa.length; index += 1) {
          if (pa[index] !== pb[index]) return pb[index]! - pa[index]!;
        }
        return a.id.localeCompare(b.id);
      })[0]!
    : null;

  return { direction, clusters: uniqueClusters, dominant };
}

export { classifyPairRelation, classifyTriple, tripleText, RELATION_PRIORITY, SIGNIFICATOR_CARDS };

const RELATION_BAND: Record<string, Band> = {
  "adverse-resolved": "favourable", "closure-then-renewal": "favourable", "clarity-after-doubt": "favourable",
  "reinforcement": "favourable", "opportunity-firming": "favourable", "persons-meet": "favourable",
  "resolution-blocked": "mixed", "contradiction": "mixed", "support-under-strain": "mixed", "adverse-mitigated": "mixed",
  "closure-threat": "unfavourable", "escalation": "unfavourable", "diminishment": "unfavourable", "adverse-standing": "unfavourable",
  "continuation": "unclear", "modification": "unclear",
};

function lineShapeKey(rel: RelationGraph): string | null {
  const edges = rel.edges;
  if (edges.length < 2) return null;
  const open = RELATION_BAND[edges[0].relation] ?? "unclear";
  const close = RELATION_BAND[edges[edges.length - 1].relation] ?? "unclear";
  return `shape.${open}.${close}`;
}

function sequenceShape(cardIds: number[]): { pattern: PatternDefinition | null; genericKey: string | null } {
  const classes = cardIds.map((id) => {
    const profile = CARD_PROFILES[id];
    if (!profile) return "neutral" as const;
    return profile.polarity === "challenging" ? ("challenging" as const) : profile.polarity === "supportive" ? ("supportive" as const) : ("neutral" as const);
  });
  const pattern = matchingPattern(classes);
  if (pattern) return { pattern, genericKey: null };
  return { pattern: null, genericKey: genericPatternKey(classes) };
}

interface EngineInput {
  spreadId: import("@/lib/spread-definitions").SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  originalQuestion?: string;
  originalUnderstanding?: QuestionUnderstandingHint | null;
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
  role: "core" | "movement" | "tension" | "houses";
  text?: string;
  evidence: EvidenceRef;
  weight: number;
}

function toCombination(unit: PlannedUnit): PlannedCombination {
  return {
    key: unit.key,
    cardIds: unit.cardIds,
    positions: unit.positions,
    relationType: unit.relationType,
    relation: unit.relation,
    priority: unit.role === "core" ? 0 : unit.role === "movement" ? 1 : 2,
    group: unit.role === "houses" ? "houses" : null,
    domain: unit.role,
    evidence: unit.evidence,
  };
}

function buildUnits(input: EngineInput, facts: SpreadFacts, rel: RelationGraph, subjects: QuestionSubject[], intents: QuestionIntent[] = []): PlannedUnit[] {
  const guidanceIntent = intents.some((intent) => intent === "behavioral-guidance" || intent === "communication-guidance");
  const units: PlannedUnit[] = [];
  const relevantCards = new Set<number>();
  for (const s of subjects) for (const id of SUBJECT_CARD_RELEVANCE[s]) relevantCards.add(id);
  for (const card of facts.cards) {
    if (isCardRelevantToSubjects(card.cardId, subjects)) relevantCards.add(card.cardId);
  }

  if (facts.layout === "single") {
    units.push({
      key: `card.${input.cardIds[0]}`,
      cardIds: [input.cardIds[0]],
      positions: [1],
      relationType: "single-card",
      relation: "single-card",
      role: "core",
      evidence: { cards: [input.cardIds[0]], positions: [1], relationType: "single-card", description: "the single drawn card" },
      weight: 10,
    });
    return units;
  }

  if (facts.layout === "line") {
    const allPositions = input.cardIds.map((_, index) => index + 1);
    if (input.cardIds.length === 3) {
      const central = rel.triples[0];
      const shape = sequenceShape(central.cardIds);
      const scope = `the whole three-card line at positions ${central.positions.join("-")}`;
      if (shape.pattern) {
        units.push({ key: `pattern.${shape.pattern.id}`, cardIds: central.cardIds, positions: central.positions, relationType: "sequence", relation: `line-pattern-${shape.pattern.id}`, role: "core", evidence: { cards: central.cardIds, positions: central.positions, relationType: "sequence", description: scope }, weight: 10 });
      } else {
        units.push({ key: shape.genericKey!, cardIds: central.cardIds, positions: central.positions, relationType: "sequence", relation: "line-shape-generic", role: "core", evidence: { cards: central.cardIds, positions: central.positions, relationType: "sequence", description: scope }, weight: 10 });
      }
    } else {
      const shapeKey = lineShapeKey(rel);
      if (shapeKey) {
        const openingProfile = CARD_PROFILES[input.cardIds[0]!];
        const closingProfile = CARD_PROFILES[input.cardIds[input.cardIds.length - 1]!];
        const openingName = openingProfile?.name ?? "the opening card";
        const closingName = closingProfile?.name ?? "the closing card";
        const openingMeaning = openingProfile?.concepts[0] ?? "its theme";
        const closingMeaning = closingProfile?.concepts[0] ?? "its theme";
        const shapeText = (KNOWLEDGE_BANK[shapeKey] ?? "")
          .replaceAll("{opening}", `${openingName} (${openingMeaning})`)
          .replaceAll("{closing}", `${closingName} (${closingMeaning})`);
        units.push({ key: shapeKey, cardIds: [...input.cardIds], positions: allPositions, relationType: "sequence", relation: "line-shape", role: "core", text: shapeText, evidence: { cards: [...input.cardIds], positions: allPositions, relationType: "sequence", description: `the whole ${input.cardIds.length}-card line, read from the opening pair to the closing pair` }, weight: 10 });
      }
      const centralPosition = facts.centre?.position ?? Math.ceil(input.cardIds.length / 2);
      const centralTriple = rel.triples.find((t) => t.positions[1] === centralPosition);
      if (centralTriple) {
        units.push({ key: `triple.${centralTriple.positions.join("-")}.${centralTriple.relation}`, cardIds: centralTriple.cardIds, positions: centralTriple.positions, relationType: "sequence", relation: centralTriple.relation, role: "core", text: tripleText(centralTriple, centralTriple.cardIds), evidence: { cards: centralTriple.cardIds, positions: centralTriple.positions, relationType: "sequence", description: `the three-card sequence at positions ${centralTriple.positions.join("-")}, read as ${centralTriple.relation}` }, weight: 9 });
      }
    }
    for (const edge of rel.edges) {
      const isTension = edge.relation === "contradiction" || edge.relation === "escalation";
      units.push({ key: `pair.${edge.evidence.positions.join("-")}.${pairKey(edge.pair.cardA, edge.pair.cardB)}`, cardIds: [edge.pair.cardA, edge.pair.cardB], positions: edge.evidence.positions, relationType: "directed-pair", relation: edge.relation, role: guidanceIntent ? "core" : isTension ? "tension" : "movement", evidence: { cards: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "directed-pair", description: `the adjacent pair at positions ${edge.evidence.positions.join(" and ")}, read as ${edge.relation}` }, weight: relationWeight(edge.evidence) + (guidanceIntent ? 2 : 0) });
    }
    return units;
  }

  if (facts.spreadId === "grand-tableau") {
    const sigPositions = facts.significators.map((s) => s.position);
    const primarySigPosition = facts.significator?.position ?? null;
    const anchors = new Set<number>(sigPositions);
    const relevantPositions = facts.cards.filter((c) => relevantCards.has(c.cardId)).map((c) => c.position);
    for (const position of relevantPositions.slice(0, 6)) anchors.add(position);
    const tripleUnits: PlannedUnit[] = [];
    const pairUnits: PlannedUnit[] = [];
    const houseUnits: PlannedUnit[] = [];

    for (const anchor of anchors) {
      const anchorCard = facts.cards[anchor - 1];
      const isSig = sigPositions.includes(anchor);
      const isPrimarySig = anchor === primarySigPosition;
      const neighbours = rel.edges.filter((edge) => edge.evidence.positions.includes(anchor));
      for (const edge of neighbours) {
        pairUnits.push({ key: `pair.${edge.evidence.positions.join("-")}.${pairKey(edge.pair.cardA, edge.pair.cardB)}`, cardIds: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "adjacent-pair", relation: edge.relation, role: edge.relation === "contradiction" || edge.relation === "escalation" ? "tension" : isSig ? "core" : "movement", evidence: { cards: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "adjacent-pair", description: `the neighbouring pair at positions ${edge.evidence.positions.join(" and ")}, read as ${edge.relation}` }, weight: relationWeight(edge.evidence) });
      }
      for (const [kind, weight] of [
        ["row", isPrimarySig ? 12 : isSig ? 9 : 6],
        ["column", isPrimarySig ? 9 : isSig ? 7 : 5],
      ] as const) {
        const windows = rel.triples.filter((triple) => {
          if (!triple.positions.includes(anchor)) return false;
          if (kind === "row") return triple.positions[1] === triple.positions[0] + 1 && triple.positions[2] === triple.positions[0] + 2;
          return triple.positions[1] === triple.positions[0] + facts.columns! && triple.positions[2] === triple.positions[0] + facts.columns! * 2;
        });
        for (const window of windows.slice(0, 2)) {
          const prefix = kind === "row" ? `${anchorCard.name}'s line: ` : `${anchorCard.name}'s column: `;
          tripleUnits.push({ key: `triple.${window.positions.join("-")}.${window.relation}`, cardIds: window.cardIds, positions: window.positions, relationType: "sequence", relation: window.relation, role: isSig && kind === "row" ? "core" : "movement", text: prefix + tripleText(window, window.cardIds), evidence: { cards: window.cardIds, positions: window.positions, relationType: "sequence", description: `the ${kind} through position ${anchor}, positions ${window.positions.join("-")}` }, weight: weight + window.evidence.relevance * 0.5 + (window.hasDifficulty && window.hasResolution ? 0.5 : 0) });
        }
      }
    }

    const selectedHouses = rel.houses
      .filter((house) => house.focal > 0 || house.relevance > 0)
      .sort((a, b) => b.focal + b.relevance - (a.focal + a.relevance) || a.house - b.house)
      .slice(0, 6);
    for (const house of selectedHouses) {
      houseUnits.push({ key: `house.relation.${house.house}`, cardIds: [house.cardId], positions: [house.position], relationType: "house-relation", relation: `card-in-house-${house.affinity}`, role: "houses", text: house.text, evidence: { cards: [house.cardId], positions: [house.position], relationType: "house-relation", description: house.evidence.scope }, weight: 4 });
    }
    const byPriority = (a: PlannedUnit, b: PlannedUnit) =>
      b.weight - a.weight || a.positions[0]! - b.positions[0]!;
    const dedupe = (items: PlannedUnit[]) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        const key = `${item.key}@${item.positions.join("-")}@${item.cardIds.join(",")}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };
    return [
      ...dedupe(tripleUnits).sort(byPriority),
      ...dedupe(pairUnits).sort(byPriority),
      ...houseUnits,
    ];
  }

  const centrePos = facts.centre?.position ?? 5;
  // The narrative uses the same interpreted sequences the aggregation used: rel.triples.
  const sequencesThroughCentre = rel.triples.filter((triple) => triple.positions.includes(centrePos));
  const remainingSequences = rel.triples.filter((triple) => !triple.positions.includes(centrePos));
  const groupOf = (positions: number[]) =>
    facts.groups.find((g) => g.positions.length === positions.length && g.positions.every((p, i) => p === positions[i])) ?? null;

  for (const triple of sequencesThroughCentre) {
    const group = groupOf(triple.positions);
    const kind = group?.kind ?? "line";
    const prefix = kind === "row" ? "Across the middle: " : kind === "column" ? "Up the middle: " : "Along the diagonal: ";
    units.push({ key: `triple.${triple.positions.join("-")}.${triple.relation}`, cardIds: triple.cardIds, positions: triple.positions, relationType: kind === "diagonal" ? "diagonal" : kind === "row" ? "row" : "column", relation: triple.relation, role: "core", text: prefix + tripleText(triple, triple.cardIds), evidence: { cards: triple.cardIds, positions: triple.positions, relationType: kind === "diagonal" ? "diagonal" : kind === "row" ? "row" : "column", description: `the ${kind} through the centre, positions ${triple.positions.join("-")}, read as ${triple.relation}` }, weight: 9 });
  }
  for (const triple of remainingSequences) {
    const group = groupOf(triple.positions);
    const kind = group?.kind ?? "line";
    const prefix = kind === "row" ? `The ${(group?.label ?? "row").toLowerCase()}: ` : `Down the ${kind}: `;
    units.push({ key: `triple.${triple.positions.join("-")}.${triple.relation}`, cardIds: triple.cardIds, positions: triple.positions, relationType: kind === "row" ? "row" : "column", relation: triple.relation, role: triple.direction === "unfavourable" ? "tension" : "movement", text: prefix + tripleText(triple, triple.cardIds), evidence: { cards: triple.cardIds, positions: triple.positions, relationType: kind === "row" ? "row" : "column", description: `the ${kind} at positions ${triple.positions.join("-")}, read as ${triple.relation}` }, weight: 5 });
  }
  const centreEdges = rel.edges.filter((edge) => edge.evidence.positions.includes(centrePos));
  const outerEdges = rel.edges.filter((edge) => !edge.evidence.positions.includes(centrePos));
  const pushEdge = (edge: RelationGraph["edges"][number], weight: number) => {
    units.push({ key: `pair.${edge.evidence.positions.join("-")}.${pairKey(edge.pair.cardA, edge.pair.cardB)}`, cardIds: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "adjacent-pair", relation: edge.relation, role: edge.relation === "contradiction" || edge.relation === "escalation" ? "tension" : "movement", evidence: { cards: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "adjacent-pair", description: `the adjacent pair at positions ${edge.evidence.positions.join(" and ")}, read as ${edge.relation}` }, weight });
  };
  for (const edge of centreEdges) pushEdge(edge, relationWeight(edge.evidence));
  for (const edge of outerEdges.slice(0, 4)) pushEdge(edge, relationWeight(edge.evidence) - 1);
  return units;
}

function buildStakes(analysis: QuestionAnalysis): "medical" | "legal" | "financial" | null {
  if (analysis.subject === "health") return "medical";
  return analysis.stakes;
}

export type EvidenceAggregation = ReturnType<typeof aggregateEvidence>;

export interface PlanResult {
  plan: InterpretationPlan;
  facts: SpreadFacts;
  rel: RelationGraph;
  aggregation: EvidenceAggregation;
  /** The complete spread interpretation, in selection order, with pre-composed texts. */
  units: PlannedUnit[];
}

const KNOWS_STORY_KEY = (story: string): boolean => `answer.story.${story}` in STORY_TEXTS;
const KNOWS_DAILY_KEY = (cardId: number): boolean => cardId >= 1 && cardId <= 36;

export interface RankedGridLine {
  score: number;
  triple: RelationGraph["triples"][number];
  group: SpreadFacts["groups"][number] | null;
  label: string;
}

export function rankGridFindings(facts: SpreadFacts, rel: RelationGraph, subjects: QuestionSubject[] = []): RankedGridLine[] {
  const centerPos = facts.centre?.position ?? 5;
  const primarySigPosition = facts.significator?.position ?? null;
  const significatorPositions = new Set(facts.significators.map((sig) => sig.position));
  const axisPositions = new Set(facts.centreAxis.map((card) => card.position));
  const conventionPositions = new Set(facts.centreConvention.map((card) => card.position));
  const relationStrength = (relation: string, direction: string): number => {
    if (direction === "unclear") return 0;
    if (["triple-resolves", "triple-closure", "triple-interrupted-renewal", "triple-fragile-renewal", "triple-compounds", "triple-blocked"].includes(relation)) return 3;
    return 2;
  };

  return rel.triples
    .filter((triple) => triple.positions.length === 3)
    .map((triple) => {
      const group =
        facts.groups.find(
          (item) =>
            item.positions.length === triple.positions.length &&
            item.positions.every((position, index) => position === triple.positions[index]),
        ) ?? null;
      const axisHits = triple.positions.filter((position) => axisPositions.has(position)).length;
      const conventionHits = triple.positions.filter((position) => conventionPositions.has(position)).length;
      const sigHits = triple.positions.filter((position) => significatorPositions.has(position)).length;
      const primarySigHit = primarySigPosition !== null && triple.positions.includes(primarySigPosition);
      const strength = relationStrength(triple.relation, triple.direction);
      const semanticTension = triple.hasDifficulty && (triple.hasResolution || triple.hasMitigation) ? 2 : 0;
      const score =
        triple.evidence.relevance * 5 +
        triple.evidence.focal * 3 +
        strength * 2 +
        semanticTension +
        axisHits * 2 +
        conventionHits +
        sigHits +
        (primarySigHit ? 5 : 0) +
        (triple.positions.includes(centerPos) ? 1 : 0);
      const label = group?.label ?? `Positions ${triple.positions.join("-")}`;
      return { score, triple, group, label };
    })
    .sort((a, b) => b.score - a.score || a.triple.positions[0]! - b.triple.positions[0]!);
}

export function rankSignificatorNeighbours(
  edges: RelationGraph["edges"],
  significatorPosition: number,
  significatorPositions: number[] = [significatorPosition],
) {
  const strength = (relation: string): number => {
    const index = RELATION_PRIORITY.indexOf(relation);
    if (index === -1) return 0;
    return Math.max(1, RELATION_PRIORITY.length - index);
  };
  return [...edges]
    .filter((edge) => edge.evidence.positions.includes(significatorPosition))
    .sort((a, b) => {
      const score = (edge: RelationGraph["edges"][number]) => {
        const questionRelevance = edge.evidence.relevance * 5;
        const positionalImportance =
          edge.evidence.focal * 3 +
          (edge.evidence.positions.filter((position) => significatorPositions.includes(position)).length * 2);
        const relationStrength = strength(edge.relation) * 2;
        const directional = edge.direction === "unclear" ? 0 : 2;
        return questionRelevance + positionalImportance + relationStrength + directional;
      };
      return score(b) - score(a) || a.evidence.positions[0]! - b.evidence.positions[0]!;
    });
}



function extractPlanFrame(analysis: QuestionAnalysis): InterpretationPlan["frame"] {
  const roles = analysis.semanticRoles;
  const personName = analysis.entities?.find((entity) => entity.type === "person")?.text ?? null;
  return {
    action: analysis.actionPhrase ?? null,
    personName,
    negativeOutcome: analysis.propositionDesirability === "undesirable",
    actor: roles?.actor ?? null,
    recipient: roles?.recipient ?? null,
    actionVerb: roles?.action ?? null,
    purpose: roles?.purpose ?? null,
    temporalContext: analysis.temporalContext ?? roles?.temporalContext ?? null,
  };
}

function predefinedNativeAnalysis(question: string, spreadId: string): QuestionAnalysis {
  const daily = spreadId === "daily-card";
  return {
    question,
    subjects: daily ? ["general"] : [],
    subject: daily ? "general" : null,
    intent: daily ? "current" : null,
    intents: daily ? ["current"] : [],
    negation: false,
    conditional: false,
    assumption: null,
    ambiguous: false,
    isProposition: false,
    propositionDesirability: "neutral",
    propositionConcepts: [],
    actionPhrase: null,
    understood: daily,
    stakes: null,
    temporalContext: null,
    timeframe: daily ? "today" : null,
    originalQuestion: question,
    normalizedQuestion: null,
    semanticTarget: "situation",
    propositionText: null,
    propositionKind: null,
    temporalAspect: null,
    modality: null,
    negationScope: null,
    actionStance: null,
    geographicConstraints: [],
    reportedFacts: [],
    detectedLanguage: "und",
    normalizedLanguage: null,
    entities: [],
    alternatives: [],
    focus: null,
    understandingSource: "native-predefined",
    uncertain: !daily,
    requestedAnswerType: daily ? "interpretation" : "general",
    temporalOrientation: "present",
    referencedEvents: [],
    embeddedAssumptions: [],
    unresolvedAmbiguities: [],
    missingInformation: [],
    implicitSubjects: [],
    semanticConfidence: 0,
    semanticRoles: { actor: null, recipient: null, action: null, purpose: null, temporalContext: null, outcome: null },
  };
}

// Canonical alternative and compound-clause evaluation. The NLG consumes the resulting plan
// fields; it never selects cards, scores leans or decides directions.
const OPTION_STOP_WORDS = new Set([
  "a", "an", "the", "to", "of", "or", "and", "my", "your", "her", "his", "their", "our",
  "i", "me", "we", "us", "is", "are", "be", "do", "does", "should", "would", "could", "with",
  "for", "in", "on", "at", "from", "by", "about", "as", "it", "this", "that", "than",
]);
const OPTION_SYNONYMS: Record<string, string[]> = {
  alone: ["isolation", "distance", "boundaries", "self"],
  solo: ["isolation", "distance", "boundaries", "self"],
  someone: ["person", "friendship", "community", "public", "social", "support"],
  together: ["connection", "friendship", "community", "support", "couple"],
  company: ["friendship", "community", "public", "social"],
  children: ["child", "family", "household"],
  child: ["child", "family", "household"],
  family: ["family", "home", "household"],
  money: ["money", "finance", "resources", "flow"],
  work: ["work", "career", "employment", "job"],
  job: ["work", "career", "employment", "job"],
  travel: ["travel", "journey", "departure", "arrival", "trip"],
  home: ["home", "house", "housing", "security"],
  house: ["home", "house", "housing", "security"],
};

function optionTokens(option: string): string[] {
  return [...new Set(option.toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 1 && !OPTION_STOP_WORDS.has(word)))];
}

function optionEvidence(
  option: string,
  sharedTokens: Set<string>,
  facts: SpreadFacts,
  rel: RelationGraph,
  domain: MeaningDomain,
): { cards: { name: string; noun: string; lean: string }[]; matched: boolean } {
  const tokens = optionTokens(option).filter((token) => !sharedTokens.has(token));
  const terms = [...new Set(tokens.flatMap((token) => [token, ...(OPTION_SYNONYMS[token] ?? [])]))];
  if (!terms.length) return { cards: [], matched: false };
  const scored = facts.cards
    .map((card) => {
      const profile = CARD_PROFILES[card.cardId];
      const meaning = contextualMeaning(card.cardId, domain);
      if (!profile) return null;
      const haystack = `${profile.name} ${profile.concepts.join(" ")} ${profile.subjects.join(" ")} ${meaning.noun} ${meaning.clause}`.toLowerCase();
      const score = terms.reduce((total, term) => total + (term.length >= 3 && haystack.includes(term) ? 1 : 0), 0);
      return score > 0 ? { card, score, meaning } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((a, b) => b.score - a.score);

  return {
    matched: scored.length > 0,
    cards: scored.slice(0, 2).map(({ card, meaning }) => {
      const edges = rel.edges.filter((edge) => edge.evidence.positions.includes(card.position));
      const favourable = edges.filter((edge) => edge.direction === "favourable").length;
      const adverse = edges.filter((edge) => edge.direction === "unfavourable").length;
      const mixed = edges.filter((edge) => edge.direction === "mixed").length;
      const lean = favourable > adverse && favourable >= mixed ? "leans constructive" : adverse > favourable ? "leans strained" : mixed > 0 ? "mixed" : "neutral";
      return { name: card.name, noun: meaning.noun, lean };
    }),
  };
}

function compareAlternativeEvidence(
  options: string[],
  facts: SpreadFacts,
  rel: RelationGraph,
  domain: MeaningDomain,
): string {
  const tokenSets = options.map((option) => new Set(optionTokens(option)));
  const shared = new Set<string>();
  for (const token of tokenSets[0] ?? []) {
    if (tokenSets.slice(1).every((set) => set.has(token))) shared.add(token);
  }
  const analysed = options.map((option) => ({ option, evidence: optionEvidence(option, shared, facts, rel, domain) }));
  const clauses = analysed.map(({ option, evidence }) => {
    if (!evidence.matched) return `No placed card maps directly to ${option}; the spread leaves that option less defined.`;
    const list = evidence.cards.map((card) => `${card.name} (${card.noun}, ${card.lean})`).join(" and ");
    return `For ${option}, the nearest placed evidence is ${list}.`;
  });
  const matched = analysed.filter((item) => item.evidence.matched);
  let conclusion: string;
  if (matched.length === 0) {
    conclusion = "The spread therefore cannot distinguish between these options; it describes the shared conditions of the decision instead.";
  } else if (matched.length < analysed.length) {
    conclusion = "The spread gives a clearer symbolic echo to one option than the other, but this is a lean rather than a fixed assignment.";
  } else {
    const leans = analysed.map((item) => `${item.option}: ${item.evidence.cards.map((card) => card.lean).join("/")}`);
    conclusion = `Both options have symbolic echoes (${leans.join("; ")}), so the cards distinguish them by emphasis and condition rather than by certainty.`;
  }
  return `${clauses.join(" ")} ${conclusion}`;
}

const CLAUSE_STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "if", "then", "than", "so", "to", "of", "for", "from",
  "with", "without", "in", "on", "at", "by", "about", "into", "over", "under", "after", "before",
  "during", "between", "through", "against", "within", "around", "near", "as", "is", "are", "am",
  "was", "were", "be", "been", "being", "do", "does", "did", "will", "would", "should", "could",
  "can", "may", "might", "must", "shall", "has", "have", "had", "i", "me", "my", "mine", "we",
  "us", "our", "ours", "you", "your", "yours", "he", "him", "his", "she", "her", "hers", "it",
  "its", "they", "them", "their", "theirs", "this", "that", "these", "those", "what", "which",
  "who", "whom", "whose", "when", "where", "why", "how", "whether", "now", "today", "tomorrow",
  "currently", "still", "yet", "already", "fully", "completely", "really", "very", "just", "only",
  "also", "too", "not", "no", "yes", "any", "some", "all", "more", "most", "ever", "again", "once",
  "something", "anything", "nothing", "someone", "somebody", "anyone", "everyone", "thing", "things",
  "please", "really", "truly", "stuff", "whatever",
]);

/** General concept bridges used to align everyday question words with the card vocabulary. */
const CLAUSE_SYNONYMS: Record<string, string[]> = {
  commit: ["commitment", "agreement", "loyalty", "stability"],
  committed: ["commitment", "agreement", "loyalty", "stability"],
  commitment: ["commitment", "agreement", "loyalty", "stability"],
  commitments: ["commitment", "agreement", "loyalty", "stability"],
  child: ["child", "family", "household"],
  children: ["child", "family", "household"],
  kid: ["child", "family", "household"],
  kids: ["child", "family", "household"],
  doubt: ["doubt", "uncertainty", "anxiety"],
  doubts: ["doubt", "uncertainty", "anxiety"],
  doubtful: ["doubt", "uncertainty", "anxiety"],
  doubtfulness: ["doubt", "uncertainty", "anxiety"],
  worry: ["anxiety", "uncertainty", "doubt"],
  worried: ["anxiety", "uncertainty", "doubt"],
  anxious: ["anxiety", "uncertainty", "doubt"],
  withdraw: ["withdrawal", "distance", "ending", "isolation", "boundaries"],
  withdraws: ["withdrawal", "distance", "ending", "isolation", "boundaries"],
  withdrew: ["withdrawal", "distance", "ending", "isolation", "boundaries"],
  withdrawn: ["withdrawal", "distance", "ending", "isolation", "boundaries"],
  withdrawal: ["withdrawal", "distance", "ending", "isolation", "boundaries"],
  distance: ["distance", "withdrawal", "journey"],
  distant: ["distance", "withdrawal", "journey"],
  family: ["family", "household", "home", "child"],
  love: ["love", "connection-emotional", "affection", "commitment"],
  loved: ["love", "connection-emotional", "affection", "commitment"],
  relationship: ["love", "connection-emotional", "commitment", "agreement"],
  communication: ["communication", "conversation", "message-written", "news"],
  communicate: ["communication", "conversation", "message-written", "news"],
  conversation: ["conversation", "communication", "message-written"],
  trust: ["loyalty", "trust", "commitment", "agreement"],
  money: ["money-flow", "resources", "abundance", "gain"],
  finance: ["money-flow", "resources", "abundance"],
  financial: ["money-flow", "resources", "abundance"],
  work: ["work", "employment", "career"],
  job: ["work", "employment", "career"],
  career: ["work", "employment", "career"],
  home: ["home", "house", "household", "property"],
  house: ["home", "house", "household", "property"],
  move: ["relocation", "journey", "change"],
  moving: ["relocation", "journey", "change"],
  health: ["health-vitality", "vitality", "growth", "rest"],
  illness: ["health-vitality", "rest", "growth"],
  decision: ["choice", "alternatives", "decision", "certainty"],
  decide: ["choice", "alternatives", "decision", "certainty"],
  choice: ["choice", "alternatives", "decision"],
  choose: ["choice", "alternatives", "decision"],
  attraction: ["attraction", "desire", "affection", "intimacy", "connection-emotional", "closeness"],
  intimacy: ["intimacy", "connection-emotional", "affection", "closeness", "desire"],
  security: ["security", "safety", "stability", "home", "house"],
  spontaneity: ["spontaneity", "ease", "freedom", "natural"],
  push: ["push", "pressure", "force", "pursuit", "effort", "urgency"],
  pushing: ["push", "pressure", "force", "pursuit", "effort", "urgency"],
  pushy: ["push", "pressure", "force", "pursuit", "effort", "urgency"],
  pressed: ["push", "pressure", "force", "pursuit", "effort", "urgency"],
  pressing: ["push", "pressure", "force", "pursuit", "effort", "urgency"],
  pressure: ["push", "pressure", "force", "pursuit", "effort", "urgency"],
  pressureful: ["push", "pressure", "force", "pursuit", "effort", "urgency"],
  force: ["push", "pressure", "force", "pursuit", "effort", "urgency"],
  forcing: ["push", "pressure", "force", "pursuit", "effort", "urgency"],
  forced: ["push", "pressure", "force", "pursuit", "effort", "urgency"],
  rush: ["rush", "urgency", "pressure", "force", "haste"],
  rushing: ["rush", "urgency", "pressure", "force", "haste"],
  hurrying: ["rush", "urgency", "pressure", "force", "haste"],
  hurry: ["rush", "urgency", "pressure", "force", "haste"],
  pursue: ["pursuit", "push", "pressure", "effort", "chase"],
  pursuing: ["pursuit", "push", "pressure", "effort", "chase"],
  pursuit: ["pursuit", "push", "pressure", "effort", "chase"],
  chasing: ["pursuit", "push", "pressure", "effort", "chase"],
  let: ["allow", "ease", "natural", "spontaneity", "patience"],
  letting: ["allow", "ease", "natural", "spontaneity", "patience"],
  allow: ["allow", "ease", "natural", "spontaneity", "patience"],
  allowing: ["allow", "ease", "natural", "spontaneity", "patience"],
  develop: ["grows", "growth", "moves", "unfold", "steady", "ease"],
  develops: ["grows", "growth", "moves", "unfold", "steady", "ease"],
  developing: ["grows", "growth", "moves", "unfold", "steady", "ease"],
  development: ["grows", "growth", "moves", "unfold", "steady", "ease"],
  naturally: ["natural", "ease", "spontaneity", "unhurried", "steady", "free"],
  natural: ["natural", "ease", "spontaneity", "unhurried", "steady", "free"],
  approach: ["approach", "open", "steady", "direct", "gentle"],
  approaching: ["approach", "open", "steady", "direct", "gentle"],
  send: ["message-written", "message", "conversation", "contact", "communicate", "news"],
  sending: ["message-written", "message", "conversation", "contact", "communicate", "news"],
  sent: ["message-written", "message", "conversation", "contact", "communicate", "news"],
  message: ["message-written", "message", "conversation", "contact", "communicate", "news"],
  text: ["message-written", "message", "conversation", "contact", "communicate", "news"],
  reply: ["message-written", "message", "conversation", "contact", "communicate", "respond"],
  replying: ["message-written", "message", "conversation", "contact", "communicate", "respond"],
};

const CLAUSE_OUTCOME_PATTERN = /\b(?:over|ended|finished|done|complete|completed|resolved|settled)\b/i;
const CLAUSE_OUTCOME_CONCEPTS = ["ending", "closure", "resolution", "reopening", "opportunity"];

const POSITIVE_CARD_EFFECTS: Record<string, number> = {
  resolution: 1, reopening: 0.6, opportunity: 0.5, reinforcement: 0.5,
  stabilisation: 0.4, continuation: 0.2,
};
const NEGATIVE_CARD_EFFECTS: Record<string, number> = {
  obstruction: 0.8, closure: 0.8, escalation: 0.6, diminishment: 0.6, delay: 0.5, uncertainty: 0.5,
};

function clauseWords(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

function clauseTokens(text: string, excludedNames: Set<string>): string[] {
  return clauseWords(text).filter(
    (word) => word.length > 2 && !CLAUSE_STOP_WORDS.has(word) && !excludedNames.has(word),
  );
}

function expandClauseToken(token: string): string[] {
  const direct = CLAUSE_SYNONYMS[token];
  if (direct) return [token, ...direct];
  const singular = token.replace(/(?:es|s)$/i, "");
  const singularMatch = CLAUSE_SYNONYMS[singular];
  if (singularMatch) return [token, ...singularMatch];
  return [token];
}

function clauseWordMatches(term: string, words: string[]): boolean {
  if (term.length < 3) return false;
  return words.some((word) => {
    if (word === term) return true;
    if (word.length < 4 || term.length < 4) return false;
    const min = Math.min(word.length, term.length);
    let prefix = 0;
    while (prefix < min && word[prefix] === term[prefix]) prefix += 1;
    return prefix >= Math.min(6, Math.max(4, Math.floor(min * 0.75)));
  });
}

function cardClauseWords(cardId: number, domain: MeaningDomain): string[] {
  const profile = CARD_PROFILES[cardId];
  const meaning = contextualMeaning(cardId, domain);
  return clauseWords(
    [
      profile?.name ?? "",
      ...(profile?.concepts ?? []).map((concept) => concept.replace(/-/g, " ")),
      ...(profile?.subjects ?? []),
      ...(profile?.effects ?? []).map((effect) => effect.replace(/-/g, " ")),
      meaning.noun,
      meaning.clause,
    ].join(" "),
  );
}

function cardLeanScore(cardId: number): number {
  const profile = CARD_PROFILES[cardId];
  if (!profile) return 0;
  let score =
    profile.polarity === "supportive" ? 1.2 :
    profile.polarity === "challenging" ? -1.2 :
    profile.polarity === "mixed" ? -0.4 : 0;
  for (const effect of profile.effects) {
    score += POSITIVE_CARD_EFFECTS[effect] ?? 0;
    score -= NEGATIVE_CARD_EFFECTS[effect] ?? 0;
  }
  return score;
}

export interface ClauseCardHit {
  card: PlacedCard;
  noun: string;
  lean: number;
  conditionScore: number;
  outcomeScore: number;
  score: number;
}

export interface ClauseEvaluation {
  part: QuestionPart;
  direction: SymbolicDirection;
  outcomeRequested: boolean;
  hits: ClauseCardHit[];
  conditionHits: ClauseCardHit[];
  outcomeHits: ClauseCardHit[];
}

function evaluateClause(part: QuestionPart, input: { facts: SpreadFacts; rel: RelationGraph; plan: InterpretationPlan }, domain: MeaningDomain): ClauseEvaluation {
  const entityNames = new Set(
    (input.plan.analysis.entities ?? [])
      .flatMap((entity) => clauseWords(entity.text))
      .filter((word) => word.length > 1),
  );
  const tokens = clauseTokens(part.text, entityNames);
  const outcomeRequested = CLAUSE_OUTCOME_PATTERN.test(part.text);
  const conditionTokens = tokens.filter((token) => !CLAUSE_OUTCOME_PATTERN.test(token));
  const conditionTerms = [...new Set(conditionTokens.flatMap(expandClauseToken))];
  const outcomeTerms = outcomeRequested ? CLAUSE_OUTCOME_CONCEPTS : [];

  const hits: ClauseCardHit[] = [];
  for (const card of input.facts.cards) {
    const words = cardClauseWords(card.cardId, domain);
    const conditionMatches = conditionTerms.filter((term) => clauseWordMatches(term, words));
    const outcomeMatches = outcomeTerms.filter((term) => clauseWordMatches(term, words));
    if (!conditionMatches.length && !outcomeMatches.length) continue;
    const lean = cardLeanScore(card.cardId);
    const conditionScore = conditionMatches.length;
    const outcomeScore = outcomeMatches.length;
    hits.push({
      card,
      noun: contextualMeaning(card.cardId, domain).noun,
      lean,
      conditionScore,
      outcomeScore,
      score: conditionScore * lean + outcomeScore * lean * 0.55 + conditionScore * 0.2 + outcomeScore * 0.15,
    });
  }

  const conditionHits = hits.filter((hit) => hit.conditionScore > 0).sort((a, b) => b.score - a.score);
  const outcomeHits = hits.filter((hit) => hit.outcomeScore > 0).sort((a, b) => b.score - a.score);
  const conditionLean = conditionHits.reduce((sum, hit) => sum + hit.conditionScore * hit.lean, 0);
  const outcomeLean = outcomeHits.reduce((sum, hit) => sum + hit.outcomeScore * hit.lean, 0);
  const totalLean = hits.reduce((sum, hit) => sum + hit.score, 0);

  let direction: SymbolicDirection;
  if (conditionHits.length > 0) {
    if (conditionLean >= 0.8) {
      direction = outcomeRequested && outcomeLean < -0.2 ? "mixed" : "favourable";
    } else if (conditionLean <= -0.6) {
      direction = outcomeLean >= 1.0 ? "mixed" : "unfavourable";
    } else {
      direction = outcomeLean > 0.8 && conditionLean > -0.2 ? "favourable" : "mixed";
    }
  } else if (hits.length > 0) {
    direction = totalLean >= 0.8 ? "favourable" : totalLean <= -0.6 ? "unfavourable" : "mixed";
  } else {
    // A clause without its own evidence is not allowed to inherit the whole spread's verdict.
    direction = "unclear";
  }

  return { part, direction, outcomeRequested, hits, conditionHits, outcomeHits };
}


function describeAlternativeOption(option: string): string {
  const cleaned = option
    .replace(/^take\s+/i, "choosing ")
    .replace(/^stay\s+where\s+i\s+am$/i, "staying in your current place")
    .replace(/^stay\s+/i, "staying ")
    .replace(/^with\s+/i, "going with ")
    .replace(/^collect\s+/i, "collecting ")
    .replace(/^confront\s+/i, "confronting ")
    .replace(/^tell\s+/i, "telling ")
    .replace(/^send\s+/i, "sending ");
  if (/^(?:stay|leave|move|wait|ask|quit|apply|invest|text|call|contact|talk|speak|meet|change|start|end|choose|decide)$/i.test(cleaned)) {
    if (/^(?:quit|sit|plan|stop|begin)$/i.test(cleaned)) return `${cleaned}${cleaned.slice(-1)}ing`;
    return `${cleaned.replace(/e$/i, "")}ing`;
  }
  return cleaned;
}

function invertSupport(support: SupportAssessment): SupportAssessment {
  if (support === "supported") return "contradicted";
  if (support === "contradicted") return "supported";
  return support;
}

function supportFromTerms(
  terms: string[],
  facts: SpreadFacts,
  domain: MeaningDomain,
  subjects: QuestionSubject[] = [],
): SupportAssessment {
  if (!terms.length) return "unclear";
  const expanded = [...new Set(terms.flatMap(expandClauseToken))];
  const matched = facts.cards.filter((card) => {
    const words = cardClauseWords(card.cardId, domain);
    return expanded.some((term) => clauseWordMatches(term, words));
  });
  if (!matched.length) return "unclear";
  let score = 0;
  for (const card of matched) {
    const profile = CARD_PROFILES[card.cardId];
    if (!profile) continue;
    if (profile.polarity === "supportive") score += 1;
    else if (profile.polarity === "challenging") score -= 1;
    else if (profile.polarity === "mixed") score -= 0.4;
    else if (isAdverseCard(profile, subjects)) score -= 0.6;
    else if (subjects.some((subject) => profile.subjects.includes(subject))) score += 0.5;
  }
  if (score >= 0.5) return "supported";
  if (score <= -0.5) return "contradicted";
  if (matched.length > 0 && score === 0) return "mixed";
  return "mixed";
}

function assessActionOutcome(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  domain: MeaningDomain,
  _subjectPhrase: string,
): ActionOutcomeAssessment {
  const roles = analysis.semanticRoles ?? null;
  // Only the authoritative explicit actionPhrase is a proposed action. roles.action can be a
  // predicate frame inside a state, event or prediction question and must not become advice.
  const proposedAction =
    typeof analysis.actionPhrase === "string" && analysis.actionPhrase.trim()
      ? analysis.actionPhrase.trim()
      : null;
  const desiredOutcome =
    typeof roles?.outcome === "string" && roles.outcome.trim() ? roles.outcome.trim() : null;
  const entityWords = new Set(
    [
      ...(analysis.entities ?? []).flatMap((entity) => clauseWords(entity.text)),
      ...clauseWords(roles?.actor ?? ""),
      ...clauseWords(roles?.recipient ?? ""),
    ].filter((word) => word.length > 1),
  );
  const outcomeWords = new Set(clauseWords(desiredOutcome ?? ""));
  const actionTokens = proposedAction
    ? clauseTokens(proposedAction, new Set([...entityWords, ...outcomeWords]))
    : [];
  const outcomeTokens = desiredOutcome ? clauseTokens(desiredOutcome, entityWords) : [];
  const actionSupport = proposedAction
    ? supportFromTerms(actionTokens, facts, domain, analysis.subjects ?? [])
    : "unclear";
  const outcomeSupport = desiredOutcome
    ? supportFromTerms(outcomeTokens, facts, domain, analysis.subjects ?? [])
    : "unclear";
  const directive =
    Boolean(proposedAction) && analysis.actionStance === "directive";
  return {
    proposedAction,
    desiredOutcome,
    actionSupport,
    outcomeSupport,
    negated: Boolean(analysis.negation),
    directive,
  };
}

function propositionSupportFor(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  rel: RelationGraph,
  direction: Band,
  desirability: InterpretationPlan["proposition"]["desirability"],
): InterpretationPlan["proposition"]["support"] {
  const fromDirection = (): InterpretationPlan["proposition"]["support"] => {
    if (direction === "mixed") return "mixed";
    if (direction === "unclear") return "unclear";
    if (desirability === "undesirable") return direction === "unfavourable" ? "supported" : "contradicted";
    return direction === "favourable" ? "supported" : "contradicted";
  };
  if (!analysis.isProposition) return fromDirection();
  // Proposition support requires proposition-specific concepts. When none are supplied, the
  // overall symbol direction is not silently promoted into a literal yes/no verdict.
  const concepts = (analysis.propositionConcepts ?? []).filter((concept) => concept.length >= 3);
  if (!concepts.length) return "unclear";
  const matchingCards = facts.cards.filter((card) => {
    const profile = CARD_PROFILES[card.cardId];
    if (!profile) return false;
    const words = `${profile.name} ${profile.concepts.map((concept) => concept.replace(/-/g, " ")).join(" ")} ${profile.subjects.join(" ")}`.toLowerCase();
    return concepts.some((concept) => words.includes(concept));
  });
  if (!matchingCards.length) return "unclear";
  const positions = new Set(matchingCards.map((card) => card.position));
  const tripleDirections = rel.triples
    .filter((triple) => triple.positions.some((position) => positions.has(position)))
    .map((triple) => triple.direction)
    .filter((item) => item !== "unclear");
  const edgeDirections = rel.edges
    .filter((edge) => edge.evidence.positions.some((position) => positions.has(position)))
    .map((edge) => edge.direction)
    .filter((item) => item !== "unclear");
  const candidate = tripleDirections.length
    ? tripleDirections
    : edgeDirections.length
      ? edgeDirections
      : matchingCards.map((card) => {
          const polarity = CARD_PROFILES[card.cardId]?.polarity;
          return polarity === "supportive" ? "favourable" : polarity === "challenging" ? "unfavourable" : polarity === "mixed" ? "mixed" : "unclear";
        });
  const meaningful = candidate.filter((item) => item !== "unclear");
  if (!meaningful.length) return "unclear";
  if (new Set(meaningful).size > 1) return "mixed";
  const combined = meaningful[0]!;
  if (combined === "mixed") return "mixed";
  if (desirability === "undesirable") {
    return combined === "unfavourable" ? "supported" : "contradicted";
  }
  return combined === "favourable" ? "supported" : "contradicted";
}

function evidenceRolesFor(
  facts: SpreadFacts,
  rel: RelationGraph,
  subjects: QuestionSubject[],
  aggregation: EvidenceAggregation,
): InterpretationPlan["evidenceRoles"] {
  const cardRefAt = (position: number | undefined, description: string): EvidenceRef | null => {
    if (position === undefined) return null;
    const card = facts.cards.find((item) => item.position === position);
    return card ? { cards: [card.cardId], positions: [card.position], relationType: "single-card", description } : null;
  };
  const relationRef = (cards: number[], positions: number[], relation: string): EvidenceRef => ({
    cards,
    positions,
    relationType: positions.length >= 3 ? "sequence" : "adjacent-pair",
    description: `positions ${positions.join("-")}, read as ${relation}`,
  });
  let obstruction: EvidenceRef | null = null;
  let mitigation: EvidenceRef | null = null;
  let renewal: EvidenceRef | null = null;
  let resolution: EvidenceRef | null = null;

  const primary = findPrimaryEvidence(rel, aggregation);
  if (primary) {
    const primaryTriple =
      primary.positions.length >= 3
        ? rel.triples.find(
            (triple) =>
              triple.positions.length === primary.positions.length &&
              triple.positions.every((position, index) => position === primary.positions[index]),
          )
        : null;
    const primaryEdge = !primaryTriple
      ? rel.edges.find(
          (edge) =>
            edge.evidence.positions.length === primary.positions.length &&
            edge.evidence.positions.every((position, index) => position === primary.positions[index]),
        )
      : null;
    if (primaryTriple) {
      const adverseIndex = primaryTriple.adverseAt[0];
      if (adverseIndex !== undefined) {
        obstruction = relationRef(
          [primaryTriple.cardIds[adverseIndex]!],
          [primaryTriple.positions[adverseIndex]!],
          primaryTriple.relation,
        );
      }
      if (primaryTriple.resolutionAt !== null) {
        resolution = relationRef(
          [primaryTriple.cardIds[primaryTriple.resolutionAt]!],
          [primaryTriple.positions[primaryTriple.resolutionAt]!],
          primaryTriple.relation,
        );
      }
      if (primaryTriple.renewalAt !== null) {
        renewal = relationRef(
          [primaryTriple.cardIds[primaryTriple.renewalAt]!],
          [primaryTriple.positions[primaryTriple.renewalAt]!],
          primaryTriple.relation,
        );
      }
      if (primaryTriple.hasMitigation) {
        const mitigationIndex = primaryTriple.cardIds.findIndex(
          (_id, index) => !primaryTriple.adverseAt.includes(index) && index !== primaryTriple.resolutionAt,
        );
        if (mitigationIndex !== -1) {
          mitigation = relationRef(
            [primaryTriple.cardIds[mitigationIndex]!],
            [primaryTriple.positions[mitigationIndex]!],
            primaryTriple.relation,
          );
        }
      }
    } else if (primaryEdge) {
      const cards = primaryEdge.evidence.cardIds;
      const positions = primaryEdge.evidence.positions;
      const relation = primaryEdge.relation;
      const adverseIndex = cards.findIndex((cardId) => {
        const profile = CARD_PROFILES[cardId];
        return Boolean(profile && isAdverseCard(profile, subjects));
      });
      const resolutionIndex = cards.findIndex((cardId) => {
        const profile = CARD_PROFILES[cardId];
        return Boolean(profile && isResolvingCard(profile));
      });
      const renewalIndex = cards.findIndex((cardId) => {
        const profile = CARD_PROFILES[cardId];
        return Boolean(profile && isRenewalCard(profile));
      });
      if (MITIGATION_RELATIONS.has(relation)) {
        if (relation === "resolution-blocked") {
          if (resolutionIndex !== -1) resolution = relationRef([cards[resolutionIndex]!], [positions[resolutionIndex]!], relation);
          if (adverseIndex !== -1) obstruction = relationRef([cards[adverseIndex]!], [positions[adverseIndex]!], relation);
        } else {
          const pressureIndex = adverseIndex !== -1 ? adverseIndex : 0;
          const reliefIndex = cards.findIndex((_id, index) => index !== pressureIndex);
          if (adverseIndex !== -1) obstruction = relationRef([cards[pressureIndex]!], [positions[pressureIndex]!], relation);
          if (reliefIndex !== -1) mitigation = relationRef([cards[reliefIndex]!], [positions[reliefIndex]!], relation);
        }
      } else {
        if (adverseIndex !== -1) obstruction = relationRef([cards[adverseIndex]!], [positions[adverseIndex]!], relation);
        if (resolutionIndex !== -1) resolution = relationRef([cards[resolutionIndex]!], [positions[resolutionIndex]!], relation);
        if (renewalIndex !== -1) renewal = relationRef([cards[renewalIndex]!], [positions[renewalIndex]!], relation);
      }
    }
  }

  if (!obstruction && facts.layout === "single") {
    const card = facts.cards[0]!;
    const profile = CARD_PROFILES[card.cardId];
    if (profile && isAdverseCard(profile, subjects)) {
      obstruction = cardRefAt(card.position, `obstruction carried by ${card.name}`);
    }
  }
  if (!resolution && facts.layout === "single") {
    const card = facts.cards[0]!;
    const profile = CARD_PROFILES[card.cardId];
    if (profile && isResolvingCard(profile)) {
      resolution = cardRefAt(card.position, `resolution carried by ${card.name}`);
    }
  }
  if (!renewal && facts.layout === "single") {
    const card = facts.cards[0]!;
    const profile = CARD_PROFILES[card.cardId];
    if (profile && isRenewalCard(profile)) {
      renewal = cardRefAt(card.position, `renewal carried by ${card.name}`);
    }
  }
  // If the dominant unit was a neutral process, derive roles from the first evidenced
  // resolving or obstructing relation rather than scanning cards by presence.
  if (!obstruction || !resolution || !mitigation || !renewal) {
    const isGrand = rel.houses.length === 36;
    const inGrandFocus = (evidence: RelationEvidence) => evidence.focal > 0 || evidence.relevance >= 2;
    for (const triple of rel.triples) {
      if (isGrand && !inGrandFocus(triple.evidence)) continue;
      if (!obstruction && triple.adverseAt.length) {
        const index = triple.adverseAt[0]!;
        obstruction = relationRef([triple.cardIds[index]!], [triple.positions[index]!], triple.relation);
      }
      if (!resolution && triple.resolutionAt !== null) {
        resolution = relationRef(
          [triple.cardIds[triple.resolutionAt]!],
          [triple.positions[triple.resolutionAt]!],
          triple.relation,
        );
      }
      if (!renewal && triple.renewalAt !== null) {
        renewal = relationRef(
          [triple.cardIds[triple.renewalAt]!],
          [triple.positions[triple.renewalAt]!],
          triple.relation,
        );
      }
      if (!mitigation && triple.hasMitigation) {
        const index = triple.cardIds.findIndex((_id, cardIndex) => !triple.adverseAt.includes(cardIndex));
        if (index !== -1) {
          mitigation = relationRef([triple.cardIds[index]!], [triple.positions[index]!], triple.relation);
        }
      }
      if (obstruction && resolution && mitigation && renewal) break;
    }
    for (const edge of rel.edges) {
      if (isGrand && !inGrandFocus(edge.evidence)) continue;
      if (!obstruction && OBSTRUCTION_RELATIONS.has(edge.relation)) {
        const index = edge.evidence.cardIds.findIndex((cardId) => {
          const profile = CARD_PROFILES[cardId];
          return Boolean(profile && isAdverseCard(profile, subjects));
        });
        if (index !== -1) obstruction = relationRef([edge.evidence.cardIds[index]!], [edge.evidence.positions[index]!], edge.relation);
      }
      if (!resolution && RESOLUTION_RELATIONS.has(edge.relation)) {
        const index = edge.evidence.cardIds.findIndex((cardId) => {
          const profile = CARD_PROFILES[cardId];
          return Boolean(profile && isResolvingCard(profile));
        });
        if (index !== -1) resolution = relationRef([edge.evidence.cardIds[index]!], [edge.evidence.positions[index]!], edge.relation);
      }
      if (!mitigation && MITIGATION_RELATIONS.has(edge.relation)) {
        mitigation = relationRef(edge.evidence.cardIds, edge.evidence.positions, edge.relation);
      }
      if (!renewal && RENEWAL_RELATIONS.has(edge.relation)) {
        const index = edge.evidence.cardIds.findIndex((cardId) => {
          const profile = CARD_PROFILES[cardId];
          return Boolean(profile && isRenewalCard(profile));
        });
        if (index !== -1) renewal = relationRef([edge.evidence.cardIds[index]!], [edge.evidence.positions[index]!], edge.relation);
      }
    }
  }

  const isGrandRel = rel.houses.length === 36;
  const inGrandFocusRel = (evidence: RelationEvidence) => evidence.focal > 0 || evidence.relevance >= 2;
  const mitigationEdge = rel.edges.find(
    (edge) => (!isGrandRel || inGrandFocusRel(edge.evidence)) && MITIGATION_RELATIONS.has(edge.relation),
  );
  if (mitigationEdge && (!mitigation || mitigation.positions.length < 2)) {
    mitigation = relationRef(mitigationEdge.evidence.cardIds, mitigationEdge.evidence.positions, mitigationEdge.relation);
  }
  return { obstruction, mitigation, renewal, resolution };
}


const GERUND_IRREGULAR: Record<string, string> = {
  get: "getting", put: "putting", cut: "cutting", set: "setting", let: "letting", run: "running",
  sit: "sitting", begin: "beginning", stop: "stopping", plan: "planning", quit: "quitting", admit: "admitting",
  commit: "committing", write: "writing", come: "coming", give: "giving", take: "taking", make: "making",
  leave: "leaving", have: "having", be: "being", die: "dying", lie: "lying", tie: "tying",
  said: "saying", sent: "sending", told: "telling", gave: "giving", kept: "keeping", left: "leaving",
  felt: "feeling", found: "finding", thought: "thinking", brought: "bringing", bought: "buying",
  caught: "catching", taught: "teaching", wrote: "writing", spoke: "speaking", chose: "choosing",
  paid: "paying", met: "meeting", ran: "running", began: "beginning", came: "coming", went: "going",
  saw: "seeing", heard: "hearing", read: "reading", lost: "losing", won: "winning", sat: "sitting",
  stood: "standing", understood: "understanding", replied: "replying", asked: "asking",
  called: "calling", contacted: "contacting",
};
function gerundWord(word: string): string {
  const lower = word.toLowerCase();
  if (GERUND_IRREGULAR[lower]) return GERUND_IRREGULAR[lower]!;
  if (/ing$/.test(lower)) return lower;
  if (/ied$/.test(lower)) return `${lower.slice(0, -3)}ying`;
  if (/ed$/.test(lower) && lower.length > 4) return `${lower.slice(0, -2)}ing`;
  if (/ie$/.test(lower)) return `${lower.slice(0, -2)}ying`;
  if (/[^e]e$/.test(lower)) return `${lower.slice(0, -1)}ing`;
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(lower) && lower.length <= 4) return `${lower}${lower.slice(-1)}ing`;
  return `${lower}ing`;
}
function gerundPhrase(phrase: string): string {
  const words = phrase.trim().split(/\s+/);
  if (!words.length) return phrase;
  const parts = phrase.split(/\s+and\s+/i);
  return parts
    .map((part, partIndex) => {
      const tokens = part.trim().split(/\s+/);
      if (!tokens.length) return part;
      const first = tokens[0]!.toLowerCase();
      if (partIndex === 0) {
        tokens[0] = gerundWord(tokens[0]!);
      } else if (!/(?:tion|sion|cy|ty|ness|ment|ance|ence|ity|ure|ship|hood|dom)$/i.test(first)) {
        tokens[0] = gerundWord(tokens[0]!);
      }
      return tokens.join(" ");
    })
    .join(" and ");
}
function purposePreposition(purpose: string): string {
  const first = purpose.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const verbLike = /^(?:explain|apologise|apologize|ask|tell|find|get|learn|buy|see|check|talk|speak|meet|resolve|fix|understand|confirm|discuss|request|clarify|hear|know|share|give|send|write|call|book|plan|prepare|start|stop|leave|stay|move|improve|change|help|support|protect|save|earn|pay|respond|reply|react|create|build|develop|make|achieve|gain|win|deepen|strengthen|seduce|charm|attract|impress|invite|date|kiss|touch|increase|improve|understand|assess|identify|determine|obtain|secure|prepare|handle|clarify|ensure|maintain)$/.test(first);
  return verbLike ? "to" : "about";
}
function isMeaningfulPurpose(purpose: string | null | undefined): boolean {
  if (!purpose) return false;
  const trimmed = purpose.trim();
  return Boolean(trimmed) && !/^(?:unknown|none|unclear|not stated|n\/a|not known)$/i.test(trimmed);
}
function purposeAttachment(action: string | null | undefined, purpose: string | null | undefined): string {
  if (!isMeaningfulPurpose(purpose)) return "";
  const cleaned = (displayAction(purpose!.trim()) ?? purpose!.trim()).replace(/^to\s+/i, "");
  const leadingTo = /^to\s+/i.test(purpose!.trim());
  const actionTokens = new Set((action ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2));
  const purposeTokens = cleaned.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
  const overlap = purposeTokens.filter((word) => actionTokens.has(word)).length;
  if (purposeTokens.length > 0 && overlap / purposeTokens.length >= 0.5) return "";
  const firstPurposeWord = cleaned.split(/\s+/)[0]?.toLowerCase() ?? "";
  const secondPurposeWord = cleaned.split(/\s+/)[1]?.toLowerCase() ?? "";
  const functionWordAfterVerb = /^(?:the|a|an|to|how|whether|that|my|your|our|their|his|her|what|which|when|who)$/i.test(secondPurposeWord);
  const verbPurpose =
    leadingTo ||
    purposePreposition(cleaned) === "to" ||
    /ing$/.test(firstPurposeWord) ||
    (functionWordAfterVerb && cleaned.split(/\s+/).length > 1);
  if (verbPurpose) return ` with the goal of ${gerundPhrase(cleaned)}`;
  if (/^(?:the|a|an|my|your|our|their|his|her|this|that|these|those)\b/i.test(cleaned)) {
    return ` about ${cleaned}`;
  }
  return ` with the goal of ${cleaned}`;
}
function stripTemporalActionPhrase(action: string | null | undefined, temporalContext: string | null, conditional: boolean): string | null {
  if (!action) return null;
  if (!temporalContext || conditional) return action;
  const eventCore = temporalContext
    .replace(/^(?:before|after|during|following|since|until)\s+/i, "")
    .replace(/^(?:the|a|an)\s+/i, "")
    .trim();
  if (eventCore.length < 3) return action;
  const escaped = eventCore.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const cleaned = action
    .replace(new RegExp(`\\s+(?:(?:for|during|after|before|at|in|on|with)\\s+)?(?:the\\s+|a\\s+|an\\s+)?${escaped}\\b.*$`, "i"), "")
    .trim();
  return cleaned || action;
}
function isQuerentRole(role: string | null | undefined): boolean {
  if (!role) return false;
  return /^(?:you|the querent|querent|the user|user|the asker|asker|speaker|i|me)$/i.test(role.trim());
}
function isGenericAction(action: string): boolean {
  return /^(?:do|be|have|happen|happens|happening|improve|change|work|go|going|feel|think|know|mean|matter|hold|look|seem|become|get)$/i.test(action.trim());
}
function possessiveRole(role: string | null | undefined): string | null {
  if (!role) return null;
  const lower = role.trim().toLowerCase();
  if (lower === "he" || lower === "him" || lower === "his") return "his";
  if (lower === "she" || lower === "her" || lower === "hers") return "her";
  if (lower === "they" || lower === "them" || lower === "their") return "their";
  return role.trim();
}
function displayRecipient(recipient: string | null | undefined, actor: string | null | undefined): string | null {
  if (!recipient) return null;
  if (isQuerentRole(recipient)) {
    if (!actor || isQuerentRole(actor)) return null;
    return "you";
  }
  return recipient.trim();
}
function displayAction(action: string | null | undefined): string | null {
  if (!action) return action ?? null;
  return action
    .replace(/\bthe querent\b/gi, "you")
    .replace(/\bquerent\b/gi, "you")
    .replace(/\bthe asker\b/gi, "you")
    .replace(/\byourself\b/gi, "you");
}
function attachRecipient(phrase: string, action: string, recipient: string): string {
  if (phrase.toLowerCase().includes(recipient.toLowerCase())) return phrase;
  if (/(?:about|of|to|for|with|at|on|toward|towards)\s*$/i.test(phrase)) return `${phrase} ${recipient}`;
  if (/^(?:talk|speak|communicate|chat|negotiate|reason|prepare|act|decide)\b/i.test(action)) return `${phrase} with ${recipient}`;
  if (/^(?:say|reply|respond|apologise|apologize|write|return|reach out|get in touch|react|feel about|think of|care about)\b/i.test(action)) return `${phrase} to ${recipient}`;
  if (/^(?:send|post|mail)\b/i.test(action)) return `${phrase} to ${recipient}`;
  if (/^(?:tell|ask|message|text|call|contact|invite|thank|remind|confront|seduce|charm|impress|attract|date|kiss|touch|help|support|visit|see|find|forgive|trust|leave|love|greet)\b/i.test(action)) return `${phrase} ${recipient}`;
  return `${phrase} with ${recipient}`;
}
function roleFocusPhrase(roles: SemanticRoles, subjectPhrase: string, analysis?: QuestionAnalysis): string {
  const rawAction = displayAction(roles.action?.trim());
  const roleTemporal = roles.temporalContext?.trim() ?? null;
  const temporalRelationPresent = Boolean(roleTemporal && /^(?:before|after|during|following|since|until)\b/i.test(roleTemporal));
  const action = stripTemporalActionPhrase(
    rawAction,
    temporalRelationPresent ? roleTemporal : null,
    Boolean(roleTemporal && /^(?:if|unless|whether|when)\b/i.test(roleTemporal)),
  );
  const feared =
    Boolean(analysis && (analysis.assumption === "loss-feared" || analysis.assumption === "deception-suspected")) ||
    Boolean(action && /\b(?:falling apart|fall apart|breakup|break up|divorce|cheat\w*|affair|unfaithful|betray\w*|ruin\w*|bankrupt\w*|dying|die|hurt\w*|lose|losing|lost)\b/i.test(action));
  if (feared) return subjectPhrase;
  if (action && /\b(?:or a|or an|written message|taking action|the move|the decision|the sale|a meeting|improvement)\b/i.test(action)) {
    return subjectPhrase;
  }
  if (!roles.actor && !roles.recipient && !roles.purpose && action && !isGenericAction(action)) {
    return subjectPhrase;
  }
  if (!action || isGenericAction(action)) {
    if (roles.actor && !isQuerentRole(roles.actor) && roles.actor !== "you both" && action && /^(?:do|be|have)$/i.test(action)) {
      return `${roles.actor} acting`;
    }
    if (roles.action && isQuerentRole(roles.actor) && roles.outcome && !/^(?:do|be|have)$/i.test(roles.outcome)) {
      if (!isGenericAction(roles.outcome)) {
        const base = gerundPhrase(roles.outcome);
        return `${base}${purposeAttachment(action, roles.purpose)}`;
      }
    }
    return subjectPhrase;
  }
  let phrase = gerundPhrase(action);
  if (roles.actor && !isQuerentRole(roles.actor) && roles.actor !== "you both") {
    const actorPrefix = possessiveRole(roles.actor) ?? roles.actor;
    phrase = /^(?:he|she|they|him|her|them)$/i.test(roles.actor.trim()) ? `${actorPrefix} ${phrase}` : `${roles.actor} ${phrase}`;
  }
  const recipientLabel = displayRecipient(roles.recipient, roles.actor);
  if (recipientLabel) {
    if (/^(?:want|wanting|need|needing|expect|expecting)\b/i.test(gerundPhrase(action))) {
      phrase += ` from ${recipientLabel}`;
    } else if (/^taking action$/i.test(phrase)) {
      phrase += ` for ${recipientLabel}`;
    } else {
      phrase = attachRecipient(phrase, action, recipientLabel);
    }
  }
  if (roles.purpose && !isMeaningfulPurpose(roles.purpose)) {
    // Unknown purposes are intentionally left out of the conclusion.
  } else if (!phrase.toLowerCase().includes((roles.purpose ?? "").toLowerCase())) {
    phrase += purposeAttachment(action, roles.purpose);
  }
  return phrase;
}
function uniqueNouns(values: string[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    if (out.some((item) => item.toLowerCase() === trimmed.toLowerCase())) continue;
    out.push(trimmed);
  }
  return out;
}
function joinNaturalNames(values: string[]): string {
  if (values.length === 0) return "";
  if (values.length === 1) return values[0]!;
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(", ")} and ${values[values.length - 1]}`;
}
function cardDomain(analysis: QuestionAnalysis): MeaningDomain {
  const subject = analysis.subject && analysis.subject !== "general" ? analysis.subject : null;
  return meaningDomain(subject ?? (analysis.intent === "emotional" ? "love" : null));
}
function synthesisRef(cardId: number, position: number, domain: MeaningDomain, relation: string | null): SynthesisCard {
  const profile = CARD_PROFILES[cardId];
  return {
    cardId,
    name: profile?.name ?? "the card",
    noun: contextualMeaning(cardId, domain).noun,
    position,
    relation,
  };
}
function findPrimaryEvidence(
  rel: RelationGraph,
  aggregation: EvidenceAggregation,
): { relation: string; cardIds: number[]; positions: number[]; adverseAt: number[]; resolutionAt: number | null; renewalAt: number | null; closureAt: number | null; direction: Band } | null {
  const dominantEvidence = aggregation.dominant?.evidence[0];
  const targetPositions = dominantEvidence?.positions;
  if (targetPositions) {
    const triple = rel.triples.find(
      (item) => item.positions.length === targetPositions.length && item.positions.every((p, i) => p === targetPositions[i]),
    );
    if (triple) {
      const closureIndex = triple.cardIds.findIndex((id) => {
        const profile = CARD_PROFILES[id];
        return Boolean(profile && isAdverseCard(profile) && hasEffect(profile, "closure"));
      });
      return {
        relation: triple.relation,
        cardIds: triple.cardIds,
        positions: triple.positions,
        adverseAt: triple.adverseAt,
        resolutionAt: triple.resolutionAt,
        renewalAt: triple.renewalAt,
        closureAt: closureIndex === -1 ? null : closureIndex,
        direction: triple.direction,
      };
    }
    const edge = rel.edges.find(
      (item) => item.evidence.positions.length === targetPositions.length && item.evidence.positions.every((p, i) => p === targetPositions[i]),
    );
    if (edge) {
      const relation = edge.relation;
      const a = edge.pair.cardA;
      const b = edge.pair.cardB;
      const pa = CARD_PROFILES[a];
      const pb = CARD_PROFILES[b];
      const adverseA = Boolean(pa && isAdverseCard(pa));
      const adverseB = Boolean(pb && isAdverseCard(pb));
      const resolutionA = Boolean(pa && isResolvingCard(pa));
      const resolutionB = Boolean(pb && isResolvingCard(pb));
      const closureA = Boolean(pa && hasEffect(pa, "closure"));
      const closureB = Boolean(pb && hasEffect(pb, "closure"));
      const renewalA = Boolean(pa && isRenewalCard(pa));
      const renewalB = Boolean(pb && isRenewalCard(pb));
      const adverseAt: number[] = [];
      if (adverseA) adverseAt.push(0);
      if (adverseB) adverseAt.push(1);
      if (!adverseAt.length && relation === "closure-threat") adverseAt.push(closureA ? 0 : 1);
      if (!adverseAt.length && relation === "closure-then-renewal") adverseAt.push(closureA ? 0 : 1);
      const resolutionAt = resolutionA ? 0 : resolutionB ? 1 : null;
      const renewalAt = renewalA ? 0 : renewalB ? 1 : null;
      const closureAt = closureA ? 0 : closureB ? 1 : null;
      return {
        relation,
        cardIds: edge.evidence.cardIds,
        positions: edge.evidence.positions,
        adverseAt,
        resolutionAt,
        renewalAt,
        closureAt,
        direction: edge.direction,
      };
    }
  }
  return null;
}
function buildPlanSynthesis(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  rel: RelationGraph,
  aggregation: EvidenceAggregation,
  subjects: QuestionSubject[],
  subjectPhrase: string,
  roles: SemanticRoles,
  evidenceRoles: InterpretationPlan["evidenceRoles"],
  domain: MeaningDomain,
  actionOutcome?: ActionOutcomeAssessment,
): PlanSynthesis {
  const primary = findPrimaryEvidence(rel, aggregation);
  const focus =
    actionOutcome?.directive &&
    actionOutcome.proposedAction &&
    actionOutcome.actionSupport !== "supported"
      ? actionOutcome.desiredOutcome ?? subjectPhrase
      : roleFocusPhrase(roles, subjectPhrase, analysis);
  const makeCard = (ref: EvidenceRef | null, fallbackRelation: string | null): SynthesisCard | null => {
    if (!ref) return null;
    const position = ref.positions[0];
    const placed = facts.cards.find((card) => card.position === position) ?? facts.cards.find((card) => ref.cards.includes(card.cardId));
    return placed ? synthesisRef(placed.cardId, placed.position, domain, ref.relationType === "single-card" ? fallbackRelation : ref.relationType) : null;
  };
  const cardAt = (index: number | null, relation: string | null): SynthesisCard | null => {
    if (index === null || !primary) return null;
    const cardId = primary.cardIds[index];
    const position = primary.positions[index];
    if (!cardId || !position) return null;
    return synthesisRef(cardId, position, domain, relation);
  };
  let obstruction = cardAt(primary?.adverseAt[0] ?? null, primary?.relation ?? null) ?? makeCard(evidenceRoles.obstruction, null);
  let resolution = cardAt(primary?.resolutionAt ?? null, primary?.relation ?? null) ?? makeCard(evidenceRoles.resolution, null);
  let closure = cardAt(primary?.closureAt ?? null, primary?.relation ?? null);
  if (!closure) {
    const isGrand = rel.houses.length === 36;
    const inGrandFocus = (evidence: RelationEvidence) => evidence.focal > 0 || evidence.relevance >= 2;
    const closureTriple = rel.triples.find(
      (triple) =>
        (!isGrand || inGrandFocus(triple.evidence)) &&
        (triple.relation === "triple-closure" || triple.closureAt !== null),
    );
    if (closureTriple && closureTriple.closureAt !== null) {
      closure = synthesisRef(
        closureTriple.cardIds[closureTriple.closureAt]!,
        closureTriple.positions[closureTriple.closureAt]!,
        domain,
        closureTriple.relation,
      );
    } else {
      const closureEdge = rel.edges.find(
        (edge) =>
          (!isGrand || inGrandFocus(edge.evidence)) &&
          (edge.relation === "closure-threat" || edge.relation === "closure-then-renewal"),
      );
      if (closureEdge) {
        const index = closureEdge.evidence.cardIds.findIndex((cardId) => {
          const profile = CARD_PROFILES[cardId];
          return Boolean(profile && hasEffect(profile, "closure"));
        });
        if (index !== -1) {
          closure = synthesisRef(
            closureEdge.evidence.cardIds[index]!,
            closureEdge.evidence.positions[index]!,
            domain,
            closureEdge.relation,
          );
        }
      }
    }
  }
  if (!obstruction && evidenceRoles.obstruction) obstruction = makeCard(evidenceRoles.obstruction, null);
  if (!resolution && evidenceRoles.resolution) resolution = makeCard(evidenceRoles.resolution, null);
  let mitigation: SynthesisCard | null = null;
  if (primary && /mitigat|support-under-strain|resolution-blocked|contradiction|interrupted|fragile/.test(primary.relation)) {
    const mitigationIndex = primary.cardIds.findIndex((_, index) => !primary.adverseAt.includes(index) && !(resolution && primary.positions[index] === resolution.position));
    if (mitigationIndex !== -1) mitigation = cardAt(mitigationIndex, primary.relation);
  }
  if (!mitigation && evidenceRoles.mitigation) {
    const positions = evidenceRoles.mitigation.positions;
    const mitigationCard = facts.cards.find((card) => positions.includes(card.position) && card.cardId !== obstruction?.cardId) ?? facts.cards.find((card) => positions.includes(card.position));
    mitigation = mitigationCard ? synthesisRef(mitigationCard.cardId, mitigationCard.position, domain, "mitigation") : null;
  }
  let opportunity: SynthesisCard | null = cardAt(primary?.renewalAt ?? null, primary?.relation ?? null);
  if (!opportunity && evidenceRoles.renewal) opportunity = makeCard(evidenceRoles.renewal, null);
  if (!opportunity && resolution) opportunity = resolution;

  const evidenceCardEntries = (clusters: EvidenceCluster[]): { cardId: number; position: number }[] => {
    const seen = new Map<string, { cardId: number; position: number }>();
    for (const cluster of clusters) {
      for (const evidence of cluster.evidence) {
        evidence.cardIds.forEach((cardId, index) => {
          const position = evidence.positions[index];
          if (position === undefined) return;
          const key = `${position}:${cardId}`;
          if (!seen.has(key)) seen.set(key, { cardId, position });
        });
      }
    }
    return [...seen.values()];
  };
  const laterSupport = obstruction
    ? evidenceCardEntries(
        aggregation.clusters.filter(
          (cluster) =>
            (cluster.direction === "favourable" || cluster.kind === "mitigation" || cluster.kind === "renewal") &&
            cluster.evidence.some((evidence) =>
              evidence.cardIds.some((_cardId, index) => (evidence.positions[index] ?? 0) > obstruction!.position),
            ),
        ),
      )
        .filter((entry) => entry.position > obstruction!.position && entry.cardId !== obstruction!.cardId)
        .map((entry) => synthesisRef(entry.cardId, entry.position, domain, "support"))
    : [];
  const supportive = evidenceCardEntries(
    aggregation.clusters.filter(
      (cluster) => cluster.direction === "favourable" || cluster.kind === "renewal" || cluster.kind === "support",
    ),
  )
    .filter((entry) => !(entry.cardId === obstruction?.cardId && entry.position === obstruction?.position))
    .map((entry) => synthesisRef(entry.cardId, entry.position, domain, "support"));

  const dominantRelation = primary?.relation ?? (aggregation.dominant?.evidence[0]?.relation ?? null);
  let kind: PlanSynthesis["kind"];
  if (facts.layout === "single") {
    kind = "single";
  } else if (dominantRelation) {
    if (/triple-closure/.test(dominantRelation) || closure && (dominantRelation === "closure-threat" || /standing/.test(dominantRelation) && aggregation.direction === "unfavourable" && primary?.closureAt !== null && primary?.closureAt !== undefined)) kind = "closure";
    else if (/triple-resolves|adverse-resolved|clarity-after-doubt/.test(dominantRelation)) kind = "resolution";
    else if (/triple-adverse-mitigated|adverse-mitigated|support-under-strain|resolution-blocked/.test(dominantRelation)) kind = "mitigation";
    else if (/triple-interrupted-renewal|triple-fragile-renewal|contradiction/.test(dominantRelation)) kind = "mixed";
    else if (/closure-then-renewal|reopening|opportunity-firming/.test(dominantRelation)) kind = "opportunity";
    else if (/triple-compounds|escalation|diminishment|adverse-standing|obstruction-standing|closure-threat/.test(dominantRelation)) kind = closure ? "closure" : "obstruction";
    else if (/triple-confirms|triple-reinforces|reinforcement|persons-meet/.test(dominantRelation)) kind = "support";
    else if (aggregation.direction === "favourable") kind = "support";
    else if (aggregation.direction === "unfavourable") kind = "obstruction";
    else if (aggregation.direction === "mixed") kind = "mixed";
    else kind = "develops";
  } else {
    kind = aggregation.direction === "favourable" ? "support" : aggregation.direction === "unfavourable" ? "obstruction" : aggregation.direction === "mixed" ? "mixed" : "develops";
  }
  const ref = (card: SynthesisCard) => `${card.name} (${card.noun})`;
  const evidence = aggregation.dominant?.evidence.map((item) => ({
    cards: item.cardIds,
    positions: item.positions,
    relationType: (item.positions.length >= 3 ? "sequence" : "adjacent-pair") as "sequence" | "adjacent-pair",
    description: `${item.scope}, read as ${item.relation}`,
  })) ?? [];
  let summary: string;
  switch (kind) {
    case "resolution":
      if (obstruction && resolution && obstruction.cardId !== resolution.cardId && dominantRelation && /clarity-after-doubt/.test(dominantRelation)) {
        summary = `For ${focus}, ${ref(obstruction)} clears into ${ref(resolution)}, so doubt gives way to clarity.`;
      } else {
        summary = obstruction && resolution && obstruction.cardId !== resolution.cardId
          ? `For ${focus}, ${ref(obstruction)} gives way to ${ref(resolution)}, so the difficulty is met rather than final.`
          : resolution
            ? `For ${focus}, ${ref(resolution)} opens a way through.`
            : `For ${focus}, the line carries a constructive movement without a settled obstacle.`;
      }
      break;
    case "closure":
      summary = closure && obstruction && closure.cardId !== obstruction.cardId
        ? `For ${focus}, the line closes on ${ref(closure)} after ${ref(obstruction)}, so the outcome is shut off for now rather than resolved.`
        : closure
          ? `For ${focus}, ${ref(closure)} closes the way and no later card reopens it.`
          : obstruction
            ? `For ${focus}, ${ref(obstruction)} closes the way and no later card reopens it.`
            : `For ${focus}, the line closes without a reopening card.`;
      break;
    case "obstruction": {
      const pressureCards = (primary?.cardIds ?? [])
        .map((id, index) =>
          synthesisRef(id, primary?.positions[index] ?? facts.cards[index]?.position ?? index + 1, domain, dominantRelation),
        )
        .filter((card) => {
          const profile = CARD_PROFILES[card.cardId];
          if (!profile || !isAdverseCard(profile)) return false;
          if (obstruction && card.cardId === obstruction.cardId && card.position === obstruction.position) return false;
          return true;
        });
      if (obstruction && dominantRelation && /compound|escalation/.test(dominantRelation)) {
        const other = pressureCards.find((card) => card.cardId !== obstruction.cardId) ?? null;
        summary = other
          ? `For ${focus}, ${ref(obstruction)} and ${ref(other)} compound the pressure, and no resolving card intervenes.`
          : `For ${focus}, ${ref(obstruction)} compounds the pressure with no resolving card in the line.`;
      } else if (obstruction && dominantRelation && /diminish/.test(dominantRelation)) {
        const other = pressureCards.find((card) => card.cardId !== obstruction.cardId) ?? null;
        summary = other
          ? `For ${focus}, ${ref(obstruction)} and ${ref(other)} wear the matter down, and no resolving card reverses it.`
          : `For ${focus}, ${ref(obstruction)} wears the matter down with no resolving card in the line.`;
      } else {
        summary = obstruction
          ? `For ${focus}, ${ref(obstruction)} stands in the way and no resolving card lifts it in this spread.`
          : `For ${focus}, the heavy cards outweigh the help, so the outcome is blocked for now.`;
      }
      break;
    }
    case "mitigation":
      if (obstruction && resolution && obstruction.cardId !== resolution.cardId && dominantRelation && /resolution-blocked/.test(dominantRelation)) {
        summary = `For ${focus}, ${ref(resolution)} opens a way forward, but ${ref(obstruction)} blocks it for now.`;
      } else if (obstruction && mitigation && obstruction.cardId !== mitigation.cardId && dominantRelation && /interrupted|fragile/.test(dominantRelation)) {
        summary = `For ${focus}, ${ref(mitigation)} is a real opening, but ${ref(obstruction)} keeps it interrupted and fragile rather than resolved.`;
      } else if (obstruction && mitigation && obstruction.cardId !== mitigation.cardId) {
        summary = `For ${focus}, ${ref(obstruction)} is softened by ${ref(mitigation)}, so the difficulty meets a partial counterweight and is softened rather than fully resolved.`;
      } else if (obstruction) {
        summary = `For ${focus}, ${ref(obstruction)} is real but softened by surrounding support rather than fully resolved.`;
      } else {
        summary = `For ${focus}, the strain is softened by a partial counterweight rather than fully resolved.`;
      }
      break;
    case "opportunity":
      summary = opportunity
        ? `For ${focus}, ${ref(opportunity)} opens an opportunity; the opening is real rather than a closed outcome.`
        : `For ${focus}, the opening is present without a settled outcome yet.`;
      break;
    case "support": {
      const primaryCards = (primary?.cardIds ?? []).map((id, index) =>
        synthesisRef(id, primary?.positions[index] ?? facts.cards[index]?.position ?? index + 1, domain, dominantRelation),
      );
      const cards = primaryCards.length ? primaryCards.slice(0, 3) : supportive.slice(0, 3);
      if (cards.length >= 2 && dominantRelation && /opportunity-firming/.test(dominantRelation)) {
        summary = `For ${focus}, ${ref(cards[0]!)} opens an opportunity and ${ref(cards[1]!)} firms it, so the opening grows steadier.`;
      } else if (cards.length >= 2 && dominantRelation && /reinforce|confirms|reinforces/.test(dominantRelation)) {
        summary = `For ${focus}, ${ref(cards[0]!)} and ${ref(cards[1]!)} reinforce one another, making the constructive evidence consistent.`;
      } else if (cards.length >= 2 && dominantRelation && /persons-meet/.test(dominantRelation)) {
        summary = `For ${focus}, ${cards[0]!.name} and ${cards[1]!.name} meet directly, framing the connection without a private verdict.`;
      } else {
        summary = cards.length
          ? `For ${focus}, ${cards.map(ref).join(", ")} ${cards.length === 1 ? "supports" : "support"} the direction without opposing weight.`
          : `For ${focus}, the spread leans constructive.`;
      }
      break;
    }
    case "mixed": {
      const opening = resolution ?? opportunity ?? supportive[0] ?? null;
      const pressure = obstruction ?? closure ?? null;
      if (pressure && opening && pressure.cardId !== opening.cardId && dominantRelation && /contradiction/.test(dominantRelation)) {
        summary = `For ${focus}, ${ref(opening)} and ${ref(pressure)} pull in different directions, and neither cancels the other.`;
      } else if (pressure && opening && pressure.cardId !== opening.cardId) {
        summary = `For ${focus}, ${ref(opening)} and ${ref(pressure)} both appear, so the outcome stays conditional rather than settled.`;
      } else if (pressure) {
        summary = `For ${focus}, ${ref(pressure)} leaves the outcome qualified rather than settled.`;
      } else {
        summary = `For ${focus}, the cards hold an opening and a difficulty together without a settled verdict.`;
      }
      break;
    }
    case "single": {
      const card = facts.cards[0]!;
      summary = `For ${focus}, ${card.name} brings ${contextualMeaning(card.cardId, domain).noun} as the central emphasis.`;
      break;
    }
    default: {
      const cards = (primary?.cardIds ?? facts.cards.slice(0, 3).map((c) => c.cardId)).slice(0, 3).map((id, index) => synthesisRef(id, primary?.positions[index] ?? facts.cards[index]?.position ?? index + 1, domain, dominantRelation));
      summary = cards.length
        ? `For ${focus}, ${cards.map(ref).join(", ")} show ${cards.map((card) => card.noun).join(", ")} still developing without a settled outcome.`
        : `For ${focus}, the cards show a process still in motion.`;
    }
  }
  return {
    kind,
    relation: dominantRelation,
    direction: aggregation.direction,
    focus,
    summary,
    roles,
    obstruction,
    resolution,
    mitigation,
    opportunity,
    closure,
    laterSupport,
    supportive,
    mixedEvidence: aggregation.clusters.some((cluster) => cluster.direction === "mixed"),
    evidence,
  };
}
function buildAnswerShape(
  analysis: QuestionAnalysis,
  questionParts: QuestionPart[],
  compound: boolean,
  compoundClauses: ClauseEvaluation[] | undefined,
): PlanAnswerShape {
  void compoundClauses;
  const requestedAnswerType = analysis.requestedAnswerType ?? "general";
  const intent = analysis.intent ?? "general";
  const temporalOrientation = analysis.temporalOrientation;
  const suspicion = analysis.assumption === "deception-suspected";
  const advisory = analysis.intent === "decision" || analysis.intent === "advice" || analysis.intents.includes("decision") || analysis.intents.includes("advice");
  const future = temporalOrientation === "future" || analysis.intents.includes("future");
  const hasPresent = questionParts.some((part) => isPresentTemporalClause(part.text));
  const hasFuture = questionParts.some((part) => isFutureTemporalClause(part.text));
  const asksForAction = questionParts.some(
    (part) => part.action || part.yesNo || part.explanationRequested || part.timingChoice || part.obstacleQuestion || part.relationshipAdvice,
  );
  const temporalDescription =
    (requestedAnswerType === "interpretation" || requestedAnswerType === "general" || requestedAnswerType === "prediction") &&
    questionParts.length >= 2 &&
    (temporalOrientation === "mixed" || (hasPresent && hasFuture)) &&
    hasPresent && hasFuture && !asksForAction;
  const futurePartIndex = questionParts.findIndex((part) => isFutureTemporalClause(part.text));
  const futurePart = futurePartIndex !== -1 ? questionParts[futurePartIndex] : null;
  const windowMatch = futurePart?.text.match(/\b(tonight|tomorrow|later|this evening|next (?:day|week|weekend|month|year)|in the future)\b/i);
  const temporalWindow = (analysis.timeframe ?? windowMatch?.[0] ?? null)?.toLowerCase() ?? null;
  const primaryFutureIntent = intent === "prediction" || intent === "future";
  const futureBehaviorQuestion = temporalOrientation === "future" && /^(?:how|what)\b[^?]*\b(?:will|going to)\b/i.test(analysis.normalizedQuestion ?? analysis.question);
  const guidanceIntent = intent === "behavioral-guidance" || intent === "communication-guidance" || analysis.intents.includes("behavioral-guidance") || analysis.intents.includes("communication-guidance");
  const wantsYesNo =
    requestedAnswerType === "yes-no" ||
    intent === "yes-no" ||
    (requestedAnswerType === "general" && analysis.intents.includes("yes-no"));
  const wantsPrediction =
    requestedAnswerType === "prediction" ||
    (requestedAnswerType === "general" &&
      ((primaryFutureIntent && !wantsYesNo && !guidanceIntent && (intent as string) !== "decision" && (intent as string) !== "comparative" && (intent as string) !== "relationship-dynamics") ||
        (futureBehaviorQuestion && !primaryFutureIntent && !wantsYesNo && !guidanceIntent && (intent as string) !== "decision" && (intent as string) !== "comparative" && (intent as string) !== "relationship-dynamics")));
  const modality: PlanAnswerShape["modality"] =
    analysis.modality ??
    (analysis.conditional
      ? "conditional"
      : advisory || requestedAnswerType === "decision"
        ? "recommendation"
        : wantsPrediction || temporalOrientation === "future"
          ? "prediction"
          : temporalOrientation === "present"
            ? "factual"
            : "other");
  const possibility = modality === "possibility";
  const recommendation = modality === "recommendation";
  const presentState =
    modality === "factual" &&
    (temporalOrientation === "present" || analysis.intents.includes("current") || intent === "current");
  let mode: PlanAnswerShape["mode"];
  if (!analysis.understood) mode = "unrecognised";
  else if (temporalDescription) mode = "temporal-description";
  else if (compound) mode = "compound";
  else if (requestedAnswerType === "prediction" || wantsPrediction) mode = "prediction";
  else if (requestedAnswerType === "guidance" || requestedAnswerType === "communication-guidance") {
    if (intent === "obstacles") mode = "obstacles";
    else if (intent === "opportunities") mode = "opportunities";
    else if (intent === "conditions") mode = "conditions";
    else if (intent === "action") mode = "description";
    else mode = "guidance";
  } else if (requestedAnswerType === "yes-no" || (wantsYesNo && requestedAnswerType === "general")) mode = "yes-no";
  else if (requestedAnswerType === "explanation" || (requestedAnswerType === "general" && intent === "explanation")) mode = "explanation";
  else if (requestedAnswerType === "decision") mode = "decision";
  else if (requestedAnswerType === "comparison") mode = "comparison";
  else if (requestedAnswerType === "timing") mode = "timing";
  else mode = "description";
  const timingChoice = questionParts.some((part) => part.timingChoice);
  const contactDecision = questionParts.some(
    (part) => part.action && /\b(?:contact|call|message|text|send|reach out|talk|speak|write|wait|meet)\b/i.test(part.text),
  );
  const otherAction = questionParts.some((part) => part.action && !part.relationshipAdvice);
  const explanationRequested = questionParts.some((part) => part.explanationRequested);
  const otherPersonDevelopment = questionParts.some((part) => part.otherPersonDevelopment);
  const relationshipAdvice =
    questionParts.some((part) => part.relationshipAdvice) ||
    (analysis.subjects.includes("love") && questionParts.some((part) => part.action));
  const trustFramed =
    suspicion ||
    analysis.assumption === "deception-suspected" ||
    /\b(?:cheat\w*|affair|betray\w*|unfaithful|wrongdoing|misconduct|trust)\b/i.test(analysis.normalizedQuestion ?? analysis.question);
  return {
    mode,
    requestedAnswerType,
    modality,
    possibility,
    recommendation,
    presentState,
    compound,
    compoundYesNo: compound && questionParts.length > 0 && questionParts.every((part) => part.yesNo),
    temporalDescription,
    suspicion,
    fearedOutcome: analysis.assumption === "loss-feared" || (suspicion && advisory),
    recurrence: suspicion && future && !advisory,
    reportedPast: temporalOrientation === "past" || intent === "event-interpretation" || intent === "retrospective",
    presentConnection:
      intent === "yes-no" &&
      analysis.semanticTarget === "person" &&
      Boolean(analysis.subject && (analysis.subject === "love" || analysis.subject === "attraction" || analysis.subject === "marriage")),
    temporalWindow,
    futurePartIndex: futurePartIndex === -1 ? null : futurePartIndex,
    timingChoice,
    contactDecision,
    otherAction,
    explanationRequested,
    otherPersonDevelopment,
    relationshipAdvice,
    trustFramed,
  };
}
function buildPlanGuidance(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  rel: RelationGraph,
  aggregation: EvidenceAggregation,
  domain: MeaningDomain,
  roles: SemanticRoles,
  synthesis: PlanSynthesis,
  subjectPhrase: string,
  actionOutcome?: ActionOutcomeAssessment,
): PlanGuidance {
  const requested =
    analysis.requestedAnswerType === "guidance" ||
    analysis.requestedAnswerType === "communication-guidance";
  const communicationSubject =
    analysis.subject === "communication" || analysis.subjects.includes("communication");
  const rawCommunicationAction = roles.action ?? analysis.actionPhrase ?? "";
  const actionIsCommunication = /\b(?:send|ask|tell|reply|respond|apolog\w*|contact|call|text|message|write|wait|talk|speak|meet|communicate|say|invite)\b/i.test(rawCommunicationAction);
  const communication =
    analysis.intent === "communication-guidance" ||
    analysis.intents.includes("communication-guidance") ||
    (analysis.intent !== "behavioral-guidance" && communicationSubject && actionIsCommunication);
  const actorIsQuerentBase = !roles.actor || isQuerentRole(roles.actor);
  const rawRecipient = roles.recipient?.trim() || null;
  const recipient = displayRecipient(rawRecipient, roles.actor);
  const rawRoleAction = displayAction((roles.action ?? "").trim()) ?? "";
  const actionPhrase = (analysis.actionPhrase ?? "").trim();
  const rawActionIsNounPhrase = /\b(?:or a|or an|written message|taking action|the move|the decision|the sale|a meeting|improvement)\b/i.test(rawRoleAction);
  const baseAction = rawRoleAction && !rawActionIsNounPhrase && !/^(?:do|be|have|taking action)$/i.test(rawRoleAction) ? rawRoleAction : null;
  const timeframeText = analysis.timeframe?.trim() || null;
  const rawContextText = roles.temporalContext?.trim() || null;
  const conditionalContext = Boolean(rawContextText && /^(?:if|unless|whether|when)\b/i.test(rawContextText));
  const temporalRelationPresent = Boolean(
    (timeframeText && /^(?:before|after|during|following|since|until)\b/i.test(timeframeText)) ||
      (rawContextText && /^(?:before|after|during|following|since|until)\b/i.test(rawContextText)),
  );
  const action = stripTemporalActionPhrase(
    baseAction,
    temporalRelationPresent ? rawContextText ?? timeframeText : null,
    conditionalContext,
  );
  const actionLabel = action ?? (actionPhrase || rawRoleAction || null);
  const contextHasRelation = Boolean(rawContextText && /^(?:after|before|during|following|since|until)\b/i.test(rawContextText));
  const contextText = rawContextText && !conditionalContext
    ? contextHasRelation
      ? rawContextText
      : `around ${rawContextText}`
    : null;
  const temporal = (() => {
    if (timeframeText && contextText) {
      const tf = timeframeText.toLowerCase();
      const ctx = contextText.toLowerCase();
      const ctxBare = ctx.replace(/^around\s+/, "");
      if (tf.includes(ctxBare)) return timeframeText;
      if (ctx.includes(tf)) return contextText;
      if (/^(?:before|after|during|following|since|until)\b/i.test(timeframeText)) return timeframeText;
      return `${timeframeText} ${contextText}`;
    }
    return timeframeText ?? contextText;
  })();
  const actorIsQuerent = actorIsQuerentBase;
  const uniqueCards = (cards: (SynthesisCard | null | undefined)[]): SynthesisCard[] => {
    const seen = new Set<string>();
    const out: SynthesisCard[] = [];
    for (const card of cards) {
      if (!card) continue;
      const key = `${card.position}:${card.cardId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(card);
    }
    return out;
  };
  const cardFromPosition = (position: number): SynthesisCard | null => {
    const placed = facts.cards.find((card) => card.position === position);
    return placed ? synthesisRef(placed.cardId, placed.position, domain, null) : null;
  };
  const primaryEvidence = synthesis.evidence[0];
  const primaryCards = uniqueCards(
    primaryEvidence
      ? primaryEvidence.cards.map((cardId, index) => {
          const position = primaryEvidence.positions[index];
          if (position === undefined) return null;
          const placed = facts.cards.find((card) => card.position === position && card.cardId === cardId);
          return placed ? synthesisRef(placed.cardId, placed.position, domain, synthesis.relation) : null;
        })
      : [],
  );
  const supportCards = uniqueCards([synthesis.resolution, synthesis.opportunity, synthesis.mitigation]).sort((a, b) => a.position - b.position);
  const centre = facts.centre ? synthesisRef(facts.centre.cardId, facts.centre.position, domain, synthesis.relation) : null;
  const constructiveCards = uniqueCards([centre, ...primaryCards, ...supportCards]);
  const themeCard = constructiveCards.find((card) => card.position === centre?.position) ?? constructiveCards[0] ?? null;
  const pressureFromRelations = (() => {
    const seen = new Set<string>();
    const out: SynthesisCard[] = [];
    const add = (card: SynthesisCard | null | undefined) => {
      if (!card) return;
      const key = `${card.position}:${card.cardId}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(card);
    };
    add(synthesis.closure ?? synthesis.obstruction);
    const centrePosition = centre?.position ?? null;
    const orderedTriples = [
      ...rel.triples.filter((triple) => centrePosition !== null && triple.positions.includes(centrePosition)),
      ...rel.triples.filter((triple) => centrePosition === null || !triple.positions.includes(centrePosition)),
    ];
    for (const triple of orderedTriples) {
      for (const index of triple.adverseAt) {
        const placed = facts.cards.find((card) => card.position === triple.positions[index]);
        if (placed) add(synthesisRef(placed.cardId, placed.position, domain, triple.relation));
      }
      if (out.length >= 2) break;
    }
    if (out.length < 2) {
      for (const edge of rel.edges) {
        const cards = [edge.pair.cardA, edge.pair.cardB];
        cards.forEach((cardId, index) => {
          const profile = CARD_PROFILES[cardId];
          if (!profile || !isAdverseCard(profile)) return;
          const position = index === 0 ? edge.pair.positionA : edge.pair.positionB;
          const placed = facts.cards.find((card) => card.position === position);
          if (placed) add(synthesisRef(placed.cardId, placed.position, domain, edge.relation));
        });
        if (out.length >= 2) break;
      }
    }
    return out.slice(0, 2);
  })();
  const pressureNames = pressureFromRelations.map((card) => card.name);
  const actionIncludesTemporal = Boolean(temporal && action && action.toLowerCase().includes(temporal.toLowerCase()));
  const timeSuffix = temporal && !actionIncludesTemporal ? ` ${temporal}` : "";
  const purposeText = roles.purpose?.trim() ?? "";
  const purposeSuffix = purposeAttachment(action, purposeText);
  const actionWithRecipient = (form: "base" | "gerund") => {
    if (!action) return null;
    const verb = form === "gerund" ? gerundPhrase(action) : action;
    if (!recipient || action.toLowerCase().includes(recipient.toLowerCase())) return verb;
    if (/^(?:send|post|mail)\b/i.test(action) && purposeText && !/^to\s+/i.test(purposeText) && /^(?:something|anything|it|this|that|a\s+\w+|an\s+\w+|the\s+\w+|money|cash|\w+)$/i.test(purposeText) && !/\b(?:deadline|meeting|plan|trip|job|work)\b/i.test(purposeText)) {
      return `${verb} ${recipient} ${purposeText}`;
    }
    return attachRecipient(verb, action, recipient);
  };
  const actionWithRecipientGerund = actionWithRecipient("gerund");
  const purposeAlreadyIncluded = Boolean(purposeText && actionWithRecipientGerund && actionWithRecipientGerund.toLowerCase().includes(purposeText.toLowerCase()));
  const effectivePurposeSuffix = purposeAlreadyIncluded ? "" : purposeSuffix;
  const goalGerund = action
    ? actorIsQuerent
      ? `${actionWithRecipientGerund ?? gerundPhrase(action)}${timeSuffix}${effectivePurposeSuffix}`
      : `responding to ${possessiveRole(roles.actor) ?? roles.actor}'s ${action}${timeSuffix}`
    : actionLabel
      ? `${actionLabel}${recipient ? ` with ${recipient}` : ""}${timeSuffix}${purposeSuffix}`
      : recipient
        ? `approaching ${recipient}${timeSuffix}${purposeSuffix}`
        : `handling ${subjectPhrase}${timeSuffix}${purposeSuffix}`;
  const communicationAction = Boolean(action && /^(?:send|ask|tell|reply|respond|apolog\w*|contact|call|text|message|write|wait|talk|speak|meet|invite)/i.test(action)) ||
    Boolean(!action && actionLabel && /\b(?:contact|message|written|call|reply|respond|tell|ask|send)\b/i.test(actionLabel));
  const themeText = themeCard ? themeCard.noun : subjectPhrase;
  let approach: string;
  if (synthesis.kind === "closure") {
    const closer = synthesis.closure ?? synthesis.obstruction;
    approach = closer
      ? `Hold back from ${goalGerund} for now: ${closer.name} (${closer.noun}) closes the way rather than opening it.`
      : `Hold back from ${goalGerund} for now: the cards close the way rather than opening it.`;
  } else if (synthesis.kind === "obstruction") {
    const blocker = synthesis.obstruction;
    approach = blocker
      ? `Hold back from ${goalGerund} for now: ${blocker.name} (${blocker.noun}) stands in the way, so wait until the resistance eases.`
      : `Hold back from ${goalGerund} for now: the spread shows more resistance than opening.`;
  } else if (synthesis.kind === "mitigation") {
    const blocker = synthesis.obstruction;
    const relief = synthesis.mitigation ?? synthesis.resolution;
    approach = blocker && relief
      ? `Move carefully with ${goalGerund}: ${blocker.name} (${blocker.noun}) is tempered by ${relief.name} (${relief.noun}), so take it slowly rather than forcing a result.`
      : `Move carefully with ${goalGerund}, working with ${themeText} without forcing a result.`;
  } else if (actionOutcome?.directive && actionOutcome.proposedAction) {
    const actionBase = actionWithRecipient("base") ?? action ?? actionOutcome.proposedAction;
    const actionGerund = actionWithRecipient("gerund") ?? gerundPhrase(actionOutcome.proposedAction);
    const outcomeLabel = actionOutcome.desiredOutcome ?? subjectPhrase;
    const support = actionOutcome.actionSupport;
    if (support === "supported") {
      const actionIsGerund = /^[a-z]+ing\b/i.test(actionBase);
      approach = actionOutcome.negated
        ? `No — the cards support ${actionGerund} here, so holding back is not what they advise; keep it grounded in ${themeText}.`
        : actionIsGerund
          ? `Yes — ${actionBase} works here; keep ${subjectPhrase} grounded in ${themeText}.`
          : `Yes — you can ${actionBase}${timeSuffix}; keep ${subjectPhrase} grounded in ${themeText}.`;
    } else if (support === "contradicted") {
      approach = actionOutcome.negated
        ? `Yes — avoid ${actionGerund}: the cards do not support that approach, and they favour letting ${outcomeLabel} develop through ${themeText}.`
        : `No — the cards do not support ${actionGerund}; they favour letting ${outcomeLabel} develop through ${themeText}.`;
    } else if (support === "mixed") {
      approach = actionOutcome.negated
        ? `Take care with ${actionBase}: the cards are divided about that approach, while ${outcomeLabel} needs ${themeText}.`
        : `Only conditionally — ${actionGerund} meets mixed support; keep ${outcomeLabel} grounded in ${themeText}.`;
    } else if (actionOutcome.negated) {
      approach = `Yes — do not ${actionBase}: the cards do not support forcing that approach, and they favour letting ${outcomeLabel} develop naturally through ${themeText}.`;
    } else {
      approach = `No — the cards support ${outcomeLabel} developing naturally through ${themeText}, not by ${actionGerund}.`;
    }
  } else if (communicationAction) {
    approach = action
      ? `Yes — ${goalGerund} can work, keeping the exchange centred on ${themeText}.`
      : `Yes — ${goalGerund} can work in ${subjectPhrase}, keeping the exchange centred on ${themeText}.`;
  } else if (synthesis.kind === "mixed" || synthesis.kind === "develops") {
    approach = action
      ? `To ${actionWithRecipient("base") ?? action}${timeSuffix}${effectivePurposeSuffix}, take a measured approach with ${themeText}.`
      : actionLabel
        ? `For ${actionLabel} in ${subjectPhrase}, take a measured approach with ${themeText}.`
        : `For ${subjectPhrase}, take a measured approach with ${themeText}.`;
  } else {
    approach = action
      ? `To ${actionWithRecipient("base") ?? action}${timeSuffix}${effectivePurposeSuffix}, lead with ${themeText}.`
      : actionLabel
        ? `For ${actionLabel} in ${subjectPhrase}, lead with ${themeText}.`
        : `For ${subjectPhrase}, lead with ${themeText}.`;
  }
  const basisParts: string[] = [];
  const primaryOthers = primaryCards.filter((card) => card.cardId !== themeCard?.cardId || card.position !== themeCard?.position);
  if (themeCard && primaryOthers.length) {
    const otherNouns = uniqueNouns(primaryOthers.map((card) => card.noun).filter((noun) => noun !== themeCard.noun));
    const atCentre = themeCard.position === centre?.position;
    basisParts.push(
      `${themeCard.name}${atCentre ? " at the centre" : ""}, together with ${joinNaturalNames(primaryOthers.map((card) => card.name))}, emphasizes ${joinNaturalNames(otherNouns)}.`,
    );
  } else if (themeCard && supportCards.length > 0) {
    const atCentre = themeCard.position === centre?.position;
    basisParts.push(`${themeCard.name}${atCentre ? " at the centre" : ""} sets the tone for the reading.`);
  } else if (synthesis.summary) {
    basisParts.push(synthesis.summary);
  }
  const distinctSupportNames = supportCards
    .map((card) => card.name)
    .filter((name, index, all) => all.indexOf(name) === index && name !== themeCard?.name);
  if (distinctSupportNames.length) {
    basisParts.push(
      `${joinNaturalNames(distinctSupportNames)} ${distinctSupportNames.length === 1 ? "supports" : "support"} an inviting approach.`,
    );
  }
  const usedBasisCards = new Set(
    [themeCard, ...primaryCards, ...supportCards]
      .filter((card): card is SynthesisCard => Boolean(card))
      .map((card) => `${card.position}:${card.cardId}`),
  );
  const extraSupportive = (synthesis.supportive ?? []).filter(
    (card) => !usedBasisCards.has(`${card.position}:${card.cardId}`),
  );
  if (extraSupportive.length) {
    basisParts.push(
      `${joinNaturalNames(extraSupportive.slice(0, 3).map((card) => card.name))} add ${joinNaturalNames(uniqueNouns(extraSupportive.slice(0, 3).map((card) => card.noun)))}.`,
    );
  }
  let caution: string | null = null;
  if (pressureNames.length) {
    const connection = recipient ? `the connection with ${recipient}` : subjectPhrase;
    const closureFramed =
      synthesis.kind === "closure" || Boolean(synthesis.closure && pressureNames.includes(synthesis.closure.name));
    const pressureVerb = pressureNames.length === 1 ? "marks" : "mark";
    caution = closureFramed
      ? `${joinNaturalNames(pressureNames)} ${pressureVerb} where the pace can turn abrupt or close down, so avoid rushing, sharp pressure or a premature pause, and let ${connection} develop naturally.`
      : `${joinNaturalNames(pressureNames)} ${pressureVerb} where ${goalGerund} meets resistance, so avoid forcing that point.`;
  }
  return {
    requested,
    communication,
    action: roles.action,
    recipient: roles.recipient?.trim() ?? null,
    purpose: roles.purpose,
    temporal,
    actionSupport: actionOutcome?.actionSupport,
    outcomeSupport: actionOutcome?.outcomeSupport,
    negated: actionOutcome?.negated,
    proposedAction: actionOutcome?.proposedAction ?? null,
    desiredOutcome: actionOutcome?.desiredOutcome ?? null,
    directive: actionOutcome?.directive,
    approach,
    basis: basisParts.length ? basisParts.join(" ") : null,
    caution,
  };
}
function computeGridLines(facts: SpreadFacts, rel: RelationGraph): number[][] {
  const ranked = rankGridFindings(facts, rel);
  if (facts.cardCount === 9) {
    const centre = facts.centre ?? facts.cards[Math.floor(facts.cardCount / 2)]!;
    const chosen: RankedGridLine[] = [];
    const add = (item: RankedGridLine | undefined) => {
      if (!item) return;
      if (chosen.some((entry) => entry.triple.positions.join("-") === item.triple.positions.join("-"))) return;
      chosen.push(item);
    };
    add(ranked.find((item) => item.triple.positions.includes(centre.position)));
    const priority = (triple: RelationGraph["triples"][number]): number => {
      let score = triple.direction === "unclear" ? 0 : 2;
      if (triple.relation === "triple-closure") score += 3;
      else if (["triple-resolves", "triple-fragile-renewal", "triple-interrupted-renewal", "triple-compounds", "triple-blocked"].includes(triple.relation)) score += 2;
      return score;
    };
    const byPriority = [...ranked].sort((a, b) => priority(b.triple) - priority(a.triple) || b.score - a.score);
    for (const item of byPriority) {
      if (chosen.length >= 4) break;
      add(item);
    }
    const covered = new Set(chosen.flatMap((item) => item.triple.positions));
    for (const item of byPriority) {
      if (chosen.length >= 6) break;
      if (item.triple.positions.some((position) => !covered.has(position))) {
        add(item);
        item.triple.positions.forEach((position) => covered.add(position));
      }
    }
    return chosen.map((item) => [...item.triple.positions]);
  }
  const columns = facts.columns ?? 9;
  const used = new Set<string>();
  const selected: number[][] = [];
  for (const item of ranked) {
    if (selected.length >= 4) break;
    const [p0, p1, p2] = item.triple.positions;
    const diff = p1! - p0!;
    const row = diff === 1 && p2! - p1! === 1 && Math.floor((p0! - 1) / columns) === Math.floor((p1! - 1) / columns);
    const column = diff === columns && p2! - p1! === columns;
    const line = row ? `row:${Math.floor((p0! - 1) / columns)}` : column ? `column:${(p0! - 1) % columns}` : null;
    if (!line || used.has(line)) continue;
    used.add(line);
    selected.push([...item.triple.positions]);
  }
  return selected;
}

export function buildInterpretationPlan(input: EngineInput): PlanResult {
  const nativeBoundary = input.spreadId === "daily-card" || !input.question.trim();
  const analysis = nativeBoundary && !input.understanding
    ? predefinedNativeAnalysis(input.question, input.spreadId)
    : resolveQuestionAnalysis(
        input.question,
        {
          originalQuestion: input.originalQuestion,
          originalUnderstanding: input.originalUnderstanding ?? null,
          focus: input.focus,
          understanding: input.understanding ?? null,
        },
      );
  const facts = buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  const subject = analysis.understood ? (analysis.subject ?? "general") : null;
  const subjects =
    analysis.subjects.length > 0
      ? analysis.subjects
      : subject && subject !== "general"
        ? [subject]
        : [];

  const rel = buildRelationGraph(facts, analysis.understood ? subjects : []);
  const singleProfile = facts.layout === "single" ? CARD_PROFILES[input.cardIds[0]!] : null;
  const aggregation =
    facts.layout === "single"
      ? {
          direction: (singleProfile?.polarity === "supportive" ? "favourable" : singleProfile?.polarity === "challenging" ? "unfavourable" : "unclear") as SymbolicDirection,
          clusters: [],
          dominant: null,
        }
      : aggregateEvidence(rel);
  const units = buildUnits(input, facts, rel, analysis.understood ? subjects : [], analysis.intents);
  const roles: SemanticRoles = analysis.semanticRoles ?? {
    actor: null,
    recipient: null,
    action: analysis.actionPhrase ?? null,
    purpose: null,
    temporalContext: analysis.temporalContext ?? null,
    outcome: null,
  };
  const domain = cardDomain(analysis);

  const planned: PlannedCombination[] = units.map((unit) => toCombination(unit));
  let dominant = planned[0] ?? null;

  // An explicit Man/Woman focus places the reading on that person's actual card position.
  // With no explicit person focus, the mathematical centre remains the focal card.
  const explicitSignificatorRole =
    input.significatorPreference === "woman"
      ? ("anima" as const)
      : input.significatorPreference === "man"
        ? ("animus" as const)
        : null;
  const explicitSignificator = explicitSignificatorRole
    ? facts.significators.find((sig) => sig.role === explicitSignificatorRole) ?? null
    : null;
  const focalSource = explicitSignificator
    ? {
        card: facts.cards[explicitSignificator.position - 1] ?? null,
        basis: "significator" as const,
      }
    : facts.centre
      ? { card: facts.centre, basis: "centre" as const }
      : facts.significator
        ? { card: facts.cards[facts.significator.position - 1], basis: "significator" as const }
        : { card: facts.cards[Math.floor((facts.cardCount - 1) / 2)] ?? facts.cards[0], basis: "opening" as const };
  const focalCard = {
    position: focalSource.card?.position ?? 1,
    cardId: focalSource.card?.cardId ?? input.cardIds[0] ?? 1,
    name: focalSource.card?.name ?? "The cards",
    basis: focalSource.basis,
  };
  const primaryTheme = {
    concept: CARD_PROFILES[focalCard.cardId]?.concepts[0] ?? "general",
    label: CARD_PROFILES[focalCard.cardId]?.name ?? "The cards",
  };
  const subjectPhrase =
    input.spreadId === "daily-card"
      ? SUBJECT_PHRASES.daily
      : subject
        ? SUBJECT_PHRASES[subject]
        : SUBJECT_PHRASES.general;
  const actionOutcome = assessActionOutcome(analysis, facts, domain, subjectPhrase);
  const propositionBase = {
    desirability: analysis.propositionDesirability ?? "neutral",
    polarity: (analysis.negation ? "negative" : "affirmative") as InterpretationPlan["proposition"]["polarity"],
    support: "unclear" as InterpretationPlan["proposition"]["support"],
  };
  let propositionSupport = propositionSupportFor(analysis, facts, rel, aggregation.direction, propositionBase.desirability);
  if (actionOutcome.directive && actionOutcome.proposedAction) {
    if (!actionOutcome.negated) {
      propositionSupport = actionOutcome.actionSupport;
    } else if (actionOutcome.actionSupport === "unclear" && actionOutcome.outcomeSupport === "supported") {
      propositionSupport = "supported";
    } else {
      propositionSupport = invertSupport(actionOutcome.actionSupport);
    }
  }
  const proposition = {
    ...propositionBase,
    support: propositionSupport as InterpretationPlan["proposition"]["support"],
    action: actionOutcome.proposedAction,
    desiredOutcome: actionOutcome.desiredOutcome,
    actionSupport: actionOutcome.actionSupport,
    outcomeSupport: actionOutcome.outcomeSupport,
    negated: actionOutcome.negated,
    directive: actionOutcome.directive,
  };
  const evidenceRoles = evidenceRolesFor(facts, rel, analysis.understood ? subjects : [], aggregation);

  const dominantCluster = aggregation.dominant;
  const storyRelation = dominantCluster
    ? dominantCluster.kind === "resolved-adversity"
      ? aggregation.direction === "favourable"
        ? "adverse-resolved"
        : "adverse-mitigated"
      : dominantCluster.kind === "standing-adversity"
        ? aggregation.direction === "unfavourable"
          ? "adverse-standing"
          : "adverse-mitigated"
        : (dominantCluster.evidence.find((e) => RELATION_PRIORITY.indexOf(e.relation) !== -1)?.relation ?? null)
    : pickDominantRelation(rel.edges.map((edge) => edge.relation));
  const triplePattern = units.find((unit) => unit.key.startsWith("pattern.") && !unit.key.startsWith("pattern.generic."))?.key.replace("pattern.", "") ?? null;
  const genericKey = units.find((unit) => unit.key.startsWith("pattern.generic."))?.key ?? null;
  const storyKey = storyRelation && KNOWS_STORY_KEY(storyRelation) ? `answer.story.${storyRelation}` : "";
  const dailyKey = input.spreadId === "daily-card" && KNOWS_DAILY_KEY(input.cardIds[0]) ? `daily.${input.cardIds[0]}` : "";

  const stakes = buildStakes(analysis);
  const unresolved: string[] = [];
  if (analysis.ambiguous) unresolved.push("The question contains references the spread cannot resolve.");
  if (analysis.conditional) unresolved.push("The question is conditional; the cards describe the forces that would meet the path, not its guarantee.");
  if (!analysis.understood) unresolved.push("The question does not name a subject the engine can classify.");
  if (
    aggregation.direction === "mixed" &&
    aggregation.clusters.some((c) => c.direction === "unfavourable") &&
    aggregation.clusters.some((c) => c.direction === "favourable")
  ) {
    unresolved.push("The spread carries materially conflicting indications; both are kept in the reading.");
  }

  const compoundQuestionText = analysis.normalizedQuestion ?? input.question;
  const questionParts = analyzeQuestionParts(compoundQuestionText);
  const compoundIs = isCompoundQuestion(compoundQuestionText) && questionParts.length >= 2;
  const compoundClauses: ClauseEvaluation[] = [];
  if (compoundIs) {
    const stub = { facts, rel, plan: { analysis } } as unknown as { facts: SpreadFacts; rel: RelationGraph; plan: InterpretationPlan };
    for (let index = 0; index < questionParts.length; index += 1) {
      compoundClauses[index] = evaluateClause(questionParts[index]!, stub, domain);
    }
  }
  const preliminarySynthesis = buildPlanSynthesis(
    analysis,
    facts,
    rel,
    aggregation,
    analysis.understood ? subjects : [],
    subjectPhrase,
    roles,
    evidenceRoles,
    domain,
    actionOutcome,
  );
  const primaryEvidence = preliminarySynthesis.evidence[0];
  if (primaryEvidence) {
    const aligned = planned.find(
      (combination) =>
        combination.positions.length === primaryEvidence.positions.length &&
        combination.positions.every((position, index) => position === primaryEvidence.positions[index]) &&
        combination.cardIds.every((cardId, index) => cardId === primaryEvidence.cards[index]),
    );
    if (aligned) dominant = aligned;
  }
  const answerShape = buildAnswerShape(analysis, questionParts, compoundIs, compoundClauses);
  const guidance = buildPlanGuidance(analysis, facts, rel, aggregation, domain, roles, preliminarySynthesis, subjectPhrase, actionOutcome);
  const gridLines = facts.layout === "grid" ? computeGridLines(facts, rel) : undefined;

  const plan: InterpretationPlan = {
    question: input.question,
    spreadId: input.spreadId,
    analysis: {
      subject,
      subjects,
      intent: analysis.intent,
      intents: analysis.intents,
      negation: analysis.negation,
      conditional: analysis.conditional,
      assumption: analysis.assumption,
      ambiguous: analysis.ambiguous,
      understood: analysis.understood,
      stakes,
      temporalContext: analysis.temporalContext ?? null,
      timeframe: analysis.timeframe ?? null,
      originalQuestion: analysis.originalQuestion,
      normalizedQuestion: analysis.normalizedQuestion ?? null,
      semanticTarget: analysis.semanticTarget ?? null,
      propositionText: analysis.propositionText ?? null,
      propositionKind: analysis.propositionKind ?? null,
      temporalAspect: analysis.temporalAspect ?? null,
      modality: analysis.modality ?? null,
      negationScope: analysis.negationScope ?? null,
      actionStance: analysis.actionStance ?? null,
      actionPhrase: analysis.actionPhrase ?? null,
      geographicConstraints: analysis.geographicConstraints ?? [],
      reportedFacts: analysis.reportedFacts ?? [],
      detectedLanguage: analysis.detectedLanguage,
      normalizedLanguage: analysis.normalizedLanguage ?? null,
      entities: analysis.entities,
      alternatives: analysis.alternatives,
      focus: analysis.focus ?? null,
      understandingSource: analysis.understandingSource,
      uncertain: analysis.uncertain,
      requestedAnswerType: analysis.requestedAnswerType ?? null,
      temporalOrientation: analysis.temporalOrientation ?? null,
      referencedEvents: analysis.referencedEvents ?? [],
      embeddedAssumptions: analysis.embeddedAssumptions ?? [],
      unresolvedAmbiguities: analysis.unresolvedAmbiguities ?? [],
      missingInformation: analysis.missingInformation ?? [],
      implicitSubjects: analysis.implicitSubjects ?? [],
      semanticConfidence: analysis.semanticConfidence ?? 0,
      semanticRoles: roles,
      isProposition: analysis.isProposition ?? false,
      propositionDesirability: analysis.propositionDesirability ?? "neutral",
      propositionConcepts: analysis.propositionConcepts ?? [],
    },
    primaryTheme,
    frame: extractPlanFrame(analysis),
    focalCard,
    proposition,
    actionOutcome,
    evidenceRoles,
    dominant,
    combinations: planned.filter((c) => c.priority === 0),
    supporting: planned.filter((c) => c.priority === 1),
    contradicting: planned.filter((c) => c.priority === 2),
    secondary: planned.filter((c) => c.group === "houses"),
    unresolved,
    direction: aggregation.direction,
    conclusion: {
      key: storyKey || "answer.verdict.unclear.general",
      evidence:
        aggregation.dominant?.evidence.map((e) => ({
          cards: e.cardIds,
          positions: e.positions,
          relationType: (e.positions.length >= 3 ? "sequence" : "adjacent-pair") as "sequence" | "adjacent-pair",
          description: `${e.scope}, read as ${e.relation}`,
        })) ?? [],
      summary: preliminarySynthesis.summary,
      kind: preliminarySynthesis.kind,
      relation: preliminarySynthesis.relation,
      focus: preliminarySynthesis.focus,
      roles,
    },
    coverage: { selected: planned.length, missingKeys: [] },
    alternativeComparison: null,
    compoundClauses,
    synthesis: preliminarySynthesis,
    answerShape,
    guidance,
    questionParts,
    gridLines,
  };

  if ((analysis.alternatives?.length ?? 0) >= 2) {
    plan.alternativeComparison = compareAlternativeEvidence(
      analysis.alternatives!.map(describeAlternativeOption),
      facts,
      rel,
      domain,
    );
  }
  // Refresh synthesis conclusion now that alternative comparison is attached.
  plan.synthesis = buildPlanSynthesis(
    analysis,
    facts,
    rel,
    aggregation,
    analysis.understood ? subjects : [],
    subjectPhrase,
    roles,
    evidenceRoles,
    domain,
    actionOutcome,
  );
  plan.guidance = buildPlanGuidance(analysis, facts, rel, aggregation, domain, roles, plan.synthesis, subjectPhrase, actionOutcome);

  return { plan, facts, rel, aggregation, units };
}

function pickDominantRelation(relations: string[]): string | null {
  let best: string | null = null;
  let bestRank = RELATION_PRIORITY.length;
  for (const relation of relations) {
    const rank = RELATION_PRIORITY.indexOf(relation);
    if (rank !== -1 && rank < bestRank) {
      best = relation;
      bestRank = rank;
    }
  }
  return best;
}

export function pairSelectionKey(cardA: number, cardB: number): string {
  return `pair.${pairKey(cardA, cardB)}`;
}

export function deriveDirectionFromGraph(rel: RelationGraph): SymbolicDirection {
  return aggregateEvidence(rel).direction;
}
