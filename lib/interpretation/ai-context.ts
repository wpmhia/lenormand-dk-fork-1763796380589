import { CARD_PROFILES } from "./knowledge/cards";
import { HOUSE_DEFINITIONS } from "./knowledge/houses";
import { KNOWLEDGE_BANK } from "./knowledge/bank";
import { createQuestionAnalysis, type QuestionAnalysis } from "./question-router";
import { SUBJECT_CARD_RELEVANCE } from "./card-subjects";
import { buildSpreadFacts, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, type RelationGraph } from "./relation-graph";
import { RELATION_PROVENANCE, relationDirection } from "./engine-relations";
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

export interface AiContextInput {
  spreadId: SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  followUpQuestion?: string | null;
  nativeReading?: { answer: string; reading: string } | null;
  analysis?: AnalysisSource | null;
  plan?: InterpretationPlan | null;
  facts?: SpreadFacts | null;
  relationGraph?: RelationGraph | null;
  narrativeSource?: "native" | "ai";
  answerSource?: "native" | "ai";
  explanationSource?: "native-deterministic";
  narrativeFallbackReason?: string | null;
}

export interface ContextualCombinationMeaning {
  positions: string;
  cards: string;
  relation: string;
  directionBand: string;
  contextualDomain: string;
  meaning: string;
  provenance: string;
}

function combinationMeaningsForGraph(rel: RelationGraph, domain: MeaningDomain): ContextualCombinationMeaning[] {
  const name = (id: number) => CARD_PROFILES[id]?.name ?? `Card ${id}`;
  const domainLabel = DOMAIN_LABELS[domain];
  return rel.edges.map((edge) => ({
    positions: `${edge.pair.positionA}-${edge.pair.positionB}`,
    cards: `${name(edge.pair.cardA)} → ${name(edge.pair.cardB)}`,
    relation: edge.relation,
    directionBand: relationDirection(edge.relation) ?? edge.direction,
    contextualDomain: domainLabel,
    meaning: edge.meaning,
    provenance: `${edge.provenance} (${RELATION_PROVENANCE[edge.relation] ?? "ordered-combination"}); interpreted in ${domainLabel}`,
  }));
}

export interface ContextualCombinationInput {
  spreadId: SpreadId;
  cardIds: number[];
  question?: string;
  analysis?: { subject?: QuestionSubject | null } | null;
  plan?: InterpretationPlan | null;
  facts?: SpreadFacts | null;
  relationGraph?: RelationGraph | null;
  significatorPreference?: "woman" | "man" | "both";
}

/** Shared authoritative combination meanings for ReadingViewer and Copy for AI. */
export function buildContextualCombinationMeanings(input: ContextualCombinationInput): ContextualCombinationMeaning[] {
  const analysis = input.plan?.analysis ?? input.analysis ?? null;
  const domain = meaningDomain(analysis?.subject ?? null);
  const facts = input.facts ?? buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  const rel = input.relationGraph ?? buildRelationGraph(facts, analysis?.subject ? [analysis.subject] : [], domain);
  return combinationMeaningsForGraph(rel, domain);
}

type AnalysisSource = Partial<Omit<QuestionAnalysis, "understandingSource">> & { understandingSource?: string };

function normalizedAnalysis(question: string, source: AnalysisSource | null): QuestionAnalysis {
  return createQuestionAnalysis(question, {
    originalQuestion: source?.originalQuestion ?? question,
    normalizedQuestion: source?.normalizedQuestion ?? null,
    subject: source?.subject ?? null,
    intent: source?.intent ?? null,
    outcome: source?.outcome ?? null,
    orientation: source?.orientation ?? null,
    options: source?.options ?? [],
    focus: source?.focus ?? null,
    understandingSource:
      source?.understandingSource === "rules" ||
      source?.understandingSource === "understanding-service" ||
      source?.understandingSource === "native-neutral" ||
      source?.understandingSource === "native-predefined"
        ? source.understandingSource
        : "native-neutral",
    understood: source?.understood ?? false,
  });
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
  triples: { positions: string; cards: string; relation: string; direction: string; meaning: string; provenance: string }[];
  groups: { kind: string; label: string; positions: string; cards: string }[];
  houses: { house: number; theme: string; card: string }[];
  significator: { position: number; role: string; name: string } | null;
  significators: { position: number; role: string; name: string }[];
  significatorPreference: "woman" | "man" | "both";
  focus: "Woman" | "Man" | null;
  cardMeanings: {
    position: number;
    name: string;
    traditionalMeaning: string;
    contextualMeaning: string;
    contextualDomain: string;
    provenance: string;
  }[];
  combinationMeanings: ContextualCombinationMeaning[];
  questionAnalysis: {
    originalQuestion: string;
    normalizedQuestion: string | null;
    subject: string | null;
    intent: string | null;
    outcome: string | null;
    orientation: string | null;
    options: string[];
    focus: { subject?: string | null; intent?: string | null } | null;
    understandingSource: string;
    understood: boolean;
  };
  subjectRelevance: Record<string, number[]>;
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

export function buildAiContext(input: AiContextInput): AiContext {
  const activeQuestion = input.followUpQuestion ?? input.question;
  const analysis = normalizedAnalysis(activeQuestion, input.plan?.analysis ?? input.analysis ?? null);
  const facts = input.facts ?? buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  const domain = meaningDomain(analysis.subject);
  const rel = input.relationGraph ?? buildRelationGraph(facts, analysis.subject ? [analysis.subject] : [], domain);
  const name = (id: number) => CARD_PROFILES[id]?.name ?? `Card ${id}`;
  const relations = rel.edges.map((edge) => ({
    positions: `${edge.pair.positionA}-${edge.pair.positionB}`,
    cards: `${name(edge.pair.cardA)} → ${name(edge.pair.cardB)}`,
    direction: edge.pair.direction,
    relation: edge.relation,
    directionBand: edge.direction,
    provenance: RELATION_PROVENANCE[edge.relation] ?? "ordered-combination",
  }));
  const triples = rel.triples.map((triple) => ({
    positions: triple.positions.join("-"),
    cards: triple.cardIds.map(name).join(" → "),
    relation: triple.relation,
    direction: triple.direction,
    meaning: triple.meaning,
    provenance: triple.provenance,
  }));
  const groups = facts.groups.map((group) => ({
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
  const domainLabel = DOMAIN_LABELS[domain];
  const cardMeanings = facts.cards.map((card) => {
    const traditionalMeaning = KNOWLEDGE_BANK[`card.${card.cardId}`] ?? "No reviewed meaning is catalogued for this card.";
    const contextual = contextualMeaning(card.cardId, domain);
    return {
      position: card.position,
      name: card.name,
      traditionalMeaning,
      contextualMeaning: contextual.clause,
      contextualDomain: domainLabel,
      provenance: `${REVIEW_STATUS_LABELS["source-compared"]}; contextual meaning for ${domainLabel}`,
    };
  });
  const significators = facts.significators.map((sig) => ({
    position: sig.position,
    role: sig.role,
    name: CARD_PROFILES[sig.cardId]?.name ?? "",
  }));
  const preference = input.significatorPreference ?? "both";
  const plan = input.plan ?? null;
  const understandingSource = analysis.understandingSource ?? "native-neutral";
  const markdownSource =
    understandingSource === "understanding-service"
      ? "deepseek"
      : understandingSource === "native-predefined"
        ? "native"
        : understandingSource === "rules"
          ? "traditional"
          : "native-neutral";
  return {
    version: AI_CONTEXT_VERSION,
    generatedAt: new Date().toISOString(),
    question: input.question,
    followUpQuestion: input.followUpQuestion ?? null,
    spread: { id: input.spreadId, cardCount: facts.cardCount },
    cards: facts.cards.map((card) => ({
      position: card.position,
      cardId: card.cardId,
      name: card.name,
      row: card.row,
      column: card.column,
    })),
    relations,
    triples,
    groups,
    houses,
    significator: significators[0] ?? null,
    significators,
    significatorPreference: preference,
    focus: preference === "woman" ? "Woman" : preference === "man" ? "Man" : null,
    cardMeanings,
    combinationMeanings: combinationMeaningsForGraph(rel, domain),
    questionAnalysis: {
      originalQuestion: analysis.originalQuestion ?? activeQuestion,
      normalizedQuestion: analysis.normalizedQuestion ?? null,
      subject: analysis.subject ? SUBJECT_LABELS[analysis.subject] : null,
      intent: analysis.intent ? INTENT_LABELS[analysis.intent] : null,
      outcome: analysis.outcome ?? null,
      orientation: analysis.orientation ?? null,
      options: analysis.options ?? [],
      focus: analysis.focus
        ? { subject: analysis.focus.subject ?? null, intent: analysis.focus.intent ?? null }
        : null,
      understandingSource,
      understood: analysis.understood,
    },
    subjectRelevance: analysis.subject ? { [analysis.subject]: SUBJECT_CARD_RELEVANCE[analysis.subject] } : {},
    plan,
    source: "native",
    questionUnderstandingSource: markdownSource,
    answerSource: input.answerSource ?? input.narrativeSource ?? "native",
    explanationSource: "native-deterministic",
    narrativeSource: input.narrativeSource ?? "native",
    narrativeFallbackReason: input.narrativeFallbackReason ?? null,
    nativeAnswer: input.nativeReading?.answer ?? null,
    nativeReading: input.nativeReading?.reading ?? null,
    instructions: [
      "Read the cards as one connected story, using only the valid geometric relationships and sequences listed above.",
      "Answer the actual question; do not adopt the question's assumptions as facts.",
      "Every interpretive claim must trace to the drawn cards and their stated positions.",
      "Card meanings and combination meanings are quoted from the app's knowledge base; original-contextual combinations are the app's own readings, not historical doctrine.",
      "Preserve conflicting evidence and uncertainty; do not claim more certainty than the cards support.",
      "State the answer directly, then the reading.",
    ],
  };
}

export function aiContextToMarkdown(context: AiContext): string {
  const lines: string[] = [];
  lines.push("LENORMAND INTELLIGENCE — reading context for an external assistant");
  lines.push("");
  lines.push(`Context version: ${context.version}`);
  lines.push(
    context.questionUnderstandingSource === "deepseek"
      ? "Question understanding: DeepSeek Flash normalized the question to English."
      : context.questionUnderstandingSource === "traditional"
        ? "Question understanding: explicit manual focus (native)."
        : "Question understanding: native neutral (no provider inference).",
  );
  lines.push("Card interpretation and interpretation plan: native deterministic Lenormand engine.");
  lines.push(
    context.answerSource === "ai"
      ? "Short Answer source: DeepSeek Flash answer formulated from authoritative native findings."
      : context.narrativeFallbackReason
        ? `Short Answer source: native deterministic answer (DeepSeek answer fallback: ${context.narrativeFallbackReason}).`
        : "Short Answer source: native deterministic answer.",
  );
  lines.push("Extended explanation source: native deterministic Lenormand engine (never generated by DeepSeek).");
  lines.push("");
  lines.push("## Question");
  lines.push(context.question);
  if (context.questionAnalysis.normalizedQuestion && context.questionAnalysis.normalizedQuestion !== context.question) {
    lines.push("");
    lines.push(`Normalized question: ${context.questionAnalysis.normalizedQuestion}`);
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
  if (context.focus) lines.push(`- Reading focus: ${context.focus}.`);
  lines.push("");
  lines.push("## Geometrical relationships (valid directed pairs only)");
  for (const relation of context.relations) {
    lines.push(`- Positions ${relation.positions}: ${relation.cards} — ${relation.relation} (${relation.directionBand})${relation.direction ? `; ${relation.direction}` : ""}; provenance: ${relation.provenance}`);
  }
  if (context.triples.length) {
    lines.push("");
    lines.push("## Valid three-card sequences");
    for (const triple of context.triples) {
      lines.push(`- Positions ${triple.positions}: ${triple.cards} — ${triple.relation} (${triple.direction}): ${triple.meaning} Provenance: ${triple.provenance}`);
    }
  }
  if (context.groups.length) {
    lines.push("");
    lines.push("## Spread lines and groups");
    for (const group of context.groups) lines.push(`- ${group.label} [${group.kind}] positions ${group.positions}: ${group.cards}`);
  }
  if (context.houses.length) {
    lines.push("");
    lines.push("## Houses (Grand Tableau)");
    for (const house of context.houses) lines.push(`- House ${house.house} (${house.theme}): ${house.card}`);
  }
  lines.push("");
  lines.push("## Card meanings (traditional and contextual)");
  for (const card of context.cardMeanings) {
    lines.push(`- Position ${card.position} ${card.name}: ${card.traditionalMeaning} (${card.provenance}). Contextual [${card.contextualDomain}]: ${card.contextualMeaning}.`);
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
  lines.push(`- Subject: ${context.questionAnalysis.subject ?? "none"}`);
  lines.push(`- Intent: ${context.questionAnalysis.intent ?? "none"}`);
  lines.push(`- Asked outcome: ${context.questionAnalysis.outcome ?? "none"}`);
  lines.push(`- Orientation: ${context.questionAnalysis.orientation ?? "none"}`);
  lines.push(`- Options: ${context.questionAnalysis.options.length ? context.questionAnalysis.options.join(" | ") : "none"}`);
  lines.push(`- Understood: ${context.questionAnalysis.understood ? "yes" : "no"}`);
  lines.push(
    context.questionAnalysis.understandingSource === "understanding-service"
      ? "- Understanding source: DeepSeek Flash normalized question to English (understanding-service)"
      : `- Understanding source: ${context.questionAnalysis.understandingSource}`,
  );
  if (context.questionAnalysis.understandingSource === "native-neutral") {
    lines.push("- Question analysis unavailable: neutral traditional card information only (no local question inference).");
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
  lines.push(`- Direction: ${context.plan?.direction ?? "not attached"}`);
  lines.push(`- Core combinations: ${context.plan?.combinations.length ?? 0}`);
  lines.push(`- Supporting combinations: ${context.plan?.supporting.length ?? 0}`);
  lines.push(`- Counter-evidence combinations: ${context.plan?.contradicting.length ?? 0}`);
  lines.push(`- Unresolved: ${context.plan?.unresolved.join("; ") || "none"}`);
  if (context.plan?.synthesis) {
    lines.push(`- Synthesis: ${context.plan.synthesis.summary}`);
    lines.push(`- Question focus: ${context.plan.synthesis.focus}`);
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
  for (const instruction of context.instructions) lines.push(`- ${instruction}`);
  lines.push("");
  lines.push(
    context.answerSource === "ai"
      ? "The Copy for AI action itself sent nothing externally. The displayed short Answer was formulated by DeepSeek Flash from authoritative native findings; the extended explanation was generated by the native deterministic Lenormand engine."
      : "The Copy for AI action itself sent nothing externally. The displayed native Answer and extended explanation were produced locally by the native deterministic Lenormand engine.",
  );
  return lines.join("\n");
}
