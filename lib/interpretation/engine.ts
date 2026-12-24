import { CARD_PROFILES } from "./knowledge/cards";
import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { createQuestionAnalysis, resolveQuestionAnalysis, type QuestionAnalysis } from "./question-router";
import { SIGNIFICATOR_CARDS } from "./card-subjects";
import type { QuestionUnderstandingHint } from "./question-understanding";
import { SUBJECT_PHRASES } from "./knowledge/answers";
import { buildSpreadFacts, pairKey, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, isCardRelevantToSubjects, type RelationGraph } from "./relation-graph";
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
  focus?: { subject?: QuestionSubject; intent?: QuestionIntent } | null;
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
  /** Authoritative semantic meaning retained from the relation graph. */
  meaning: string;
  /** Authoritative traditional combination text (pair note/house/card/triple meaning). */
  authoritative: string;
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

function cardMeaningText(cardId: number): string {
  const documented = KNOWLEDGE_BANK[`card.${cardId}`];
  if (documented) return documented;
  const profile = CARD_PROFILES[cardId];
  return `${profile?.name ?? "The card"}: ${profile?.concepts.join(", ") ?? "its documented themes"}.`;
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
    authoritative: triple.meaning,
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
    authoritative: edge.traditional ?? edge.meaning,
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
    direction: house.direction,
    role: "houses",
    meaning: house.text,
    authoritative: house.text,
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
  relevantPositions: Set<number>,
): PlannedUnit[] {
  const units: PlannedUnit[] = [];

  if (facts.layout === "single") {
    const cardId = input.cardIds[0]!;
    const meaning = cardMeaningText(cardId);
    units.push({
      key: `card.${cardId}`,
      cardIds: [cardId],
      positions: [1],
      relationType: "single-card",
      relation: "single-card",
      direction: "unclear",
      role: "core",
      meaning,
      authoritative: meaning,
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
      ...relevantPositions,
    ]);
    const roleFor = (positions: number[]): PlannedUnit["role"] =>
      positions.some((position) => focalPositions.has(position)) ? "core" : "movement";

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

  const focalPositions = new Set<number>([
    ...(facts.centre ? [facts.centre.position] : []),
    ...relevantPositions,
  ]);
  for (const triple of rel.triples) {
    pushTripleUnit(
      units,
      facts,
      triple,
      triple.positions.some((position) => focalPositions.has(position)) ? "core" : "movement",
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
    direction = combineDirections(direction, unit.direction);
  }
  return direction;
}

function answerUnits(
  units: PlannedUnit[],
  facts: SpreadFacts,
  relevantPositions: Set<number>,
): PlannedUnit[] {
  const semantic = units.filter((unit) => unit.role !== "houses");
  if (facts.layout === "single") return semantic;

  const pairs = semantic.filter(
    (unit) => unit.relationType === "directed-pair" || unit.relationType === "adjacent-pair",
  );
  if (facts.layout === "line") return pairs.length ? pairs : semantic;

  const triples = semantic.filter((unit) =>
    ["row", "column", "diagonal", "sequence"].includes(unit.relationType),
  );
  if (facts.spreadId === "grand-tableau") {
    const focalPositions = new Set<number>([
      ...facts.significators.map((sig) => sig.position),
      ...facts.centreAxis.map((card) => card.position),
      ...relevantPositions,
    ]);
    const focalSemantic = semantic.filter((unit) =>
      unit.positions.some((position) => focalPositions.has(position)),
    );
    const focalHouses = units.filter(
      (unit) =>
        unit.role === "houses" && focalPositions.has(unit.positions[0]!),
    );
    return [...focalSemantic, ...focalHouses];
  }

  const focalPositions = new Set<number>([
    ...(facts.centre ? [facts.centre.position] : []),
    ...relevantPositions,
  ]);
  const focalTriples = triples.filter((unit) =>
    unit.positions.some((position) => focalPositions.has(position)),
  );
  return focalTriples.length ? focalTriples : triples.length ? triples : pairs;
}

function answerEvidenceUnits(answer: PlannedUnit[], facts: SpreadFacts): PlannedUnit[] {
  if (facts.spreadId === "grand-tableau") {
    return answer.filter((unit) => unit.role === "houses");
  }
  if (facts.layout === "grid") {
    const centre = facts.centre?.position;
    const core = answer.filter(
      (unit) =>
        unit.positions.length === 3 &&
        (centre === undefined || unit.positions.includes(centre)),
    );
    return core.length ? core : answer;
  }
  return answer;
}

function authoritativeEntry(unit: PlannedUnit): string {
  const text = unit.authoritative.trim();
  if (unit.role === "houses") return text;
  const names = unit.cardIds
    .map((cardId) => CARD_PROFILES[cardId]?.name ?? `Card ${cardId}`)
    .join(" → ");
  return `${names}: ${text}`;
}

function authoritativeText(units: PlannedUnit[], fallback: string): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const unit of units) {
    const text = authoritativeEntry(unit);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    parts.push(text);
  }
  return parts.length ? parts.join(" ") : fallback;
}

function directionSentence(direction: SymbolicDirection): string {
  if (direction === "favourable") return "The symbolic lean is favourable.";
  if (direction === "unfavourable") return "The symbolic lean is unfavourable.";
  if (direction === "mixed") return "The symbolic evidence genuinely pulls both ways.";
  return "The combinations do not settle into a clear outcome either way.";
}

function buildAnswerText(
  analysis: QuestionAnalysis,
  facts: SpreadFacts,
  units: PlannedUnit[],
  direction: SymbolicDirection,
  subjectPhrase: string,
  fallback: string,
): string {
  const rawQuestion = (analysis.normalizedQuestion ?? analysis.question ?? "").trim();
  const quoted = (rawQuestion || subjectPhrase).replace(/[?.!]+$/, "");
  const outcome = analysis.outcome?.trim() || "";
  const orientation = analysis.orientation;
  const options = analysis.options ?? [];
  const target = quoted;
  const intent: QuestionIntent = analysis.intent ?? "general";
  const adviceIntent =
    intent === "advice" || intent === "action" || intent === "behavioral-guidance" ||
    intent === "communication-guidance" || intent === "decision";
  const predictionIntent =
    intent === "yes-no" || intent === "prediction" || intent === "future" ||
    intent === "conditions" || intent === "opportunities" || intent === "relationship-dynamics";
  const explanationIntent =
    intent === "explanation" || intent === "retrospective" || intent === "event-interpretation";

  const evidence = authoritativeText(answerEvidenceUnits(units, facts), fallback);
  const favourable = direction === "favourable";
  const adverse = direction === "unfavourable";
  const settled = favourable || adverse;

  if (!analysis.understood) {
    return `Regarding "${quoted}", the cards show ${evidence}. Rephrasing the question more concretely will sharpen the reading.`;
  }

  if (options.length >= 2) {
    if (favourable) {
      return `Regarding "${target}", the cards lean toward ${options[0]} rather than ${options[1]}: ${evidence}`;
    }
    if (adverse) {
      return `Regarding "${target}", the cards lean toward ${options[1]} rather than ${options[0]}: ${evidence}`;
    }
    if (direction === "mixed") {
      return `Regarding "${target}", the cards hold both ${options[0]} and ${options[1]} without settling between them: ${evidence}`;
    }
    return `Regarding "${target}", the cards do not settle between ${options[0]} and ${options[1]}: ${evidence}`;
  }

  if (adviceIntent) {
    const course = outcome || "that course";
    if (favourable) return `Yes — regarding "${target}", the cards support ${course}: ${evidence}`;
    if (adverse) return `No — regarding "${target}", the cards advise against ${course}: ${evidence}`;
    if (direction === "mixed") {
      return `The cards do not support a simple yes or no on "${target}"; both constructive and strained evidence is present: ${evidence}`;
    }
    return `The cards do not point to a single course on "${target}"; the combinations remain open: ${evidence}`;
  }

  if (predictionIntent) {
    const support =
      orientation === "positive"
        ? favourable ? "yes" : adverse ? "no" : null
        : orientation === "negative"
          ? adverse ? "yes" : favourable ? "no" : null
          : null;
    if (support === "yes") return `Yes — symbolically, regarding "${target}": ${evidence}`;
    if (support === "no") return `No — symbolically, regarding "${target}": ${evidence}`;
    if (direction === "mixed") {
      return `The cards are genuinely mixed on "${target}": ${evidence} Support and strain both remain active.`;
    }
    if (direction === "unclear") {
      return `The cards are not decisive on "${target}": ${evidence} The combinations remain open rather than confirming or denying it.`;
    }
    const tone = favourable ? "favourable" : "adverse";
    return `Regarding "${target}", the cards show a ${tone} symbolic picture: ${evidence}`;
  }

  if (explanationIntent) {
    if (direction === "mixed") {
      return `Regarding "${target}", symbolically the cards point to ${evidence} Both constructive and strained combinations are present, so the cause is not one-sided.`;
    }
    if (direction === "unclear") {
      return `Regarding "${target}", symbolically the cards point to ${evidence} No single combination is decisive; these are contributing themes.`;
    }
    return `Regarding "${target}", symbolically the cards point to ${evidence}`;
  }

  if (intent === "obstacles") {
    return `Regarding "${target}", the main obstacle the cards show is ${evidence} ${directionSentence(direction)}`;
  }

  if (intent === "timing") {
    const keyCard =
      facts.centre ?? facts.cards[Math.floor((facts.cardCount - 1) / 2)] ?? facts.cards[0]!;
    const tempo = CARD_PROFILES[keyCard.cardId]?.tempo ?? "moderate";
    const pace = tempo === "fast" ? "fast" : tempo === "slow" ? "slow" : "steady";
    return `Regarding "${target}", the pace is ${pace}, carried by ${keyCard.name}: ${evidence} ${directionSentence(direction)}`;
  }

  if (direction === "mixed") {
    return `Regarding "${target}", the cards show both sides rather than one clear outcome: ${evidence}`;
  }
  if (direction === "unclear") {
    return `Regarding "${target}", the cards remain open: ${evidence}`;
  }
  return `Regarding "${target}", the cards show a ${favourable ? "constructive" : "strained"} picture: ${evidence} ${settled ? directionSentence(direction) : ""}`.trim();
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
  const relevantPositions = new Set<number>();
  for (const card of facts.cards) {
    if (isCardRelevantToSubjects(card.cardId, subjects)) relevantPositions.add(card.position);
  }
  const units = buildUnits(input, facts, rel, domain, relevantPositions);
  const evidenceUnits = answerUnits(units, facts, relevantPositions);
  const direction = directionOf(evidenceUnits);
  const planned: PlannedCombination[] = units.map((unit) => toCombination(unit));
  const questionContext =
    (analysis.normalizedQuestion ?? analysis.question ?? "").trim() ||
    (input.spreadId === "daily-card" ? SUBJECT_PHRASES.daily : SUBJECT_PHRASES.general);
  const unresolved: string[] = [];
  if (!analysis.understood && input.question.trim()) {
    unresolved.push("The question was read without provider understanding.");
  }
  const directions = new Set(evidenceUnits.map((unit) => unit.direction).filter((value) => value !== "unclear"));
  if (direction === "mixed" && directions.has("favourable") && directions.has("unfavourable")) {
    unresolved.push("The spread carries conflicting indications; both are kept in the reading.");
  }
  const synthesis = buildSynthesis(analysis, facts, evidenceUnits, direction, questionContext);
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
      outcome: analysis.outcome,
      orientation: analysis.orientation,
      options: analysis.options,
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
  for (const house of rel.houses) direction = combineDirections(direction, house.direction);
  return direction;
}

export { classifyPairRelation, classifyTriple, SIGNIFICATOR_CARDS };
