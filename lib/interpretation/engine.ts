import { match } from "ts-pattern";
import { CARD_PROFILES } from "./knowledge/cards";
import { PAIR_OVERRIDES } from "./knowledge/pairs/overrides";
import { matchingPattern, genericPatternKey, type PatternDefinition } from "./knowledge/patterns";
import { routeQuestion, SUBJECT_CARD_RELEVANCE, SIGNIFICATOR_CARDS, type QuestionAnalysis } from "./question-router";
import { SUBJECT_PHRASES, STAKES_TEXTS } from "./knowledge/answers";
import { buildSpreadFacts, pairKey, type SpreadFacts, type PairFact } from "./structured-facts";
import { SUBJECT_LABELS, INTENT_LABELS, type QuestionSubject, type QuestionIntent, type PlannedCombination, type InterpretationPlan, type SymbolicDirection, type EvidenceRef, type CardProfile } from "./schema";
import type { Rule } from "@/lib/nlg/schema";
import type { Facts } from "@/lib/nlg/rules";

/**
 * Relation-first classification: a pair's meaning comes from what the two cards do to each
 * other (obstruction, resolution, reinforcement, contradiction…), never from counting
 * positive versus negative cards.
 */

const ADVERSE: SemanticEffectNames[] = ["obstruction", "closure", "escalation", "diminishment", "delay", "uncertainty"];
type SemanticEffectNames = CardProfile["effects"][number];

const has = (profile: CardProfile, effect: string) => profile.effects.includes(effect as never);
const isAdverse = (profile: CardProfile) => profile.effects.some((e) => ADVERSE.includes(e as never));

export const RELATION_DIRECTION: Record<string, SymbolicDirection> = {
  "adverse-resolved": "favourable",
  "closure-then-renewal": "favourable",
  "clarity-after-doubt": "favourable",
  "reopening": "favourable",
  "reinforcement": "favourable",
  "opportunity-firming": "favourable",
  "persons-meet": "favourable",
  "resolution-blocked": "mixed",
  "contradiction": "mixed",
  "support-under-strain": "mixed",
  "adverse-mitigated": "mixed",
  "closure-threat": "unfavourable",
  "escalation": "unfavourable",
  "diminishment": "unfavourable",
  "adverse-standing": "unfavourable",
  "continuation": "unclear",
  "modification": "unclear",
};

/** How decisive a relation is when several appear in the focal region: lower wins. */
export const RELATION_PRIORITY: string[] = [
  "adverse-resolved",
  "closure-then-renewal",
  "clarity-after-doubt",
  "reopening",
  "resolution-blocked",
  "closure-threat",
  "contradiction",
  "adverse-standing",
  "escalation",
  "diminishment",
  "support-under-strain",
  "adverse-mitigated",
  "reinforcement",
  "opportunity-firming",
  "persons-meet",
  "continuation",
  "modification",
];

export function classifyPairRelation(cardA: number, cardB: number): string {
  const directed = PAIR_OVERRIDES[`${cardA}.${cardB}`];
  if (directed?.relation) return directed.relation;
  const unordered = PAIR_OVERRIDES[pairKey(cardA, cardB)];
  if (unordered?.relation) return unordered.relation;
  const a = CARD_PROFILES[cardA];
  const b = CARD_PROFILES[cardB];
  if (!a || !b) return "modification";
  const resolving = (profile: CardProfile) => has(profile, "resolution") || has(profile, "reopening");

  return (
    match({ a, b })
      .returnType<string>()
      .when(
        ({ a, b }) => isAdverse(a) && resolving(b),
        () => "adverse-resolved",
      )
      .when(
        ({ a, b }) => isAdverse(b) && resolving(a),
        () => "resolution-blocked",
      )
      .when(
        ({ a, b }) => has(a, "closure") && (has(b, "reopening") || has(b, "opportunity")),
        () => "closure-then-renewal",
      )
      .when(
        ({ a, b }) => has(a, "closure") && isAdverse(b) && !has(b, "reopening"),
        () => "closure-threat",
      )
      .when(
        ({ a, b }) => has(a, "uncertainty") && (has(b, "resolution") || has(b, "reinforcement")),
        () => "clarity-after-doubt",
      )
      .when(
        ({ a, b }) => isAdverse(a) && (has(b, "obstruction") || isAdverse(b)),
        () => "escalation",
      )
      .when(
        ({ a, b }) => isAdverse(a) && has(b, "diminishment"),
        () => "diminishment",
      )
      .when(
        ({ a, b }) => isAdverse(a) && (b.polarity === "neutral" || has(b, "uncertainty")),
        () => "adverse-standing",
      )
      .when(
        ({ a, b }) => isAdverse(b) && a.polarity === "supportive",
        () => "support-under-strain",
      )
      .when(
        ({ a, b }) => isAdverse(a) && b.polarity === "supportive",
        () => "adverse-mitigated",
      )
      .otherwise(() => classifyByConcept(a, b))
  );
}

function classifyByConcept(a: CardProfile, b: CardProfile): string {
  return match({ a: a.polarity, b: b.polarity })
    .returnType<string>()
    .with({ a: "supportive", b: "supportive" }, () =>
      a.concepts.some((c) => b.concepts.includes(c)) ? "reinforcement" : "opportunity-firming",
    )
    .otherwise(() => {
      const shared = a.concepts.filter((c) => b.concepts.includes(c));
      return shared.length > 0 ? "continuation" : "modification";
    });
}

/** The direction the focal relations support: the most decisive relation wins, not the majority. */
export function deriveDirection(relations: string[]): SymbolicDirection {
  let best: string | null = null;
  let bestPriority = RELATION_PRIORITY.length;
  for (const relation of relations) {
    const priority = RELATION_PRIORITY.indexOf(relation);
    if (priority !== -1 && priority < bestPriority) {
      best = relation;
      bestPriority = priority;
    }
  }
  return best ? RELATION_DIRECTION[best] ?? "unclear" : "unclear";
}

export function dominantRelation(relations: string[]): string {
  let best = "modification";
  let bestPriority = RELATION_PRIORITY.length;
  for (const relation of relations) {
    const priority = RELATION_PRIORITY.indexOf(relation);
    if (priority !== -1 && priority < bestPriority) {
      best = relation;
      bestPriority = priority;
    }
  }
  return best;
}

function focalRelations(facts: SpreadFacts): string[] {
  const relationOf = (pair: PairFact) => classifyPairRelation(pair.cardA, pair.cardB);
  if (facts.layout === "single") {
    return [];
  }
  if (facts.layout === "line") {
    return facts.pairs.map(relationOf);
  }
  if (facts.spreadId === "grand-tableau") {
    const centre = facts.significator?.position ?? facts.centre?.position;
    if (centre === undefined) return [];
    return facts.pairs
      .filter((pair) => pair.positionA === centre || pair.positionB === centre)
      .map(relationOf);
  }
  const centrePos = facts.centre?.position ?? 5;
  return facts.pairs
    .filter((pair) => pair.positionA === centrePos || pair.positionB === centrePos)
    .map(relationOf);
}

interface EngineInput {
  spreadId: import("@/lib/spread-definitions").SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  originalQuestion?: string;
}

interface Candidate {
  cardIds: number[];
  positions: number[];
  relationType: PlannedCombination["relationType"];
  weight: number;
}

function candidatesFor(facts: SpreadFacts, subjects: QuestionSubject[]): Candidate[] {
  const result: Candidate[] = [];
  if (facts.layout === "single") {
    result.push({ cardIds: [facts.cards[0].cardId], positions: [1], relationType: "single-card", weight: 10 });
    return result;
  }
  if (facts.layout === "line") {
    const length = facts.cardCount;
    const centreIndex = Math.ceil(length / 2);
    if (length === 3) {
      for (const triple of facts.triples) result.push({ cardIds: triple.cardIds, positions: triple.positions, relationType: "sequence", weight: 9 });
    } else {
      const central = facts.triples.find((t) => t.positions[1] === centreIndex);
      if (central) result.push({ cardIds: central.cardIds, positions: central.positions, relationType: "sequence", weight: 9 });
    }
    for (const pair of facts.pairs) result.push({ cardIds: [pair.cardA, pair.cardB], positions: [pair.positionA, pair.positionB], relationType: "directed-pair", weight: 8 });
    return result;
  }
  if (facts.spreadId === "grand-tableau") {
    const sigPos = facts.significator?.position ?? null;
    const relevantCards = new Set<number>();
    for (const s of subjects.length ? subjects : (["general"] as QuestionSubject[])) for (const id of SUBJECT_CARD_RELEVANCE[s]) relevantCards.add(id);
    const relevantPositions = facts.cards
      .filter((c) => relevantCards.has(c.cardId))
      .map((c) => c.position)
      .slice(0, 4);
    const centrePositions = sigPos ? [sigPos, ...relevantPositions.filter((p) => p !== sigPos)] : relevantPositions.slice(0, 3);
    for (const centre of centrePositions) {
      const isSignificatorCentre = centre === sigPos;
      const neighbours = facts.pairs.filter((p) => p.positionA === centre || p.positionB === centre);
      for (const pair of neighbours) {
        result.push({ cardIds: [pair.cardA, pair.cardB], positions: [pair.positionA, pair.positionB], relationType: "adjacent-pair", weight: isSignificatorCentre ? 9 : 6 });
      }
      const row = facts.groups.find((g) => g.kind === "row" && g.positions.includes(centre));
      if (row) {
        const index = row.positions.indexOf(centre);
        const window = row.positions.slice(Math.max(0, index - 1), index + 2);
        result.push({ cardIds: window.map((p) => facts.cards[p - 1].cardId), positions: window, relationType: "sequence", weight: isSignificatorCentre ? 10 : 7 });
      }
      const column = facts.groups.find((g) => g.kind === "column" && g.positions.includes(centre));
      if (column) {
        const index = column.positions.indexOf(centre);
        const window = column.positions.slice(Math.max(0, index - 1), index + 2);
        result.push({ cardIds: window.map((p) => facts.cards[p - 1].cardId), positions: window, relationType: "sequence", weight: isSignificatorCentre ? 8 : 5 });
      }
    }
    if (!centrePositions.length) {
      centrePositions.push(facts.centre?.position ?? 18);
      const centre = centrePositions[0];
      const neighbours = facts.pairs.filter((p) => p.positionA === centre || p.positionB === centre);
      for (const pair of neighbours) {
        result.push({ cardIds: [pair.cardA, pair.cardB], positions: [pair.positionA, pair.positionB], relationType: "adjacent-pair", weight: 6 });
      }
    }
    return result;
  }
  const centrePos = facts.centre?.position ?? 5;
  for (const pair of facts.pairs) {
    const involvesCentre = pair.positionA === centrePos || pair.positionB === centrePos;
    result.push({ cardIds: [pair.cardA, pair.cardB], positions: [pair.positionA, pair.positionB], relationType: "adjacent-pair", weight: involvesCentre ? 9 : 5 });
  }
  for (const group of facts.groups) {
    if (group.positions.length === 3) {
      const throughCentre = group.positions.includes(centrePos);
      result.push({ cardIds: group.cardIds, positions: group.positions, relationType: group.kind === "diagonal" ? "diagonal" : group.kind === "row" ? "row" : "column", weight: throughCentre ? 8 : 4 });
    }
  }
  return result;
}

function relevanceOf(candidate: Candidate, subject: QuestionSubject | null, subjects: QuestionSubject[], facts: SpreadFacts): number {
  const relevantCards = new Set<number>();
  const subjectList = subject ? (subjects.length ? subjects : [subject]) : [];
  for (const s of subjectList) for (const id of SUBJECT_CARD_RELEVANCE[s]) relevantCards.add(id);
  let score = candidate.weight;
  const hits = candidate.cardIds.filter((id) => relevantCards.has(id)).length;
  if (subjectList.length > 0 && relevantCards.size > 0) score += hits * 4;
  if (facts.significator && candidate.positions.includes(facts.significator.position)) score += 3;
  if (facts.centre && candidate.positions.includes(facts.centre.position)) score += 2;
  return score;
}

function evidenceFor(candidate: Candidate, facts: SpreadFacts, relation: string): EvidenceRef {
  const label =
    candidate.relationType === "single-card"
      ? `the single drawn card`
      : candidate.cardIds.length === 3
        ? `the three-card sequence at positions ${candidate.positions.join(", ")}`
        : `the adjacent pair at positions ${candidate.positions.join(" and ")}`;
  return {
    cards: candidate.cardIds,
    positions: candidate.positions,
    relationType: candidate.relationType,
    description: `${label}, read as ${relation}`,
  };
}

function buildCombinations(input: EngineInput, facts: SpreadFacts, subject: QuestionSubject | null, subjects: QuestionSubject[]) {
  const candidates = candidatesFor(facts, subjects)
    .map((candidate) => ({ candidate, score: relevanceOf(candidate, subject, subjects, facts) }))
    .sort((a, b) => b.score - a.score || a.candidate.positions[0] - b.candidate.positions[0]);

  const seen = new Set<string>();
  const selected: { candidate: Candidate; relation: string; priority: 0 | 1 | 2; role: string }[] = [];
  for (const { candidate } of candidates) {
    const id = candidate.positions.join("-");
    if (seen.has(id)) continue;
    seen.add(id);
    const relation = candidate.relationType === "single-card" ? "single-card" : classifyPairRelation(candidate.cardIds[0], candidate.cardIds[1]);
    selected.push({ candidate, relation, priority: 0, role: "" });
    if (selected.length >= 7) break;
  }

  const dominant = selected[0] ?? null;
  let movementCount = 0;
  for (const entry of selected) {
    const isDominant = entry === dominant;
    if (isDominant) {
      entry.priority = 0;
      entry.role = "core";
    } else if (entry.relation === "contradiction" || entry.relation === "escalation") {
      entry.priority = 2;
      entry.role = entry.relation === "contradiction" ? "tension" : "movement";
      if (entry.role === "movement" && ++movementCount > 4) {
        entry.role = "dropped";
      }
    } else {
      movementCount += 1;
      entry.priority = 1;
      entry.role = movementCount > 4 ? "dropped" : "movement";
    }
  }
  const kept = selected.filter((entry) => entry.role !== "dropped");
  return { selected: kept, dominant };
}

function lineDirection(facts: SpreadFacts): { direction: SymbolicDirection; pattern: PatternDefinition | null; genericKey: string | null; shapeKey: string | null } {
  const relations = focalRelations(facts);
  const direction = deriveDirection(relations);
  const length = facts.cardCount;
  if (length === 3) {
    const central = facts.triples.find((t) => t.positions[1] === 2) ?? facts.triples[0] ?? null;
    const shape = central ? sequenceShape(central.cardIds) : { pattern: null, genericKey: null };
    return { direction, ...shape, shapeKey: null };
  }
  const first = relations[0];
  const closing = relations[relations.length - 1];
  const band = (relation: string): "favourable" | "mixed" | "unfavourable" | "unclear" => RELATION_DIRECTION[relation] ?? "unclear";
  const shapeKey = `shape.${band(first)}.${band(closing)}`;
  return { direction, pattern: null, genericKey: null, shapeKey };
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

function gridDirection(facts: SpreadFacts): { direction: SymbolicDirection; pattern: PatternDefinition | null; genericKey: string | null; shapeKey: string | null } {
  const relations = focalRelations(facts);
  const centre = facts.centre;
  if (!centre) return { direction: "unclear", pattern: null, genericKey: null, shapeKey: null };
  const row = facts.groups.find((g) => g.kind === "row" && g.positions.includes(centre.position));
  const shape = row ? sequenceShape(row.cardIds) : { pattern: null, genericKey: null };
  return { direction: deriveDirection(relations), ...shape, shapeKey: null };
}

function grandTableauDirection(facts: SpreadFacts): { direction: SymbolicDirection; pattern: PatternDefinition | null; genericKey: string | null; shapeKey: string | null } {
  const relations = focalRelations(facts);
  const centre = facts.significator?.position ?? facts.centre?.position;
  if (centre === undefined) return { direction: deriveDirection(relations), pattern: null, genericKey: null, shapeKey: null };
  const row = facts.groups.find((g) => g.kind === "row" && g.positions.includes(centre));
  if (row) {
    const index = row.positions.indexOf(centre);
    const window = row.positions.slice(Math.max(0, index - 1), index + 2);
    const shape = sequenceShape(window.map((p) => facts.cards[p - 1].cardId));
    return { direction: deriveDirection(relations), ...shape, shapeKey: null };
  }
  return { direction: deriveDirection(relations), pattern: null, genericKey: null, shapeKey: null };
}

function singleDirection(facts: SpreadFacts): SymbolicDirection {
  const profile = CARD_PROFILES[facts.cards[0].cardId];
  if (!profile) return "unclear";
  if (profile.polarity === "challenging") return "unfavourable";
  if (profile.polarity === "supportive") return "favourable";
  return "unclear";
}

export function buildDirectionFacts(facts: SpreadFacts) {
  if (facts.layout === "single") {
    return { direction: singleDirection(facts), pattern: null as PatternDefinition | null, genericKey: null as string | null, shapeKey: null as string | null };
  }
  if (facts.layout === "line") return lineDirection(facts);
  if (facts.spreadId === "grand-tableau") return grandTableauDirection(facts);
  return gridDirection(facts);
}

function buildStakes(analysis: QuestionAnalysis): "medical" | "legal" | "financial" | null {
  if (analysis.subject === "health") return "medical";
  return analysis.stakes;
}

export function buildRules(): Rule[] {
  const rules: Rule[] = [];
  const subjects = Object.keys(SUBJECT_LABELS) as QuestionSubject[];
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
  for (const open of ["favourable", "mixed", "unfavourable", "unclear"] as const) {
    for (const close of ["favourable", "mixed", "unfavourable", "unclear"] as const) {
      rules.push({
        name: `line-shape-${open}-${close}`,
        conditions: {
          all: [
            { fact: "shapeKey", operator: "equal", value: `shape.${open}.${close}` },
            { fact: "lineLength", operator: "greaterThan", value: 3 },
          ],
        },
        event: { type: "select", params: { key: `shape.${open}.${close}`, domain: "core", priority: 0, facts: ["lineLength"] } },
      });
    }
  }
  rules.push({
    name: "daily-card-line",
    conditions: { all: [{ fact: "dailyKey", operator: "notEqual", value: "" }] },
    event: { type: "select", params: { key: "{dailyKey}", domain: "answer", priority: 1, facts: [] } },
  });
  rules.push({
    name: "story-dominant",
    conditions: { all: [{ fact: "understood", operator: "equal", value: true }, { fact: "storyKey", operator: "notEqual", value: "" }] },
    event: { type: "select", params: { key: "{storyKey}", domain: "answer", priority: 1, facts: [] } },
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
}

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
  const { selected, dominant } = buildCombinations(input, facts, subject, subjects);
  const direction = buildDirectionFacts(facts);

  const planned: PlannedCombination[] = selected.map((entry) => ({
    key:
      entry.candidate.relationType === "single-card"
        ? `card.${entry.candidate.cardIds[0]}`
        : entry.candidate.cardIds.length === 3
          ? `sequence.${entry.candidate.positions.join("-")}`
          : `pair.${pairKey(entry.candidate.cardIds[0], entry.candidate.cardIds[1])}`,
    cardIds: entry.candidate.cardIds,
    positions: entry.candidate.positions,
    relationType: entry.candidate.relationType,
    relation: entry.relation,
    priority: entry.priority,
    group: null,
    domain: entry.role,
    evidence: evidenceFor(entry.candidate, facts, entry.relation),
  }));

  const primaryConcept = dominant ? dominant.candidate.cardIds[0] : facts.cards[0]?.cardId ?? 1;
  const primaryTheme = {
    concept: CARD_PROFILES[primaryConcept]?.concepts[0] ?? "general",
    label: CARD_PROFILES[primaryConcept]?.name ?? "The cards",
  };

  const focal = focalRelations(facts);
  const story = facts.layout === "single" || focal.length === 0 ? "" : dominantRelation(focal);
  const subjectPhrase =
    input.spreadId === "daily-card"
      ? SUBJECT_PHRASES.daily
      : subject
        ? SUBJECT_PHRASES[subject]
        : SUBJECT_PHRASES.general;

  const patternId = direction.pattern?.id ?? null;
  const genericKey = direction.genericKey;
  const storyKey = story && KNOWS_STORY_KEY(story) ? `answer.story.${story}` : "";
  const shapeKey = "shapeKey" in direction ? (direction.shapeKey as string | null) : null;
  const shapeCombination: PlannedCombination | null = shapeKey
    ? {
        key: shapeKey,
        cardIds: [...input.cardIds],
        positions: input.cardIds.map((_, index) => index + 1),
        relationType: "sequence",
        relation: "line-shape",
        priority: 0,
        group: null,
        domain: "core",
        evidence: {
          cards: [...input.cardIds],
          positions: input.cardIds.map((_, index) => index + 1),
          relationType: "sequence",
          description: `the whole ${input.cardIds.length}-card line, read from the opening pair to the closing pair`,
        },
      }
    : null;
  const dailyKey = input.spreadId === "daily-card" && KNOWS_DAILY_KEY(input.cardIds[0]) ? `daily.${input.cardIds[0]}` : "";
  const factsForRules: Facts = {
    dailyKey,
    subject: subject ?? "",
    intent: analysis.intent ?? "general",
    direction: direction.direction,
    pattern: patternId ?? "",
    genericPattern: genericKey ?? "",
    assumption: analysis.assumption ?? "",
    conditional: analysis.conditional,
    negation: analysis.negation,
    ambiguous: analysis.ambiguous,
    understood: analysis.understood,
    stakes: buildStakes(analysis) ?? "",
    storyKey,
    shapeKey: shapeKey ?? "",
    lineLength: input.cardIds.length,
    subjectPhrase,
  };

  const unresolved: string[] = [];
  if (analysis.ambiguous) unresolved.push("The question contains references the spread cannot resolve.");
  if (analysis.conditional) unresolved.push("The question is conditional; the cards describe the forces that would meet the path, not its guarantee.");
  if (!analysis.understood) unresolved.push("The question does not name a subject the engine can classify.");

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
    dominant: planned[0] ?? null,
    combinations: [shapeCombination, ...planned.filter((c) => c.priority === 0)].filter((c): c is PlannedCombination => c !== null),
    supporting: planned.filter((c) => c.priority === 1),
    contradicting: planned.filter((c) => c.priority === 2),
    secondary: [],
    unresolved,
    direction: direction.direction,
    conclusion: { key: patternId ? `pattern.answer.${patternId}` : genericKey ? genericKey.replace("pattern.", "pattern.answer.") : storyKey || "answer.verdict.unclear.general", evidence: planned.slice(0, 3).map((c) => c.evidence) },
    coverage: { selected: planned.length, missingKeys: [] },
  };

  return { plan, factsForRules, facts };
}

function KNOWS_DAILY_KEY(cardId: number): boolean {
  return `daily.${cardId}` in DAILY_INDEX;
}

const DAILY_INDEX: Record<string, true> = Object.fromEntries(
  Array.from({ length: 36 }, (_, i) => [`daily.${i + 1}`, true as const]),
);

function KNOWS_STORY_KEY(story: string): boolean {
  return `answer.story.${story}` in STORIES_INDEX;
}

const STORIES_INDEX: Record<string, true> = {
  "answer.story.adverse-resolved": true,
  "answer.story.closure-then-renewal": true,
  "answer.story.clarity-after-doubt": true,
  "answer.story.reopening": true,
  "answer.story.resolution-blocked": true,
  "answer.story.closure-threat": true,
  "answer.story.contradiction": true,
  "answer.story.adverse-standing": true,
  "answer.story.escalation": true,
  "answer.story.diminishment": true,
  "answer.story.support-under-strain": true,
  "answer.story.adverse-mitigated": true,
  "answer.story.reinforcement": true,
  "answer.story.opportunity-firming": true,
  "answer.story.persons-meet": true,
  "answer.story.continuation": true,
  "answer.story.modification": true,
};

export function pairSelectionKey(cardA: number, cardB: number): string {
  return `pair.${pairKey(cardA, cardB)}`;
}

export { SIGNIFICATOR_CARDS };
export { STAKES_TEXTS };
