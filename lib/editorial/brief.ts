import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import { buildSpreadFacts, pairKey } from "@/lib/interpretation/structured-facts";
import { buildRelationGraph } from "@/lib/interpretation/relation-graph";
import { classifyPairRelation } from "@/lib/interpretation/engine-relations";
import { getDefinition } from "@/lib/spread-definitions";
import type { EditorialInput, EditorialReading } from "./types";
import type { QuestionSubject } from "@/lib/interpretation/schema";
import { estimateTokens, truncateToTokenBudget } from "./tokens";

export const EDITORIAL_PROMPT_VERSION = "lenormand.editorial.v1";

export const EDITORIAL_SYSTEM_PROMPT = [
  "You are a senior Lenormand editor. You receive a question, the drawn cards, key spread relationships, and the app's complete native interpretation.",
  "If the question is non-English, use the normalized English question and answer in fluent English.",
  "Rewrite ONLY for clarity, coherence, fluency and narrative synthesis. Keep the native interpretation's meaning, card relationships and caveats.",
  "Rules: answer the exact question directly in the first sentence; keep every claim grounded in the supplied evidence; never mention an undrawn card or invent a relationship, fact, date, timing, motive or guarantee; preserve any safety or assumption limits; use plain English; do not add sections or markdown fences.",
  "Return strict JSON only: {\"answer\":\"...\",\"reading\":\"...\"}. The answer is at most 40 words; the reading is one or two tight paragraphs of at most 105 words.",
].join(" ");

export interface EditorialBrief {
  version: string;
  system: string;
  user: string;
  inputTokens: number;
  withinBudget: boolean;
  drawnCardNames: string[];
  allowedPairs: string[];
  question: string;
  normalizedQuestion: string | null;
  native: EditorialReading;
  analysis: {
    subjects: string[];
    intents: string[];
    temporalContext: string | null;
    timeframe: string | null;
    understood: boolean;
  };
  keyRelationships: string[];
  cards: { position: number; cardId: number; name: string }[];
}

function condenseParagraphs(text: string, maxTokens: number): string {
  if (estimateTokens(text) <= maxTokens) return text.trim();
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (paragraphs.length <= 1) return truncateToTokenBudget(text, maxTokens);
  const first = paragraphs[0]!;
  const last = paragraphs[paragraphs.length - 1]!;
  if (first === last) return truncateToTokenBudget(first, maxTokens);
  const budgetFor = maxTokens - estimateTokens(first) - estimateTokens(last) - 4;
  if (budgetFor <= 20) {
    const half = Math.floor(maxTokens / 2);
    return `${truncateToTokenBudget(first, half)}\n\n${truncateToTokenBudget(last, half)}`;
  }
  const middle = paragraphs.slice(1, -1).join(" ");
  return `${first}\n\n${truncateToTokenBudget(middle, budgetFor)}\n\n${last}`.trim();
}

function keyRelationships(input: EditorialInput, subjects: QuestionSubject[]): { lines: string[]; allowedPairs: string[] } {
  const facts = buildSpreadFacts(
    input.spreadId,
    input.cardIds,
    input.significatorPreference ?? "both",
  );
  const rel = buildRelationGraph(facts, subjects);
  const name = (id: number) => CARD_PROFILES[id]?.name ?? `Card ${id}`;

  const allowed = new Set<string>();
  for (const pair of facts.pairs) allowed.add(pairKey(pair.cardA, pair.cardB));

  const ranked = [...rel.edges]
    .sort((a, b) => {
      const scoreA = (a.evidence.focal + a.evidence.relevance) * 10 + (a.relation.includes("adverse") || a.relation.includes("resolve") ? 3 : 0);
      const scoreB = (b.evidence.focal + b.evidence.relevance) * 10 + (b.relation.includes("adverse") || b.relation.includes("resolve") ? 3 : 0);
      return scoreB - scoreA || a.evidence.positions[0]! - b.evidence.positions[0]!;
    })
    .slice(0, input.spreadId === "grand-tableau" ? 4 : 5);

  const lines = ranked.map((edge) => {
    const { cardA: a, cardB: b } = edge.pair;
    const positions = edge.evidence.positions.join("-");
    return `${positions}: ${name(a)} + ${name(b)} (${classifyPairRelation(a, b)})`;
  });

  if (rel.triples.length) {
    const strongest = [...rel.triples]
      .sort((a, b) => (b.evidence.focal + b.evidence.relevance) - (a.evidence.focal + a.evidence.relevance))[0]!;
    lines.push(
      `sequence ${strongest.positions.join("-")}: ${strongest.cardIds.map(name).join(" / ")} (${strongest.relation})`,
    );
  }

  return { lines, allowedPairs: [...allowed] };
}

export function buildEditorialBrief(input: EditorialInput, maxInputTokens: number): EditorialBrief {
  const understanding = input.understanding
    ? {
        normalizedQuestion: input.understanding.normalizedQuestion,
        subject: input.understanding.subject,
        subjects: input.understanding.subjects,
        intent: input.understanding.intent,
        intents: input.understanding.intents,
        temporalContext: input.understanding.temporalContext ?? null,
        timeframe: input.understanding.timeframe ?? null,
        uncertain: Boolean(input.understanding.uncertain),
      }
    : null;
  const analysis = resolveQuestionAnalysis(input.question, {
    focus: input.focus as never,
    understanding,
  });
  const facts = buildSpreadFacts(
    input.spreadId,
    input.cardIds,
    input.significatorPreference ?? "both",
  );
  const spreadLabel = getDefinition(input.spreadId)?.label ?? input.spreadId;
  const drawnCardNames = facts.cards.map((card) => card.name);
  const normalizedQuestion =
    understanding?.normalizedQuestion && understanding.normalizedQuestion.trim() !== input.question.trim()
      ? understanding.normalizedQuestion.trim()
      : null;
  const { lines, allowedPairs } = keyRelationships(input, analysis.subjects);
  const cardsLine = facts.cards
    .map((card) => `${card.position}.${card.name}`)
    .join(", ");

  const analysisLine = [
    analysis.subject ? `subject=${analysis.subject}` : "subject=general",
    analysis.subjects.length > 1 ? `also=${analysis.subjects.slice(1).join(",")}` : null,
    analysis.intent ? `intent=${analysis.intent}` : "intent=general",
    analysis.intents.length > 1 ? `alsoIntent=${analysis.intents.slice(1).join(",")}` : null,
    analysis.temporalContext ? `temporalContext=${analysis.temporalContext}` : null,
    analysis.timeframe ? `timeframe=${analysis.timeframe}` : null,
    analysis.assumption ? `assumption=${analysis.assumption}` : null,
    analysis.conditional ? "conditional=true" : null,
    analysis.negation ? "negation=true" : null,
  ]
    .filter(Boolean)
    .join("; ");

  const build = (nativeAnswer: string, nativeReading: string): string =>
    [
      `QUESTION (verbatim): ${input.question}`,
      ...(normalizedQuestion ? [`NORMALIZED ENGLISH QUESTION: ${normalizedQuestion}`] : []),
      `FOCUS: ${analysisLine}`,
      `SPREAD: ${spreadLabel} (${facts.cardCount} cards)`,
      `CARDS: ${cardsLine}`,
      `KEY RELATIONSHIPS: ${lines.join("; ") || "none"}`,
      `NATIVE ANSWER: ${nativeAnswer.trim()}`,
      `NATIVE READING (condensed): ${nativeReading.trim()}`,
    ].join("\n");

  const systemTokens = estimateTokens(EDITORIAL_SYSTEM_PROMPT);
  const overheadTokens = estimateTokens(build("", "")) + 4;
  const available = Math.max(120, maxInputTokens - systemTokens - overheadTokens);
  const answerBudget = Math.min(Math.max(80, Math.floor(available * 0.42)), 260);
  const readingBudget = Math.max(120, available - answerBudget);

  const answer = truncateToTokenBudget(input.native.answer, answerBudget);
  const reading = condenseParagraphs(input.native.reading, readingBudget);
  const user = build(answer, reading);
  const inputTokens = estimateTokens(EDITORIAL_SYSTEM_PROMPT) + estimateTokens(user);

  if (inputTokens > maxInputTokens) {
    const overflow = inputTokens - maxInputTokens;
    const tighterReading = condenseParagraphs(reading, Math.max(80, estimateTokens(reading) - overflow - 8));
    const retryUser = build(truncateToTokenBudget(answer, Math.max(60, answerBudget - Math.ceil(overflow / 2))), tighterReading);
    const retryTokens = estimateTokens(EDITORIAL_SYSTEM_PROMPT) + estimateTokens(retryUser);
    return {
      version: EDITORIAL_PROMPT_VERSION,
      system: EDITORIAL_SYSTEM_PROMPT,
      user: retryUser,
      inputTokens: retryTokens,
      withinBudget: retryTokens <= maxInputTokens,
      drawnCardNames,
      allowedPairs,
      question: input.question,
      normalizedQuestion,
      native: { answer: input.native.answer, reading: input.native.reading },
      analysis: {
        subjects: analysis.subjects,
        intents: analysis.intents,
        temporalContext: analysis.temporalContext,
        timeframe: analysis.timeframe,
        understood: analysis.understood,
      },
      keyRelationships: lines,
      cards: facts.cards.map((card) => ({ position: card.position, cardId: card.cardId, name: card.name })),
    };
  }

  return {
    version: EDITORIAL_PROMPT_VERSION,
    system: EDITORIAL_SYSTEM_PROMPT,
    user,
    inputTokens,
    withinBudget: true,
    drawnCardNames,
    allowedPairs,
    question: input.question,
    normalizedQuestion,
    native: { answer: input.native.answer, reading: input.native.reading },
    analysis: {
      subjects: analysis.subjects,
      intents: analysis.intents,
      temporalContext: analysis.temporalContext,
      timeframe: analysis.timeframe,
      understood: analysis.understood,
    },
    keyRelationships: lines,
    cards: facts.cards.map((card) => ({ position: card.position, cardId: card.cardId, name: card.name })),
  };
}
