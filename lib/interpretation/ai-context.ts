import { CARD_PROFILES } from "./knowledge/cards";
import { HOUSE_DEFINITIONS } from "./knowledge/houses";
import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { PAIR_OVERRIDES } from "./knowledge/pairs/overrides";
import { createQuestionAnalysis, type QuestionAnalysis } from "./question-router";
import { isValidAnswerType } from "./question-understanding";
import { SUBJECT_CARD_RELEVANCE } from "./card-subjects";
import { buildSpreadFacts, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, type RelationGraph } from "./relation-graph";
import { RELATION_DIRECTION, RELATION_PROVENANCE } from "./engine-relations";
import { interpretPairContext } from "./contextual";
import { contextualMeaning, DOMAIN_LABELS, meaningDomain, type MeaningDomain } from "./knowledge/context";
import { SUBJECT_LABELS, INTENT_LABELS, type InterpretationPlan, type QuestionSubject } from "./schema";
import type { SpreadId } from "@/lib/spread-definitions";

export const AI_CONTEXT_VERSION = "lenormand.ai-context.v3";

const REVIEW_STATUS_LABELS: Record<string, string> = {
  "source-compared": "traditional meaning compared against documented sources",
  "source-reviewed": "combination checked against documented sources",
  "tradition-dependent": "traditions differ; the text notes the divergence",
  "original-contextual": "authored for this application; not a historical source claim",
  unreviewed: "not yet reviewed; excluded from native interpretation",
};

type AnalysisSource = Partial<
  Omit<
    QuestionAnalysis,
    "propositionDesirability" | "requestedAnswerType" | "understandingSource" | "entities"
  >
> & {
  propositionDesirability?: QuestionAnalysis["propositionDesirability"] | null;
  requestedAnswerType?: string | null;
  understandingSource?: string;
  entities?: { text: string; type: string }[];
};

export interface AiContextInput {
  spreadId: SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  followUpQuestion?: string | null;
  /** The native reading currently displayed to the user. */
  nativeReading?: { answer: string; reading: string } | null;
  /** Authoritative question analysis from the interpretation that produced the displayed reading. */
  analysis?: AnalysisSource | null;
  /** Authoritative interpretation plan from the displayed reading. */
  plan?: InterpretationPlan | null;
  /** Already-built structured facts from the displayed reading, when available. */
  facts?: SpreadFacts | null;
  /** Already-built relation graph from the displayed reading, when available. */
  relationGraph?: RelationGraph | null;
  /** Which source produced the displayed short Answer ("ai" = DeepSeek). */
  narrativeSource?: "native" | "ai";
  /** Explicit Answer source when available (DeepSeek formulation or native fallback). */
  answerSource?: "native" | "ai";
  /** Extended explanation is always the native deterministic engine. */
  explanationSource?: "native-deterministic";
  /** Safe reason when the DeepSeek text rewrite failed and the native Answer was kept. */
  narrativeFallbackReason?: string | null;
}

export interface AiContext {
  version: string;
  generatedAt: string;
  question: string;
  followUpQuestion: string | null;
  spread: { id: string; cardCount: number };
  cards: { position: number; cardId: number; name: string; row: number | null; column: number | null }[];
  relations: {
    positions: string;
    cards: string;
    direction: string | null;
    relation: string;
    directionBand: string;
    provenance: string;
  }[];
  triples: {
    positions: string;
    cards: string;
    relation: string;
    direction: string;
    provenance: string;
  }[];
  groups: { kind: string; label: string; positions: string; cards: string }[];
  houses: { house: number; theme: string; card: string }[];
  significator: { position: number; role: string; name: string } | null;
  significators: { position: number; role: string; name: string }[];
  significatorPreference: "woman" | "man" | "both";
  focus: "Woman" | "Man" | null;
  cardMeanings: {
    position: number;
    name: string;
    meaning: string;
    provenance: string;
    traditionalMeaning: string;
    contextualMeaning: string;
    contextualDomain: string;
    contextualProvenance: string;
    traditionalPolarity: string;
    traditionalEffects: string[];
    effectivePolarity: string;
    effectiveEffects: string[];
    effectiveProvenance: string;
  }[];
  combinationMeanings: {
    positions: string;
    cards: string;
    relation: string;
    directionBand: string;
    contextualDomain: string;
    meaning: string;
    provenance: string;
  }[];
  questionAnalysis: {
    originalQuestion: string;
    normalizedQuestion: string | null;
    detectedLanguage: string;
    normalizedLanguage: string | null;
    subjects: string[];
    subject: string | null;
    semanticTarget: string | null;
    intent: string | null;
    intents: string[];
    negation: boolean;
    conditional: boolean;
    assumption: string | null;
    ambiguous: boolean;
    understood: boolean;
    temporalContext: string | null;
    timeframe: string | null;
    entities: { text: string; type: string }[];
    alternatives: string[];
    focus: { subject?: string | null; intent?: string | null } | null;
    understandingSource: string;
    uncertain: boolean;
    requestedAnswerType: string | null;
    temporalOrientation: string | null;
    temporalAspect: string | null;
    propositionText: string | null;
    propositionKind: string | null;
    modality: string | null;
    negationScope: string | null;
    actionStance: string | null;
    actionPhrase: string | null;
    isProposition: boolean;
    propositionDesirability: string | null;
    propositionConcepts: string[];
    geographicConstraints: string[];
    reportedFacts: string[];
    referencedEvents: string[];
    implicitSubjects: string[];
    embeddedAssumptions: string[];
    unresolvedAmbiguities: string[];
    missingInformation: string[];
    semanticConfidence: number;
    semanticRoles?: import("./schema").SemanticRoles | null;
  };
  subjectRelevance: Record<string, number[]>;
  interpretation: {
    direction: string;
    primaryTheme: string;
    focalCard: { position: number; cardId: number; name: string; basis: string } | null;
    proposition: { desirability: string; polarity: string; support: string } | null;
    evidenceRoles: { obstruction: string | null; mitigation: string | null; renewal: string | null; resolution: string | null };
    dominant: string | null;
    supporting: string[];
    contradicting: string[];
    unresolved: string[];
    actionOutcome?: {
      proposedAction: string | null;
      desiredOutcome: string | null;
      actionSupport: string;
      outcomeSupport: string;
      negated: boolean;
      directive: boolean;
    } | null;
    synthesis?: {
      kind: string;
      relation: string | null;
      focus: string;
      summary: string;
      direction: string;
    } | null;
  };
  plan: InterpretationPlan | null;
  source: "native";
  questionUnderstandingSource: "deepseek" | "native-neutral" | "traditional" | "native";
  answerSource: "native" | "ai";
  explanationSource: "native-deterministic";
  narrativeSource: "native" | "ai";
  narrativeFallbackReason: string | null;
  nativeAnswer: string | null;
  nativeReading: string | null;
  instructions: string[];
}

export type ContextualCombinationMeaning = AiContext["combinationMeanings"][number];

function combinationMeaningsForGraph(
  rel: ReturnType<typeof buildRelationGraph>,
  domain: MeaningDomain,
): ContextualCombinationMeaning[] {
  const name = (id: number) => CARD_PROFILES[id]?.name ?? `Card ${id}`;
  const domainLabel = DOMAIN_LABELS[domain];
  return rel.edges.map((edge) => {
    const { cardA, cardB } = edge.pair;
    const directedOverride = PAIR_OVERRIDES[`${cardA}.${cardB}`];
    const provenance = directedOverride
      ? REVIEW_STATUS_LABELS[directedOverride.reviewStatus] ?? directedOverride.reviewStatus
      : `ordered semantics derived from card profiles (${RELATION_PROVENANCE[edge.relation] ?? "card-concepts"}); not a historical source claim`;
    const ordered = interpretPairContext(cardA, cardB, edge.relation, domain, 0);
    return {
      positions: `${edge.pair.positionA}-${edge.pair.positionB}`,
      cards: `${name(cardA)} → ${name(cardB)}`,
      relation: edge.relation,
      directionBand: RELATION_DIRECTION[edge.relation] ?? edge.direction,
      contextualDomain: domainLabel,
      meaning: ordered.text,
      provenance: `${provenance}; interpreted in ${domainLabel}`,
    };
  });
}

export interface ContextualCombinationInput {
  spreadId: SpreadId;
  cardIds: number[];
  question?: string;
  analysis?: { subject?: QuestionSubject | null; subjects?: QuestionSubject[] } | null;
  plan?: InterpretationPlan | null;
  facts?: SpreadFacts | null;
  relationGraph?: RelationGraph | null;
  significatorPreference?: "woman" | "man" | "both";
}

/** Shared authoritative combination meanings for ReadingViewer and Copy for AI. */
export function buildContextualCombinationMeanings(input: ContextualCombinationInput): ContextualCombinationMeaning[] {
  const analysis = input.plan?.analysis ?? input.analysis ?? null;
  const facts =
    input.facts ??
    buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  const rel =
    input.relationGraph ?? buildRelationGraph(facts, analysis?.subjects ?? []);
  const domain = meaningDomain(analysis?.subject ?? null);
  return combinationMeaningsForGraph(rel, domain);
}

/**
 * Fill only neutral defaults for absent contract fields. Never run the legacy rule router:
 * an unvalidated question must not produce inferred subjects, intents or semantic roles.
 */
function normalizedAnalysis(question: string, source: AnalysisSource | null): QuestionAnalysis {
  const subjects = source?.subjects ?? (source?.subject ? [source.subject] : []);
  return createQuestionAnalysis(question, {
    originalQuestion: source?.originalQuestion ?? question,
    normalizedQuestion: source?.normalizedQuestion ?? null,
    subjects,
    subject: source?.subject ?? subjects[0] ?? null,
    intent: source?.intent ?? null,
    intents: source?.intents ?? [],
    negation: source?.negation ?? false,
    conditional: source?.conditional ?? false,
    assumption: source?.assumption ?? null,
    isProposition: source?.isProposition ?? false,
    propositionDesirability: source?.propositionDesirability ?? "neutral",
    propositionConcepts: source?.propositionConcepts ?? [],
    actionPhrase: source?.actionPhrase ?? null,
    ambiguous: source?.ambiguous ?? false,
    understood: source?.understood ?? false,
    stakes: source?.stakes ?? null,
    temporalContext: source?.temporalContext ?? null,
    timeframe: source?.timeframe ?? null,
    semanticTarget: source?.semanticTarget ?? null,
    propositionText: source?.propositionText ?? null,
    propositionKind: source?.propositionKind ?? null,
    temporalAspect: source?.temporalAspect ?? null,
    modality: source?.modality ?? null,
    negationScope: source?.negationScope ?? null,
    actionStance: source?.actionStance ?? null,
    geographicConstraints: source?.geographicConstraints ?? [],
    reportedFacts: source?.reportedFacts ?? [],
    detectedLanguage: source?.detectedLanguage ?? "unknown",
    normalizedLanguage: source?.normalizedLanguage ?? null,
    entities: (source?.entities ?? []).map((entity) => ({
      text: entity.text,
      type:
        entity.type === "other"
          ? "unknown"
          : entity.type === "person" ||
              entity.type === "brand" ||
              entity.type === "platform" ||
              entity.type === "place" ||
              entity.type === "organization" ||
              entity.type === "unknown"
            ? entity.type
            : "unknown",
    })),
    alternatives: source?.alternatives ?? [],
    focus: source?.focus ?? null,
    understandingSource:
      source?.understandingSource === "rules" ||
      source?.understandingSource === "understanding-service" ||
      source?.understandingSource === "native-neutral" ||
      source?.understandingSource === "native-predefined"
        ? source.understandingSource
        : "native-neutral",
    uncertain: source?.uncertain ?? !source?.understood,
    requestedAnswerType: isValidAnswerType(source?.requestedAnswerType)
      ? source.requestedAnswerType
      : null,
    temporalOrientation: source?.temporalOrientation ?? null,
    referencedEvents: source?.referencedEvents ?? [],
    embeddedAssumptions: source?.embeddedAssumptions ?? [],
    unresolvedAmbiguities: source?.unresolvedAmbiguities ?? [],
    missingInformation: source?.missingInformation ?? [],
    implicitSubjects: source?.implicitSubjects ?? [],
    semanticConfidence: source?.semanticConfidence ?? 0,
    semanticRoles: source?.semanticRoles ?? null,
  });
}


function contextQuestionUnderstandingSource(
  source: string | undefined,
): AiContext["questionUnderstandingSource"] {
  if (source === "understanding-service") return "deepseek";
  if (source === "native-predefined") return "native";
  if (source === "rules") return "traditional";
  return "native-neutral";
}

export function buildAiContext(input: AiContextInput): AiContext {
  const activeQuestion = input.followUpQuestion ?? input.question;
  // Only the authoritative plan/analysis can shape question context. With neither attached,
  // the export carries neutral traditional card information and no inferred question meaning.
  const analysisSource: AnalysisSource | null =
    input.plan?.analysis ?? input.analysis ?? null;
  const analysis = normalizedAnalysis(activeQuestion, analysisSource);
  const facts =
    input.facts ??
    buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  const rel = input.relationGraph ?? buildRelationGraph(facts, analysis.subjects);
  const name = (id: number) => CARD_PROFILES[id]?.name ?? `Card ${id}`;

  const relations: AiContext["relations"] = rel.edges.map((edge) => ({
    positions: `${edge.pair.positionA}-${edge.pair.positionB}`,
    cards: `${name(edge.pair.cardA)} → ${name(edge.pair.cardB)}`,
    direction: edge.pair.direction,
    relation: edge.relation,
    directionBand: edge.direction,
    provenance: RELATION_PROVENANCE[edge.relation] ?? "unclassified",
  }));

  const triples: AiContext["triples"] = rel.triples.map((triple) => ({
    positions: triple.positions.join("-"),
    cards: triple.cardIds.map(name).join(" → "),
    relation: triple.relation,
    direction: triple.direction,
    provenance: RELATION_PROVENANCE[triple.relation] ?? "contextual-triple",
  }));

  const groups: AiContext["groups"] = facts.groups.map((group) => ({
    kind: group.kind,
    label: group.label,
    positions: group.positions.join("-"),
    cards: group.cardIds.map(name).join(" → "),
  }));

  const houses = facts.houses.map((house) => ({
    house: house.house,
    theme: HOUSE_DEFINITIONS[house.house - 1]?.theme ?? "",
    card: CARD_PROFILES[house.cardId]?.name ?? "",
  }));

  const domain = meaningDomain(analysis.subject);
  const domainLabel = DOMAIN_LABELS[domain];
  const cardMeanings: AiContext["cardMeanings"] = facts.cards.map((card) => {
    const profile = CARD_PROFILES[card.cardId];
    const traditionalMeaning =
      KNOWLEDGE_BANK[`card.${card.cardId}`] ?? "No reviewed meaning is catalogued for this card.";
    const contextual = contextualMeaning(card.cardId, domain);
    return {
      position: card.position,
      name: card.name,
      meaning: traditionalMeaning,
      provenance: `${REVIEW_STATUS_LABELS["source-compared"]}; fixed traditional base`,
      traditionalMeaning,
      contextualMeaning: `${contextual.noun}: ${contextual.clause}`,
      contextualDomain: domainLabel,
      contextualProvenance: `contextual meaning for ${domainLabel}; traditional card meaning remains the base`,
      traditionalPolarity: profile?.polarity ?? "neutral",
      traditionalEffects: profile?.effects ?? [],
      effectivePolarity: profile?.polarity ?? "neutral",
      effectiveEffects: profile?.effects ?? [],
      effectiveProvenance: "fixed traditional card profile; contextual meaning does not change polarity or effects",
    };
  });

  const combinationMeanings = combinationMeaningsForGraph(rel, domain);

  const relevantForSubject = analysis.subjects.length
    ? Object.fromEntries(analysis.subjects.map((s) => [s, SUBJECT_CARD_RELEVANCE[s]]))
    : {};

  const significators = facts.significators.map((sig) => ({
    position: sig.position,
    role: sig.role,
    name: CARD_PROFILES[sig.cardId]?.name ?? "",
  }));
  const preference = input.significatorPreference ?? "both";
  const plan = input.plan ?? null;
  const displayedAnswer = input.nativeReading?.answer ?? null;
  const displayedReading = input.nativeReading?.reading ?? null;

  const context: AiContext = {
    version: AI_CONTEXT_VERSION,
    generatedAt: new Date().toISOString(),
    question: input.question,
    followUpQuestion: input.followUpQuestion ?? null,
    spread: { id: input.spreadId, cardCount: facts.cardCount },
    cards: facts.cards.map((c) => ({ position: c.position, cardId: c.cardId, name: c.name, row: c.row, column: c.column })),
    relations,
    triples,
    groups,
    houses,
    significator: significators[0] ?? null,
    significators,
    significatorPreference: preference,
    focus: preference === "woman" ? "Woman" : preference === "man" ? "Man" : null,
    cardMeanings,
    combinationMeanings,
    questionAnalysis: {
      originalQuestion: analysis.originalQuestion ?? analysis.question ?? activeQuestion,
      normalizedQuestion: analysis.normalizedQuestion ?? null,
      detectedLanguage: analysis.detectedLanguage ?? "unknown",
      normalizedLanguage: analysis.normalizedLanguage ?? (analysis.normalizedQuestion ? "eng" : null),
      subjects: analysis.subjects.map((s) => SUBJECT_LABELS[s]),
      subject: analysis.subject ? SUBJECT_LABELS[analysis.subject] : null,
      semanticTarget: analysis.semanticTarget ?? null,
      intent: analysis.intent ? INTENT_LABELS[analysis.intent] : null,
      intents: analysis.intents.map((i) => INTENT_LABELS[i]),
      negation: analysis.negation,
      negationScope: analysis.negationScope ?? null,
      conditional: analysis.conditional,
      modality: analysis.modality ?? null,
      assumption: analysis.assumption,
      ambiguous: analysis.ambiguous,
      understood: analysis.understood,
      temporalContext: analysis.temporalContext ?? null,
      timeframe: analysis.timeframe ?? null,
      temporalAspect: analysis.temporalAspect ?? null,
      propositionText: analysis.propositionText ?? null,
      propositionKind: analysis.propositionKind ?? null,
      actionStance: analysis.actionStance ?? null,
      actionPhrase: analysis.actionPhrase ?? null,
      isProposition: analysis.isProposition,
      propositionDesirability: analysis.propositionDesirability ?? null,
      propositionConcepts: analysis.propositionConcepts ?? [],
      geographicConstraints: analysis.geographicConstraints ?? [],
      reportedFacts: analysis.reportedFacts ?? [],
      entities: analysis.entities ?? [],
      alternatives: analysis.alternatives ?? [],
      focus: analysis.focus ?? null,
      understandingSource: analysis.understandingSource ?? "native-neutral",
      uncertain: analysis.uncertain ?? !analysis.understood,
      requestedAnswerType: analysis.requestedAnswerType ?? null,
      temporalOrientation: analysis.temporalOrientation ?? null,
      referencedEvents: analysis.referencedEvents ?? [],
      implicitSubjects: (analysis.implicitSubjects ?? []).map((subject) => SUBJECT_LABELS[subject]),
      embeddedAssumptions: analysis.embeddedAssumptions ?? [],
      unresolvedAmbiguities: analysis.unresolvedAmbiguities ?? [],
      missingInformation: analysis.missingInformation ?? [],
      semanticConfidence: analysis.semanticConfidence ?? 0,
      semanticRoles: analysis.semanticRoles ?? plan?.analysis.semanticRoles ?? null,
    },
    subjectRelevance: relevantForSubject,
    interpretation: {
      direction: plan?.direction ?? "not attached",
      primaryTheme: plan?.primaryTheme?.label ?? "",
      focalCard: plan?.focalCard ?? null,
      proposition: plan?.proposition ?? null,
      evidenceRoles: {
        obstruction: plan?.evidenceRoles?.obstruction?.description ?? null,
        mitigation: plan?.evidenceRoles?.mitigation?.description ?? null,
        renewal: plan?.evidenceRoles?.renewal?.description ?? null,
        resolution: plan?.evidenceRoles?.resolution?.description ?? null,
      },
      dominant: plan?.dominant ? `${plan.dominant.key} (${plan.dominant.relation})` : null,
      supporting: plan?.supporting.map((item) => `${item.key} (${item.relation})`) ?? [],
      contradicting: plan?.contradicting.map((item) => `${item.key} (${item.relation})`) ?? [],
      unresolved: plan?.unresolved ?? [],
      actionOutcome: plan?.actionOutcome
        ? {
            proposedAction: plan.actionOutcome.proposedAction,
            desiredOutcome: plan.actionOutcome.desiredOutcome,
            actionSupport: plan.actionOutcome.actionSupport,
            outcomeSupport: plan.actionOutcome.outcomeSupport,
            negated: plan.actionOutcome.negated,
            directive: plan.actionOutcome.directive,
          }
        : null,
      synthesis: plan?.synthesis
        ? {
            kind: plan.synthesis.kind,
            relation: plan.synthesis.relation,
            focus: plan.synthesis.focus,
            summary: plan.synthesis.summary,
            direction: plan.synthesis.direction,
          }
        : null,
    },
    plan,
    source: "native",
    questionUnderstandingSource:
      contextQuestionUnderstandingSource(analysis.understandingSource),
    answerSource: input.answerSource ?? input.narrativeSource ?? "native",
    explanationSource: "native-deterministic",
    narrativeSource: input.narrativeSource ?? "native",
    narrativeFallbackReason: input.narrativeFallbackReason ?? null,
    nativeAnswer: displayedAnswer,
    nativeReading: displayedReading,
    instructions: [
      "Read the cards as one connected story, prioritising the valid geometric relationships and triples listed above; do not invent relationships that are not listed.",
      "Answer the actual semantic intent and requested answer type. For behavioural or communication guidance, translate the evidence into practical, conditional conduct; for retrospective or event questions, distinguish symbolic interpretation from factual verification.",
      "Every interpretive claim must trace to the drawn cards and their stated positions.",
      "The question determines relevance and context, never the answer: do not adopt the question's assumptions as facts.",
      "Card meanings and pair meanings are quoted from the app's knowledge base. Traditional meanings are compared against documented sources; combination readings marked original-contextual are the app's own contextual readings, not historical doctrine.",
      "Follow the attached interpretation plan's direction, dominant evidence, supporting and contradicting themes. Do not contradict the recorded plan or claim more certainty than the evidence supports.",
      "Never establish another person's undisclosed intentions, infidelity, deception, location, a medical or psychological diagnosis, or a guaranteed future event. Symbolic possibilities are not established facts.",
      "State the answer directly, then the reading. Do not invent timing dates or guarantee outcomes.",
    ],
  };
  return context;
}

export function aiContextToMarkdown(context: AiContext): string {
  const lines: string[] = [];
  lines.push("LENORMAND INTELLIGENCE — reading context for an external assistant");
  lines.push("");
  lines.push(`Context version: ${context.version}`);
  lines.push(
    context.questionUnderstandingSource === "deepseek"
      ? "Question understanding: DeepSeek Flash validated question understanding."
      : context.questionUnderstandingSource === "traditional"
        ? "Question understanding: explicit traditional reading mode (native rules)."
        : "Question understanding: native neutral (no provider inference).",
  );
  lines.push("Card interpretation and interpretation plan: native deterministic Lenormand engine.");
  lines.push(
    context.answerSource === "ai"
      ? "Short Answer source: DeepSeek Flash plain-text rewrite of the native deterministic answer."
      : context.narrativeFallbackReason
        ? `Short Answer source: native deterministic answer (DeepSeek text rewrite fallback: ${context.narrativeFallbackReason}).`
        : "Short Answer source: native deterministic answer.",
  );
  lines.push(
    "Extended explanation source: native deterministic Lenormand engine (never generated by DeepSeek).",
  );
  lines.push("");
  lines.push("## Question");
  lines.push(context.question);
  if (context.questionAnalysis.normalizedQuestion && context.questionAnalysis.normalizedQuestion !== context.question) {
    lines.push("");
    lines.push(`Normalized question (${context.questionAnalysis.detectedLanguage}): ${context.questionAnalysis.normalizedQuestion}`);
  }
  if (context.followUpQuestion) {
    lines.push("");
    lines.push("## Follow-up question");
    lines.push(context.followUpQuestion);
  }
  lines.push("");
  lines.push("## Spread");
  lines.push(`${context.spread.id} — ${context.spread.cardCount} cards`);
  lines.push("");
  lines.push("## Cards in position");
  for (const card of context.cards) {
    const at = card.row !== null ? ` (row ${card.row}, column ${card.column})` : "";
    lines.push(`- Position ${card.position}: ${card.name} (card ${card.cardId})${at}`);
  }
  if (context.significator) {
    lines.push(`- Significator: ${context.significator.name} at position ${context.significator.position} (${context.significator.role})`);
  }
  if (context.significators.length > 1) {
    for (const sig of context.significators.slice(1)) {
      lines.push(`- Additional significator: ${sig.name} at position ${sig.position} (${sig.role})`);
    }
  }
  lines.push(`- Significator preference: ${context.significatorPreference}`);
  if (context.focus) {
    lines.push(`- Reading focus: ${context.focus}.`);
  }
  lines.push("");
  lines.push("## Geometrical relationships (valid directed pairs only)");
  for (const relation of context.relations) {
    lines.push(`- Positions ${relation.positions}: ${relation.cards} — ${relation.relation} (${relation.directionBand})${relation.direction ? `; ${relation.direction}` : ""}; provenance: ${relation.provenance}`);
  }
  if (context.triples.length) {
    lines.push("");
    lines.push("## Valid three-card sequences");
    for (const triple of context.triples) {
      lines.push(`- Positions ${triple.positions}: ${triple.cards} — ${triple.relation} (${triple.direction}); provenance: ${triple.provenance}`);
    }
  }
  if (context.groups.length) {
    lines.push("");
    lines.push("## Spread lines and groups");
    for (const group of context.groups) {
      lines.push(`- ${group.label} [${group.kind}] positions ${group.positions}: ${group.cards}`);
    }
  }
  if (context.houses.length) {
    lines.push("");
    lines.push("## Houses (Grand Tableau)");
    for (const house of context.houses) {
      lines.push(`- House ${house.house} (${house.theme}): ${house.card}`);
    }
  }
  lines.push("");
  lines.push("## Card meanings (traditional and effective contextual)");
  for (const card of context.cardMeanings) {
    lines.push(
      `- Position ${card.position} ${card.name}: ${card.traditionalMeaning} (${card.provenance}). Effective contextual [${card.contextualDomain}]: ${card.contextualMeaning} (${card.contextualProvenance}); effective polarity ${card.effectivePolarity}, effects ${card.effectiveEffects.join(", ") || "none"} (${card.effectiveProvenance}).`,
    );
  }
  if (context.combinationMeanings.length) {
    lines.push("");
    lines.push("## Combination meanings used by the engine");
    for (const combination of context.combinationMeanings) {
      lines.push(`- Positions ${combination.positions} ${combination.cards} — ${combination.relation} (${combination.directionBand}): ${combination.meaning} (${combination.provenance}).`);
    }
  }
  lines.push("");
  lines.push("## Question analysis (authoritative)");
  lines.push(`- Original question: ${context.questionAnalysis.originalQuestion}`);
  lines.push(`- Normalized question: ${context.questionAnalysis.normalizedQuestion ?? "none"}`);
  lines.push(`- Detected language: ${context.questionAnalysis.detectedLanguage}`);
  lines.push(`- Normalized language: ${context.questionAnalysis.normalizedLanguage ?? "none (not normalized)"}`);
  lines.push(`- Subjects: ${context.questionAnalysis.subjects.join(", ") || "none recognised"}`);
  lines.push(`- Primary subject: ${context.questionAnalysis.subject ?? "none"}`);
  lines.push(`- Primary intent: ${context.questionAnalysis.intent ?? "none"}`);
  lines.push(`- All intents: ${context.questionAnalysis.intents.join(", ")}`);
  lines.push(`- Negation present: ${context.questionAnalysis.negation ? "yes" : "no"} (scope: ${context.questionAnalysis.negationScope ?? "unspecified"})`);
  lines.push(`- Modality: ${context.questionAnalysis.modality ?? "unspecified"}`);
  lines.push(`- Conditional question: ${context.questionAnalysis.conditional ? "yes" : "no"}`);
  lines.push(`- Embedded assumption: ${context.questionAnalysis.assumption ?? "none"}`);
  lines.push(`- Ambiguous references: ${context.questionAnalysis.ambiguous ? "yes" : "no"}`);
  lines.push(`- Understood: ${context.questionAnalysis.understood ? "yes" : "no"}`);
  lines.push(
    context.questionAnalysis.understandingSource === "understanding-service"
      ? "- Understanding source: DeepSeek Flash validated question understanding (understanding-service)"
      : `- Understanding source: ${context.questionAnalysis.understandingSource}`,
  );
  if (context.questionAnalysis.understandingSource === "native-neutral") {
    lines.push("- Question analysis unavailable: neutral traditional card information only (no local question inference).");
  }
  lines.push(`- Uncertain: ${context.questionAnalysis.uncertain ? "yes" : "no"}`);
  lines.push(`- Requested answer type: ${context.questionAnalysis.requestedAnswerType ?? "general"}`);
  lines.push(`- Temporal orientation: ${context.questionAnalysis.temporalOrientation ?? "unspecified"}`);
  lines.push(`- Temporal aspect: ${context.questionAnalysis.temporalAspect ?? "unspecified"}`);
  lines.push(`- Proposition text: ${context.questionAnalysis.propositionText ?? "none"}`);
  lines.push(`- Proposition kind: ${context.questionAnalysis.propositionKind ?? "none"}`);
  lines.push(`- Proposition desirability: ${context.questionAnalysis.propositionDesirability ?? "none"}; proposition concepts: ${context.questionAnalysis.propositionConcepts.join(", ") || "none"}`);
  lines.push(`- Proposed action: ${context.questionAnalysis.actionPhrase ?? "none"} (stance: ${context.questionAnalysis.actionStance ?? "none"})`);
  lines.push(`- Reported facts: ${context.questionAnalysis.reportedFacts.join("; ") || "none"}`);
  lines.push(`- Geographic constraints: ${context.questionAnalysis.geographicConstraints.join("; ") || "none"}`);
  lines.push(`- Implicit subjects: ${context.questionAnalysis.implicitSubjects.join(", ") || "none"}`);
  lines.push(`- Referenced events: ${context.questionAnalysis.referencedEvents.join("; ") || "none"}`);
  lines.push(`- Embedded assumptions: ${context.questionAnalysis.embeddedAssumptions.join("; ") || "none"}`);
  lines.push(`- Unresolved ambiguities: ${context.questionAnalysis.unresolvedAmbiguities.join("; ") || "none"}`);
  lines.push(`- Missing information: ${context.questionAnalysis.missingInformation.join("; ") || "none"}`);
  lines.push(`- Semantic confidence: ${context.questionAnalysis.semanticConfidence.toFixed(2)}`);
  const roles = context.questionAnalysis.semanticRoles;
  if (roles) {
    lines.push(`- Semantic roles: actor=${roles.actor ?? "none"}; recipient=${roles.recipient ?? "none"}; action=${roles.action ?? "none"}; purpose=${roles.purpose ?? "none"}; outcome=${roles.outcome ?? "none"}; temporal context=${roles.temporalContext ?? "none"}`);
  }
  if (context.questionAnalysis.temporalContext) lines.push(`- Temporal context: ${context.questionAnalysis.temporalContext}`);
  if (context.questionAnalysis.timeframe) lines.push(`- Timeframe: ${context.questionAnalysis.timeframe}`);
  if (context.questionAnalysis.entities.length) {
    lines.push(`- Named entities: ${context.questionAnalysis.entities.map((entity) => `${entity.text} [${entity.type}]`).join(", ")}`);
  }
  if (context.questionAnalysis.alternatives.length) {
    lines.push(`- Alternatives: ${context.questionAnalysis.alternatives.join(" | ")}`);
  }
  if (context.questionAnalysis.focus) {
    lines.push(`- Explicit focus: subject=${context.questionAnalysis.focus.subject ?? "auto"}, intent=${context.questionAnalysis.focus.intent ?? "auto"}`);
  }
  if (Object.keys(context.subjectRelevance).length) {
    lines.push("");
    lines.push("## Cards the question makes relevant");
    for (const [subject, cards] of Object.entries(context.subjectRelevance)) {
      lines.push(`- ${subject}: ${cards.join(", ")}`);
    }
  }
  lines.push("");
  lines.push("## Interpretation plan (actual native plan)");
  lines.push(`- Direction: ${context.interpretation.direction}`);
  lines.push(`- Primary theme: ${context.interpretation.primaryTheme || "none"}`);
  if (context.interpretation.focalCard) {
    lines.push(`- Focal card: ${context.interpretation.focalCard.name} at position ${context.interpretation.focalCard.position} (${context.interpretation.focalCard.basis})`);
  }
  if (context.interpretation.proposition) {
    lines.push(`- Proposition: ${context.interpretation.proposition.desirability}, ${context.interpretation.proposition.polarity}, ${context.interpretation.proposition.support}`);
  }
  lines.push(`- Dominant evidence: ${context.interpretation.dominant ?? "none"}`);
  lines.push(`- Supporting: ${context.interpretation.supporting.join("; ") || "none"}`);
  lines.push(`- Contradicting: ${context.interpretation.contradicting.join("; ") || "none"}`);
  lines.push(`- Unresolved: ${context.interpretation.unresolved.join("; ") || "none"}`);
  if (context.interpretation.actionOutcome) {
    const action = context.interpretation.actionOutcome;
    lines.push(
      `- Action/outcome separation: proposed action=${action.proposedAction ?? "none"}; desired outcome=${action.desiredOutcome ?? "none"}; action support=${action.actionSupport}; outcome support=${action.outcomeSupport}; negated=${action.negated ? "yes" : "no"}; directive=${action.directive ? "yes" : "no"}`,
    );
  }
  if (context.interpretation.synthesis) {
    lines.push(`- Synthesis (${context.interpretation.synthesis.kind}${context.interpretation.synthesis.relation ? `, ${context.interpretation.synthesis.relation}` : ""}): ${context.interpretation.synthesis.summary}`);
    lines.push(`- Question focus: ${context.interpretation.synthesis.focus}`);
  }
  if (context.nativeAnswer || context.nativeReading) {
    lines.push("");
    lines.push("## The application's own interpretation");
    if (context.nativeAnswer) {
      lines.push("### Answer");
      lines.push(context.nativeAnswer);
    }
    if (context.nativeReading) {
      lines.push("### Reading");
      lines.push(context.nativeReading);
    }
  }
  lines.push("");
  lines.push("## Interpretation instructions");
  for (const instruction of context.instructions) {
    lines.push(`- ${instruction}`);
  }
  lines.push("");
  lines.push(
    context.answerSource === "ai"
      ? "The Copy for AI action itself sent nothing externally. The displayed short Answer was rewritten for fluency by DeepSeek Flash from the native deterministic answer; the extended explanation was generated by the native deterministic Lenormand engine."
      : "The Copy for AI action itself sent nothing externally. The displayed native Answer and extended explanation were produced locally by the native deterministic Lenormand engine.",
  );
  return lines.join("\n");
}
