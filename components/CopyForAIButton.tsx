"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, AlertCircle, Sparkles, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  compact?: boolean;
}

const FEEDBACK_MS = 2500;

/**
 * Secondary action: opens a preview of the self-contained reading context before copying it.
 * It calls no API and sends nothing anywhere; only the spread and card count are tracked.
 */
export function CopyForAIButton({
  spreadId,
  question,
  drawn,
  significatorPreference = "both",
  followUpQuestion = null,
  nativeReading = null,
}: CopyForAIButtonProps) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (!open) {
      setStatus("idle");
      if (timer.current) clearTimeout(timer.current);
    }
  }, [open]);

  const text = buildCopyForAIText(spreadId, question, drawn, significatorPreference, {
    followUpQuestion,
    nativeReading,
  });

  const handleCopy = async () => {
    trackEvent("reading_copy_for_ai", { spreadId, cardCount: drawn.length });
    const ok = await copyTextToClipboard(text);
    setStatus(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), FEEDBACK_MS);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Copy for AI"
        title="Copy for AI"
        className={READING_ICON_BUTTON_CLASS}
      >
        <Sparkles className={READING_ACTION_ICON_CLASS} strokeWidth={READING_ACTION_ICON_STROKE} aria-hidden="true" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="max-h-[86vh] max-w-2xl overflow-y-auto"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-medium">Copy for AI</DialogTitle>
            <DialogDescription>
              Preview the complete reading context. Nothing is sent anywhere automatically: copy the text only when you choose to paste it into an assistant.
            </DialogDescription>
          </DialogHeader>

          <pre
            data-testid="copy-for-ai-preview"
            className="max-h-[42vh] overflow-auto whitespace-pre-wrap rounded-xl border border-border/60 bg-muted/30 p-3 text-xs leading-relaxed text-foreground/85"
          >
            {text}
          </pre>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              onClick={handleCopy}
              aria-live="polite"
              className="gap-2 rounded-full"
            >
              {status === "copied" ? (
                <Check className={READING_ACTION_ICON_CLASS} strokeWidth={READING_ACTION_ICON_STROKE} aria-hidden="true" />
              ) : status === "failed" ? (
                <AlertCircle className={READING_ACTION_ICON_CLASS} strokeWidth={READING_ACTION_ICON_STROKE} aria-hidden="true" />
              ) : (
                <Copy className={READING_ACTION_ICON_CLASS} strokeWidth={READING_ACTION_ICON_STROKE} aria-hidden="true" />
              )}
              {status === "copied" ? "Copied for AI" : status === "failed" ? "Copy failed" : "Copy reading context"}
            </Button>
          </div>

          {status === "copied" ? (
            <p className="text-sm text-muted-foreground" role="status">
              Copied for AI. Paste the prompt into the assistant of your choice; nothing was sent automatically.
            </p>
          ) : null}
          {status === "failed" ? (
            <div className="space-y-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3" role="status">
              <p className="text-sm text-destructive">
                Your browser blocked clipboard access. Copy the reading manually from the preview above.
              </p>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
