"use client";

import { normalizeLanguageCode } from "@/lib/interpretation/language-codes";
import type { NativeReading } from "@/lib/interpretation/narrative";
import type { QuestionUnderstanding } from "@/lib/interpretation/question-understanding";

interface ReadingDiagnosticsProps {
  question: string;
  reading: NativeReading | null;
  understanding: QuestionUnderstanding | null;
}

/**
 * Development-only visibility into language detection, question understanding and selected
 * evidence. Never rendered in production; never logs private questions.
 */
export function ReadingDiagnostics({
  question,
  reading,
  understanding,
}: ReadingDiagnosticsProps) {
  const analysis = reading?.plan.analysis;
  const evidence = reading
    ? [
        reading.plan.dominant ? `dominant=${reading.plan.dominant.key}:${reading.plan.dominant.relation}` : null,
        ...reading.plan.combinations.slice(0, 3).map((item) => `core=${item.key}:${item.relation}`),
        ...reading.plan.supporting.slice(0, 2).map((item) => `support=${item.key}:${item.relation}`),
        ...reading.plan.contradicting.slice(0, 2).map((item) => `contradict=${item.key}:${item.relation}`),
      ].filter(Boolean)
    : [];

  const providerInvocations = understanding?.meta?.providerCalled === true
    ? 1
    : understanding?.meta?.providerCalled === false
      ? 0
      : understanding
        ? null
        : 0;

  const data = {
    languageDetection: question ? normalizeLanguageCode("und") ?? "und" : "und",
    questionUnderstanding: {
      status: understanding?.source ?? (reading ? "native" : "pending"),
      uncertain: analysis?.uncertain ?? false,
      fallback: understanding?.fallback ?? false,
      reason: understanding?.reason ?? null,
      subject: analysis?.subject ?? understanding?.subject ?? null,
      subjects: analysis?.subjects ?? (understanding?.subject ? [understanding.subject] : []),
      intent: analysis?.intent ?? understanding?.intent ?? null,
      intents: analysis?.intents ?? (understanding?.intent ? [understanding.intent] : []),
      normalizedQuestion: understanding?.normalizedQuestion ?? null,
      negation: understanding?.negation ?? false,
      conditional: understanding?.conditional ?? false,
      stakes: understanding?.stakes ?? null,
      alternatives: understanding?.alternatives ?? [],
      semanticTarget: understanding?.semanticTarget ?? null,
    },
    selectedEvidence: evidence,
    tokens: understanding?.meta
      ? {
          input: understanding.meta.inputTokens ?? null,
          output: understanding.meta.outputTokens ?? null,
          latencyMs: understanding.meta.latencyMs ?? null,
          estimatedCostUsd: understanding.meta.estimatedCostUsd ?? null,
        }
      : null,
    providerInvocations,
    finalRenderedSource:
      reading?.answerSource === "ai" || reading?.narrativeSource === "ai"
        ? "native-explanation+deepseek-answer"
        : "native",
    answerSource:
      reading?.answerSource ?? (reading?.narrativeSource === "ai" ? "ai" : "native"),
    explanationSource: "native-deterministic",
    questionUnderstandingSource:
      understanding?.source === "ai"
        ? "deepseek"
        : understanding
          ? "native-neutral"
          : reading
            ? "native"
            : "pending",
  };

  return (
    <details
      className="rr-mask rounded-xl border border-border/60 bg-muted/20 px-4 py-3 text-xs text-muted-foreground"
      data-testid="reading-diagnostics"
    >
      <summary className="focus-ring cursor-pointer rounded-md font-medium text-foreground">
        Developer diagnostics
      </summary>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Development-only view. No API keys are exposed and this panel is omitted from production builds.
      </p>
      <pre className="scrollbar-themed mt-3 overflow-auto whitespace-pre-wrap rounded-lg border border-border/60 bg-background/50 p-3 text-[11px] leading-relaxed">
        {JSON.stringify(data, null, 2)}
      </pre>
    </details>
  );
}
