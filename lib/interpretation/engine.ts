import { CARD_PROFILES } from "./knowledge/cards";
import { createQuestionAnalysis, resolveQuestionAnalysis, type QuestionAnalysis } from "./question-router";
import { SUBJECT_CARD_RELEVANCE, SIGNIFICATOR_CARDS } from "./card-subjects";
import type { QuestionUnderstandingHint } from "./question-understanding";
import { SUBJECT_PHRASES } from "./knowledge/answers";
import { buildSpreadFacts, pairKey, type PlacedCard, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, isCardRelevantToSubjects, type RelationGraph, type RelationEvidence } from "./relation-graph";
import { classifyPairRelation, classifyTriple, tripleText, RELATION_PRIORITY } from "./engine-relations";
import { contextualMeaning, meaningDomain, type MeaningDomain } from "./knowledge/context";
import { interpretPairContext, joinNatural } from "./contextual";
import { type QuestionSubject, type QuestionIntent, type PlannedCombination, type InterpretationPlan, type SymbolicDirection, type EvidenceRef, type PlanSynthesis, type SynthesisCard, type PlanGuidance } from "./schema";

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

/**
 * Explainable, spread-specific evidence selection.
 *
 * Whole sequences are selected first and absorb their internal pairs; remaining adjacent pairs
 * become standalone propositions only when no selected sequence covers them. For the Grand
 * Tableau only lines touching a focal/relevant position enter; houses are contextual placement,
 * not sentiment votes. Direction is decided from the distinct outcome classes (resolution,
 * support, obstruction, mitigation) with no arbitrary weights or ratios.
 */
export function aggregateEvidence(rel: RelationGraph): { direction: Band; clusters: EvidenceCluster[] } {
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

  return { direction, clusters: uniqueClusters };
}

export { classifyPairRelation, classifyTriple, tripleText, RELATION_PRIORITY, SIGNIFICATOR_CARDS };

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

function buildUnits(input: EngineInput, facts: SpreadFacts, rel: RelationGraph, subjects: QuestionSubject[], intent: QuestionIntent | null = null): PlannedUnit[] {
  const guidanceIntent = intent === "behavioral-guidance" || intent === "communication-guidance";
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
    if (input.cardIds.length === 3) {
      const central = rel.triples[0];
      if (central) {
        units.push({
          key: `triple.${central.positions.join("-")}.${central.relation}`,
          cardIds: central.cardIds,
          positions: central.positions,
          relationType: "sequence",
          relation: central.relation,
          role: "core",
          text: tripleText(central, central.cardIds),
          evidence: { cards: central.cardIds, positions: central.positions, relationType: "sequence", description: `the three-card sequence at positions ${central.positions.join("-")}, read as ${central.relation}` },
          weight: 10,
        });
      }
    } else {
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

export type EvidenceAggregation = ReturnType<typeof aggregateEvidence>;

export interface PlanResult {
  plan: InterpretationPlan;
  facts: SpreadFacts;
  rel: RelationGraph;
  aggregation: EvidenceAggregation;
  /** The complete spread interpretation, in selection order, with pre-composed texts. */
  units: PlannedUnit[];
}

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
function buildPlanSynthesis(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  rel: RelationGraph,
  aggregation: EvidenceAggregation,
  subjectPhrase: string,
  domain: MeaningDomain,
): PlanSynthesis {
  const rawQuestion = (analysis.normalizedQuestion ?? analysis.question ?? "").trim();
  const focus = rawQuestion || subjectPhrase;
  const focusRef = rawQuestion ? `the question "${rawQuestion.replace(/[?.!]+$/, "")}"` : focus;
  const selectedTriples =
    facts.layout === "grid"
      ? computeGridLines(facts, rel)
          .map((positions) =>
            rel.triples.find(
              (triple) =>
                triple.positions.length === positions.length &&
                triple.positions.every((position, index) => position === positions[index]),
            ),
          )
          .filter((triple): triple is RelationGraph["triples"][number] => Boolean(triple))
      : [...rel.triples].sort(
          (a, b) =>
            b.evidence.relevance - a.evidence.relevance ||
            b.evidence.focal - a.evidence.focal ||
            a.positions[0]! - b.positions[0]!,
        );
  const limit = facts.layout === "grid" ? 4 : facts.layout === "line" ? 3 : 1;
  const findings = selectedTriples.slice(0, limit).filter((triple) => facts.layout !== "grid" || triple.evidence.relevance > 0 || triple.evidence.focal > 0);
  const evidence: EvidenceRef[] = findings.map((triple) => ({
    cards: triple.cardIds,
    positions: triple.positions,
    relationType: "sequence",
    description: `positions ${triple.positions.join("-")}, read as ${triple.relation}`,
  }));
  const sentences: string[] = [];
  const cards: SynthesisCard[] = [];
  for (const triple of findings) {
    const text = conciseGridFinding(triple, domain).replace(/\.$/, "");
    if (text && !sentences.some((item) => item.toLowerCase() === text.toLowerCase())) sentences.push(`${text}.`);
    triple.cardIds.forEach((cardId, index) => {
      const position = triple.positions[index];
      if (position === undefined) return;
      if (!cards.some((card) => card.position === position && card.cardId === cardId)) {
        cards.push(synthesisRef(cardId, position, domain, triple.relation));
      }
    });
  }
  if (!sentences.length) {
    if (facts.layout === "single") {
      const card = facts.cards[0]!;
      const meaning = contextualMeaning(card.cardId, domain);
      sentences.push(`${card.name} brings ${meaning.noun}.`);
      cards.push(synthesisRef(card.cardId, card.position, domain, null));
      evidence.push({ cards: [card.cardId], positions: [card.position], relationType: "single-card", description: "the single drawn card" });
    } else {
      const edges = [...rel.edges]
        .sort((a, b) => b.evidence.relevance - a.evidence.relevance || b.evidence.focal - a.evidence.focal)
        .slice(0, facts.layout === "grid" ? 4 : 2);
      for (const edge of edges) {
        sentences.push(interpretPairContext(edge.pair.cardA, edge.pair.cardB, edge.relation, domain).text);
        evidence.push({
          cards: edge.evidence.cardIds,
          positions: edge.evidence.positions,
          relationType: "adjacent-pair",
          description: `positions ${edge.evidence.positions.join(" and ")}, read as ${edge.relation}`,
        });
        edge.evidence.cardIds.forEach((cardId, index) => {
          const position = edge.evidence.positions[index];
          if (position !== undefined && !cards.some((card) => card.position === position && card.cardId === cardId)) {
            cards.push(synthesisRef(cardId, position, domain, edge.relation));
          }
        });
      }
    }
  }
  const firstFinding = findings[0];
  const obstructionIndex = firstFinding?.adverseAt[0];
  const obstruction =
    firstFinding && obstructionIndex !== undefined
      ? synthesisRef(firstFinding.cardIds[obstructionIndex]!, firstFinding.positions[obstructionIndex]!, domain, firstFinding.relation)
      : null;
  const resolution =
    firstFinding?.resolutionAt !== null && firstFinding?.resolutionAt !== undefined
      ? synthesisRef(firstFinding.cardIds[firstFinding.resolutionAt]!, firstFinding.positions[firstFinding.resolutionAt]!, domain, firstFinding.relation)
      : null;
  const opportunity =
    firstFinding?.renewalAt !== null && firstFinding?.renewalAt !== undefined
      ? synthesisRef(firstFinding.cardIds[firstFinding.renewalAt]!, firstFinding.positions[firstFinding.renewalAt]!, domain, firstFinding.relation)
      : resolution;
  const summary = sentences.length
    ? `For ${focusRef}, ${sentences.join(" ")}`
    : `For ${focusRef}, the drawn cards offer no separate combination beyond the single card.`;
  return {
    direction: aggregation.direction,
    focus,
    summary,
    obstruction,
    resolution,
    opportunity,
    supportive: cards.filter((card) => !(card.position === obstruction?.position && card.cardId === obstruction?.cardId)),
    evidence,
  };
}

function buildPlanGuidance(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  rel: RelationGraph,
  domain: MeaningDomain,
  synthesis: PlanSynthesis,
): PlanGuidance {
  const constructiveTriple = constructiveTripleFromPlan(facts, rel);
  const challengingTriple = explanationTripleFromPlan(facts, rel);
  const constructive = constructiveFindingFromPlan(facts, rel, synthesis, domain);
  const challenging =
    challengingTriple && (challengingTriple.hasDifficulty || challengingTriple.direction !== "favourable")
      ? conciseGridFinding(challengingTriple, domain)
      : null;
  const guidanceSummary = synthesis.summary.replace(/^For the question ".*?",\s*/iu, "").trim().replace(/\.$/, "");
  const approach = constructive
    ? `A constructive approach is ${constructive.replace(/\.$/, "")}.`
    : `Work with what the cards show: ${guidanceSummary}.`;
  const caution = challenging
    ? `Notice ${challenging}.`
    : synthesis.obstruction
      ? `Watch ${synthesis.obstruction.name} (${synthesis.obstruction.noun}).`
      : null;
  void analysis;
  return { approach, caution };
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
    : resolveQuestionAnalysis(input.question, {
        originalQuestion: input.originalQuestion,
        focus: input.focus,
        understanding: input.understanding ?? null,
      });
  const facts = buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  const analysisSubject = analysis.understood ? analysis.subject : null;
  const subjects = analysisSubject && analysisSubject !== "general" ? [analysisSubject] : [];
  const rel = buildRelationGraph(facts, subjects);
  const aggregation =
    facts.layout === "single"
      ? { direction: "unclear" as SymbolicDirection, clusters: [] }
      : aggregateEvidence(rel);
  const units = buildUnits(input, facts, rel, subjects, analysis.intent);
  const domain = cardDomain(analysis);
  const planned: PlannedCombination[] = units.map((unit) => toCombination(unit));
  const questionContext =
    (analysis.normalizedQuestion ?? analysis.question ?? "").trim() ||
    (input.spreadId === "daily-card" ? SUBJECT_PHRASES.daily : SUBJECT_PHRASES.general);
  const unresolved: string[] = [];
  if (!analysis.understood && input.question.trim()) unresolved.push("The question was read without provider understanding.");
  if (
    aggregation.direction === "mixed" &&
    aggregation.clusters.some((cluster) => cluster.direction === "unfavourable") &&
    aggregation.clusters.some((cluster) => cluster.direction === "favourable")
  ) {
    unresolved.push("The spread carries conflicting indications; both are kept in the reading.");
  }
  const synthesis = buildPlanSynthesis(analysis, facts, rel, aggregation, questionContext, domain);
  const guidance = buildPlanGuidance(analysis, facts, rel, domain, synthesis);
  const gridLines = facts.layout === "grid" ? computeGridLines(facts, rel) : undefined;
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
    direction: aggregation.direction,
    combinations: planned.filter((c) => c.priority === 0),
    supporting: planned.filter((c) => c.priority === 1),
    contradicting: planned.filter((c) => c.priority === 2),
    secondary: planned.filter((c) => c.group === "houses"),
    unresolved,
    coverage: { selected: planned.length, missingKeys: [] },
    synthesis,
    guidance,
    gridLines,
  };
  return { plan, facts, rel, aggregation, units };
}

export function pairSelectionKey(cardA: number, cardB: number): string {
  return `pair.${pairKey(cardA, cardB)}`;
}

export function deriveDirectionFromGraph(rel: RelationGraph): SymbolicDirection {
  return aggregateEvidence(rel).direction;
}
