import { CARD_CATALOG } from "../../../lib/card-catalog";
import { readInterpretationConfig, estimateCostUsd } from "../../../lib/interpretation/config";
import { callDeepSeekChat } from "../../../lib/deepseek-provider";
import { buildSpreadFacts } from "../../../lib/interpretation/structured-facts";
import type { SpreadId } from "../../../lib/spread-definitions";

export interface HybridAnswerResult {
  ok: boolean;
  answer: string | null;
  reason?: string;
  usage: { inputTokens: number; cachedInputTokens: number; uncachedInputTokens: number; outputTokens: number };
  costPeakUsd: number;
  costOffpeakUsd: number;
  latencyMs: number;
  finishReason: string | null;
  model: string;
}

const config = readInterpretationConfig();
const cardMap = new Map(CARD_CATALOG.map((card) => [card.id, card]));
const cardCores = CARD_CATALOG.slice().sort((a, b) => a.id - b.id).map((c) => `${c.id} ${c.name}: ${c.meaning.general}`).join("\n");
const SYSTEM = [
  "You are a Lenormand reader. The user's question may be written in any language; understand it directly and answer in English.",
  "Answer the actual question directly and concisely, focusing on the overall synthesis of the supplied cards and their traditional cores. Weigh supporting and challenging evidence. Do not invent facts, motives, causes, timing, outcomes or probabilities, and do not promise an outcome.",
  "Do not state or imply card positions, card order as a timeline, adjacency, directions (above, below, left, right), houses, house ownership or house occupancy; leave all positional and card-by-card details to the separate Reading. Never infer a house relationship from a card number or position.",
  "A separate deterministic English Reading explains the cards and their relationships. Do not write a Reading, do not list card definitions and do not enumerate cards. Output only: Answer: <concise English answer, about 40-75 words>.",
  "",
  "Traditional card cores:",
  cardCores,
].join("\n");

function cardName(id: number): string {
  return cardMap.get(id)?.name ?? `Card ${id}`;
}

export function buildAnswerPrompt(input: {
  spreadId: SpreadId;
  question: string;
  originalQuestion?: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
}): string {
  const facts = buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  const lines: string[] = [];
  if (input.originalQuestion && input.originalQuestion !== input.question) {
    lines.push(`Earlier question: ${input.originalQuestion}`);
    lines.push(`Follow-up question: ${input.question}`);
  } else {
    lines.push(`Question: ${input.question}`);
  }
  lines.push(`Spread: ${input.spreadId}`);
  lines.push(`Cards present (unordered): ${facts.cards.map((card) => cardName(card.cardId)).sort().join(", ")}`);
  if (facts.significators.length) {
    lines.push(`Significators present: ${facts.significators.map((sig) => (sig.cardId === 29 ? "Woman" : "Man")).join(", ")}`);
  }
  lines.push("Answer in English. Keep the answer direct and concise (about 40-75 words). Do not mention positions, adjacency, directions, timing or houses.");
  return lines.join("\n");
}

export async function generateHybridAnswer(input: {
  spreadId: SpreadId;
  question: string;
  originalQuestion?: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
}): Promise<HybridAnswerResult> {
  if (!config.enabled) {
    return {
      ok: false,
      answer: null,
      reason: config.killSwitch ? "kill-switch" : "not-configured",
      usage: { inputTokens: 0, cachedInputTokens: 0, uncachedInputTokens: 0, outputTokens: 0 },
      costPeakUsd: 0,
      costOffpeakUsd: 0,
      latencyMs: 0,
      finishReason: null,
      model: config.model,
    };
  }
  const result = await callDeepSeekChat({
    config: { apiKey: config.apiKey, baseUrl: config.baseUrl, model: config.model, thinking: "disabled" },
    systemPrompt: SYSTEM,
    userPrompt: buildAnswerPrompt(input),
    maxOutputTokens: 260,
    timeoutMs: config.timeoutMs,
    temperature: 0,
  });
  const usage = {
    inputTokens: result.metrics.inputTokens,
    cachedInputTokens: result.metrics.cachedInputTokens,
    uncachedInputTokens: result.metrics.uncachedInputTokens,
    outputTokens: result.metrics.outputTokens,
  };
  const peak = estimateCostUsd(usage, config.pricing, new Date("2026-01-05T08:00:00Z"));
  const offpeak = estimateCostUsd(usage, config.pricing, new Date("2026-01-05T12:00:00Z"));
  if (!result.ok) {
    return {
      ok: false,
      answer: null,
      reason: result.reason,
      usage,
      costPeakUsd: peak,
      costOffpeakUsd: offpeak,
      latencyMs: result.metrics.latencyMs,
      finishReason: result.metrics.finishReason,
      model: config.model,
    };
  }
  const content = result.content ?? "";
  const match = content.match(/^Answer:\s*([\s\S]*)$/im);
  const answer = match?.[1]?.trim() ?? null;
  return {
    ok: Boolean(answer) && result.metrics.finishReason !== "length" && result.metrics.finishReason !== "max_tokens",
    answer,
    reason: answer ? undefined : "structure-missing",
    usage,
    costPeakUsd: peak,
    costOffpeakUsd: offpeak,
    latencyMs: result.metrics.latencyMs,
    finishReason: result.metrics.finishReason,
    model: config.model,
  };
}
