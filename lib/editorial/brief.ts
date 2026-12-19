import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { resolveQuestionAnalysis } from "@/lib/interpretation/question-router";
import { buildSpreadFacts, pairKey } from "@/lib/interpretation/structured-facts";
import { buildRelationGraph, type RelationGraph } from "@/lib/interpretation/relation-graph";
import { classifyPairRelation } from "@/lib/interpretation/engine-relations";
import { getDefinition } from "@/lib/spread-definitions";
import type { EditorialInput, EditorialReading } from "./types";
import type { QuestionSubject } from "@/lib/interpretation/schema";
import { analyzeQuestionNuance, nuanceLabels } from "@/lib/interpretation/question-nuance";
import { estimateTokens, truncateToTokenBudget } from "./tokens";

export const EDITORIAL_PROMPT_VERSION = "lenormand.editorial.v3";

export const EDITORIAL_SYSTEM_PROMPT = [
  "You are an experienced Lenormand reader editing the app's native reading. Input: the verbatim question, optional normalized English question, focus/nuances, cards, ranked supporting/conflicting/terminal evidence, and the native interpretation. Native cards, positions, meanings and geometry are authoritative.",
  "If the question is non-English, use the normalized English question; answer in fluent English. Only cite supplied card relationships; never pair unrelated cards. Write combinations as natural prose, not + or / notation.",
  "Return strict JSON only: {\"answer\":\"...\",\"reading\":\"...\"}.",
  "Answer: 2-4 natural sentences (at most 45 words), immediately answering the exact question; for behavioural or communication guidance give practical conduct, not a card dictionary; name only evidence that materially supports it.",
  "Reading: 2-3 short flowing paragraphs (at most 95 words), no headings or markdown; connect the cards as one interpretation, integrate the strongest valid combinations, avoid repeated card definitions or tableau machinery, and retain epistemic limits once.",
  "Never invent undrawn cards, relationships, facts, dates, timing, motives, private behaviour, guarantees or third-party identities. Preserve present vs future, fear vs prediction, recurrence vs first occurrence, trust vs fidelity, suspicion vs fact, and the user's concern vs others' intentions.",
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
    nuances: string[];
  };
  keyRelationships: string[];
  evidence: string[];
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

function keyRelationships(input: EditorialInput, subjects: QuestionSubject[]): { lines: string[]; allowedPairs: string[]; evidence: string[]; terminal: string } {
  const facts = buildSpreadFacts(
    input.spreadId,
    input.cardIds,
    input.significatorPreference ?? "both",
  );
  const rel = buildRelationGraph(facts, subjects);
  const name = (id: number) => CARD_PROFILES[id]?.name ?? `Card ${id}`;
  const allowed = new Set<string>();
  for (const pair of facts.pairs) allowed.add(pairKey(pair.cardA, pair.cardB));
  // In a grid, any two cards sharing a valid row, column, diagonal or three-card line are a
  // genuine geometric relationship (e.g. the two cards flanking the centre). In a linear
  // spread, only adjacent pairs are valid relationships; endpoints of a five-card line are not.
  if (facts.layout === "grid") {
    for (const group of facts.groups) {
      if (group.kind === "line") continue;
      for (let i = 0; i < group.cardIds.length; i += 1) {
        for (let j = i + 1; j < group.cardIds.length; j += 1) {
          allowed.add(pairKey(group.cardIds[i]!, group.cardIds[j]!));
        }
      }
    }
    for (const triple of facts.triples) {
      for (let i = 0; i < triple.cardIds.length; i += 1) {
        for (let j = i + 1; j < triple.cardIds.length; j += 1) {
          allowed.add(pairKey(triple.cardIds[i]!, triple.cardIds[j]!));
        }
      }
    }
  }

  const relationPriority = (relation: string): number => {
    if (["triple-resolves", "triple-closure", "triple-interrupted-renewal", "triple-fragile-renewal", "triple-compounds", "triple-blocked"].includes(relation)) return 4;
    if (["adverse-resolved", "closure-then-renewal", "resolution-blocked", "adverse-standing", "escalation", "closure-threat", "contradiction"].includes(relation)) return 3;
    if (["reinforcement", "support-under-strain", "adverse-mitigated", "clarity-after-doubt", "reopening"].includes(relation)) return 2;
    return 1;
  };
  const pairScore = (edge: RelationGraph["edges"][number]) =>
    edge.evidence.relevance * 5 +
    edge.evidence.focal * 3 +
    relationPriority(edge.relation) * 2 +
    (edge.direction === "favourable" || edge.direction === "unfavourable" || edge.direction === "mixed" ? 2 : 0);
  const rankedEdges = [...rel.edges].sort((a, b) => pairScore(b) - pairScore(a) || a.evidence.positions[0]! - b.evidence.positions[0]!);

  const isGrand = input.spreadId === "grand-tableau";
  const maxEdges = isGrand ? 3 : 3;
  const supporting = rankedEdges.filter((edge) => edge.direction === "favourable" || edge.direction === "unclear").slice(0, isGrand ? 1 : 2);
  const opposing = rankedEdges.filter((edge) => edge.direction === "unfavourable" || edge.direction === "mixed").slice(0, isGrand ? 1 : 2);
  const selectedEdges = [...supporting, ...opposing].slice(0, maxEdges);
  for (const edge of rankedEdges) {
    if (selectedEdges.length >= maxEdges) break;
    if (!selectedEdges.includes(edge)) selectedEdges.push(edge);
  }
  const lines = selectedEdges.map((edge) => {
    const { cardA: a, cardB: b } = edge.pair;
    return `${edge.evidence.positions.join("-")}: ${name(a)} + ${name(b)} (${classifyPairRelation(a, b)}, ${edge.direction})`;
  });

  const primarySigPosition = facts.significator?.position ?? null;
  const tripleScore = (triple: RelationGraph["triples"][number]) =>
    triple.evidence.relevance * 5 +
    triple.evidence.focal * 3 +
    relationPriority(triple.relation) * 3 +
    (triple.direction !== "unclear" ? 2 : 0) +
    (primarySigPosition !== null && triple.positions.includes(primarySigPosition) ? 5 : 0) +
    (triple.hasDifficulty && (triple.hasResolution || triple.cardIds.some((id) => CARD_PROFILES[id]?.polarity === "supportive")) ? 2 : 0);
  const rankedTriples = [...rel.triples].sort((a, b) => tripleScore(b) - tripleScore(a) || a.positions[0]! - b.positions[0]!);
  const selectedTriples: RelationGraph["triples"] = [];
  const addTriple = (triple: RelationGraph["triples"][number] | undefined) => {
    if (!triple) return;
    if (selectedTriples.some((item) => item.positions.join("-") === triple.positions.join("-"))) return;
    selectedTriples.push(triple);
  };
  const centerPos = facts.centre?.position ?? -1;
  addTriple(rankedTriples[0]);
  addTriple(rankedTriples.find((triple) => triple.positions.includes(centerPos) && triple.relation === "triple-closure"));
  addTriple(rankedTriples.find((triple) => triple.positions.includes(centerPos) && ["triple-interrupted-renewal", "triple-fragile-renewal", "triple-resolves"].includes(triple.relation)));
  addTriple(rankedTriples.find((triple) => triple.direction === "favourable" && triple.relation !== selectedTriples[0]?.relation));
  addTriple(rankedTriples.find((triple) => (triple.direction === "unfavourable" || triple.direction === "mixed") && triple.relation !== selectedTriples[0]?.relation));
  for (const triple of rankedTriples) {
    if (selectedTriples.length >= (input.spreadId === "grand-tableau" ? 2 : 5)) break;
    addTriple(triple);
  }
  const tripleLines = selectedTriples.map(
    (triple) => `sequence ${triple.positions.join("-")}: ${triple.cardIds.map(name).join(" / ")} (${triple.relation}, ${triple.direction})`,
  );
  lines.unshift(...tripleLines);

  const centre = facts.centre;
  const opening = facts.cards[0];
  const closing = facts.cards[facts.cards.length - 1];
  const terminalParts = [
    facts.layout === "grid" ? null : opening ? `opening=${opening.position}.${opening.name}` : null,
    facts.centreAxis.length > 1
      ? `centre-axis=${facts.centreAxis.map((card) => `${card.position}.${card.name}`).join("/")} (convention block 14,15,23,24; no chronological endpoint)`
      : centre ? `centre=${centre.position}.${centre.name}` : null,
    facts.layout === "grid" ? null : closing ? `final-drawn=${closing.position}.${closing.name} (not assumed outcome)` : null,
    ...facts.significators.map((sig) => {
      const card = facts.cards[sig.position - 1];
      return card ? `significator=${sig.role}:${card.position}.${card.name}` : null;
    }),
  ].filter(Boolean);
  const terminal = terminalParts.join("; ");

  return { lines, allowedPairs: [...allowed], evidence: lines, terminal };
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
        requestedAnswerType: input.understanding.requestedAnswerType ?? null,
        temporalOrientation: input.understanding.temporalOrientation ?? null,
        referencedEvents: input.understanding.referencedEvents ?? [],
        implicitSubjects: input.understanding.implicitSubjects ?? [],
        embeddedAssumptions: input.understanding.embeddedAssumptions ?? [],
        unresolvedAmbiguities: input.understanding.unresolvedAmbiguities ?? [],
        missingInformation: input.understanding.missingInformation ?? [],
        semanticConfidence: input.understanding.semanticConfidence ?? 0,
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
  const { lines, allowedPairs, evidence, terminal } = keyRelationships(input, analysis.subjects);
  const cardsLine = facts.cards
    .map((card) => `${card.position}.${card.name}`)
    .join(", ");

  const nuanceQuestion = normalizedQuestion ?? input.question;
  const nuance = analyzeQuestionNuance(nuanceQuestion, analysis);
  const nuances = nuanceLabels(nuance);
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
    analysis.requestedAnswerType ? `answerType=${analysis.requestedAnswerType}` : null,
    analysis.temporalOrientation ? `timeOrientation=${analysis.temporalOrientation}` : null,
    analysis.referencedEvents?.length ? `events=${analysis.referencedEvents.join(" | ")}` : null,
    analysis.implicitSubjects?.length ? `implicit=${analysis.implicitSubjects.join(",")}` : null,
    analysis.embeddedAssumptions?.length ? `assumptions=${analysis.embeddedAssumptions.join(" | ")}` : null,
    analysis.unresolvedAmbiguities?.length ? `ambiguities=${analysis.unresolvedAmbiguities.join(" | ")}` : null,
    analysis.missingInformation?.length ? `missing=${analysis.missingInformation.join(" | ")}` : null,
    typeof analysis.semanticConfidence === "number" && analysis.semanticConfidence > 0 ? `confidence=${Math.round(analysis.semanticConfidence * 100)}%` : null,
    nuances.length ? `nuances=${nuances.join(",")}` : null,
  ]
    .filter(Boolean)
    .join("; ");

  const build = (nativeAnswer: string, nativeReading: string, evidenceLines: string[] = lines): string =>
    [
      `QUESTION (verbatim): ${input.question}`,
      ...(normalizedQuestion ? [`NORMALIZED ENGLISH QUESTION: ${normalizedQuestion}`] : []),
      `FOCUS: ${analysisLine}`,
      nuance.fearFramed || nuance.recurrence || nuance.trustConcern || nuance.fidelityConcern
        ? `QUESTION NUANCE: preserve present vs future, fear vs prediction, recurrence vs first occurrence, trust vs fidelity, and the user's concern vs another person's actual intentions; never treat suspicion or fear as established fact.`
        : null,
      `SPREAD: ${spreadLabel} (${facts.cardCount} cards)`,
      `CARDS: ${cardsLine}`,
      `TERMINAL INFLUENCES: ${terminal || "none"}`,
      `KEY RELATIONSHIPS (supporting and conflicting): ${evidenceLines.join("; ") || "none"}`,
      `NATIVE ANSWER: ${nativeAnswer.trim()}`,
      `NATIVE READING (condensed): ${nativeReading.trim()}`,
    ]
      .filter(Boolean)
      .join("\n");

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
    const tighterReading = condenseParagraphs(reading, Math.max(60, estimateTokens(reading) - overflow - 8));
    let retryAnswer = truncateToTokenBudget(answer, Math.max(50, answerBudget - Math.ceil(overflow / 2)));
    let retryEvidence = [...lines];
    let retryUser = build(retryAnswer, tighterReading, retryEvidence);
    let retryTokens = estimateTokens(EDITORIAL_SYSTEM_PROMPT) + estimateTokens(retryUser);
    // Keep the highest-value evidence and trim the least important tail first, then tighten
    // the native answer/reading only as far as the hard input budget requires.
    while (retryTokens > maxInputTokens && retryEvidence.length > 2) {
      retryEvidence = retryEvidence.slice(0, -1);
      retryUser = build(retryAnswer, tighterReading, retryEvidence);
      retryTokens = estimateTokens(EDITORIAL_SYSTEM_PROMPT) + estimateTokens(retryUser);
    }
    if (retryTokens > maxInputTokens) {
      retryAnswer = truncateToTokenBudget(retryAnswer, Math.max(35, estimateTokens(retryAnswer) - (retryTokens - maxInputTokens) - 4));
      retryUser = build(retryAnswer, tighterReading, retryEvidence);
      retryTokens = estimateTokens(EDITORIAL_SYSTEM_PROMPT) + estimateTokens(retryUser);
    }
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
        nuances,
      },
      keyRelationships: retryEvidence,
      evidence: retryEvidence,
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
      nuances,
    },
    keyRelationships: lines,
    evidence,
    cards: facts.cards.map((card) => ({ position: card.position, cardId: card.cardId, name: card.name })),
  };
}
