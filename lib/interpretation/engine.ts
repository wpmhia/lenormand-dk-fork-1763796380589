import { CARD_PROFILES } from "./knowledge/cards";
import { routeQuestion, SUBJECT_CARD_RELEVANCE, SIGNIFICATOR_CARDS, type QuestionAnalysis } from "./question-router";
import { SUBJECT_PHRASES, STAKES_TEXTS, STORY_TEXTS } from "./knowledge/answers";
import { buildSpreadFacts, pairKey, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, type RelationGraph, type RelationEvidence } from "./relation-graph";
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

/** Relations that genuinely resolve adversity, as opposed to merely softening it. */
const RESCUE_RELATIONS = new Set(["adverse-resolved", "closure-then-renewal", "clarity-after-doubt", "reopening", "reinforcement", "opportunity-firming"]);
const RESOLVING_TRIPLES = new Set(["triple-resolves"]);
const QUALIFYING_TRIPLES = new Set(["triple-blocked", "triple-buried", "triple-blocked-way"]);
const COMPOUNDING_TRIPLES = new Set(["triple-compounds"]);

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
  for (const triple of rel.triples) {
    const adverseInside = edgesWithin(rel.edges, triple.positions, (edge) => edge.direction === "unfavourable");
    if (RESOLVING_TRIPLES.has(triple.relation)) {
      for (const edge of adverseInside) consumed.add(edgeKey(edge));
      clusters.push({
        id: `resolved-${triple.positions.join("-")}`,
        kind: "resolved-adversity",
        direction: "favourable",
        weight: relationWeight(triple.evidence) * 1.5,
        evidence: [triple.evidence, ...adverseInside.map((edge) => edge.evidence)],
      });
    } else if (COMPOUNDING_TRIPLES.has(triple.relation)) {
      const inside = edgesWithin(rel.edges, triple.positions);
      for (const edge of inside) consumed.add(edgeKey(edge));
      clusters.push({
        id: `standing-${triple.positions.join("-")}`,
        kind: "standing-adversity",
        direction: "unfavourable",
        weight: relationWeight(triple.evidence) * 1.2,
        evidence: [triple.evidence, ...inside.map((edge) => edge.evidence)],
      });
    } else if (QUALIFYING_TRIPLES.has(triple.relation)) {
      for (const edge of adverseInside) consumed.add(edgeKey(edge));
      clusters.push({
        id: `qualified-${triple.positions.join("-")}`,
        kind: "qualified",
        direction: "mixed",
        weight: relationWeight(triple.evidence),
        evidence: [triple.evidence, ...adverseInside.map((edge) => edge.evidence)],
      });
    }
  }

  // 2. Remaining pair edges: adverse edges are rescued only by a genuine resolution-class
  //    edge sharing a card, never by the mitigation beside them.
  for (const edge of rel.edges) {
    const key = edgeKey(edge);
    if (consumed.has(key)) continue;
    const weight = relationWeight(edge.evidence);
    if (edge.direction === "unfavourable") {
      const rescue = rel.edges.find(
        (other) => other !== edge && RESCUE_RELATIONS.has(other.relation) && other.evidence.positions.some((p) => edge.evidence.positions.includes(p)),
      );
      if (rescue) {
        consumed.add(key);
        clusters.push({ id: `resolved-${key}`, kind: "resolved-adversity", direction: "favourable", weight: weight * 1.4, evidence: [edge.evidence, rescue.evidence] });
      } else {
        clusters.push({ id: `standing-${key}`, kind: "standing-adversity", direction: "unfavourable", weight: weight, evidence: [edge.evidence] });
      }
    } else if (edge.direction === "favourable") {
      clusters.push({ id: `support-${key}`, kind: "support", direction: "favourable", weight: weight, evidence: [edge.evidence] });
    } else if (edge.direction === "mixed") {
      clusters.push({ id: `qualified-${key}`, kind: "qualified", direction: "mixed", weight: weight, evidence: [edge.evidence] });
    } else if (edge.relation === "continuation" || edge.relation === "persons-meet") {
      clusters.push({ id: `process-${key}`, kind: "process", direction: "unclear", weight: weight, evidence: [edge.evidence] });
    }
  }

  // 3. House relations (Grand Tableau): card-in-house affinity is semantic evidence too.
  for (const house of rel.houses) {
    if (house.affinity === "person" || (house.focal === 0 && house.relevance === 0)) continue;
    const weight = (1 + house.focal) * (1 + house.relevance);
    if (house.affinity === "favourable") {
      clusters.push({ id: `house-${house.house}`, kind: "support", direction: "favourable", weight: weight, evidence: [house.evidence] });
    } else if (house.affinity === "adverse") {
      clusters.push({ id: `house-${house.house}`, kind: "standing-adversity", direction: "unfavourable", weight: weight, evidence: [house.evidence] });
    }
  }

  // 4. Aggregate: each pool sums the weighted pull of its clusters; mixed clusters count on
  //    both sides at half strength. A dominant pool must clearly outweigh the other.
  let favourable = 0;
  let unfavourable = 0;
  for (const cluster of clusters) {
    if (cluster.direction === "favourable") favourable += cluster.weight;
    else if (cluster.direction === "unfavourable") unfavourable += cluster.weight;
    else if (cluster.direction === "mixed") {
      favourable += cluster.weight * 0.5;
      unfavourable += cluster.weight * 0.5;
    }
  }
  const total = favourable + unfavourable;
  let direction: Band = "unclear";
  if (total > 0) {
    const ratio = favourable / unfavourable;
    if (ratio >= 2) direction = "favourable";
    else if (ratio <= 0.5) direction = "unfavourable";
    else direction = "mixed";
  }
  // The most decisive relation anchors the verdict: when it reads mixed, the whole reading
  // is mixed unless a clearly larger pure pool on one side carries the verdict alone.
  const decisive = clusters
    .flatMap((cluster) => cluster.evidence)
    .filter((e) => e.relation && RELATION_PRIORITY.indexOf(e.relation) !== -1)
    .sort((a, b) => RELATION_PRIORITY.indexOf(a.relation) - RELATION_PRIORITY.indexOf(b.relation))[0];
  const mixedWeight = clusters.filter((c) => c.direction === "mixed").reduce((sum, c) => sum + c.weight, 0);
  const pureMax = Math.max(favourable, unfavourable) - mixedWeight * 0.5;
  if (decisive && decisive.relation) {
    const decisiveBand = RELATION_BAND[decisive.relation];
    if (decisiveBand === "mixed" && mixedWeight * 2 >= pureMax && direction !== "unclear") {
      direction = "mixed";
    }
  }

  const dominant = clusters.length
    ? clusters.reduce((best, cluster) => (cluster.weight > best.weight ? cluster : best), clusters[0])
    : null;

  return { direction, clusters, dominant };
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

function buildUnits(input: EngineInput, facts: SpreadFacts, rel: RelationGraph, subjects: QuestionSubject[]): PlannedUnit[] {
  const units: PlannedUnit[] = [];
  const relevantCards = new Set<number>();
  for (const s of subjects) for (const id of SUBJECT_CARD_RELEVANCE[s]) relevantCards.add(id);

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
      const central = facts.triples[0];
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
        units.push({ key: shapeKey, cardIds: [...input.cardIds], positions: allPositions, relationType: "sequence", relation: "line-shape", role: "core", evidence: { cards: [...input.cardIds], positions: allPositions, relationType: "sequence", description: `the whole ${input.cardIds.length}-card line, read from the opening pair to the closing pair` }, weight: 10 });
      }
      const centralTriple = facts.triples.find((t) => t.positions[1] === Math.ceil(input.cardIds.length / 2));
      if (centralTriple) {
        const classification = classifyTriple(centralTriple.cardIds);
        units.push({ key: `triple.${classification.relation}`, cardIds: centralTriple.cardIds, positions: centralTriple.positions, relationType: "sequence", relation: classification.relation, role: "core", text: tripleText(classification, centralTriple.cardIds, 0), evidence: { cards: centralTriple.cardIds, positions: centralTriple.positions, relationType: "sequence", description: `the three-card sequence at positions ${centralTriple.positions.join("-")}, read as ${classification.relation}` }, weight: 9 });
      }
    }
    for (const edge of rel.edges) {
      const isTension = edge.relation === "contradiction" || edge.relation === "escalation";
      units.push({ key: `pair.${pairKey(edge.pair.cardA, edge.pair.cardB)}`, cardIds: [edge.pair.cardA, edge.pair.cardB], positions: edge.evidence.positions, relationType: "directed-pair", relation: edge.relation, role: isTension ? "tension" : "movement", evidence: { cards: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "directed-pair", description: `the adjacent pair at positions ${edge.evidence.positions.join(" and ")}, read as ${edge.relation}` }, weight: relationWeight(edge.evidence) });
    }
    return units;
  }

  if (facts.spreadId === "grand-tableau") {
    const sigPositions = facts.significators.map((s) => s.position);
    const anchors = new Set<number>(sigPositions);
    const relevantPositions = facts.cards.filter((c) => relevantCards.has(c.cardId)).map((c) => c.position);
    for (const position of relevantPositions.slice(0, 6)) anchors.add(position);

    for (const anchor of anchors) {
      const anchorCard = facts.cards[anchor - 1];
      const isSig = sigPositions.includes(anchor);
      const neighbours = rel.edges.filter((edge) => edge.evidence.positions.includes(anchor));
      for (const edge of neighbours) {
        units.push({ key: `pair.${pairKey(edge.pair.cardA, edge.pair.cardB)}`, cardIds: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "adjacent-pair", relation: edge.relation, role: edge.relation === "contradiction" || edge.relation === "escalation" ? "tension" : isSig ? "core" : "movement", evidence: { cards: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "adjacent-pair", description: `the neighbouring pair at positions ${edge.evidence.positions.join(" and ")}, read as ${edge.relation}` }, weight: relationWeight(edge.evidence) });
      }
      for (const [kind, weight] of [["row", isSig ? 10 : 6], ["column", isSig ? 8 : 5]] as const) {
        const group = facts.groups.find((g) => g.kind === kind && g.positions.includes(anchor));
        if (!group) continue;
        const index = group.positions.indexOf(anchor);
        const window = group.positions.slice(Math.max(0, index - 1), index + 2);
        if (window.length !== 3) continue;
        const windowCards = window.map((p) => facts.cards[p - 1].cardId);
        const classification = classifyTriple(windowCards);
        const prefix = kind === "row" ? `${anchorCard.name}'s line: ` : `${anchorCard.name}'s column: `;
        units.push({ key: `triple.${classification.relation}`, cardIds: windowCards, positions: window, relationType: "sequence", relation: classification.relation, role: isSig && kind === "row" ? "core" : "movement", text: prefix + tripleText(classification, windowCards, kind === "row" ? anchor : anchor + 1), evidence: { cards: windowCards, positions: window, relationType: "sequence", description: `the ${kind} through position ${anchor}, positions ${window.join("-")}` }, weight });
      }
    }

    const selectedHouses = rel.houses
      .filter((house) => house.focal > 0 || house.relevance > 0)
      .sort((a, b) => b.focal + b.relevance - (a.focal + a.relevance) || a.house - b.house)
      .slice(0, 6);
    for (const house of selectedHouses) {
      units.push({ key: `house.relation.${house.house}`, cardIds: [house.cardId], positions: [house.position], relationType: "house-relation", relation: `card-in-house-${house.affinity}`, role: "houses", text: house.text, evidence: { cards: [house.cardId], positions: [house.position], relationType: "house-relation", description: house.evidence.scope }, weight: 4 });
    }
    return units;
  }

  const centrePos = facts.centre?.position ?? 5;
  const sequencesThroughCentre = facts.groups.filter((g) => g.positions.length === 3 && g.positions.includes(centrePos));
  const remainingSequences = facts.groups.filter((g) => g.positions.length === 3 && !g.positions.includes(centrePos));

  const GROUP_HINT: Record<string, number> = { row: 0, column: 1, "diagonal-main": 2, "diagonal-anti": 3, diagonal: 2 };
  for (const group of sequencesThroughCentre) {
    const classification = classifyTriple(group.cardIds);
    const prefix = group.kind === "row" ? "Across the middle: " : group.kind === "column" ? "Up the middle: " : "Along the diagonal: ";
    units.push({ key: `triple.${classification.relation}`, cardIds: group.cardIds, positions: group.positions, relationType: group.kind === "diagonal" ? "diagonal" : group.kind === "row" ? "row" : "column", relation: classification.relation, role: "core", text: prefix + tripleText(classification, group.cardIds, GROUP_HINT[group.id] ?? GROUP_HINT[group.kind]), evidence: { cards: group.cardIds, positions: group.positions, relationType: group.kind === "diagonal" ? "diagonal" : group.kind === "row" ? "row" : "column", description: `the ${group.kind} through the centre, positions ${group.positions.join("-")}, read as ${classification.relation}` }, weight: 9 });
  }
  for (const group of remainingSequences) {
    const classification = classifyTriple(group.cardIds);
    const prefix = group.kind === "row" ? `The ${group.label.toLowerCase()}: ` : `Down the ${group.kind}: `;
    units.push({ key: `triple.${classification.relation}`, cardIds: group.cardIds, positions: group.positions, relationType: group.kind === "row" ? "row" : "column", relation: classification.relation, role: classification.direction === "unfavourable" ? "tension" : "movement", text: prefix + tripleText(classification, group.cardIds, (GROUP_HINT[group.id] ?? GROUP_HINT[group.kind]) + 1), evidence: { cards: group.cardIds, positions: group.positions, relationType: group.kind === "row" ? "row" : "column", description: `the ${group.kind} at positions ${group.positions.join("-")}, read as ${classification.relation}` }, weight: 5 });
  }
  const centreEdges = rel.edges.filter((edge) => edge.evidence.positions.includes(centrePos));
  const outerEdges = rel.edges.filter((edge) => !edge.evidence.positions.includes(centrePos));
  const pushEdge = (edge: RelationGraph["edges"][number], weight: number) => {
    units.push({ key: `pair.${pairKey(edge.pair.cardA, edge.pair.cardB)}`, cardIds: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "adjacent-pair", relation: edge.relation, role: edge.relation === "contradiction" || edge.relation === "escalation" ? "tension" : "movement", evidence: { cards: edge.evidence.cardIds, positions: edge.evidence.positions, relationType: "adjacent-pair", description: `the adjacent pair at positions ${edge.evidence.positions.join(" and ")}, read as ${edge.relation}` }, weight });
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
    event: { type: "select", params: { key: "question.unknown", domain: "answer", priority: 0, facts: [] } },
  });
  return rules;
}

export interface PlanResult {
  plan: InterpretationPlan;
  factsForRules: Facts;
  facts: SpreadFacts;
  /** The complete spread interpretation, in selection order, with pre-composed texts. */
  units: PlannedUnit[];
}

const KNOWS_STORY_KEY = (story: string): boolean => `answer.story.${story}` in STORY_TEXTS;
const KNOWS_DAILY_KEY = (cardId: number): boolean => cardId >= 1 && cardId <= 36;

export function buildInterpretationPlan(input: EngineInput): PlanResult {
  const analysis = routeQuestion(input.question);
  const facts = buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  let subject = analysis.understood ? (analysis.subject ?? "general") : null;
  let subjects = analysis.subjects;
  if (!analysis.subject && input.originalQuestion) {
    const original = routeQuestion(input.originalQuestion);
    if (original.subject) {
      subject = original.subject;
      subjects = original.subjects.length ? original.subjects : [original.subject];
    }
  }

  const rel = buildRelationGraph(facts, subject ? subjects : []);
  const singleProfile = facts.layout === "single" ? CARD_PROFILES[input.cardIds[0]] : null;
  const aggregation =
    facts.layout === "single"
      ? {
          direction: (singleProfile?.polarity === "supportive" ? "favourable" : singleProfile?.polarity === "challenging" ? "unfavourable" : "unclear") as SymbolicDirection,
          clusters: [],
          dominant: null,
        }
      : aggregateEvidence(rel);
  const units = buildUnits(input, facts, rel, subject ? subjects : []);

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
    stakes: buildStakes(analysis) ?? "",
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
          relationType: "adjacent-pair" as const,
          description: `${e.scope}, read as ${e.relation}`,
        })) ?? [],
    },
    coverage: { selected: planned.length, missingKeys: [] },
  };

  return { plan, factsForRules, facts, units };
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
