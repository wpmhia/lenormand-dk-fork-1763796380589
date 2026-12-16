"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Copy, AlertCircle, Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyForAIButton } from "@/components/CopyForAIButton";
import { copyTextToClipboard } from "@/lib/clipboard";
import { trackEvent } from "@/lib/analytics";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { getDefinition, type SpreadId } from "@/lib/spread-definitions";
import { buildReadingPlainText, type ExportCard, type ReadingExportData } from "@/lib/reading-export";
import type { SignificatorPreference } from "@/lib/significator";
import type { ReadingCard } from "@/lib/types";

const CARD_NAMES = new Map(CARD_CATALOG.map((card) => [card.id, card.name]));

export interface ReadingActionsProps {
  spreadId: SpreadId;
  question: string;
  drawn: ReadingCard[];
  significatorPreference?: SignificatorPreference;
  reading: { answer: string; reading: string };
  technical?: string[];
  followUpQuestion?: string | null;
  cards?: ExportCard[];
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
  compact = true,
}: ReadingActionsProps) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [pdfStatus, setPdfStatus] = useState<"idle" | "working" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const exportData = useMemo(
    () => buildReadingExportData({ spreadId, question, drawn, reading, technical, cards }),
    [spreadId, question, drawn, reading, technical, cards],
  );

  const handleCopy = async () => {
    trackEvent("reading_copy", { spreadId, cardCount: drawn.length });
    const ok = await copyTextToClipboard(buildReadingPlainText(exportData));
    setCopyStatus(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyStatus("idle"), 2500);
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

  const copyLabel =
    copyStatus === "copied" ? "Copied" : copyStatus === "failed" ? "Copy failed" : "Copy";
  const CopyIcon = copyStatus === "copied" ? Check : copyStatus === "failed" ? AlertCircle : Copy;

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="reading-actions">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleCopy}
        className={compact ? "h-9 gap-2 rounded-full px-3 text-xs" : "h-10 gap-2"}
        aria-live="polite"
        aria-label={copyStatus === "failed" ? "Copy failed. Select the text manually from the reading." : copyLabel}
      >
        <CopyIcon className="h-4 w-4" aria-hidden="true" />
        {copyLabel}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handlePdf}
        disabled={pdfStatus === "working"}
        className={compact ? "h-9 gap-2 rounded-full px-3 text-xs" : "h-10 gap-2"}
        aria-label="Download PDF"
      >
        {pdfStatus === "working" ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="h-4 w-4" aria-hidden="true" />
        )}
        {pdfStatus === "working" ? "Preparing PDF…" : "Download PDF"}
      </Button>
      <CopyForAIButton
        spreadId={spreadId}
        question={question}
        drawn={drawn}
        significatorPreference={significatorPreference}
        followUpQuestion={followUpQuestion}
        nativeReading={{ answer: reading.answer, reading: reading.reading }}
        compact={compact}
      />
      {copyStatus === "failed" ? (
        <p className="basis-full text-xs text-muted-foreground" role="status">
          Your browser blocked clipboard access. Select the reading text and copy it manually.
        </p>
      ) : null}
      {pdfStatus === "failed" ? (
        <p className="basis-full text-xs text-destructive" role="status">
          The PDF could not be prepared in this browser. Try again or use Copy.
        </p>
      ) : null}
    </div>
  );
}
