import { CARD_PROFILES } from "./knowledge/cards";
import { resolveQuestionAnalysis, SUBJECT_CARD_RELEVANCE, SIGNIFICATOR_CARDS, type QuestionAnalysis } from "./question-router";
import type { QuestionUnderstandingHint } from "./question-understanding";
import { SUBJECT_PHRASES, STAKES_TEXTS, STORY_TEXTS } from "./knowledge/answers";
import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { buildSpreadFacts, pairKey, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, isCardRelevantToSubjects, type RelationGraph, type RelationEvidence } from "./relation-graph";
import { classifyPairRelation, classifyTriple, tripleText, RELATION_PRIORITY } from "./engine-relations";
import { matchingPattern, genericPatternKey, type PatternDefinition } from "./knowledge/patterns";
import { SUBJECT_LABELS, INTENT_LABELS, type QuestionSubject, type QuestionIntent, type PlannedCombination, type InterpretationPlan, type SymbolicDirection, type EvidenceRef, type CardProfile } from "./schema";
import type { Rule } from "@/lib/nlg/schema";
import type { Facts } from "@/lib/nlg/rules";

/**
 * Contextual evidence aggregation. Direction is not decided by one winning relation and
 * not by counting positive cards: relations are clustered into semantic stories (an
 * obstacle and the resolution that touches it belong together), each cluster is weighted
 * by positional focus and question relevance, and the pools compete.
 */

type Band = SymbolicDirection;

interface EvidenceCluster {
  id: string;
  kind: "resolved-adversity" | "standing-adversity" | "support" | "qualified" | "process";
  direction: Band;
  weight: number;
  evidence: RelationEvidence[];
  /** The unique semantic proposition this cluster states, for deduplication. */
  proposition: string;
}

const isAdverseEffect = (profile: CardProfile) =>
  ["obstruction", "closure", "escalation", "diminishment", "delay", "uncertainty"].some((e) => profile.effects.includes(e as never));

function ratio2(favourable: number, unfavourable: number): number {
  return favourable >= unfavourable ? favourable / Math.max(unfavourable, 0.001) : unfavourable / Math.max(favourable, 0.001);
}

function relationWeight(evidence: RelationEvidence): number {
  const rank = RELATION_PRIORITY.indexOf(evidence.relation);
  const decisiveness = rank === -1 ? 1 : Math.max(1, RELATION_PRIORITY.length - rank);
  return decisiveness * (1 + evidence.focal) * (1 + evidence.relevance);
}

/**
 * Weight of a three-card sequence as evidence. A sequence covers more of the spread than a
 * pair, and it composes the pair it contains, so it outweighs the pairs it absorbs — but
 * only once, which is what keeps overlapping combinations from amplifying one another.
 */
function sequenceWeight(evidence: RelationEvidence): number {
  const rank = RELATION_PRIORITY.indexOf(evidence.relation);
  const decisiveness = rank === -1 ? 4 : Math.max(4, RELATION_PRIORITY.length - rank);
  return decisiveness * (1 + evidence.focal) * (1 + evidence.relevance) * 1.6;
}

/** Relations that genuinely resolve adversity, as opposed to merely softening it. */
const RESCUE_RELATIONS = new Set(["adverse-resolved", "closure-then-renewal", "clarity-after-doubt", "reopening", "reinforcement", "opportunity-firming"]);
const RESOLVING_TRIPLES = new Set(["triple-resolves"]);
const QUALIFYING_TRIPLES = new Set([
  "triple-blocked",
  "triple-interrupted-renewal",
  "triple-fragile-renewal",
  "triple-adverse-mitigated",
]);
const COMPOUNDING_TRIPLES = new Set(["triple-compounds", "triple-closure"]);
const CONFIRMING_TRIPLES = new Set(["triple-confirms", "triple-reinforces"]);
const PROCESS_TRIPLES = new Set(["triple-develops"]);

function edgesWithin(edges: RelationGraph["edges"], positions: number[], only?: (edge: RelationGraph["edges"][number]) => boolean) {
  return edges.filter(
    (edge) => edge.evidence.positions.every((p) => positions.includes(p)) && (!only || only(edge)),
  );
}

/** Group the graph's relations into semantic stories and aggregate their pull. */
export function aggregateEvidence(rel: RelationGraph): { direction: Band; clusters: EvidenceCluster[]; dominant: EvidenceCluster | null } {
  const clusters: EvidenceCluster[] = [];
  const consumed = new Set<string>();
  const edgeKey = (edge: RelationGraph["edges"][number]) => edge.evidence.positions.join("-");

  // 1. Whole sequences first: their classification covers the pair stories inside them.
  //    Each sequence states one proposition; the pairs inside it are supporting evidence for
  //    that proposition, never separate propositions of their own.
  for (const triple of rel.triples) {
    const adverseInside = edgesWithin(rel.edges, triple.positions, (edge) => edge.direction === "unfavourable");
    const proposition = `sequence:${triple.relation}:${triple.positions.join("-")}:${triple.cardIds.slice().sort((a, b) => a - b).join(".")}`;
    if (RESOLVING_TRIPLES.has(triple.relation)) {
      const inside = edgesWithin(rel.edges, triple.positions);
      for (const edge of inside) consumed.add(edgeKey(edge));
      clusters.push({
        id: `resolved-${triple.positions.join("-")}`,
        kind: "resolved-adversity",
        direction: "favourable",
        weight: sequenceWeight(triple.evidence),
        evidence: [triple.evidence, ...inside.map((edge) => edge.evidence)],
        proposition,
      });
    } else if (COMPOUNDING_TRIPLES.has(triple.relation)) {
      const inside = edgesWithin(rel.edges, triple.positions);
      for (const edge of inside) consumed.add(edgeKey(edge));
      clusters.push({
        id: `standing-${triple.positions.join("-")}`,
        kind: "standing-adversity",
        direction: "unfavourable",
        weight: sequenceWeight(triple.evidence),
        evidence: [triple.evidence, ...inside.map((edge) => edge.evidence)],
        proposition,
      });
    } else if (QUALIFYING_TRIPLES.has(triple.relation)) {
      const inside = edgesWithin(rel.edges, triple.positions);
      for (const edge of inside) consumed.add(edgeKey(edge));
      const qualifiedDirection: Band =
        triple.relation === "triple-adverse-mitigated" && triple.direction === "unfavourable"
          ? "unfavourable"
          : "mixed";
      clusters.push({
        id: `qualified-${triple.positions.join("-")}`,
        kind: qualifiedDirection === "unfavourable" ? "standing-adversity" : "qualified",
        direction: qualifiedDirection,
        weight: sequenceWeight(triple.evidence),
        evidence: [triple.evidence, ...inside.map((edge) => edge.evidence)],
        proposition,
      });
    } else if (CONFIRMING_TRIPLES.has(triple.relation)) {
      const inside = edgesWithin(rel.edges, triple.positions);
      for (const edge of inside) consumed.add(edgeKey(edge));
      clusters.push({
        id: `support-${triple.positions.join("-")}`,
        kind: "support",
        direction: "favourable",
        weight: sequenceWeight(triple.evidence),
        evidence: [triple.evidence, ...inside.map((edge) => edge.evidence)],
        proposition,
      });
    } else if (PROCESS_TRIPLES.has(triple.relation)) {
      const inside = edgesWithin(rel.edges, triple.positions);
      for (const edge of inside) consumed.add(edgeKey(edge));
      clusters.push({
        id: `process-${triple.positions.join("-")}`,
        kind: "process",
        direction: "unclear",
        weight: sequenceWeight(triple.evidence),
        evidence: [triple.evidence, ...inside.map((edge) => edge.evidence)],
        proposition,
      });
    }
  }

  // 2. Remaining pair edges: adverse edges are rescued only by a genuine resolution-class
  //    edge sharing a card, never by the mitigation beside them.
  for (const edge of rel.edges) {
    const key = edgeKey(edge);
    if (consumed.has(key)) continue;
    const weight = relationWeight(edge.evidence);
    const proposition = `pair:${edge.relation}:${edge.evidence.positions.join("-")}:${[edge.pair.cardA, edge.pair.cardB].sort((a, b) => a - b).join(".")}`;
    if (edge.direction === "unfavourable") {
      const rescue = rel.edges.find(
        (other) => other !== edge && RESCUE_RELATIONS.has(other.relation) && other.evidence.positions.some((p) => edge.evidence.positions.includes(p)),
      );
      if (rescue) {
        consumed.add(key);
        clusters.push({ id: `resolved-${key}`, kind: "resolved-adversity", direction: "favourable", weight: weight * 1.4, evidence: [edge.evidence, rescue.evidence], proposition });
      } else {
        clusters.push({ id: `standing-${key}`, kind: "standing-adversity", direction: "unfavourable", weight: weight, evidence: [edge.evidence], proposition });
      }
    } else if (edge.direction === "favourable") {
      clusters.push({ id: `support-${key}`, kind: "support", direction: "favourable", weight: weight, evidence: [edge.evidence], proposition });
    } else if (edge.direction === "mixed") {
      clusters.push({ id: `qualified-${key}`, kind: "qualified", direction: "mixed", weight: weight, evidence: [edge.evidence], proposition });
    } else if (edge.relation === "continuation" || edge.relation === "persons-meet") {
      clusters.push({ id: `process-${key}`, kind: "process", direction: "unclear", weight: weight, evidence: [edge.evidence], proposition });
    }
  }

  // 3. House relations (Grand Tableau): card-in-house affinity is semantic evidence too.
  for (const house of rel.houses) {
    if (house.affinity === "person" || (house.focal === 0 && house.relevance === 0)) continue;
    const weight = (1 + house.focal) * (1 + house.relevance);
    if (house.affinity === "favourable") {
      clusters.push({ id: `house-${house.house}`, kind: "support", direction: "favourable", weight: weight, evidence: [house.evidence], proposition: `house:${house.house}:${house.affinity}` });
    } else if (house.affinity === "adverse") {
      clusters.push({ id: `house-${house.house}`, kind: "standing-adversity", direction: "unfavourable", weight: weight, evidence: [house.evidence], proposition: `house:${house.house}:${house.affinity}` });
    }
  }

  // 4. Aggregate: each pool sums the weighted pull of its clusters; mixed clusters count on
  //    both sides at half strength. A dominant pool must clearly outweigh the other.
  // Identical propositions (the same relation about the same cards, reached through a
  // different path) collapse into one cluster: that is reinforcement, not double counting.
  const byProposition = new Map<string, EvidenceCluster>();
  for (const cluster of clusters) {
    const existing = byProposition.get(cluster.proposition);
    if (!existing) {
      byProposition.set(cluster.proposition, cluster);
      continue;
    }
    existing.weight = Math.max(existing.weight, cluster.weight);
    const seen = new Set(existing.evidence.map((e) => `${e.relation}@${e.positions.join("-")}`));
    for (const evidence of cluster.evidence) {
      const key = `${evidence.relation}@${evidence.positions.join("-")}`;
      if (!seen.has(key)) {
        existing.evidence.push(evidence);
        seen.add(key);
      }
    }
  }
  const uniqueClusters = [...byProposition.values()];

  // The pools compete, but a mixed cluster is evidence of a genuine conflict: it is counted
  // on both sides and it keeps the verdict mixed whenever it carries real weight.
  let favourable = 0;
  let unfavourable = 0;
  let mixedWeight = 0;
  for (const cluster of uniqueClusters) {
    if (cluster.direction === "favourable") favourable += cluster.weight;
    else if (cluster.direction === "unfavourable") unfavourable += cluster.weight;
    else if (cluster.direction === "mixed") {
      mixedWeight += cluster.weight;
      favourable += cluster.weight * 0.5;
      unfavourable += cluster.weight * 0.5;
    }
  }
  const total = favourable + unfavourable;
  let direction: Band = "unclear";
  if (total > 0) {
    const ratio = favourable / unfavourable;
    if (ratio >= 3) direction = "favourable";
    else if (ratio <= 0.34) direction = "unfavourable";
    else direction = "mixed";
  }
  // A genuine conflict keeps the reading mixed even when one pure pool is larger, because
  // the conflict is itself the information the reader needs.
  const pureFavourable = favourable - mixedWeight * 0.5;
  const pureUnfavourable = unfavourable - mixedWeight * 0.5;
  const conflictIsMaterial =
    mixedWeight > 0 &&
    pureUnfavourable > 0 &&
    mixedWeight >= Math.max(pureFavourable, pureUnfavourable) * 0.5;
  if (conflictIsMaterial && direction !== "unclear") direction = "mixed";

  const dominant = uniqueClusters.length
    ? uniqueClusters.reduce((best, cluster) => (cluster.weight > best.weight ? cluster : best), uniqueClusters[0])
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

export function buildRules(): Rule[] {
  const rules: Rule[] = [];
  const intents = Object.keys(INTENT_LABELS) as QuestionIntent[];
  for (const direction of ["favourable", "mixed", "unfavourable", "unclear"] as const) {
    for (const intent of intents) {
      rules.push({
        name: `verdict-${direction}-${intent}`,
        conditions: {
          all: [
            { fact: "understood", operator: "equal", value: true },
            { fact: "direction", operator: "equal", value: direction },
            { fact: "intent", operator: "equal", value: intent },
          ],
        },
        event: { type: "select", params: { key: `answer.verdict.${direction}.${intent}`, domain: "answer", priority: 1, facts: ["subjectPhrase"] } },
      });
    }
  }
  rules.push({
    name: "story-dominant",
    conditions: { all: [{ fact: "understood", operator: "equal", value: true }, { fact: "storyKey", operator: "notEqual", value: "" }] },
    event: { type: "select", params: { key: "{storyKey}", domain: "answer", priority: 1, facts: [] } },
  });
  rules.push({
    name: "daily-card-line",
    conditions: { all: [{ fact: "dailyKey", operator: "notEqual", value: "" }] },
    event: { type: "select", params: { key: "{dailyKey}", domain: "answer", priority: 1, facts: [] } },
  });
  rules.push({
    name: "negated",
    conditions: { all: [{ fact: "understood", operator: "equal", value: true }, { fact: "negation", operator: "equal", value: true }] },
    event: { type: "select", params: { key: "question.negated", domain: "answer", priority: 2, facts: [] } },
  });
  rules.push({
    name: "conditional",
    conditions: { all: [{ fact: "understood", operator: "equal", value: true }, { fact: "conditional", operator: "equal", value: true }] },
    event: { type: "select", params: { key: "question.conditional", domain: "answer", priority: 2, facts: [] } },
  });
  rules.push({
    name: "ambiguous",
    conditions: { all: [{ fact: "ambiguous", operator: "equal", value: true }] },
    event: { type: "select", params: { key: "question.ambiguous", domain: "answer", priority: 2, facts: [] } },
  });
  for (const flag of ["deception-suspected", "loss-feared", "reconciliation-hoped", "success-assumed"] as const) {
    rules.push({
      name: `assumption-${flag}`,
      conditions: { all: [{ fact: "assumption", operator: "equal", value: flag }] },
      event: { type: "select", params: { key: `question.assumption.${flag}`, domain: "answer", priority: 1, facts: ["assumption"] } },
    });
  }
  for (const stakes of ["medical", "legal", "financial"] as const) {
    rules.push({
      name: `stakes-${stakes}`,
      conditions: { all: [{ fact: "stakes", operator: "equal", value: stakes }] },
      event: { type: "select", params: { key: `stakes.${stakes}`, domain: "answer", priority: 1, facts: ["stakes"] } },
    });
  }
  for (const pattern of ["obstruction-then-resolution", "obstruction-unresolved", "steady-path", "supportive-run", "opening-blocked", "start-strong-fade", "start-hard-open", "false-start", "turnaround", "choice-with-help"] as const) {
    rules.push({
      name: `pattern-${pattern}`,
      conditions: { all: [{ fact: "pattern", operator: "equal", value: pattern }] },
      event: { type: "select", params: { key: `pattern.${pattern}`, domain: "core", priority: 0, facts: ["pattern"] } },
    });
  }
  for (const generic of ["all-supportive", "all-challenging", "supportive-leaning", "challenging-leaning", "even"] as const) {
    rules.push({
      name: `generic-pattern-${generic}`,
      conditions: { all: [{ fact: "genericPattern", operator: "equal", value: `pattern.generic.${generic}` }] },
      event: { type: "select", params: { key: `pattern.generic.${generic}`, domain: "core", priority: 0, facts: ["genericPattern"] } },
    });
  }
  rules.push({
    name: "unknown-question",
    conditions: { all: [{ fact: "understood", operator: "equal", value: false }] },
    event: { type: "select", params: { key: "question.unknown", domain: "answer", priority: 2, facts: [] } },
  });
  rules.push({
    name: "general-verdict-for-unrecognised-question",
    conditions: { all: [{ fact: "understood", operator: "equal", value: false }] },
    event: { type: "select", params: { key: "answer.verdict.{direction}.general", domain: "answer", priority: 0, facts: ["direction"] } },
  });
  return rules;
}

export type EvidenceAggregation = ReturnType<typeof aggregateEvidence>;

export interface PlanResult {
  plan: InterpretationPlan;
  factsForRules: Facts;
  facts: SpreadFacts;
  rel: RelationGraph;
  aggregation: EvidenceAggregation;
  /** The complete spread interpretation, in selection order, with pre-composed texts. */
  units: PlannedUnit[];
}

const KNOWS_STORY_KEY = (story: string): boolean => `answer.story.${story}` in STORY_TEXTS;
const KNOWS_DAILY_KEY = (cardId: number): boolean => cardId >= 1 && cardId <= 36;

export function buildInterpretationPlan(input: EngineInput): PlanResult {
  const analysis = resolveQuestionAnalysis(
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

  const primaryConcept = dominant ? dominant.cardIds[0] : facts.cards[0]?.cardId ?? 1;
  const primaryTheme = {
    concept: CARD_PROFILES[primaryConcept]?.concepts[0] ?? "general",
    label: CARD_PROFILES[primaryConcept]?.name ?? "The cards",
  };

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
  const factsForRules: Facts = {
    subject: subject ?? "",
    intent: analysis.intent ?? "general",
    direction: aggregation.direction,
    pattern: triplePattern ?? "",
    genericPattern: genericKey ?? "",
    assumption: analysis.assumption ?? "",
    conditional: analysis.conditional,
    negation: analysis.negation,
    ambiguous: analysis.ambiguous,
    understood: analysis.understood,
    stakes: stakes ?? "",
    storyKey,
    lineLength: input.cardIds.length,
    dailyKey,
    subjectPhrase,
  };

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
  };

  return { plan, factsForRules, facts, rel, aggregation, units };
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
