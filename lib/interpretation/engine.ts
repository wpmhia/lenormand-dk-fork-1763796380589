import { match } from "ts-pattern";
import { CARD_PROFILES } from "./knowledge/cards";
import { PAIR_OVERRIDES } from "./knowledge/pairs/overrides";
import { matchingPattern, genericPatternKey, effectClass, type PatternDefinition } from "./knowledge/patterns";
import { routeQuestion, SUBJECT_CARD_RELEVANCE, SIGNIFICATOR_CARDS } from "./question-router";
import { buildSpreadFacts, pairKey, type SpreadFacts, type PairFact } from "./structured-facts";
import { SUBJECT_LABELS, INTENT_LABELS, type QuestionSubject, type QuestionIntent, type PlannedCombination, type InterpretationPlan, type SymbolicDirection, type EvidenceRef, type CardProfile } from "./schema";
import type { Rule } from "@/lib/nlg/schema";
import type { Facts } from "@/lib/nlg/rules";

type CardClass = "supportive" | "challenging" | "neutral";

const DIRECTION_SCALE: SymbolicDirection[] = ["unfavourable", "unclear", "mixed", "favourable"];

function shiftDirection(base: SymbolicDirection, steps: number): SymbolicDirection {
  const index = DIRECTION_SCALE.indexOf(base);
  const shifted = Math.min(DIRECTION_SCALE.length - 1, Math.max(0, index + steps));
  return DIRECTION_SCALE[shifted];
}

export function classifyPairRelation(cardA: number, cardB: number): string {
  const override = PAIR_OVERRIDES[pairKey(cardA, cardB)];
  if (override?.relation) return override.relation;
  const a = CARD_PROFILES[cardA];
  const b = CARD_PROFILES[cardB];
  if (!a || !b) return "modification";
  const has = (profile: CardProfile, effect: string) => profile.effects.includes(effect as never);
  return (
    match({ a, b })
      .returnType<string>()
      .when(
        ({ a, b }) => has(a, "obstruction") && (has(b, "resolution") || has(b, "reopening")),
        () => "obstruction-resolved",
      )
      .when(
        ({ a, b }) => has(b, "obstruction") && (has(a, "resolution") || has(a, "reopening")),
        () => "resolution-blocked",
      )
      .when(
        ({ a }) => has(a, "obstruction"),
        () => "obstruction-standing",
      )
      .when(
        ({ a, b }) => has(a, "closure") && (has(b, "reopening") || has(b, "opportunity")),
        () => "closure-then-renewal",
      )
      .when(
        ({ a, b }) => has(a, "uncertainty") && (has(b, "resolution") || has(b, "reinforcement")),
        () => "clarity-after-doubt",
      )
      .otherwise(() => classifyByPolarity(a, b))
  );
}

function classifyByPolarity(a: CardProfile, b: CardProfile): string {
  return match({ a: a.polarity, b: b.polarity })
    .returnType<string>()
    .with({ a: "supportive", b: "supportive" }, () => "reinforcement")
    .with({ a: "challenging", b: "challenging" }, () => "escalation")
    .with({ a: "challenging", b: "supportive" }, () => "challenge-mitigated")
    .with({ a: "supportive", b: "challenging" }, () => "support-under-strain")
    .otherwise(() => {
      const shared = a.concepts.filter((c) => b.concepts.includes(c));
      return shared.length > 0 ? "continuation" : "modification";
    });
}

function cardClass(cardId: number): CardClass {
  const profile = CARD_PROFILES[cardId];
  if (!profile) return "neutral";
  return effectClass(profile.effects[0] ?? "modification") === "supportive" && profile.polarity === "supportive"
    ? "supportive"
    : profile.polarity === "challenging"
      ? "challenging"
      : profile.polarity === "supportive"
        ? "supportive"
        : "neutral";
}

function classesOf(cardIds: number[]): CardClass[] {
  return cardIds.map(cardClass);
}

function sequenceDirection(cardIds: number[]): { direction: SymbolicDirection; pattern: PatternDefinition | null; genericKey: string | null } {
  const classes = classesOf(cardIds);
  const pattern = matchingPattern(classes);
  if (pattern) return { direction: pattern.direction, pattern, genericKey: null };
  const genericKey = genericPatternKey(classes);
  const generic = {
    "pattern.generic.all-supportive": "favourable",
    "pattern.generic.all-challenging": "unfavourable",
    "pattern.generic.supportive-leaning": "favourable",
    "pattern.generic.challenging-leaning": "unfavourable",
    "pattern.generic.even": "unclear",
  } as Record<string, SymbolicDirection>;
  return { direction: generic[genericKey] ?? "unclear", pattern: null, genericKey };
}

interface EngineInput {
  spreadId: import("@/lib/spread-definitions").SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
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
    for (const triple of facts.triples) result.push({ cardIds: triple.cardIds, positions: triple.positions, relationType: "sequence", weight: triple.positions[1] === Math.ceil(length / 2) ? 9 : 5 });
    for (const pair of facts.pairs) result.push({ cardIds: [pair.cardA, pair.cardB], positions: [pair.positionA, pair.positionB], relationType: "directed-pair", weight: 6 });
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
    if (selected.length >= 8) break;
  }

  const dominant = selected[0] ?? null;
  for (const entry of selected) {
    const isDominant = entry === dominant;
    if (isDominant) {
      entry.priority = 0;
      entry.role = "core";
    } else if (entry.relation === "contradiction" || entry.relation === "escalation") {
      entry.priority = 2;
      entry.role = "tension";
    } else {
      entry.priority = 1;
      entry.role = "movement";
    }
  }
  return { selected, dominant };
}

function lineDirection(facts: SpreadFacts): { direction: SymbolicDirection; pattern: PatternDefinition | null; genericKey: string | null; closingShift: number } {
  const length = facts.cardCount;
  const centreIndex = Math.ceil(length / 2);
  const central = facts.triples.find((t) => t.positions[1] === centreIndex) ?? facts.triples[0] ?? null;
  const base = central ? sequenceDirection(central.cardIds) : { direction: "unclear" as SymbolicDirection, pattern: null, genericKey: null };
  let closingShift = 0;
  if (length >= 3) {
    const closing = facts.pairs.filter((p) => p.positionB === length);
    const last = closing[0];
    if (last) {
      const cls = cardClass(last.cardB);
      closingShift = cls === "supportive" ? 1 : cls === "challenging" ? -1 : 0;
    }
  }
  return { ...base, closingShift };
}

function gridDirection(facts: SpreadFacts): { direction: SymbolicDirection; pattern: PatternDefinition | null; genericKey: string | null } {
  const centre = facts.centre;
  if (!centre) return { direction: "unclear", pattern: null, genericKey: null };
  const row = facts.groups.find((g) => g.kind === "row" && g.positions.includes(centre.position));
  const column = facts.groups.find((g) => g.kind === "column" && g.positions.includes(centre.position));
  const diagonals = facts.groups.filter((g) => g.kind === "diagonal" && g.positions.includes(centre.position));
  const sequences = [row, column, ...diagonals].filter((g): g is NonNullable<typeof g> => Boolean(g) && g!.positions.length === 3);
  if (!sequences.length) return { direction: "unclear", pattern: null, genericKey: null };
  const primary = sequenceDirection(sequences[0].cardIds);
  let shift = 0;
  for (const group of sequences.slice(1)) {
    const dir = sequenceDirection(group.cardIds).direction;
    shift += dir === "favourable" ? 1 : dir === "unfavourable" ? -1 : 0;
  }
  return { ...primary, direction: shiftDirection(primary.direction, Math.sign(shift)) };
}

function grandTableauDirection(facts: SpreadFacts): { direction: SymbolicDirection; pattern: PatternDefinition | null; genericKey: string | null } {
  const centre = facts.significator?.position ?? facts.centre?.position;
  if (centre === undefined) return { direction: "unclear", pattern: null, genericKey: null };
  const row = facts.groups.find((g) => g.kind === "row" && g.positions.includes(centre));
  if (row) {
    const index = row.positions.indexOf(centre);
    const window = row.positions.slice(Math.max(0, index - 1), index + 2);
    const base = sequenceDirection(window.map((p) => facts.cards[p - 1].cardId));
    const column = facts.groups.find((g) => g.kind === "column" && g.positions.includes(centre));
    if (column) {
      const colIndex = column.positions.indexOf(centre);
      const colWindow = column.positions.slice(Math.max(0, colIndex - 1), colIndex + 2);
      const colDir = sequenceDirection(colWindow.map((p) => facts.cards[p - 1].cardId)).direction;
      return { ...base, direction: shiftDirection(base.direction, colDir === "favourable" ? 1 : colDir === "unfavourable" ? -1 : 0) };
    }
    return base;
  }
  return { direction: "unclear", pattern: null, genericKey: null };
}

export function buildDirectionFacts(facts: SpreadFacts) {
  if (facts.layout === "single") {
    const cls = cardClass(facts.cards[0].cardId);
    const direction: SymbolicDirection = cls === "supportive" ? "favourable" : cls === "challenging" ? "unfavourable" : "unclear";
    return { direction, pattern: null as PatternDefinition | null, genericKey: null as string | null };
  }
  if (facts.layout === "line") {
    const { direction, pattern, genericKey, closingShift } = lineDirection(facts);
    return { direction: shiftDirection(direction, closingShift), pattern, genericKey };
  }
  if (facts.spreadId === "grand-tableau") return grandTableauDirection(facts);
  return gridDirection(facts);
}

export function buildRules(): Rule[] {
  const rules: Rule[] = [];
  const subjects = Object.keys(SUBJECT_LABELS) as QuestionSubject[];
  const intents = Object.keys(INTENT_LABELS) as QuestionIntent[];
  for (const subject of subjects) {
    for (const intent of intents) {
      rules.push({
        name: `lead-${subject}-${intent}`,
        conditions: { all: [{ fact: "subject", operator: "equal", value: subject }, { fact: "intent", operator: "equal", value: intent }] },
        event: { type: "select", params: { key: `question.${subject}.${intent}`, domain: "answer", priority: 0, facts: ["subject", "intent"] } },
      });
    }
  }
  for (const direction of ["favourable", "mixed", "unfavourable", "unclear"] as const) {
    for (const intent of intents) {
      rules.push({
        name: `answer-${direction}-${intent}`,
        conditions: { all: [{ fact: "direction", operator: "equal", value: direction }, { fact: "intent", operator: "equal", value: intent }] },
        event: { type: "select", params: { key: `answer.${direction}.${intent}`, domain: "answer", priority: 1, facts: ["direction", "intent"] } },
      });
    }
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
    name: "assumption-deception",
    conditions: { all: [{ fact: "assumption", operator: "equal", value: "deception-suspected" }] },
    event: { type: "select", params: { key: "question.assumption.deception-suspected", domain: "answer", priority: 1, facts: ["assumption"] } },
  });
  rules.push({
    name: "assumption-loss",
    conditions: { all: [{ fact: "assumption", operator: "equal", value: "loss-feared" }] },
    event: { type: "select", params: { key: "question.assumption.loss-feared", domain: "answer", priority: 1, facts: ["assumption"] } },
  });
  rules.push({
    name: "assumption-reconciliation",
    conditions: { all: [{ fact: "assumption", operator: "equal", value: "reconciliation-hoped" }] },
    event: { type: "select", params: { key: "question.assumption.reconciliation-hoped", domain: "answer", priority: 1, facts: ["assumption"] } },
  });
  rules.push({
    name: "assumption-success",
    conditions: { all: [{ fact: "assumption", operator: "equal", value: "success-assumed" }] },
    event: { type: "select", params: { key: "question.assumption.success-assumed", domain: "answer", priority: 1, facts: ["assumption"] } },
  });
  rules.push({
    name: "conditional",
    conditions: { all: [{ fact: "conditional", operator: "equal", value: true }] },
    event: { type: "select", params: { key: "question.conditional", domain: "answer", priority: 1, facts: [] } },
  });
  rules.push({
    name: "negated",
    conditions: { all: [{ fact: "negation", operator: "equal", value: true }] },
    event: { type: "select", params: { key: "question.negated", domain: "answer", priority: 2, facts: [] } },
  });
  rules.push({
    name: "ambiguous",
    conditions: { all: [{ fact: "ambiguous", operator: "equal", value: true }] },
    event: { type: "select", params: { key: "question.ambiguous", domain: "answer", priority: 2, facts: [] } },
  });
  rules.push({
    name: "closing",
    conditions: { all: [{ fact: "understood", operator: "equal", value: true }] },
    event: { type: "select", params: { key: "closing.standard", domain: "answer", priority: 2, facts: [] } },
  });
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
  const subject = analysis.understood ? (analysis.subject ?? "general") : null;
  const { selected, dominant } = buildCombinations(input, facts, subject, analysis.subjects);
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

  const patternId = direction.pattern?.id ?? null;
  const genericKey = direction.genericKey;
  const factsForRules: Facts = {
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
    subjectsLabel: analysis.subjects.length
      ? analysis.subjects.map((s) => SUBJECT_LABELS[s]).join(" and ")
      : SUBJECT_LABELS.general,
    intentLabel: analysis.intent ? INTENT_LABELS[analysis.intent] : INTENT_LABELS.general,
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
      subjects: analysis.subjects,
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
    combinations: planned.filter((c) => c.priority === 0),
    supporting: planned.filter((c) => c.priority === 1),
    contradicting: planned.filter((c) => c.priority === 2),
    secondary: [],
    unresolved,
    direction: direction.direction,
    conclusion: { key: patternId ? `pattern.answer.${patternId}` : genericKey ? genericKey.replace("pattern.", "pattern.answer.") : "answer.unclear.general", evidence: planned.slice(0, 3).map((c) => c.evidence) },
    coverage: { selected: planned.length, missingKeys: [] },
  };

  return { plan, factsForRules, facts };
}

export function pairSelectionKey(cardA: number, cardB: number): string {
  return `pair.${pairKey(cardA, cardB)}`;
}

export { SIGNIFICATOR_CARDS };
