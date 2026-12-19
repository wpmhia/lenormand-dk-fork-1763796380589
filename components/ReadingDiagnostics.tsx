"use client";

import { detectQuestionLanguage } from "@/lib/interpretation/question-understanding";
import type { NativeReading } from "@/lib/interpretation/narrative";
import type { QuestionUnderstanding } from "@/lib/interpretation/question-understanding";
import type { EditorialDiagnostic } from "@/hooks/useEditorialReading";

interface ReadingDiagnosticsProps {
  question: string;
  reading: NativeReading | null;
  understanding: QuestionUnderstanding | null;
  editorialDiagnostic: EditorialDiagnostic;
  finalSource: "native" | "enhanced" | "pending";
}

/**
 * Development-only visibility into language detection, understanding, selected evidence and
 * the editorial path. Never rendered in production; never logs private questions.
 */
export function ReadingDiagnostics({
  question,
  reading,
  understanding,
  editorialDiagnostic,
  finalSource,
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

  const data = {
    languageDetection: question ? detectQuestionLanguage(question) : "und",
    questionUnderstanding: {
      status: understanding?.source ?? (reading ? "native-english" : "pending"),
      uncertain: understanding?.uncertain ?? false,
      fallback: understanding?.fallback ?? false,
      reason: understanding?.reason ?? null,
      subject: analysis?.subject ?? understanding?.subject ?? null,
      subjects: analysis?.subjects ?? understanding?.subjects ?? [],
      intent: analysis?.intent ?? understanding?.intent ?? null,
      intents: analysis?.intents ?? understanding?.intents ?? [],
      normalizedQuestion: understanding?.normalizedQuestion ?? null,
    },
    selectedEvidence: evidence,
    editorial: {
      status: editorialDiagnostic.status,
      enabled: editorialDiagnostic.enabled ?? null,
      providerInvocations: editorialDiagnostic.providerInvocations ?? null,
      reason: editorialDiagnostic.reason ?? null,
      validationIssues: editorialDiagnostic.issues ?? null,
      cached: editorialDiagnostic.cached ?? false,
      model: editorialDiagnostic.meta?.model ?? null,
      inputTokens: editorialDiagnostic.meta?.inputTokens ?? null,
      outputTokens: editorialDiagnostic.meta?.outputTokens ?? null,
      latencyMs: editorialDiagnostic.meta?.latencyMs ?? null,
      estimatedCostUsd: editorialDiagnostic.meta?.estimatedCostUsd ?? null,
    },
    normalization: {
      source: understanding?.source ?? (reading ? "native-english" : "pending"),
      detectedLanguage: analysis?.detectedLanguage ?? (question ? detectQuestionLanguage(question) : null),
      normalizedLanguage: analysis?.normalizedLanguage ?? null,
      providerInvocations: understanding
        ? understanding.meta?.providerCalled === true
          ? 1
          : understanding.meta?.providerCalled === false
            ? 0
            : null
        : 0,
      uncertain: understanding?.uncertain ?? false,
      fallback: understanding?.fallback ?? false,
      reason: understanding?.reason ?? null,
      tokens: understanding?.meta
        ? { input: understanding.meta.inputTokens ?? null, output: understanding.meta.outputTokens ?? null, latencyMs: understanding.meta.latencyMs ?? null, estimatedCostUsd: understanding.meta.estimatedCostUsd ?? null }
        : null,
    },
    providerInvocations: {
      normalization: understanding
        ? understanding.meta?.providerCalled === true
          ? 1
          : understanding.meta?.providerCalled === false
            ? 0
            : null
        : 0,
      editorial: editorialDiagnostic.providerInvocations ?? null,
      total: null as number | null,
    },
    finalRenderedSource: finalSource,
  };
  const nCount = data.providerInvocations.normalization;
  const eCount = data.providerInvocations.editorial;
  data.providerInvocations.total = nCount === null || eCount === null ? null : nCount + eCount;

  return (
    <details
      className="rounded-xl border border-border/60 bg-muted/20 px-4 py-3 text-xs text-muted-foreground"
      data-testid="reading-diagnostics"
    >
      <summary className="focus-ring cursor-pointer rounded-md font-medium text-foreground">
        Developer diagnostics
      </summary>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Development-only view. No API keys are exposed and this panel is omitted from production builds.
      </p>
      <pre className="mt-3 overflow-auto whitespace-pre-wrap rounded-lg border border-border/60 bg-background/50 p-3 text-[11px] leading-relaxed">
        {JSON.stringify(data, null, 2)}
      </pre>
    </details>
  );
}
