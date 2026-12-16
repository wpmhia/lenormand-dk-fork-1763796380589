export interface EditorialMetric {
  operation?: "editorial" | "question-normalization";
  timestamp: number;
  model: string;
  enhanced: boolean;
  fallback: boolean;
  cached: boolean;
  reason?: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  estimatedCostUsd: number;
  validationFailed: boolean;
  providerFailed: boolean;
}

export interface EditorialMetricSummary {
  requests: number;
  enhanced: number;
  fallbacks: number;
  cacheHits: number;
  validationFailures: number;
  providerFailures: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  averageLatencyMs: number;
  last: EditorialMetric | null;
}

const MAX_METRICS = 200;
const entries: EditorialMetric[] = [];

export function recordEditorialMetric(metric: EditorialMetric): void {
  entries.push(metric);
  while (entries.length > MAX_METRICS) entries.shift();
  if (process.env.NODE_ENV !== "test") {
    console.info(
      "[editorial]",
      JSON.stringify({
        operation: metric.operation ?? "editorial",
        timestamp: metric.timestamp,
        model: metric.model,
        enhanced: metric.enhanced,
        fallback: metric.fallback,
        cached: metric.cached,
        reason: metric.reason,
        inputTokens: metric.inputTokens,
        outputTokens: metric.outputTokens,
        latencyMs: metric.latencyMs,
        estimatedCostUsd: Number(metric.estimatedCostUsd.toFixed(8)),
        validationFailed: metric.validationFailed,
        providerFailed: metric.providerFailed,
      }),
    );
  }
}

export function getEditorialMetrics(): EditorialMetricSummary {
  const totalLatency = entries.reduce((sum, entry) => sum + entry.latencyMs, 0);
  return {
    requests: entries.length,
    enhanced: entries.filter((entry) => entry.enhanced).length,
    fallbacks: entries.filter((entry) => entry.fallback).length,
    cacheHits: entries.filter((entry) => entry.cached).length,
    validationFailures: entries.filter((entry) => entry.validationFailed).length,
    providerFailures: entries.filter((entry) => entry.providerFailed).length,
    inputTokens: entries.reduce((sum, entry) => sum + entry.inputTokens, 0),
    outputTokens: entries.reduce((sum, entry) => sum + entry.outputTokens, 0),
    totalTokens: entries.reduce((sum, entry) => sum + entry.inputTokens + entry.outputTokens, 0),
    estimatedCostUsd: entries.reduce((sum, entry) => sum + entry.estimatedCostUsd, 0),
    averageLatencyMs: entries.length ? Math.round(totalLatency / entries.length) : 0,
    last: entries.length ? entries[entries.length - 1]! : null,
  };
}

export function resetEditorialMetrics(): void {
  entries.length = 0;
}
