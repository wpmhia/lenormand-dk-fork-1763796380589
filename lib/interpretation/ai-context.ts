import { CARD_PROFILES } from "./knowledge/cards";
import { KNOWLEDGE_BANK, KNOWLEDGE_PROVENANCE } from "./knowledge/bank";
import { HOUSE_DEFINITIONS } from "./knowledge/houses";
import { TOPIC_CARDS } from "./card-subjects";
import { createQuestionAnalysis, type QuestionAnalysis } from "./question-router";
import { buildSpreadFacts, type SpreadFacts } from "./structured-facts";
import { buildRelationGraph, type RelationGraph } from "./relation-graph";
import { SUBJECT_LABELS, INTENT_LABELS, type InterpretationPlan, type QuestionSubject } from "./schema";
import type { SpreadId } from "@/lib/spread-definitions";

export const AI_CONTEXT_VERSION = "lenormand.ai-context.v4";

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
  meaning: string;
  provenance: string;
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

/** Shared authoritative pair meanings for ReadingViewer and Copy for AI. */
export function buildContextualCombinationMeanings(
  input: ContextualCombinationInput,
): ContextualCombinationMeaning[] {
  const facts =
    input.facts ??
    buildSpreadFacts(
      input.spreadId,
      input.cardIds,
      input.significatorPreference ?? "both",
    );
  const rel = input.relationGraph ?? buildRelationGraph(facts);
  const name = (id: number) => CARD_PROFILES[id]?.name ?? `Card ${id}`;
  return rel.edges.map((edge) => ({
    positions: `${edge.pair.positionA}-${edge.pair.positionB}`,
    cards: `${name(edge.pair.cardA)} → ${name(edge.pair.cardB)}`,
    meaning: edge.meaning,
    provenance: edge.provenance,
  }));
}

type AnalysisSource = Partial<Omit<QuestionAnalysis, "understandingSource">> & {
  understandingSource?: string;
};

function normalizedAnalysis(question: string, source: AnalysisSource | null): QuestionAnalysis {
  return createQuestionAnalysis(question, {
    originalQuestion: source?.originalQuestion ?? question,
    normalizedQuestion: source?.normalizedQuestion ?? null,
    subject: source?.subject ?? null,
    intent: source?.intent ?? null,
    outcome: source?.outcome ?? null,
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
  significators: { position: number; role: string; name: string }[];
  significatorPreference: "woman" | "man" | "both";
  focus: "Woman" | "Man" | null;
  cardMeanings: {
    position: number;
    name: string;
    meaning: string;
    provenance: string;
  }[];
  relations: { positions: string; cards: string; meaning: string; provenance: string }[];
  triples: { positions: string; cards: string }[];
  groups: { kind: string; label: string; positions: string; cards: string }[];
  houses: { house: number; theme: string; card: string; cardId: number }[];
  combinationMeanings: ContextualCombinationMeaning[];
  questionAnalysis: {
    originalQuestion: string;
    normalizedQuestion: string | null;
    subject: string | null;
    intent: string | null;
    outcome: string | null;
    options: string[];
    focus: { subject?: string | null; intent?: string | null } | null;
    understandingSource: string;
    understood: boolean;
  };
  topicCards: number[];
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
  const facts =
    input.facts ??
    buildSpreadFacts(
      input.spreadId,
      input.cardIds,
      input.significatorPreference ?? "both",
    );
  const rel = input.relationGraph ?? buildRelationGraph(facts);
  const name = (id: number) => CARD_PROFILES[id]?.name ?? `Card ${id}`;
  const relations = rel.edges.map((edge) => ({
    positions: `${edge.pair.positionA}-${edge.pair.positionB}`,
    cards: `${name(edge.pair.cardA)} → ${name(edge.pair.cardB)}`,
    meaning: edge.meaning,
    provenance: edge.provenance,
  }));
  const triples = facts.triples.map((triple) => ({
    positions: triple.positions.join("-"),
    cards: triple.cardIds.map(name).join(" → "),
  }));
  const groups = facts.groups.map((group) => ({
    kind: group.kind,
    label: group.label,
    positions: group.positions.join("-"),
    cards: group.cardIds.map(name).join(" → "),
  }));
  const houses = rel.houses.map((house) => ({
    house: house.house,
    theme: HOUSE_DEFINITIONS[house.house - 1]?.theme ?? "",
    card: house.cardName,
    cardId: house.cardId,
  }));
  const cardMeanings = facts.cards.map((card) => ({
    position: card.position,
    name: card.name,
    meaning: KNOWLEDGE_BANK[`card.${card.cardId}`] ?? "",
    provenance: KNOWLEDGE_PROVENANCE.card(CARD_PROFILES[card.cardId]?.sourceIds ?? []),
  }));
  const significators = facts.significators.map((sig) => ({
    position: sig.position,
    role: sig.role,
    name: CARD_PROFILES[sig.cardId]?.name ?? "",
  }));
  const preference = input.significatorPreference ?? "both";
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
    significators,
    significatorPreference: preference,
    focus: preference === "woman" ? "Woman" : preference === "man" ? "Man" : null,
    cardMeanings,
    relations,
    triples,
    groups,
    houses,
    combinationMeanings: buildContextualCombinationMeanings({
      spreadId: input.spreadId,
      cardIds: input.cardIds,
      facts,
      relationGraph: rel,
      significatorPreference: preference,
    }),
    questionAnalysis: {
      originalQuestion: analysis.originalQuestion ?? activeQuestion,
      normalizedQuestion: analysis.normalizedQuestion ?? null,
      subject: analysis.subject ? SUBJECT_LABELS[analysis.subject] : null,
      intent: analysis.intent ? INTENT_LABELS[analysis.intent] : null,
      outcome: analysis.outcome ?? null,
      options: analysis.options ?? [],
      focus: analysis.focus
        ? { subject: analysis.focus.subject ?? null, intent: analysis.focus.intent ?? null }
        : null,
      understandingSource,
      understood: analysis.understood,
    },
    topicCards: analysis.subject ? (TOPIC_CARDS[analysis.subject] ?? []) : [],
    plan: input.plan ?? null,
    source: "native",
    questionUnderstandingSource: markdownSource,
    answerSource: input.answerSource ?? input.narrativeSource ?? "native",
    explanationSource: "native-deterministic",
    narrativeSource: input.narrativeSource ?? "native",
    narrativeFallbackReason: input.narrativeFallbackReason ?? null,
    nativeAnswer: input.nativeReading?.answer ?? null,
    nativeReading: input.nativeReading?.reading ?? null,
    instructions: [
      "Read the cards as one connected spread, using only the supplied geometric pairs, lines and houses.",
      "Answer the actual question; do not adopt the question's assumptions as facts.",
      "Every interpretive claim must trace to a drawn card, a valid position and the documented knowledge-bank text supplied here.",
      "Card core meanings are source-compared with expert review pending; pair notes and house themes are application-authored original-contextual texts, not historical claims.",
      "Do not add semantic relation classes, polarity verdicts or card meanings not present here.",
      "Preserve uncertainty and do not claim more than the documented texts support.",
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
  if (
    context.questionAnalysis.normalizedQuestion &&
    context.questionAnalysis.normalizedQuestion !== context.question
  ) {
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
  if (context.significators.length) {
    for (const sig of context.significators) {
      lines.push(`- Significator: ${sig.name} at position ${sig.position} (${sig.role})`);
    }
  }
  lines.push(`- Significator preference: ${context.significatorPreference}`);
  if (context.focus) lines.push(`- Reading focus: ${context.focus}.`);
  lines.push("");
  lines.push("## Geometrical relationships (valid pairs only)");
  for (const relation of context.relations) {
    lines.push(`- Positions ${relation.positions}: ${relation.cards} — ${relation.meaning} Provenance: ${relation.provenance}`);
  }
  if (context.triples.length) {
    lines.push("");
    lines.push("## Valid three-card sequences");
    for (const triple of context.triples) {
      lines.push(`- Positions ${triple.positions}: ${triple.cards}`);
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
  lines.push("## Card meanings");
  for (const card of context.cardMeanings) {
    lines.push(`- Position ${card.position} ${card.name}: ${card.meaning} (${card.provenance})`);
  }
  if (context.combinationMeanings.length) {
    lines.push("");
    lines.push("## Pair meanings");
    for (const combination of context.combinationMeanings) {
      lines.push(`- Positions ${combination.positions} ${combination.cards}: ${combination.meaning} (${combination.provenance})`);
    }
  }
  lines.push("");
  lines.push("## Question analysis (authoritative)");
  lines.push(`- Original question: ${context.questionAnalysis.originalQuestion}`);
  lines.push(`- Normalized question: ${context.questionAnalysis.normalizedQuestion ?? "none"}`);
  lines.push(`- Subject: ${context.questionAnalysis.subject ?? "none"}`);
  lines.push(`- Intent: ${context.questionAnalysis.intent ?? "none"}`);
  lines.push(`- Asked outcome: ${context.questionAnalysis.outcome ?? "none"}`);
  lines.push(`- Options: ${context.questionAnalysis.options.length ? context.questionAnalysis.options.join(" | ") : "none"}`);
  lines.push(`- Understood: ${context.questionAnalysis.understood ? "yes" : "no"}`);
  lines.push(
    context.questionAnalysis.understandingSource === "understanding-service"
      ? "- Understanding source: DeepSeek Flash normalized question to English (understanding-service)"
      : `- Understanding source: ${context.questionAnalysis.understandingSource}`,
  );
  if (context.questionAnalysis.understandingSource === "native-neutral") {
    lines.push("- Question analysis unavailable: neutral documented card information only (no local question inference).");
  }
  if (context.questionAnalysis.focus) {
    lines.push(`- Explicit focus: subject=${context.questionAnalysis.focus.subject ?? "auto"}, intent=${context.questionAnalysis.focus.intent ?? "auto"}`);
  }
  if (context.topicCards.length) {
    lines.push(`- Topic cards for this subject: ${context.topicCards.join(", ")}`);
  }
  lines.push("");
  lines.push("## Interpretation plan");
  lines.push(`- Combination interpretations: ${context.plan?.combinations.length ?? 0}`);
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
