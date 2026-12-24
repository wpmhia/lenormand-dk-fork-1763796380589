import { CARD_PROFILES } from "./knowledge/cards";
import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { createQuestionAnalysis, resolveQuestionAnalysis, type QuestionAnalysis } from "./question-router";
import { SIGNIFICATOR_CARDS } from "./card-subjects";
import type { QuestionUnderstandingHint } from "./question-understanding";
import { SUBJECT_PHRASES } from "./knowledge/answers";
import { buildSpreadFacts, pairKey, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, type RelationGraph } from "./relation-graph";
import { classifyPairRelation, classifyTriple, combineDirections } from "./engine-relations";
import { DOMAIN_LABELS, meaningDomain, type MeaningDomain } from "./knowledge/context";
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
  role: "core" | "movement" | "houses";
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
    brief: unit.brief,
    provenance: unit.provenance,
    evidence: unit.evidence,
  };
}

function cardMeaningText(cardId: number, domain: MeaningDomain): string {
  const profile = CARD_PROFILES[cardId];
  const documented = KNOWLEDGE_BANK[`card.${cardId}`];
  if (documented) return documented;
  return `${profile?.name ?? "The card"}: ${profile?.concepts.join(", ") ?? "its documented themes"}. Applied to ${DOMAIN_LABELS[domain]}.`;
}

function cardBrief(cardId: number): string {
  const profile = CARD_PROFILES[cardId];
  return `${profile?.name ?? "the card"} (${profile?.concepts.slice(0, 3).join(", ") ?? "theme"})`;
}

function cardProvenance(cardId: number, domain: MeaningDomain): string {
  const sources = CARD_PROFILES[cardId]?.sourceIds.join(", ") ?? "traditional card profile";
  return `documented traditional card meaning (${sources}); applied to ${DOMAIN_LABELS[domain]}`;
}

function tripleRelationType(facts: SpreadFacts, positions: number[]): PlannedCombination["relationType"] {
  const group = facts.groups.find((item) => positions.every((position) => item.positions.includes(position)));
  if (group?.kind === "row") return "row";
  if (group?.kind === "column") return "column";
  if (group?.kind === "diagonal") return "diagonal";
  return "sequence";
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

function pushHouseUnit(units: PlannedUnit[], house: RelationGraph["houses"][number]) {
  units.push({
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

function buildUnits(
  input: EngineInput,
  facts: SpreadFacts,
  rel: RelationGraph,
  domain: MeaningDomain,
): PlannedUnit[] {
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
      brief: cardBrief(cardId),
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
      pushTripleUnit(units, facts, triple, "movement", "the three-card sequence at");
    }
    for (const edge of rel.edges) {
      pushPairUnit(units, edge, "movement", "directed-pair", "the adjacent pair at");
    }
    return units;
  }

  if (facts.spreadId === "grand-tableau") {
    const focalPositions = new Set<number>([
      ...facts.significators.map((sig) => sig.position),
      ...facts.centreAxis.map((card) => card.position),
    ]);
    const roleFor = (positions: number[]): PlannedUnit["role"] =>
      positions.some((position) => focalPositions.has(position)) ? "core" : "movement";

    // Every valid geometric relation is preserved. Traditional focal positions (significators
    // and centre axis) determine interpretive importance; houses are all preserved as placements.
    for (const triple of rel.triples) {
      pushTripleUnit(units, facts, triple, roleFor(triple.positions), "the line at");
    }
    for (const edge of rel.edges) {
      pushPairUnit(units, edge, roleFor(edge.evidence.positions), "adjacent-pair", "the neighbouring pair at");
    }
    for (const house of rel.houses) {
      pushHouseUnit(units, house);
    }
    return units;
  }

  const centrePos = facts.centre?.position ?? 5;
  for (const triple of rel.triples) {
    pushTripleUnit(
      units,
      facts,
      triple,
      triple.positions.includes(centrePos) ? "core" : "movement",
      "the line at",
    );
  }
  for (const edge of rel.edges) {
    pushPairUnit(units, edge, "movement", "adjacent-pair", "the adjacent pair at");
  }
  return units;
}

function directionOf(units: PlannedUnit[]): SymbolicDirection {
  let direction: SymbolicDirection = "unclear";
  for (const unit of units) {
    if (unit.role === "houses") continue;
    direction = combineDirections(direction, unit.direction);
  }
  return direction;
}

function answerUnits(units: PlannedUnit[], facts: SpreadFacts): PlannedUnit[] {
  const semantic = units.filter((unit) => unit.role !== "houses");
  if (facts.layout === "single") return semantic;
  const pairs = semantic
    .filter((unit) => unit.relationType === "directed-pair" || unit.relationType === "adjacent-pair")
    .sort((a, b) => a.positions[0]! - b.positions[0]!);
  if (facts.layout === "line") return pairs.length ? pairs : semantic;
  const triples = semantic
    .filter((unit) => ["row", "column", "diagonal", "sequence"].includes(unit.relationType))
    .sort((a, b) => a.positions[0]! - b.positions[0]!);
  if (facts.spreadId === "grand-tableau") {
    const focal = [
      ...new Set([
        ...facts.significators.map((sig) => sig.position),
        ...facts.centreAxis.map((card) => card.position),
      ]),
    ];
    const focalTriples = triples.filter((unit) => unit.positions.some((position) => focal.includes(position)));
    const focalHouses = units.filter(
      (unit) => unit.role === "houses" && unit.positions.some((position) => focal.includes(position)),
    );
    if (focalTriples.length || focalHouses.length) return [...focalTriples, ...focalHouses];
    const focalPairs = pairs.filter((unit) => unit.positions.some((position) => focal.includes(position)));
    return focalPairs.length ? focalPairs : [...triples, ...pairs];
  }
  return triples.length ? triples : pairs.length ? pairs : semantic;
}

function directionSentence(direction: SymbolicDirection): string {
  if (direction === "favourable") return "The symbolic lean is favourable.";
  if (direction === "unfavourable") return "The symbolic lean is unfavourable.";
  if (direction === "mixed") return "The symbolic evidence genuinely pulls both ways.";
  return "The combinations do not settle into a clear outcome either way.";
}

function compactLabel(unit: PlannedUnit): { text: string; suffix: string } {
  if (unit.role === "houses" || unit.relationType === "house-relation") {
    return { text: unit.brief.replace(/[.]+$/, "").trim(), suffix: "" };
  }
  const names = unit.cardIds
    .map((cardId) => {
      const profile = CARD_PROFILES[cardId];
      if (!profile) return "card";
      const concepts = profile.concepts.slice(0, 2).join(", ");
      return `${profile.name} (${concepts})`;
    })
    .join(" → ");
  const split = unit.brief.lastIndexOf(": ");
  const suffix = split > 0 ? unit.brief.slice(split + 2).trim() : "";
  return { text: names, suffix };
}

function joinBriefs(units: PlannedUnit[], fallback: string): string {
  if (units.length === 0) return fallback;
  const groups = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const unit of units) {
    const { text, suffix } = compactLabel(unit);
    const key = `${text.toLowerCase()}|${suffix.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = groups.get(suffix) ?? [];
    list.push(text);
    groups.set(suffix, list);
  }
  return [...groups.entries()]
    .map(([suffix, prefixes]) =>
      suffix ? `${prefixes.join("; ")} — ${suffix}` : prefixes.join("; "),
    )
    .join("; ");
}

/**
 * Compose the actual native answer from the question, traditional meanings, selected
 * combinations and spread structure. The answer preserves the requested outcome as stated in
 * the question; DeepSeek later only rewrites this completed answer.
 */
function buildAnswerText(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  units: PlannedUnit[],
  direction: SymbolicDirection,
  subjectPhrase: string,
  fallback: string,
): string {
  const rawQuestion = (analysis.normalizedQuestion ?? analysis.question ?? "").trim();
  const quoted = rawQuestion.replace(/[?.!]+$/, "");
  const focus = rawQuestion || subjectPhrase;
  const evidence = answerUnits(units, facts);
  const evidenceText = joinBriefs(evidence, fallback);
  const favourable = joinBriefs(evidence.filter((unit) => unit.direction === "favourable"), "");
  const difficult = joinBriefs(
    evidence.filter((unit) => unit.direction === "unfavourable" || unit.direction === "mixed"),
    "",
  );
  const intent: QuestionIntent = analysis.intent ?? "general";
  const hasAlternatives = /\bor\b/i.test(quoted);
  const startsAsChoiceQuestion = /^(?:will|would|can|could|should|do|does|did|is|are|am|have|has|was|were)\b/i.test(quoted);
  const directChoice =
    intent === "yes-no" || intent === "prediction" || intent === "future" ||
    intent === "conditions" || intent === "opportunities" || intent === "relationship-dynamics" ||
    ((intent === "decision" || intent === "advice" || intent === "action" ||
      intent === "behavioral-guidance" || intent === "communication-guidance") &&
      (startsAsChoiceQuestion || hasAlternatives));
  const framing = quoted ? `Regarding "${quoted}"` : `For ${subjectPhrase}`;
  const guidanceIntent =
    intent === "advice" || intent === "action" || intent === "behavioral-guidance" ||
    intent === "communication-guidance" || intent === "decision";

  const outcomeLead = (): string => {
    if (directChoice && hasAlternatives) {
      if (direction === "favourable") return `${framing}, the cards lean toward the constructive, resolving alternative rather than the ending one.`;
      if (direction === "unfavourable") return `${framing}, the cards lean toward the ending alternative rather than the resolving one.`;
      if (direction === "mixed") return `${framing}, the cards hold both alternatives rather than settling between them:`;
      return `${framing}, the cards do not settle between the alternatives.`;
    }
    if (directChoice) {
      if (direction === "favourable") return `Yes — ${framing}, the cards lean toward that outcome:`;
      if (direction === "unfavourable") return `No — ${framing}, the cards lean against that outcome:`;
      if (direction === "mixed") return `The cards are genuinely mixed on "${quoted || subjectPhrase}":`;
      return `The cards are not decisive on "${quoted || subjectPhrase}":`;
    }
    if (guidanceIntent) {
      if (direction === "favourable") return `${framing}, the cards point toward a constructive course:`;
      if (direction === "unfavourable") return `${framing}, the cards advise against forcing the matter:`;
      if (direction === "mixed") return `${framing}, the cards do not support a simple course:`;
      return `${framing}, the cards do not point to a single course:`;
    }
    return `${framing}, the cards show:`;
  };

  const reason = (): string => {
    const cause = direction === "mixed" && favourable && difficult
      ? `${favourable} sits alongside ${difficult}, so the cause is not one-sided.`
      : direction === "unclear"
        ? `${evidenceText}. No single combination is decisive; these are contributing themes.`
        : `${evidenceText}. These are the symbolic factors the cards show.`;
    return `${framing}, symbolically the cards point to ${cause}`;
  };

  if (!analysis.understood) {
    return `${framing}, the cards show ${evidenceText}. Rephrasing the question more concretely will sharpen the reading.`;
  }
  if (intent === "explanation" || intent === "retrospective" || intent === "event-interpretation") {
    return reason();
  }
  if (intent === "obstacles") {
    return `${framing}, the main obstacle the cards show is ${evidenceText}. ${directionSentence(direction)}`;
  }
  if (intent === "timing") {
    const keyCard =
      facts.centre ?? facts.cards[Math.floor((facts.cardCount - 1) / 2)] ?? facts.cards[0]!;
    const tempo = CARD_PROFILES[keyCard.cardId]?.tempo ?? "moderate";
    const pace = tempo === "fast" ? "fast" : tempo === "slow" ? "slow" : "steady";
    return `${framing}, the pace is ${pace}, carried by ${keyCard.name}: ${evidenceText}. ${directionSentence(direction)}`;
  }

  const lead = outcomeLead();
  if (direction === "mixed") {
    const contrast = favourable && difficult
      ? `the favourable side (${favourable}) pulls toward that outcome, while (${difficult}) keeps the contrary side active.`
      : `${evidenceText}. Support and strain both remain, so the outcome is not one-sided.`;
    return `${lead} ${contrast}`;
  }
  if (direction === "unclear") {
    return `${lead} ${evidenceText}. The combinations qualify one another without a clear favourable or adverse turn, so the answer remains open.`;
  }
  const noun = guidanceIntent ? "course" : "outcome";
  const conclusion =
    direction === "favourable"
      ? `Taken together, they support that ${noun} rather than opposing it.`
      : `Taken together, they keep the difficulty active rather than clearing it.`;
  return `${lead} ${evidenceText}. ${conclusion}`;
}

function buildSynthesis(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  units: PlannedUnit[],
  direction: SymbolicDirection,
  subjectPhrase: string,
): PlanSynthesis {
  const rawQuestion = (analysis.normalizedQuestion ?? analysis.question ?? "").trim();
  const focus = rawQuestion || subjectPhrase;
  const summary = buildAnswerText(
    analysis,
    facts,
    units,
    direction,
    subjectPhrase,
    "the drawn cards offer no separate combination beyond the card itself",
  );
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
  const units = buildUnits(input, facts, rel, domain);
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
