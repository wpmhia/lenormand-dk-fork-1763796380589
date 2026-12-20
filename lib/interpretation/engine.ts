import { CARD_PROFILES } from "./knowledge/cards";
import { resolveQuestionAnalysis, SUBJECT_CARD_RELEVANCE, SIGNIFICATOR_CARDS, type QuestionAnalysis } from "./question-router";
import type { QuestionUnderstandingHint } from "./question-understanding";
import { SUBJECT_PHRASES, STAKES_TEXTS, STORY_TEXTS } from "./knowledge/answers";
import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { buildSpreadFacts, pairKey, type PlacedCard, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, isCardRelevantToSubjects, type RelationGraph, type RelationEvidence } from "./relation-graph";
import { classifyPairRelation, classifyTriple, isAdverseCard, isRenewalCard, isResolvingCard, tripleText, RELATION_PRIORITY } from "./engine-relations";
import { matchingPattern, genericPatternKey, type PatternDefinition } from "./knowledge/patterns";
import { extractNamedEntities } from "./entities";
import { contextualMeaning, meaningDomain, type MeaningDomain } from "./knowledge/context";
import { analyzeQuestionParts, isCompoundQuestion, type QuestionPart } from "./question-parts";
import { SUBJECT_LABELS, INTENT_LABELS, type QuestionSubject, type QuestionIntent, type PlannedCombination, type InterpretationPlan, type SymbolicDirection, type EvidenceRef, type CardProfile } from "./schema";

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
        const openingProfile = CARD_PROFILES[input.cardIds[0]];
        const closingProfile = CARD_PROFILES[input.cardIds[input.cardIds.length - 1]];
        const openingName = openingProfile?.name ?? "the opening card";
        const closingName = closingProfile?.name ?? "the closing card";
        const openingMeaning = openingProfile?.concepts[0] ?? "its theme";
        const closingMeaning = closingProfile?.concepts[0] ?? "its theme";
        const shapeText = (KNOWLEDGE_BANK[shapeKey] ?? "")
          .replaceAll("{opening}", `${openingName} (${openingMeaning})`)
          .replaceAll("{closing}", `${closingName} (${closingMeaning})`);
        units.push({ key: shapeKey, cardIds: [...input.cardIds], positions: allPositions, relationType: "sequence", relation: "line-shape", role: "core", text: shapeText, evidence: { cards: [...input.cardIds], positions: allPositions, relationType: "sequence", description: `the whole ${input.cardIds.length}-card line, read from the opening pair to the closing pair` }, weight: 10 });
      }
      const centralTriple = rel.triples.find((t) => t.positions[1] === Math.ceil(input.cardIds.length / 2));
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

export function rankGridFindings(facts: SpreadFacts, rel: RelationGraph): RankedGridLine[] {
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
      const semanticTension =
        triple.hasDifficulty && (triple.hasResolution || triple.cardIds.some((id) => CARD_PROFILES[id]?.polarity === "supportive")) ? 2 : 0;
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



const ACTION_RULES: [RegExp, string][] = [
  [/\b(sell|selling|sold)\b/i, "the sale"],
  [/\b(rent|renting|buy|buying|purchase)\b/i, "renting or buying"],
  [/\b(renovat)\b/i, "the renovation"],
  [/\b(move|moving|relocat)\b/i, "the move"],
  [/\b(send|message|text|write)\b/i, "contact or a written message"],
  [/\b(meet|meeting)\b/i, "a meeting"],
  [/\b(continue|carry on|go on)\b/i, "continuing on this path"],
  [/\b(quit|resign|leave|stop)\b/i, "leaving or stopping"],
  [/\b(stay|remain)\b/i, "staying"],
  [/\b(get back|come back|return|reconcil)\b/i, "a return or reconciliation"],
  [/\b(marry|marriage|wedding)\b/i, "marriage"],
  [/\b(wait|waiting)\b/i, "waiting"],
  [/\b(invest|investment)\b/i, "the investment"],
  [/\b(study|studying)\b/i, "study"],
  [/\b(travel|trip|journey)\b/i, "the journey"],
  [/\b(improve|improving|better)\b/i, "improvement"],
  [/\b(?:what should (?:i|we) do|should (?:i|we) do)\b/i, "taking action"],
];
const NEGATIVE_FRAME_OUTCOME =
  /\b(fail|failing|failed|ruin|ruined|bankrupt|bankruptcy|lose|losing|lost|drain|drained|fall apart|falling apart|break up|leave me|reject|rejected|fired|dismissed|danger|dangerous|worse|worsen|disaster|wrong|hurt|harm|cheat|cheating|affair|betray|betrayed|unfaithful)\b/i;

function extractPlanFrame(question: string): InterpretationPlan["frame"] {
  const action = ACTION_RULES.find(([pattern]) => pattern.test(question))?.[1] ?? null;
  const personName = extractNamedEntities(question).find((entity) => entity.type === "person")?.text ?? null;
  return { action, personName, negativeOutcome: NEGATIVE_FRAME_OUTCOME.test(question) };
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
    understood: daily,
    stakes: null,
    temporalContext: null,
    timeframe: daily ? "today" : null,
    originalQuestion: question,
    normalizedQuestion: null,
    semanticTarget: "situation",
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
      const lean = favourable > adverse && favourable >= mixed ? "leans constructive" : adverse > favourable ? "leans strained" : mixed > 0 ? "is mixed" : "is neutral";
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
    const list = evidence.cards.map((card) => `${card.name} (${card.noun}; ${card.lean})`).join(" and ");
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
    direction = input.plan.direction;
  }

  return { part, direction, outcomeRequested, hits, conditionHits, outcomeHits };
}


function describeAlternativeOption(option: string): string {
  return option
    .replace(/^take\s+/i, "choosing ")
    .replace(/^stay\s+where\s+i\s+am$/i, "staying in your current place")
    .replace(/^stay\s+/i, "staying ")
    .replace(/^with\s+/i, "going with ")
    .replace(/^collect\s+/i, "collecting ")
    .replace(/^confront\s+/i, "confronting ")
    .replace(/^tell\s+/i, "telling ")
    .replace(/^send\s+/i, "sending ");
}

const NEGATIVE_PROPOSITION =
  /\b(fail|failing|failed|ruin\w*|bankrupt\w*|lose|losing|lost|drain\w*|fall(?:ing)? apart|break(?:ing)? up|breakup|divorc\w*|leave me|reject\w*|fired|dismissed|danger\w*|worse|worsen|disaster|hurt|harm|cheat\w*|affair|betray\w*|unfaithful|infidel\w*)\b/i;

function deriveProposition(question: string, analysis: QuestionAnalysis): InterpretationPlan["proposition"] {
  const propositional =
    analysis.intent === "yes-no" ||
    analysis.intents.includes("yes-no") ||
    analysis.requestedAnswerType === "yes-no" ||
    /^(?:is|are|am|was|were|do|does|did|will|would|can|could|should|has|have)\b/i.test(question.trim());
  const baseUndesirable =
    analysis.assumption === "loss-feared" ||
    analysis.assumption === "deception-suspected" ||
    NEGATIVE_PROPOSITION.test(question);
  let desirability: InterpretationPlan["proposition"]["desirability"] = propositional
    ? baseUndesirable
      ? "undesirable"
      : "desirable"
    : "neutral";
  if (propositional && analysis.negation) {
    desirability = desirability === "undesirable" ? "desirable" : "undesirable";
  }
  return {
    desirability,
    polarity: analysis.negation ? "negative" : "affirmative",
    support: "unclear",
  };
}

const PROPOSITION_STOP_WORDS = new Set([
  "will", "would", "should", "could", "can", "does", "did", "do", "is", "are", "am", "was", "were",
  "has", "have", "had", "my", "our", "your", "his", "her", "their", "its", "the", "a", "an",
  "i", "me", "we", "us", "you", "he", "she", "they", "them", "it", "this", "that", "these", "those",
  "there", "here", "be", "been", "being", "get", "got", "become", "happen", "happens", "happening",
  "work", "works", "working", "out", "okay", "ok", "good", "fine", "better", "best", "improve",
  "improves", "improving", "improvement", "possible", "possibly", "chance", "likely", "really",
  "now", "today", "tomorrow", "soon", "still", "again", "ever", "just", "about", "for", "of", "to",
  "in", "on", "at", "with", "from", "by", "as", "or", "and", "but", "if", "whether", "what", "how",
  "when", "where", "why", "who", "which",
]);
const PROPOSITION_SYNONYMS: Record<string, string[]> = {
  move: ["relocation", "change", "movement", "journey", "home"],
  moving: ["relocation", "change", "movement", "journey", "home"],
  relocation: ["relocation", "change", "movement", "journey"],
  house: ["home", "house", "housing", "security"],
  home: ["home", "house", "housing", "security"],
  flat: ["home", "house", "housing", "security"],
  job: ["work", "career", "employment", "institution", "resources"],
  career: ["work", "career", "employment", "institution"],
  promotion: ["work", "career", "recognition", "resources"],
  money: ["money-flow", "business", "abundance", "loss-small", "resources", "money"],
  debt: ["money-flow", "loss-small", "resources", "money"],
  savings: ["money-flow", "abundance", "resources", "loss-small"],
  relationship: ["love", "connection-emotional", "affection", "commitment", "agreement", "couple"],
  marriage: ["commitment", "agreement", "love", "connection-emotional"],
  love: ["love", "connection-emotional", "affection", "commitment"],
  trip: ["journey", "travel", "distance", "movement", "arrival"],
  travel: ["journey", "travel", "distance", "movement", "arrival"],
  holiday: ["journey", "travel", "distance", "pleasure", "rest"],
  study: ["knowledge", "learning", "education", "clarity"],
  exam: ["knowledge", "learning", "clarity", "certainty"],
  education: ["knowledge", "learning", "education"],
  health: ["health-vitality", "rest", "strength", "wellbeing"],
  recovery: ["health-vitality", "rest", "strength", "renewal"],
  baby: ["beginning", "family", "person-child", "home"],
  child: ["beginning", "family", "person-child", "home"],
  family: ["family", "home", "household", "person-child"],
  friend: ["friendship", "loyalty", "support", "community"],
  friendship: ["friendship", "loyalty", "support", "community"],
  business: ["business", "trade", "work", "money-flow", "resources"],
  contract: ["agreement", "commitment", "document", "stability"],
  message: ["message-written", "conversation", "information", "news"],
  contact: ["conversation", "message-written", "news", "arrival"],
  fall: ["ending", "loss-small", "erosion", "obstruction", "burden", "closure"],
  falling: ["ending", "loss-small", "erosion", "obstruction", "burden", "closure"],
  apart: ["ending", "loss-small", "erosion", "obstruction", "burden", "closure", "distance"],
  breakup: ["ending", "closure", "withdrawal", "complication"],
  cheat: ["indirection", "secret", "complication", "doubt"],
  cheating: ["indirection", "secret", "complication", "doubt"],
  affair: ["indirection", "secret", "complication", "doubt"],
  fail: ["obstruction", "delay", "loss-small", "burden"],
  success: ["success", "opportunity", "breakthrough", "recognition"],
  happy: ["pleasure", "mood", "relief", "success", "affection-shown"],
  happiness: ["pleasure", "mood", "relief", "success", "affection-shown"],
  trust: ["loyalty", "support", "commitment", "agreement", "connection-emotional", "affection"],
  restored: ["reopening", "resolution", "renewal", "reconciliation", "repair"],
  restore: ["reopening", "resolution", "renewal", "reconciliation", "repair"],
};

function propositionSupportFor(
  question: string,
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  direction: Band,
  desirability: InterpretationPlan["proposition"]["desirability"],
): InterpretationPlan["proposition"]["support"] {
  const propositional =
    analysis.intent === "yes-no" ||
    analysis.intents.includes("yes-no") ||
    analysis.requestedAnswerType === "yes-no" ||
    /^(?:is|are|am|was|were|do|does|did|will|would|can|could|should|has|have)\b/i.test(question.trim());
  if (!propositional) {
    if (direction === "mixed") return "mixed";
    if (direction === "unclear") return "unclear";
    if (desirability === "undesirable") return direction === "unfavourable" ? "supported" : "contradicted";
    return direction === "favourable" ? "supported" : "contradicted";
  }
  const tokens = clauseTokens(question, new Set())
    .filter((token) => !PROPOSITION_STOP_WORDS.has(token));
  const terms = [...new Set(tokens.flatMap((token) => [
    token,
    ...(PROPOSITION_SYNONYMS[token] ?? []),
    ...(CLAUSE_SYNONYMS[token] ?? []),
    ...(OPTION_SYNONYMS[token] ?? []),
  ]))];
  if (!terms.length) {
    return desirability === "undesirable"
      ? direction === "favourable" ? "contradicted" : direction === "unfavourable" ? "supported" : direction === "mixed" ? "mixed" : "unclear"
      : direction === "favourable" ? "supported" : direction === "unfavourable" ? "contradicted" : direction === "mixed" ? "mixed" : "unclear";
  }
  const relevant = facts.cards.filter((card) => {
    const profile = CARD_PROFILES[card.cardId];
    if (!profile) return false;
    const words = `${profile.name} ${profile.concepts.map((concept) => concept.replace(/-/g, " ")).join(" ")} ${profile.subjects.join(" ")}`.toLowerCase();
    return terms.some((term) => term.length >= 3 && words.includes(term));
  });
  if (!relevant.length) {
    if (desirability === "undesirable") {
      return direction === "favourable" ? "contradicted" : direction === "mixed" ? "mixed" : "unclear";
    }
    return "unclear";
  }
  const lean = relevant.reduce((sum, card) => sum + cardLeanScore(card.cardId), 0) / relevant.length;
  const relevantDirection: Band = lean >= 0.5 ? "favourable" : lean <= -0.5 ? "unfavourable" : "mixed";
  if (relevantDirection === "mixed") return "mixed";
  if (desirability === "undesirable") {
    return relevantDirection === "unfavourable" ? "supported" : "contradicted";
  }
  return relevantDirection === "favourable" ? "supported" : "contradicted";
}

function evidenceRolesFor(
  facts: SpreadFacts,
  rel: RelationGraph,
  subjects: QuestionSubject[],
  aggregation: EvidenceAggregation,
): InterpretationPlan["evidenceRoles"] {
  const cardRef = (card: SpreadFacts["cards"][number] | undefined, description: string): EvidenceRef | null =>
    card
      ? { cards: [card.cardId], positions: [card.position], relationType: "single-card", description }
      : null;
  const adverse = facts.cards.find((card) => {
    const profile = CARD_PROFILES[card.cardId];
    return profile ? isAdverseCard(profile, subjects) : false;
  });
  const resolving = facts.cards.find((card) => {
    const profile = CARD_PROFILES[card.cardId];
    return profile ? isResolvingCard(profile) : false;
  });
  const renewal = facts.cards.find((card) => {
    const profile = CARD_PROFILES[card.cardId];
    return profile ? isRenewalCard(profile) : false;
  });
  const mitigationEdge = rel.edges.find((edge) => MITIGATION_RELATIONS.has(edge.relation));
  void aggregation;
  return {
    obstruction: cardRef(adverse, adverse ? `obstruction carried by ${adverse.name}` : ""),
    mitigation: mitigationEdge
      ? toEvidenceRef(mitigationEdge.evidence)
      : adverse && rel.triples.some((triple) => triple.relation === "triple-adverse-mitigated")
        ? cardRef(facts.cards.find((card) => card.position > adverse.position && CARD_PROFILES[card.cardId] && !isAdverseCard(CARD_PROFILES[card.cardId]!, subjects)), "partial mitigation")
        : null,
    renewal: cardRef(renewal, renewal ? `renewal carried by ${renewal.name}` : ""),
    resolution: cardRef(resolving, resolving ? `resolution carried by ${resolving.name}` : ""),
  };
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
  const singleProfile = facts.layout === "single" ? CARD_PROFILES[input.cardIds[0]] : null;
  const aggregation =
    facts.layout === "single"
      ? {
          direction: (singleProfile?.polarity === "supportive" ? "favourable" : singleProfile?.polarity === "challenging" ? "unfavourable" : "unclear") as SymbolicDirection,
          clusters: [],
          dominant: null,
        }
      : aggregateEvidence(rel);
  const units = buildUnits(input, facts, rel, analysis.understood ? subjects : [], analysis.intents);

  const planned: PlannedCombination[] = units.map((unit) => toCombination(unit));
  const dominant = planned[0] ?? null;

  // The central card is authoritative for every spread that has one; significators remain
  // focal person cards but never displace the centre in smaller layouts or by gender default.
  const focalSource = facts.centre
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
  const propositionBase = deriveProposition(analysis.normalizedQuestion ?? input.question, analysis);
  const proposition = { ...propositionBase, support: propositionSupportFor(analysis.normalizedQuestion ?? input.question, analysis, facts, aggregation.direction, propositionBase.desirability) };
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
  const subjectPhrase =
    input.spreadId === "daily-card"
      ? SUBJECT_PHRASES.daily
      : subject
        ? SUBJECT_PHRASES[subject]
        : SUBJECT_PHRASES.general;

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
    },
    primaryTheme,
    frame: extractPlanFrame(analysis.normalizedQuestion ?? input.question),
    focalCard,
    proposition,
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
    },
    coverage: { selected: planned.length, missingKeys: [] },
    alternativeComparison: null,
    compoundClauses: [],
  };

  const domain = meaningDomain(analysis.understood ? (subject ?? "general") : null);
  if ((analysis.alternatives?.length ?? 0) >= 2) {
    plan.alternativeComparison = compareAlternativeEvidence(
      analysis.alternatives!.map(describeAlternativeOption),
      facts,
      rel,
      domain,
    );
  }
  const compoundQuestion = analysis.normalizedQuestion ?? input.question;
  if (isCompoundQuestion(compoundQuestion)) {
    plan.compoundClauses = analyzeQuestionParts(compoundQuestion).map((part) =>
      evaluateClause(part, { facts, rel, plan }, domain),
    );
  }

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
