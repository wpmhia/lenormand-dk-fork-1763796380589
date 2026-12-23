import { buildAiContext, aiContextToMarkdown } from "@/lib/interpretation/ai-context";
import type { SpreadFacts } from "@/lib/interpretation/structured-facts";
import type { RelationGraph } from "@/lib/interpretation/relation-graph";
export interface RawDrawnCard {
  id: number;
  position?: number;
}
import { getDefinition, type SpreadId } from "@/lib/spread-definitions";

export { AI_CONTEXT_VERSION } from "@/lib/interpretation/ai-context";

export interface CopyForAiOptions {
  followUpQuestion?: string | null;
  nativeReading?: { answer: string; reading: string } | null;
  analysis?: import("@/lib/interpretation/schema").InterpretationPlan["analysis"] | null;
  plan?: import("@/lib/interpretation/schema").InterpretationPlan | null;
  facts?: SpreadFacts | null;
  relationGraph?: RelationGraph | null;
  narrativeSource?: "native" | "ai";
  answerSource?: "native" | "ai";
  explanationSource?: "native-deterministic";
  narrativeFallbackReason?: string | null;
}

export function buildCopyForAiContext(
  spreadId: SpreadId,
  question: string,
  drawn: RawDrawnCard[],
  significatorPreference: "woman" | "man" | "both" = "both",
  options: CopyForAiOptions = {},
): string {
  const context = buildAiContext({
    spreadId,
    question,
    cardIds: drawn.map((card) => card.id),
    significatorPreference,
    followUpQuestion: options.followUpQuestion ?? null,
    nativeReading: options.nativeReading ?? null,
    analysis: options.analysis ?? null,
    plan: options.plan ?? null,
    facts: options.facts ?? null,
    relationGraph: options.relationGraph ?? null,
    narrativeSource: options.narrativeSource,
    answerSource: options.answerSource,
    explanationSource: options.explanationSource,
    narrativeFallbackReason: options.narrativeFallbackReason,
  });
  const spreadLabel = getDefinition(spreadId)?.label ?? spreadId;
  const header = [
    "LENORMAND INTELLIGENCE",
    `Traditional card reading · ${drawn.length} cards · ${spreadLabel}`,
    "",
    "",
  ].join("\n");
  return header + aiContextToMarkdown(context);
}

export function buildCopyForAIText(
  spreadId: SpreadId,
  question: string,
  drawn: RawDrawnCard[],
  significatorPreference: "woman" | "man" | "both" = "both",
  options: CopyForAiOptions = {},
): string {
  return buildCopyForAiContext(spreadId, question, drawn, significatorPreference, options);
}
