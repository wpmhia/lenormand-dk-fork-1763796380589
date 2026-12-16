import { CARD_PROFILES } from "./knowledge/cards";
import { HOUSE_DEFINITIONS } from "./knowledge/houses";
import { PAIR_OVERRIDES } from "./knowledge/pairs/overrides";
import { resolveQuestionAnalysis, SUBJECT_CARD_RELEVANCE } from "./question-router";
import { buildSpreadFacts, pairKey } from "./structured-facts";
import { classifyPairRelation } from "./engine";
import { SUBJECT_LABELS, INTENT_LABELS, reviewStatusSchema, type PlannedCombination } from "./schema";
import type { SpreadId } from "@/lib/spread-definitions";

export const AI_CONTEXT_VERSION = "lenormand.ai-context.v2";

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
}

export interface AiContext {
  version: string;
  generatedAt: string;
  question: string;
  followUpQuestion: string | null;
  spread: { id: string; cardCount: number };
  cards: { position: number; cardId: number; name: string; row: number | null; column: number | null }[];
  relations: { positions: string; cards: string; direction: string | null }[];
  houses: { house: number; theme: string; card: string }[];
  significator: { position: number; role: string; name: string } | null;
  focus: "Woman" | "Man" | null;
  cardMeanings: { position: number; name: string; meaning: string; provenance: string }[];
  combinationMeanings: { cards: string; relation: string; meaning: string; provenance: string }[];
  questionAnalysis: {
    subjects: string[];
    subject: string | null;
    intent: string | null;
    intents: string[];
    negation: boolean;
    conditional: boolean;
    assumption: string | null;
    ambiguous: boolean;
    understood: boolean;
    temporalContext?: string | null;
    timeframe?: string | null;
  };
  subjectRelevance: Record<string, number[]>;
  interpretation: { direction: string; primaryTheme: string; dominant: string | null; supporting: string[]; contradicting: string[]; unresolved: string[] };
  nativeAnswer: string | null;
  nativeReading: string | null;
  instructions: string[];
}

export function buildAiContext(input: AiContextInput): AiContext {
  const activeQuestion = input.followUpQuestion ?? input.question;
  const analysis = resolveQuestionAnalysis(activeQuestion, {
    originalQuestion: input.followUpQuestion ? input.question : undefined,
  });
  const facts = buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");

  const relations = facts.pairs.map((pair) => ({
    positions: `${pair.positionA}-${pair.positionB}`,
    cards: `${CARD_PROFILES[pair.cardA]?.name} + ${CARD_PROFILES[pair.cardB]?.name}`,
    direction: pair.direction,
  }));

  const houses = facts.houses.map((house) => ({
    house: house.house,
    theme: HOUSE_DEFINITIONS[house.house - 1]?.theme ?? "",
    card: CARD_PROFILES[house.cardId]?.name ?? "",
  }));

  const cardMeanings = facts.cards.map((card) => ({
    position: card.position,
    name: card.name,
    meaning: `card.${card.cardId} paragraph from the native knowledge bank`,
    provenance: REVIEW_STATUS_LABELS["source-compared"],
  }));

  const combinationMeanings: AiContext["combinationMeanings"] = facts.pairs
    .filter((pair) => PAIR_OVERRIDES[pairKey(pair.cardA, pair.cardB)] !== undefined)
    .map((pair) => {
      const override = PAIR_OVERRIDES[pairKey(pair.cardA, pair.cardB)]!;
      return {
        cards: `${CARD_PROFILES[pair.cardA]?.name} + ${CARD_PROFILES[pair.cardB]?.name}`,
        relation: override.relation ?? classifyPairRelation(pair.cardA, pair.cardB),
        meaning: `pair.${pairKey(pair.cardA, pair.cardB)} paragraph from the native knowledge bank`,
        provenance: REVIEW_STATUS_LABELS[override.reviewStatus] ?? "",
      };
    });

  const relevantForSubject = analysis.subjects.length
    ? Object.fromEntries(analysis.subjects.map((s) => [s, SUBJECT_CARD_RELEVANCE[s]]))
    : {};

  const interpretCombination = (combination: PlannedCombination) =>
    `${CARD_PROFILES[combination.cardIds[0]]?.name ?? ""} ${combination.cardIds.slice(1).map((id) => `+ ${CARD_PROFILES[id]?.name ?? ""}`).join(" ")} at positions ${combination.positions.join(", ")}: ${combination.relation}`;

  const context: AiContext = {
    version: AI_CONTEXT_VERSION,
    generatedAt: new Date().toISOString(),
    question: input.question,
    followUpQuestion: input.followUpQuestion ?? null,
    spread: { id: input.spreadId, cardCount: facts.cardCount },
    cards: facts.cards.map((c) => ({ position: c.position, cardId: c.cardId, name: c.name, row: c.row, column: c.column })),
    relations,
    houses,
    significator: facts.significator
      ? { position: facts.significator.position, role: facts.significator.role, name: CARD_PROFILES[facts.significator.cardId]?.name ?? "" }
      : null,
    focus: input.significatorPreference === "woman" ? "Woman" : input.significatorPreference === "man" ? "Man" : null,
    cardMeanings,
    combinationMeanings,
    questionAnalysis: {
      subjects: analysis.subjects.map((s) => SUBJECT_LABELS[s]),
      subject: analysis.subject ? SUBJECT_LABELS[analysis.subject] : null,
      intent: analysis.intent ? INTENT_LABELS[analysis.intent] : null,
      intents: analysis.intents.map((i) => INTENT_LABELS[i]),
      negation: analysis.negation,
      conditional: analysis.conditional,
      assumption: analysis.assumption,
      ambiguous: analysis.ambiguous,
      understood: analysis.understood,
      temporalContext: analysis.temporalContext ?? null,
      timeframe: analysis.timeframe ?? null,
    },
    subjectRelevance: relevantForSubject,
    interpretation: {
      direction: "read from the interpretation plan attached by the app when a reading has been generated",
      primaryTheme: "",
      dominant: null,
      supporting: [],
      contradicting: [],
      unresolved: [],
    },
    nativeAnswer: input.nativeReading?.answer ?? null,
    nativeReading: input.nativeReading?.reading ?? null,
    instructions: [
      "Read the cards as one connected story, prioritising the geometric relationships given above; do not invent relationships that are not listed.",
      "Every interpretive claim must trace to the drawn cards and their stated positions.",
      "The question determines relevance and context, never the answer: do not adopt the question's assumptions as facts.",
      "Card meanings are traditional; combination readings marked as original interpretations are the app's own contextual readings, not historical doctrine.",
      "State the answer directly, then the reading. No timing dates: Lenormand cards do not carry dates.",
      "If the drawn spread does not support a claim, say so rather than inventing support.",
    ],
  };

  void interpretCombination;
  void reviewStatusSchema;
  return context;
}

export function aiContextToMarkdown(context: AiContext): string {
  const lines: string[] = [];
  lines.push("LENORMAND INTELLIGENCE — reading context for an external assistant");
  lines.push("");
  lines.push(`Context version: ${context.version}`);
  lines.push("");
  lines.push("## Question");
  lines.push(context.question);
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
  if (context.focus) {
    lines.push(`- Reading focus: ${context.focus}.`);
  }
  lines.push("");
  lines.push("## Geometrical relationships (valid pairs only)");
  for (const relation of context.relations) {
    lines.push(`- Positions ${relation.positions}: ${relation.cards}${relation.direction ? ` — ${relation.direction}` : ""}`);
  }
  if (context.houses.length) {
    lines.push("");
    lines.push("## Houses (Grand Tableau)");
    for (const house of context.houses) {
      lines.push(`- House ${house.house} (${house.theme}): ${house.card}`);
    }
  }
  lines.push("");
  lines.push("## Traditional card meanings");
  for (const card of context.cardMeanings) {
    lines.push(`- Position ${card.position} ${card.name}: see knowledge key card.${context.cards.find((c) => c.position === card.position)?.cardId}. ${card.provenance}.`);
  }
  if (context.combinationMeanings.length) {
    lines.push("");
    lines.push("## Combination meanings held by the knowledge base");
    for (const combination of context.combinationMeanings) {
      lines.push(`- ${combination.cards}: ${combination.relation}. ${combination.provenance}.`);
    }
  }
  lines.push("");
  lines.push("## Question analysis");
  lines.push(`- Subjects: ${context.questionAnalysis.subjects.join(", ") || "none recognised"}`);
  lines.push(`- Primary intent: ${context.questionAnalysis.intent ?? "none"}`);
  lines.push(`- All intents: ${context.questionAnalysis.intents.join(", ")}`);
  lines.push(`- Negation present: ${context.questionAnalysis.negation ? "yes" : "no"}`);
  lines.push(`- Conditional question: ${context.questionAnalysis.conditional ? "yes" : "no"}`);
  lines.push(`- Embedded assumption: ${context.questionAnalysis.assumption ?? "none"}`);
  lines.push(`- Ambiguous references: ${context.questionAnalysis.ambiguous ? "yes" : "no"}`);
  lines.push(`- Understood: ${context.questionAnalysis.understood ? "yes" : "no"}`);
  if (context.questionAnalysis.temporalContext) {
    lines.push(`- Temporal context: ${context.questionAnalysis.temporalContext}`);
  }
  if (context.questionAnalysis.timeframe) {
    lines.push(`- Timeframe: ${context.questionAnalysis.timeframe}`);
  }
  if (Object.keys(context.subjectRelevance).length) {
    lines.push("");
    lines.push("## Cards the question makes relevant");
    for (const [subject, cards] of Object.entries(context.subjectRelevance)) {
      lines.push(`- ${subject}: ${cards.join(", ")}`);
    }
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
  lines.push("This context was exported from Lenormand Intelligence. The application sent nothing anywhere: you choose what to do with it.");
  return lines.join("\n");
}
