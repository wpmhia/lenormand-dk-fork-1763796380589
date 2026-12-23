"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, AlertCircle, Printer, Loader2 } from "lucide-react";
import { CopyForAIButton } from "@/components/CopyForAIButton";
import { copyTextToClipboard } from "@/lib/clipboard";
import { trackEvent } from "@/lib/analytics";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { getDefinition, type SpreadId } from "@/lib/spread-definitions";
import { buildReadingPlainText, type ExportCard, type ReadingExportData } from "@/lib/reading-export";
import type { SignificatorPreference } from "@/lib/significator";
import type { ReadingCard } from "@/lib/types";
import {
  READING_ACTION_ICON_CLASS,
  READING_ACTION_ICON_STROKE,
  READING_ICON_BUTTON_CLASS,
} from "@/lib/reading-action-styles";

const CARD_NAMES = new Map(CARD_CATALOG.map((card) => [card.id, card.name]));

export interface ReadingActionsProps {
  spreadId: SpreadId;
  question: string;
  drawn: ReadingCard[];
  significatorPreference?: SignificatorPreference;
  reading: {
    answer: string;
    reading: string;
    narrativeSource?: "native" | "ai";
    answerSource?: "native" | "ai";
    explanationSource?: "native-deterministic";
    narrativeFallbackReason?: string | null;
  };
  technical?: string[];
  followUpQuestion?: string | null;
  cards?: ExportCard[];
  analysis?: import("@/lib/interpretation/schema").InterpretationPlan["analysis"] | null;
  plan?: import("@/lib/interpretation/schema").InterpretationPlan | null;
  facts?: import("@/lib/interpretation/structured-facts").SpreadFacts | null;
  relationGraph?: import("@/lib/interpretation/relation-graph").RelationGraph | null;
  compact?: boolean;
}

export function buildReadingExportData({
  spreadId,
  question,
  drawn,
  reading,
  technical,
  cards,
}: Pick<ReadingActionsProps, "spreadId" | "question" | "drawn" | "reading" | "technical" | "cards">): ReadingExportData {
  const exportCards =
    cards && cards.length > 0
      ? cards
      : drawn
          .map((card, index) => ({
            id: card.id,
            name: CARD_NAMES.get(card.id) ?? `Card ${card.id}`,
            position: card.position + 1 || index + 1,
          }))
          .sort((a, b) => a.position - b.position);
  return {
    question,
    spreadLabel: getDefinition(spreadId)?.label ?? spreadId,
    cards: exportCards,
    answer: reading.answer,
    reading: reading.reading,
    technical,
  };
}

export function ReadingActions({
  spreadId,
  question,
  drawn,
  significatorPreference = "both",
  reading,
  technical,
  followUpQuestion = null,
  cards,
  analysis = null,
  plan = null,
  facts = null,
  relationGraph = null,
}: ReadingActionsProps) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [pdfStatus, setPdfStatus] = useState<"idle" | "working" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const exportData = useMemo(
    () => buildReadingExportData({ spreadId, question, drawn, reading, technical, cards }),
    [spreadId, question, drawn, reading, technical, cards],
  );

  const handleCopy = async () => {
    trackEvent("reading_copy", { spreadId, cardCount: drawn.length });
    const ok = await copyTextToClipboard(buildReadingPlainText(exportData));
    setCopyStatus(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyStatus("idle"), 2200);
  };

  const handlePdf = async () => {
    if (pdfStatus === "working") return;
    setPdfStatus("working");
    trackEvent("reading_download_pdf", { spreadId, cardCount: drawn.length });
    try {
      const { downloadReadingPdf } = await import("@/lib/pdf/reading-pdf");
      downloadReadingPdf(exportData);
      setPdfStatus("idle");
    } catch {
      setPdfStatus("failed");
    }
  };

  return (
    <div className="flex items-center justify-end gap-0.5" data-testid="reading-actions">
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy complete reading"
        title={copyStatus === "copied" ? "Copied" : "Copy complete reading"}
        className={READING_ICON_BUTTON_CLASS}
      >
        {copyStatus === "copied" ? (
          <Check className={`${READING_ACTION_ICON_CLASS} text-primary`} strokeWidth={READING_ACTION_ICON_STROKE} aria-hidden="true" />
        ) : copyStatus === "failed" ? (
          <AlertCircle className={`${READING_ACTION_ICON_CLASS} text-destructive`} strokeWidth={READING_ACTION_ICON_STROKE} aria-hidden="true" />
        ) : (
          <Copy className={READING_ACTION_ICON_CLASS} strokeWidth={READING_ACTION_ICON_STROKE} aria-hidden="true" />
        )}
      </button>

      <CopyForAIButton
        spreadId={spreadId}
        question={question}
        drawn={drawn}
        significatorPreference={significatorPreference}
        followUpQuestion={followUpQuestion}
        nativeReading={{ answer: reading.answer, reading: reading.reading }}
        analysis={analysis}
        plan={plan}
        facts={facts}
        relationGraph={relationGraph}
        narrativeSource={reading.narrativeSource}
        answerSource={reading.answerSource}
        explanationSource={reading.explanationSource}
        narrativeFallbackReason={reading.narrativeFallbackReason}
        compact
      />

      <button
        type="button"
        onClick={handlePdf}
        disabled={pdfStatus === "working"}
        aria-label="Download PDF"
        title={pdfStatus === "working" ? "Preparing PDF…" : "Download PDF"}
        className={READING_ICON_BUTTON_CLASS}
      >
        {pdfStatus === "working" ? (
          <Loader2 className={`${READING_ACTION_ICON_CLASS} animate-spin`} strokeWidth={READING_ACTION_ICON_STROKE} aria-hidden="true" />
        ) : (
          <Printer className={READING_ACTION_ICON_CLASS} strokeWidth={READING_ACTION_ICON_STROKE} aria-hidden="true" />
        )}
      </button>

      <span className="sr-only" role="status" aria-live="polite">
        {copyStatus === "copied"
          ? "Complete reading copied to the clipboard."
          : copyStatus === "failed"
            ? "Your browser blocked clipboard access. Select the reading and copy it manually."
            : pdfStatus === "working"
              ? "Preparing PDF."
              : pdfStatus === "failed"
                ? "The PDF could not be prepared. Try Copy instead."
                : ""}
      </span>
      {copyStatus === "failed" ? (
        <p className="basis-full text-right text-xs text-muted-foreground" role="status">
          Your browser blocked clipboard access. Select the reading and copy it manually.
        </p>
      ) : null}
      {pdfStatus === "failed" ? (
        <p className="basis-full text-right text-xs text-destructive" role="status">
          The PDF could not be prepared in this browser. Try Copy instead.
        </p>
      ) : null}
    </div>
  );
}
