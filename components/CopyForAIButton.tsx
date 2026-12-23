"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, AlertCircle, Sparkles } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { copyTextToClipboard } from "@/lib/clipboard";
import { buildCopyForAIText } from "@/lib/copy-for-ai";
import type { ReadingCard } from "@/lib/types";
import type { SignificatorPreference } from "@/lib/significator";
import type { SpreadId } from "@/lib/spread-definitions";
import {
  READING_ACTION_ICON_CLASS,
  READING_ACTION_ICON_STROKE,
  READING_ICON_BUTTON_CLASS,
} from "@/lib/reading-action-styles";

interface CopyForAIButtonProps {
  spreadId: SpreadId;
  question: string;
  drawn: ReadingCard[];
  significatorPreference?: SignificatorPreference;
  followUpQuestion?: string | null;
  nativeReading?: { answer: string; reading: string } | null;
  analysis?: import("@/lib/interpretation/schema").InterpretationPlan["analysis"] | null;
  plan?: import("@/lib/interpretation/schema").InterpretationPlan | null;
  facts?: import("@/lib/interpretation/structured-facts").SpreadFacts | null;
  relationGraph?: import("@/lib/interpretation/relation-graph").RelationGraph | null;
  narrativeSource?: "native" | "ai";
  answerSource?: "native" | "ai";
  explanationSource?: "native-deterministic";
  narrativeFallbackReason?: string | null;
  compact?: boolean;
}

const FEEDBACK_MS = 2500;

/**
 * Secondary action: copies a self-contained reading context to the clipboard for use in any
 * external assistant. It calls no API and sends nothing anywhere; only the spread and card
 * count are tracked, never the question or the cards.
 */
export function CopyForAIButton({
  spreadId,
  question,
  drawn,
  significatorPreference = "both",
  followUpQuestion = null,
  nativeReading = null,
  analysis = null,
  plan = null,
  facts = null,
  relationGraph = null,
  narrativeSource,
  answerSource,
  explanationSource,
  narrativeFallbackReason,
}: CopyForAIButtonProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [manualText, setManualText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const handleCopy = async () => {
    // Build the export at activation time so it always mirrors the currently displayed reading.
    const text = buildCopyForAIText(spreadId, question, drawn, significatorPreference, {
      followUpQuestion,
      nativeReading,
      analysis,
      plan,
      facts,
      relationGraph,
      narrativeSource,
      answerSource,
      explanationSource,
      narrativeFallbackReason,
    });
    trackEvent("reading_copy_for_ai", { spreadId, cardCount: drawn.length });
    const ok = await copyTextToClipboard(text);
    setManualText(ok ? null : text);
    setStatus(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), FEEDBACK_MS);
  };

  const label = status === "copied" ? "Copied for AI" : status === "failed" ? "Copy failed" : "Copy for AI";
  const Icon = status === "copied" ? Check : status === "failed" ? AlertCircle : Sparkles;

  return (
    <>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={label}
        title={label}
        className={READING_ICON_BUTTON_CLASS}
      >
        <Icon
          className={`${READING_ACTION_ICON_CLASS} ${status === "failed" ? "text-destructive" : status === "copied" ? "text-primary" : ""}`}
          strokeWidth={READING_ACTION_ICON_STROKE}
          aria-hidden="true"
        />
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {status === "copied"
          ? "Copied for AI. Nothing was sent automatically; paste it into an assistant of your choice."
          : status === "failed"
            ? "Your browser blocked clipboard access. Copy the reading manually from the box."
            : ""}
      </span>
      {status === "failed" ? (
        <div className="basis-full rounded-lg border border-destructive/40 bg-destructive/10 p-3" role="status">
          <p className="mb-2 flex items-center gap-2 text-xs text-destructive">
            <Copy className={READING_ACTION_ICON_CLASS} strokeWidth={READING_ACTION_ICON_STROKE} aria-hidden="true" />
            Your browser blocked clipboard access. Copy the reading manually:
          </p>
          <textarea
            readOnly
            value={manualText ?? ""}
            onFocus={(event) => event.currentTarget.select()}
            rows={4}
            aria-label="Reading context to copy manually"
            className="rr-mask w-full rounded-lg border border-border/60 bg-background/70 p-2 text-xs text-foreground"
          />
        </div>
      ) : null}
    </>
  );
}
