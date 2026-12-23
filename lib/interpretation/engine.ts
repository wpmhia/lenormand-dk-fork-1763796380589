import { CARD_PROFILES } from "./knowledge/cards";
import { createQuestionAnalysis, resolveQuestionAnalysis, type QuestionAnalysis } from "./question-router";
import { SUBJECT_CARD_RELEVANCE, SIGNIFICATOR_CARDS } from "./card-subjects";
import type { QuestionUnderstandingHint } from "./question-understanding";
import { SUBJECT_PHRASES, STORY_TEXTS } from "./knowledge/answers";
import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { buildSpreadFacts, pairKey, type PlacedCard, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, isCardRelevantToSubjects, type RelationGraph, type RelationEvidence } from "./relation-graph";
import { classifyPairRelation, classifyTriple, isAdverseCard, isRenewalCard, isResolvingCard, hasEffect, tripleText, RELATION_PRIORITY } from "./engine-relations";
import { matchingPattern, genericPatternKey, type PatternDefinition } from "./knowledge/patterns";
import { contextualMeaning, meaningDomain, type MeaningDomain } from "./knowledge/context";
import { interpretPairContext, joinNatural } from "./contextual";
import { isTimingChoice, splitQuestionClauses } from "./question-parts";
import { type QuestionSubject, type QuestionIntent, type PlannedCombination, type InterpretationPlan, type SymbolicDirection, type EvidenceRef, type PlanSynthesis, type SynthesisCard, type PlanAnswerShape, type PlanGuidance, type SupportAssessment, type ActionOutcomeAssessment } from "./schema";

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

  // Direction is decided from distinct semantic outcome classes, never by counting
  // overlapping combinations as independent votes. When the spread has complete sequences
  // (three-card windows), those are the narrative units; overlapping windows and standalone
  // neighbour pairs only refine detail and never amplify a direction by repetition.
  const sequenceClusters = uniqueClusters.filter((cluster) => cluster.proposition.startsWith("sequence:"));
  const directionalClusters = sequenceClusters.length ? sequenceClusters : uniqueClusters;
  const hasResolution = directionalClusters.some(
    (cluster) => cluster.kind === "resolved-adversity" && cluster.direction === "favourable",
  );
  const hasConstructive = hasResolution || directionalClusters.some(
    (cluster) =>
      (cluster.kind === "support" || cluster.kind === "renewal") && cluster.direction === "favourable",
  );
  const hasObstruction = directionalClusters.some((cluster) => cluster.direction === "unfavourable");
  const hasMixedMitigation = directionalClusters.some(
    (cluster) => cluster.kind === "mitigation" && cluster.direction === "mixed",
  );
  const hasQualified = directionalClusters.some((cluster) => cluster.kind === "qualified");

  let direction: Band = "unclear";
  if (hasConstructive && hasObstruction) direction = "mixed";
  else if (hasConstructive) direction = hasResolution || !hasQualified ? "favourable" : "mixed";
  else if (hasObstruction) direction = hasMixedMitigation ? "mixed" : "unfavourable";
  else if (hasMixedMitigation || hasQualified) direction = "mixed";

  const dominant = directionalClusters.length
    ? [...directionalClusters].sort((a, b) => {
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
    const anchors = new Set<number>(sigPositions);
    const relevantPositions = facts.cards.filter((c) => relevantCards.has(c.cardId)).map((c) => c.position);
    for (const position of relevantPositions.slice(0, 6)) anchors.add(position);
    const tripleUnits: PlannedUnit[] = [];
    const pairUnits: PlannedUnit[] = [];
    const houseUnits: PlannedUnit[] = [];

    for (const anchor of anchors) {
      const anchorCard = facts.cards[anchor - 1];
      const isSig = sigPositions.includes(anchor);
      const neighbours = rel.edges.filter((edge) => edge.evidence.positions.includes(anchor));
      for (const edge of neighbours) {
        pairUnits.push({ key: `pair.${edge.evidence.positions.join("-")}.${pairKey(edge.pair.cardA, edge.pair.cardB)}`, cardIds: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "adjacent-pair", relation: edge.relation, role: edge.relation === "contradiction" || edge.relation === "escalation" ? "tension" : isSig ? "core" : "movement", evidence: { cards: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "adjacent-pair", description: `the neighbouring pair at positions ${edge.evidence.positions.join(" and ")}, read as ${edge.relation}` }, weight: relationWeight(edge.evidence) });
      }
      for (const [kind, weight] of [
        ["row", isSig ? 10 : 6],
        ["column", isSig ? 8 : 5],
      ] as const) {
        const windows = rel.triples.filter((triple) => {
          if (!triple.positions.includes(anchor)) return false;
          if (kind === "row") return triple.positions[1] === triple.positions[0] + 1 && triple.positions[2] === triple.positions[0] + 2;
          return triple.positions[1] === triple.positions[0] + facts.columns! && triple.positions[2] === triple.positions[0] + facts.columns! * 2;
        });
        for (const window of windows.slice(0, 2)) {
          const prefix = kind === "row" ? `${anchorCard.name}'s line: ` : `${anchorCard.name}'s column: `;
          const sharedSigHits = window.positions.filter((position) => sigPositions.includes(position)).length;
          tripleUnits.push({ key: `triple.${window.positions.join("-")}.${window.relation}`, cardIds: window.cardIds, positions: window.positions, relationType: "sequence", relation: window.relation, role: isSig && kind === "row" ? "core" : "movement", text: prefix + tripleText(window, window.cardIds), evidence: { cards: window.cardIds, positions: window.positions, relationType: "sequence", description: `the ${kind} through position ${anchor}, positions ${window.positions.join("-")}` }, weight: weight + (sharedSigHits >= 2 ? 4 : 0) + window.evidence.relevance * 0.5 + (window.hasDifficulty && window.hasResolution ? 0.5 : 0) });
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

export interface RankedGridLine {
  triple: RelationGraph["triples"][number];
  group: SpreadFacts["groups"][number] | null;
  label: string;
}

export function relevantTripleOrder(facts: SpreadFacts, rel: RelationGraph): RelationGraph["triples"] {
  if (facts.layout === "grid") {
    return rankGridFindings(facts, rel).map((item) => item.triple);
  }
  return [...rel.triples].sort(
    (a, b) =>
      b.evidence.relevance * 5 +
      b.evidence.focal * 3 -
      (a.evidence.relevance * 5 + a.evidence.focal * 3),
  );
}

export function isRelevantFinding(facts: SpreadFacts, triple: RelationGraph["triples"][number]): boolean {
  return facts.layout !== "grid" || triple.evidence.focal > 0 || triple.evidence.relevance > 0;
}

export function explanationTripleFromPlan(
  facts: SpreadFacts,
  rel: RelationGraph,
): RelationGraph["triples"][number] | null {
  const ordered = relevantTripleOrder(facts, rel).filter((triple) => isRelevantFinding(facts, triple));
  return (
    ordered.find(
      (triple) =>
        triple.hasDifficulty || triple.direction === "unfavourable" || triple.direction === "mixed",
    ) ??
    ordered[0] ??
    null
  );
}

export function constructiveTripleFromPlan(
  facts: SpreadFacts,
  rel: RelationGraph,
): RelationGraph["triples"][number] | null {
  const ordered = relevantTripleOrder(facts, rel).filter((triple) => isRelevantFinding(facts, triple));
  const constructive = ordered.filter(
    (triple) =>
      triple.direction === "favourable" ||
      /triple-resolves|triple-adverse-mitigated|triple-interrupted-renewal|triple-fragile-renewal|triple-reinforces|triple-confirms/.test(
        triple.relation,
      ),
  );
  return (
    constructive.find(
      (triple) =>
        triple.direction === "favourable" &&
        (triple.hasResolution ||
          triple.hasMitigation ||
          /reinforces|confirms/.test(triple.relation)),
    ) ??
    constructive[0] ??
    null
  );
}

export function conciseGridFinding(triple: RelationGraph["triples"][number], domain: MeaningDomain): string {
  const names = triple.cardIds.map((id) => CARD_PROFILES[id]?.name ?? "the card");
  const nouns = triple.cardIds.map((id) => contextualMeaning(id, domain).noun);
  const [a, b, c] = nouns as [string, string, string];
  const label = names.join("–");
  const adverseNouns = triple.adverseAt.map((index) => nouns[index]!);
  const personIndexes = triple.cardIds
    .map((id, index) => ({ id, index }))
    .filter(({ id }) => Boolean(CARD_PROFILES[id]?.person))
    .map(({ index }) => index);
  const personNames = personIndexes.map((index) => names[index]!);
  const themeIndexes = triple.cardIds
    .map((_, index) => index)
    .filter((index) => !triple.adverseAt.includes(index) && !personIndexes.includes(index));
  const themeNouns = themeIndexes.map((index) => nouns[index]!);
  const personPhrase = personNames.length ? `, with ${joinNatural(personNames)} at the centre of that strain` : "";
  const resolutionIndex = triple.resolutionAt;
  const resolutionNoun = resolutionIndex !== null ? nouns[resolutionIndex]! : null;
  const renewalNoun = triple.renewalAt !== null ? nouns[triple.renewalAt]! : null;

  switch (triple.relation) {
    case "triple-compounds":
      if (adverseNouns.length && themeNouns.length) {
        return `${label} shows ${joinNatural(themeNouns)} worn down by ${joinNatural(adverseNouns)}${personPhrase}`;
      }
      if (adverseNouns.length) {
        return `${label} places ${joinNatural(adverseNouns)} at the centre of the strain${personPhrase}`;
      }
      return `${label} joins ${joinNatural(nouns)} without a resolving counterweight`;
    case "triple-closure":
      return `${label} carries ${joinNatural(themeNouns.length ? themeNouns : [a, b, c])} into closure without a reopening card`;
    case "triple-resolves":
      return adverseNouns.length && resolutionNoun
        ? `${label} meets ${joinNatural(adverseNouns)} with ${resolutionNoun}, so the line opens rather than stopping at the difficulty`
        : `${label} links ${joinNatural(nouns)} toward an opening`;
    case "triple-interrupted-renewal":
      return `${label} sets ${renewalNoun ?? resolutionNoun ?? b} against ${joinNatural(adverseNouns.length ? adverseNouns : [a, c])}, so the opening is real but interrupted`;
    case "triple-fragile-renewal":
      return `${label} sets a real opening (${renewalNoun ?? b}) against ${joinNatural(adverseNouns.length ? adverseNouns : [a, c])}, leaving it fragile rather than resolved`;
    case "triple-adverse-mitigated":
      return `${label} sets ${joinNatural(adverseNouns.length ? adverseNouns : [a])} against a partial counterweight, so the difficulty is softened rather than removed`;
    case "triple-reinforces":
    case "triple-confirms":
      return `${label} brings ${joinNatural(nouns)} together in support of one another`;
    default:
      if (triple.cardIds.includes(28) && triple.cardIds.includes(29)) {
        const others = triple.cardIds.filter((id) => id !== 28 && id !== 29).map((id) => CARD_PROFILES[id]?.name ?? "the card");
        return `Woman and Man are linked${others.length ? ` through ${joinNatural(others)}` : ""} in this line, framing the connection between them`;
      }
      return `${label} links ${joinNatural(nouns)} without a settled verdict`;
  }
}

export function constructiveFindingFromPlan(
  facts: SpreadFacts,
  rel: RelationGraph,
  synthesis: PlanSynthesis | undefined,
  domain: MeaningDomain,
): string | null {
  const triple = constructiveTripleFromPlan(facts, rel);
  if (triple) return conciseGridFinding(triple, domain);
  const constructiveEdges = [...rel.edges]
    .filter(
      (edge) =>
        (facts.layout !== "grid" || edge.evidence.focal > 0 || edge.evidence.relevance > 0) &&
        edge.direction === "favourable",
    )
    .sort(
      (a, b) =>
        b.evidence.relevance * 5 +
        b.evidence.focal * 3 -
        (a.evidence.relevance * 5 + a.evidence.focal * 3),
    );
  if (constructiveEdges[0]) {
    const edge = constructiveEdges[0];
    return interpretPairContext(edge.pair.cardA, edge.pair.cardB, edge.relation, domain).text;
  }
  const cards = [
    synthesis?.resolution,
    synthesis?.opportunity,
    synthesis?.mitigation,
    ...(synthesis?.supportive ?? []),
  ].filter(
    (card, index, all) =>
      Boolean(card) &&
      all.findIndex(
        (other) => other?.position === card?.position && other?.cardId === card?.cardId,
      ) === index,
  );
  if (cards.length) {
    return `the constructive emphasis gathers around ${joinNatural(
      cards.slice(0, 2).map((card) => card!.name),
    )}.`;
  }
  return null;
}

export function rankGridFindings(facts: SpreadFacts, rel: RelationGraph): RankedGridLine[] {
  const centerPos = facts.centre?.position ?? 5;
  const relationBearing = (triple: RelationGraph["triples"][number]): number => {
    if (triple.direction === "unclear") return 0;
    if (
      [
        "triple-resolves",
        "triple-confirms",
        "triple-reinforces",
        "triple-closure",
        "triple-compounds",
        "triple-interrupted-renewal",
        "triple-fragile-renewal",
        "triple-adverse-mitigated",
      ].includes(triple.relation)
    ) {
      return 2;
    }
    return 1;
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
      const label = group?.label ?? `Positions ${triple.positions.join("-")}`;
      return { triple, group, label };
    })
    .sort((a, b) => {
      const relevance = b.triple.evidence.relevance - a.triple.evidence.relevance;
      if (relevance !== 0) return relevance;
      const focal = b.triple.evidence.focal - a.triple.evidence.focal;
      if (focal !== 0) return focal;
      const bearing = relationBearing(b.triple) - relationBearing(a.triple);
      if (bearing !== 0) return bearing;
      const centerA = a.triple.positions.includes(centerPos) ? 1 : 0;
      const centerB = b.triple.positions.includes(centerPos) ? 1 : 0;
      if (centerB !== centerA) return centerB - centerA;
      return a.triple.positions[0]! - b.triple.positions[0]!;
    });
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
  const personName = analysis.entities?.find((entity) => entity.type === "person")?.text ?? null;
  return {
    action: null,
    personName,
    negativeOutcome: analysis.assumption === "loss-feared" || analysis.assumption === "deception-suspected",
    actor: null,
    recipient: null,
    actionVerb: null,
    purpose: null,
    temporalContext: analysis.temporalContext ?? null,
  };
}

function predefinedNativeAnalysis(question: string, spreadId: string): QuestionAnalysis {
  const daily = spreadId === "daily-card";
  return createQuestionAnalysis(question, {
    subjects: daily ? ["general"] : [],
    subject: daily ? "general" : null,
    intent: daily ? "current" : null,
    intents: daily ? ["current"] : [],
    understood: daily,
    timeframe: daily ? "today" : null,
    understandingSource: "native-predefined",
    uncertain: !daily,
    requestedAnswerType: daily ? "interpretation" : "general",
    temporalOrientation: "present",
  });
}

// Alternative choices are rendered from the provider's explicit alternatives and the same
// native synthesis; question wording never selects cards or manufactures evidence.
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
    return `${cleaned.replace(/e$/i, "").replace(/^(quit|sit|plan|stop|begin)$/i, (verb) => `${verb}${verb.slice(-1)}`) }ing`;
  }
  return cleaned;
}

function compareAlternatives(options: string[], synthesis: PlanSynthesis | undefined): string {
  const labels = options.map(describeAlternativeOption);
  if (labels.length < 2) return "";
  const tone =
    synthesis?.direction === "favourable"
      ? "lean constructive"
      : synthesis?.direction === "unfavourable"
        ? "show real strain"
        : synthesis?.direction === "mixed"
          ? "carry both constructive and obstructive evidence"
          : "stay open";
  return `Between ${labels[0]} and ${labels[1]}, the cards ${tone}: ${synthesis?.summary ?? "the spread describes the shared conditions around this choice."}`;
}

function supportForDirection(direction: Band, negativeOutcome: boolean): SupportAssessment {
  if (direction === "mixed") return "mixed";
  if (direction === "unclear") return "unclear";
  if (negativeOutcome) {
    return direction === "unfavourable" ? "supported" : "contradicted";
  }
  return direction === "favourable" ? "supported" : "contradicted";
}

function deriveActionOutcome(analysis: QuestionAnalysis): ActionOutcomeAssessment {
  return {
    proposedAction: null,
    desiredOutcome: null,
    actionSupport: "unclear",
    outcomeSupport: "unclear",
    negated: Boolean(analysis.negation),
    directive: false,
  };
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
  subjectPhrase: string,
  evidenceRoles: InterpretationPlan["evidenceRoles"],
  domain: MeaningDomain,
): PlanSynthesis {
  const primary = findPrimaryEvidence(rel, aggregation);
  const rawQuestion = (analysis.normalizedQuestion ?? analysis.question ?? "").trim();
  const focus = rawQuestion || subjectPhrase;
  const focusRef = rawQuestion
    ? `the question "${rawQuestion.replace(/[?.!]+$/, "")}"`
    : focus;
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
  let obstruction = cardAt(primary?.adverseAt[0] ?? null, primary?.relation ?? null);
  if (!obstruction && !primary) obstruction = makeCard(evidenceRoles.obstruction, null);
  let resolution = cardAt(primary?.resolutionAt ?? null, primary?.relation ?? null);
  if (!resolution && !primary) resolution = makeCard(evidenceRoles.resolution, null);
  const closure = cardAt(primary?.closureAt ?? null, primary?.relation ?? null);
  let mitigation: SynthesisCard | null = null;
  if (primary && /mitigat|support-under-strain|resolution-blocked|contradiction|interrupted|fragile/.test(primary.relation)) {
    const mitigationIndex = primary.cardIds.findIndex((_, index) => !primary.adverseAt.includes(index) && !(resolution && primary.positions[index] === resolution.position));
    if (mitigationIndex !== -1) mitigation = cardAt(mitigationIndex, primary.relation);
  }
  if (!mitigation && !primary && evidenceRoles.mitigation) {
    const positions = evidenceRoles.mitigation.positions;
    const mitigationCard = facts.cards.find((card) => positions.includes(card.position) && card.cardId !== obstruction?.cardId) ?? facts.cards.find((card) => positions.includes(card.position));
    mitigation = mitigationCard ? synthesisRef(mitigationCard.cardId, mitigationCard.position, domain, "mitigation") : null;
  }
  let opportunity: SynthesisCard | null = cardAt(primary?.renewalAt ?? null, primary?.relation ?? null);
  if (!opportunity && !primary) opportunity = makeCard(evidenceRoles.renewal, null);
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
  let evidence = aggregation.dominant?.evidence.map((item) => ({
    cards: item.cardIds,
    positions: item.positions,
    relationType: (item.positions.length >= 3 ? "sequence" : "adjacent-pair") as "sequence" | "adjacent-pair",
    description: `${item.scope}, read as ${item.relation}`,
  })) ?? [];
  let summary: string;
  switch (kind) {
    case "resolution":
      if (obstruction && resolution && obstruction.cardId !== resolution.cardId && dominantRelation && /clarity-after-doubt/.test(dominantRelation)) {
        summary = `For ${focusRef}, ${ref(obstruction)} clears into ${ref(resolution)}, so doubt gives way to clarity.`;
      } else {
        const bridge = mitigation && mitigation.cardId !== obstruction?.cardId && mitigation.cardId !== resolution?.cardId
          ? mitigation
          : null;
        const inPrimary = (card: SynthesisCard | null) => Boolean(card && primary?.positions.includes(card.position));
        const ordered = Boolean(
          obstruction && resolution && inPrimary(obstruction) && inPrimary(resolution) && obstruction.position < resolution.position,
        );
        summary = obstruction && resolution && obstruction.cardId !== resolution.cardId
          ? ordered && bridge && inPrimary(bridge) && obstruction.position < bridge.position && bridge.position < resolution.position
            ? `For ${focusRef}, ${ref(obstruction)} meets ${ref(bridge)} before ${ref(resolution)} opens the way, so the difficulty is met rather than final.`
            : ordered
              ? `For ${focusRef}, ${ref(obstruction)} gives way to ${ref(resolution)}, so the difficulty is met rather than final.`
              : `For ${focusRef}, ${ref(resolution)} opens a way through.`
          : resolution
            ? `For ${focusRef}, ${ref(resolution)} opens a way through.`
            : `For ${focusRef}, the line carries a constructive movement without a settled obstacle.`;
      }
      break;
    case "closure":
      summary = closure && obstruction && closure.cardId !== obstruction.cardId && primary?.positions.includes(closure.position) && primary?.positions.includes(obstruction.position) && closure.position > obstruction.position
        ? `For ${focusRef}, the line closes on ${ref(closure)} after ${ref(obstruction)}, so the outcome is shut off for now rather than resolved.`
        : closure
          ? `For ${focusRef}, ${ref(closure)} closes the way and no later card reopens it.`
          : obstruction
            ? `For ${focusRef}, ${ref(obstruction)} closes the way and no later card reopens it.`
            : `For ${focusRef}, the line closes without a reopening card.`;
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
          ? `For ${focusRef}, ${ref(obstruction)} and ${ref(other)} compound the pressure, and no resolving card intervenes.`
          : `For ${focusRef}, ${ref(obstruction)} compounds the pressure with no resolving card in the line.`;
      } else if (obstruction && dominantRelation && /diminish/.test(dominantRelation)) {
        const other = pressureCards.find((card) => card.cardId !== obstruction.cardId) ?? null;
        summary = other
          ? `For ${focusRef}, ${ref(obstruction)} and ${ref(other)} wear the matter down, and no resolving card reverses it.`
          : `For ${focusRef}, ${ref(obstruction)} wears the matter down with no resolving card in the line.`;
      } else {
        summary = obstruction
          ? `For ${focusRef}, ${ref(obstruction)} stands in the way and no resolving card lifts it in this spread.`
          : `For ${focusRef}, the heavy cards outweigh the help, so the outcome is blocked for now.`;
      }
      break;
    }
    case "mitigation":
      if (obstruction && resolution && obstruction.cardId !== resolution.cardId && dominantRelation && /resolution-blocked/.test(dominantRelation)) {
        summary = `For ${focusRef}, ${ref(resolution)} opens a way forward, but ${ref(obstruction)} blocks it for now.`;
      } else if (obstruction && mitigation && obstruction.cardId !== mitigation.cardId && dominantRelation && /interrupted|fragile/.test(dominantRelation)) {
        summary = `For ${focusRef}, ${ref(mitigation)} is a real opening, but ${ref(obstruction)} keeps it interrupted and fragile rather than resolved.`;
      } else if (obstruction && mitigation && obstruction.cardId !== mitigation.cardId) {
        summary = `For ${focusRef}, ${ref(obstruction)} is softened by ${ref(mitigation)}, so the difficulty meets a partial counterweight and is softened rather than fully resolved.`;
      } else if (obstruction) {
        summary = `For ${focusRef}, ${ref(obstruction)} is real but softened by surrounding support rather than fully resolved.`;
      } else {
        summary = `For ${focusRef}, the strain is softened by a partial counterweight rather than fully resolved.`;
      }
      break;
    case "opportunity":
      summary = opportunity
        ? `For ${focusRef}, ${ref(opportunity)} opens an opportunity; the opening is real rather than a closed outcome.`
        : `For ${focusRef}, the opening is present without a settled outcome yet.`;
      break;
    case "support": {
      const primaryCards = (primary?.cardIds ?? []).map((id, index) =>
        synthesisRef(id, primary?.positions[index] ?? facts.cards[index]?.position ?? index + 1, domain, dominantRelation),
      );
      const cards = primaryCards.length ? primaryCards.slice(0, 3) : supportive.slice(0, 3);
      if (cards.length >= 2 && dominantRelation && /opportunity-firming/.test(dominantRelation)) {
        summary = `For ${focusRef}, ${ref(cards[0]!)} opens an opportunity and ${ref(cards[1]!)} firms it, so the opening grows steadier.`;
      } else if (cards.length >= 2 && dominantRelation && /reinforce|confirms|reinforces/.test(dominantRelation)) {
        summary = `For ${focusRef}, ${ref(cards[0]!)} and ${ref(cards[1]!)} reinforce one another, making the constructive evidence consistent.`;
      } else if (cards.length >= 2 && dominantRelation && /persons-meet/.test(dominantRelation)) {
        summary = `For ${focusRef}, ${cards[0]!.name} and ${cards[1]!.name} meet directly, framing the connection without a private verdict.`;
      } else {
        summary = cards.length
          ? `For ${focusRef}, ${cards.map(ref).join(", ")} ${cards.length === 1 ? "supports" : "support"} the direction without opposing weight.`
          : `For ${focusRef}, the spread leans constructive.`;
      }
      break;
    }
    case "mixed": {
      const opening = resolution ?? opportunity ?? supportive[0] ?? null;
      const pressure = obstruction ?? closure ?? null;
      if (pressure && opening && pressure.cardId !== opening.cardId) {
        summary = `For ${focusRef}, ${ref(opening)} is the real opportunity, while ${ref(pressure)} is the actual obstacle in the way; both are present, so the outcome stays conditional rather than settled.`;
      } else if (opening) {
        summary = `For ${focusRef}, ${ref(opening)} is a real opportunity, but the spread also carries obstruction around it, so the opening stays conditional.`;
      } else if (pressure) {
        summary = `For ${focusRef}, ${ref(pressure)} is the actual obstacle, and no clear opening currently outweighs it.`;
      } else {
        summary = `For ${focusRef}, the cards show movement without a clear opening or obstacle yet.`;
      }
      break;
    }
    case "single": {
      const card = facts.cards[0]!;
      summary = `For ${focusRef}, ${card.name} brings ${contextualMeaning(card.cardId, domain).noun} as the central emphasis.`;
      break;
    }
    default: {
      const cards = (primary?.cardIds ?? facts.cards.slice(0, 3).map((c) => c.cardId)).slice(0, 3).map((id, index) => synthesisRef(id, primary?.positions[index] ?? facts.cards[index]?.position ?? index + 1, domain, dominantRelation));
      summary = cards.length
        ? `For ${focusRef}, ${cards.map(ref).join(", ")} show ${cards.map((card) => card.noun).join(", ")} still developing without a settled outcome.`
        : `For ${focusRef}, the cards show a process still in motion.`;
    }
  }

  if (facts.layout === "grid" && facts.cardCount >= 9) {
    const rankedLines = rankGridFindings(facts, rel)
      .map((item) => item.triple)
      .filter((triple) => triple.evidence.relevance > 0 || triple.evidence.focal > 0)
      .filter(
        (triple, index, all) =>
          all.findIndex((other) => other.positions.join("-") === triple.positions.join("-")) === index,
      );
    if (rankedLines.length) {
      const lineText = (triple: RelationGraph["triples"][number]) => conciseGridFinding(triple, domain);
      const constructive =
        rankedLines.find((triple) => triple.relation === "triple-resolves") ??
        rankedLines.find((triple) => triple.direction === "favourable");
      const obstructed =
        rankedLines.find((triple) => triple.direction === "unfavourable") ??
        rankedLines.find((triple) => triple.direction === "mixed" && triple.hasDifficulty);
      const mixedLine = rankedLines.find((triple) => triple.direction === "mixed");
      const displayed = rankedLines.slice(0, 4);

      if (aggregation.direction === "mixed" && constructive && obstructed && constructive !== obstructed) {
        const pressureIndexes = obstructed.adverseAt.length ? obstructed.adverseAt : [0];
        const pressureLabel = pressureIndexes
          .map((index) => {
            const cardId = obstructed.cardIds[index]!;
            const name = CARD_PROFILES[cardId]?.name ?? "the card";
            const noun = contextualMeaning(cardId, domain).noun;
            return `${name} (${noun})`;
          })
          .join(", ");
        summary = `For ${focusRef}, the connected lines hold an opportunity and an obstacle together: ${lineText(constructive)}. Alongside it, ${lineText(obstructed)}. The opening is real, but it stays conditional while ${pressureLabel} remains active in the spread.`;
      } else if (aggregation.direction === "mixed" && mixedLine) {
        const other = displayed.find((triple) => triple !== mixedLine);
        const pressureIndexes = mixedLine.adverseAt.length ? mixedLine.adverseAt : [0];
        const pressureLabel = pressureIndexes
          .map((index) => {
            const cardId = mixedLine.cardIds[index]!;
            const name = CARD_PROFILES[cardId]?.name ?? "the card";
            const noun = contextualMeaning(cardId, domain).noun;
            return `${name} (${noun})`;
          })
          .join(", ");
        summary = `For ${focusRef}, the connected lines are mixed: ${lineText(mixedLine)}${other ? `; alongside it, ${lineText(other)}` : ""}. The opening is real, while ${pressureLabel} keeps the outcome qualified.`;
      } else if (aggregation.direction === "favourable" && constructive) {
        summary = `For ${focusRef}, the connected lines lean constructive: ${displayed.slice(0, 2).map(lineText).join("; ")}.`;
      } else if (aggregation.direction === "unfavourable" && obstructed) {
        summary = `For ${focusRef}, the connected lines carry real obstruction: ${displayed.slice(0, 2).map(lineText).join("; ")}.`;
      } else if (displayed.length) {
        summary = `For ${focusRef}, the connected lines show the situation developing: ${displayed.slice(0, 2).map(lineText).join("; ")}.`;
      }

      evidence = displayed.map((triple) => ({
        cards: triple.cardIds,
        positions: triple.positions,
        relationType: "sequence" as const,
        description: `positions ${triple.positions.join("-")}, read as ${triple.relation}`,
      }));
    }
  }
  return {
    kind,
    relation: dominantRelation,
    direction: aggregation.direction,
    focus,
    summary,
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
function deriveAnswerShape(analysis: QuestionAnalysis): PlanAnswerShape {
  const requestedAnswerType = analysis.requestedAnswerType ?? "general";
  const intent = analysis.intent ?? "general";
  const temporalOrientation = analysis.temporalOrientation;
  const suspicion = analysis.assumption === "deception-suspected";
  const advisory =
    analysis.intent === "decision" || analysis.intent === "advice" ||
    analysis.intents.includes("decision") || analysis.intents.includes("advice");
  const clauses = splitQuestionClauses(analysis.normalizedQuestion ?? analysis.question);
  const explanationRequested =
    clauses.some(
      (clause) =>
        /^(?:why|how come|what caused|what made)\b/i.test(clause) ||
        /\b(?:explain|explanation)\b/i.test(clause),
    ) ||
    intent === "explanation";
  const solutionRequested = clauses.some((clause) =>
    /\b(?:what|how)\b[^?]*\b(?:could|can|would|should|might|will)\b[^?]*\b(?:help|support|improve|grow|change|repair|save|strengthen|deepen|make|work|do|fix|handle)\b/i.test(clause),
  );
  const relationshipAdvice =
    solutionRequested &&
    (analysis.subject === "love" ||
      analysis.subject === "marriage" ||
      analysis.subject === "attraction" ||
      analysis.subject === "friendship" ||
      analysis.subjects.some((subject) => subject === "love" || subject === "marriage" || subject === "attraction" || subject === "friendship"));
  const timingChoice = clauses.some((clause) => isTimingChoice(clause));
  const contactDecision = clauses.some(
    (clause) =>
      /\b(?:contact|call|message|text|send|reach out|talk|speak|write|wait|meet)\b/i.test(clause) &&
      /\b(?:should|when|what|how|can|could|would)\b/i.test(clause),
  );
  const otherAction = solutionRequested && !relationshipAdvice;
  const compound =
    clauses.length >= 2 &&
    (explanationRequested || solutionRequested || timingChoice || contactDecision || otherAction);
  const modality: PlanAnswerShape["modality"] =
    (analysis.conditional
      ? "conditional"
      : advisory || requestedAnswerType === "decision"
        ? "recommendation"
        : requestedAnswerType === "prediction" || temporalOrientation === "future"
          ? "prediction"
          : temporalOrientation === "present"
            ? "factual"
            : "other");
  const guidanceRequested = requestedAnswerType === "guidance" || requestedAnswerType === "communication-guidance";
  let mode: PlanAnswerShape["mode"];
  if (!analysis.understood) mode = "unrecognised";
  else if (
    temporalOrientation === "mixed" &&
    (requestedAnswerType === "interpretation" || requestedAnswerType === "general" ||
      (requestedAnswerType === "prediction" && splitQuestionClauses(analysis.normalizedQuestion ?? analysis.question).length >= 2)) &&
    !guidanceRequested &&
    Boolean(analysis.timeframe || analysis.temporalContext)
  ) mode = "temporal-description";
  else if (compound) mode = "compound";
  else if (requestedAnswerType === "prediction" || intent === "prediction" || intent === "future") mode = "prediction";
  else if (guidanceRequested) {
    if (intent === "obstacles") mode = "obstacles";
    else if (intent === "opportunities") mode = "opportunities";
    else if (intent === "conditions") mode = "conditions";
    else if (intent === "action") mode = "description";
    else mode = "guidance";
  } else if (requestedAnswerType === "yes-no") mode = "yes-no";
  else if (requestedAnswerType === "explanation" || intent === "explanation") mode = "explanation";
  else if (requestedAnswerType === "decision") mode = "decision";
  else if (requestedAnswerType === "comparison") mode = "comparison";
  else if (requestedAnswerType === "timing") mode = "timing";
  else mode = "description";
  return {
    mode,
    requestedAnswerType,
    modality,
    possibility: false,
    recommendation: modality === "recommendation",
    presentState: modality === "factual" && temporalOrientation === "present",
    compound,
    compoundYesNo: compound && clauses.length > 0 && clauses.every((clause) => /^(?:will|is|are|does|do|has|have|can|could|should)\b/i.test(clause)),
    temporalDescription: mode === "temporal-description",
    suspicion,
    fearedOutcome: analysis.assumption === "loss-feared" || (suspicion && advisory),
    recurrence: suspicion && temporalOrientation === "future" && !advisory,
    reportedPast: temporalOrientation === "past" || intent === "event-interpretation" || intent === "retrospective",
    presentConnection: false,
    temporalWindow: analysis.timeframe?.toLowerCase() ?? null,
    futurePartIndex: null,
    timingChoice,
    contactDecision,
    otherAction,
    explanationRequested,
    otherPersonDevelopment: false,
    relationshipAdvice,
    trustFramed: suspicion || analysis.assumption === "deception-suspected",
  };
}
function buildPlanGuidance(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  rel: RelationGraph,
  domain: MeaningDomain,
  synthesis: PlanSynthesis,
  subjectPhrase: string,
): PlanGuidance {
  const requested =
    analysis.requestedAnswerType === "guidance" ||
    analysis.requestedAnswerType === "communication-guidance";
  const communication =
    analysis.intent === "communication-guidance" ||
    analysis.intents.includes("communication-guidance");

  const rawQuestion = (analysis.normalizedQuestion ?? analysis.question ?? "").trim();
  const focusRef = rawQuestion
    ? `the question "${rawQuestion.replace(/[?.!]+$/, "")}"`
    : subjectPhrase;
  const constructiveTriple = constructiveTripleFromPlan(facts, rel);
  const challengingTriple = explanationTripleFromPlan(facts, rel);
  const constructive = constructiveFindingFromPlan(facts, rel, synthesis, domain);
  const challenging =
    challengingTriple && (challengingTriple.hasDifficulty || challengingTriple.direction !== "favourable")
      ? conciseGridFinding(challengingTriple, domain)
      : null;

  const guidanceSummary = synthesis.summary.replace(/^For the question ".*?",\s*/iu, "").trim();
  const approach = constructive
    ? `A constructive approach is ${constructive.replace(/\.$/, "")}. Put that into practice in concrete, everyday actions rather than waiting for the situation to change on its own.`
    : guidanceSummary
      ? `Work with what the cards show: ${guidanceSummary.replace(/\.$/, "")}.`
      : "Work with what the cards show rather than forcing a result.";

  const caution = challenging
    ? `Notice ${challenging}: that is the pattern to change, not a fixed verdict about anyone else.`
    : synthesis.obstruction
      ? `Watch ${synthesis.obstruction.name} (${synthesis.obstruction.noun}) so it does not steer the next step.`
      : null;

  return {
    requested,
    communication,
    approach,
    basis: constructiveTriple
      ? `Constructive combination: ${constructiveTriple.cardIds
          .map((id) => CARD_PROFILES[id]?.name ?? "card")
          .join("–")}`
      : synthesis.summary ?? null,
    caution,
  };
}

function computeGridLines(facts: SpreadFacts, rel: RelationGraph): number[][] {
  const ranked = rankGridFindings(facts, rel);
  const columns = facts.columns ?? 9;
  const lineOf = (positions: number[]): string | null => {
    const [p0, p1, p2] = positions;
    if (p0 === undefined || p1 === undefined || p2 === undefined) return null;
    const diff = p1 - p0;
    const row = diff === 1 && p2 - p1 === 1 && Math.floor((p0 - 1) / columns) === Math.floor((p1 - 1) / columns);
    const column = diff === columns && p2 - p1 === columns;
    return row ? `row:${Math.floor((p0 - 1) / columns)}` : column ? `column:${(p0 - 1) % columns}` : null;
  };
  const relevant = ranked.filter(
    (item) => item.triple.evidence.relevance > 0 || item.triple.evidence.focal > 0,
  );
  const pool = relevant.length ? relevant : ranked;
  const selected: RankedGridLine[] = [];
  const used = new Set<string>();
  const limit = facts.cardCount === 9 ? 6 : 8;

  const add = (item: RankedGridLine | undefined): boolean => {
    if (!item) return false;
    const line = lineOf(item.triple.positions);
    if (!line || used.has(line)) return false;
    if (selected.some((entry) => entry.triple.positions.join("-") === item.triple.positions.join("-"))) {
      return false;
    }
    used.add(line);
    selected.push(item);
    return true;
  };

  const centrePosition = facts.centre?.position;
  if (centrePosition !== undefined) {
    add(pool.find((item) => item.triple.positions.includes(centrePosition)));
  }
  for (const item of pool) {
    if (selected.length >= limit) break;
    add(item);
  }
  return selected.map((item) => [...item.triple.positions]);
}

export function buildInterpretationPlan(input: EngineInput): PlanResult {
  const nativeBoundary = input.spreadId === "daily-card" || !input.question.trim();
  const analysis = nativeBoundary && !input.understanding
    ? predefinedNativeAnalysis(input.question, input.spreadId)
    : resolveQuestionAnalysis(
        input.question,
        {
          originalQuestion: input.originalQuestion,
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
  const preferSignificator =
    input.spreadId === "grand-tableau" ? facts.significator : null;
  const focalSource = explicitSignificator
    ? {
        card: facts.cards[explicitSignificator.position - 1] ?? null,
        basis: "significator" as const,
      }
    : preferSignificator
      ? { card: facts.cards[preferSignificator.position - 1], basis: "significator" as const }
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
  const questionContext =
    (analysis.normalizedQuestion ?? analysis.question ?? "").trim() ||
    (input.spreadId === "daily-card"
      ? SUBJECT_PHRASES.daily
      : SUBJECT_PHRASES.general);
  const negativeOutcome =
    analysis.assumption === "loss-feared" || analysis.assumption === "deception-suspected";
  const propositionBase = {
    polarity: (analysis.negation ? "negative" : "affirmative") as InterpretationPlan["proposition"]["polarity"],
  };
  const actionOutcome = deriveActionOutcome(analysis);
  const propositionSupport = supportForDirection(aggregation.direction, negativeOutcome);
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
  const storyKey = storyRelation && KNOWS_STORY_KEY(storyRelation) ? `answer.story.${storyRelation}` : "";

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

  const synthesis = buildPlanSynthesis(
    analysis,
    facts,
    rel,
    aggregation,
    questionContext,
    evidenceRoles,
    domain,
  );
  const primaryEvidence = synthesis.evidence[0];
  if (primaryEvidence) {
    const aligned = planned.find(
      (combination) =>
        combination.positions.length === primaryEvidence.positions.length &&
        combination.positions.every((position, index) => position === primaryEvidence.positions[index]) &&
        combination.cardIds.every((cardId, index) => cardId === primaryEvidence.cards[index]),
    );
    if (aligned) dominant = aligned;
  }
  const answerShape = deriveAnswerShape(analysis);
  const guidance = buildPlanGuidance(analysis, facts, rel, domain, synthesis, questionContext);
  const alternativeComparison =
    (analysis.alternatives?.length ?? 0) >= 2
      ? compareAlternatives(analysis.alternatives!, synthesis)
      : null;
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
      normalizedLanguage: analysis.normalizedLanguage ?? null,
      entities: analysis.entities,
      alternatives: analysis.alternatives,
      focus: analysis.focus ?? null,
      understandingSource: analysis.understandingSource,
      uncertain: analysis.uncertain,
      requestedAnswerType: analysis.requestedAnswerType ?? null,
      temporalOrientation: analysis.temporalOrientation ?? null,
      referencedEvents: analysis.referencedEvents ?? [],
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
      summary: synthesis.summary,
      kind: synthesis.kind,
      relation: synthesis.relation,
      focus: synthesis.focus,
    },
    coverage: { selected: planned.length, missingKeys: [] },
    alternativeComparison,
    synthesis,
    answerShape,
    guidance,
    questionParts: [],
    gridLines,
  };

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
