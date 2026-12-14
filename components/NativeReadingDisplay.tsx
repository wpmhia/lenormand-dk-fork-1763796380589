"use client";

import { useState, memo } from "react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, Loader2, ChevronDown } from "lucide-react";
import { ReadingMarkdown } from "@/lib/reading-parser";
import { trackEvent } from "@/lib/analytics";
import { reportCompletion } from "@/lib/spread-completion";
import { CopyForAIButton } from "@/components/CopyForAIButton";
import type { Card as CardType, ReadingCard } from "@/lib/types";
import type { NativeReading } from "@/lib/interpretation/narrative";
import type { SignificatorPreference } from "@/lib/significator";
import type { SpreadId } from "@/lib/spread-definitions";
import { SUBJECT_LABELS, INTENT_LABELS, QUESTION_SUBJECTS, QUESTION_INTENTS, type QuestionIntent, type QuestionSubject } from "@/lib/interpretation/schema";

interface NativeReadingDisplayProps {
  reading: NativeReading | null;
  isPending: boolean;
  error: string | null;
  followUpReading: NativeReading | null;
  followUpPending: boolean;
  followUpError: string | null;
  followUpHistory: { role: "user" | "assistant"; content: string }[];
  onFollowUp: (question: string) => void;
  spreadId: SpreadId;
  question: string;
  drawnCards: ReadingCard[];
  significatorPreference: SignificatorPreference;
  completionId?: string | null;
  focus?: { subject?: QuestionSubject; intent?: QuestionIntent } | null;
  onFocusChange?: (focus: { subject?: QuestionSubject; intent?: QuestionIntent } | null) => void;
}

function FollowUpBlock({
  followUpReading,
  followUpPending,
  followUpError,
  followUpHistory,
  onFollowUp,
}: Pick<NativeReadingDisplayProps, "followUpReading" | "followUpPending" | "followUpError" | "followUpHistory" | "onFollowUp">) {
  const [draft, setDraft] = useState("");

  const submit = () => {
    if (!draft.trim() || followUpPending) return;
    onFollowUp(draft.trim());
    setDraft("");
  };

  return (
    <div className="space-y-3" data-testid="follow-up-block">
      <details className="rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold text-foreground">Ask a follow-up question</summary>
        <p className="mt-2 text-xs text-muted-foreground">
          The same cards are re-read from the new question. No new cards are drawn.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
            placeholder="Ask about the same cards from another angle"
            aria-label="Follow-up question"
            maxLength={500}
            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button onClick={submit} disabled={followUpPending || !draft.trim()} className="h-10 shrink-0">
            {followUpPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Ask
          </Button>
        </div>
        {followUpError && (
          <p className="mt-2 text-sm text-destructive" role="status">
            {followUpError}
          </p>
        )}
        {followUpHistory.length > 0 && (
          <ul className="mt-3 space-y-2">
            {followUpHistory.map((turn, index) => (
              <li key={index} className={turn.role === "user" ? "text-sm font-medium text-foreground" : "text-sm text-muted-foreground"}>
                <span className="mr-1 text-xs uppercase tracking-wide text-muted-foreground/70">
                  {turn.role === "user" ? "You asked" : "Follow-up"}
                </span>
                {turn.content}
              </li>
            ))}
          </ul>
        )}
        {followUpReading && (
          <div className="mt-3 space-y-2 rounded-md border border-border/40 bg-background px-3 py-3" data-testid="follow-up-answer">
            <p className="text-sm font-semibold text-foreground">Follow-up answer</p>
            <ReadingMarkdown>{followUpReading.answer}</ReadingMarkdown>
          </div>
        )}
      </details>
    </div>
  );
}

export const NativeReadingDisplay = memo(function NativeReadingDisplay({
  reading,
  isPending,
  error,
  followUpReading,
  followUpPending,
  followUpError,
  followUpHistory,
  onFollowUp,
  spreadId,
  question,
  drawnCards,
  significatorPreference,
  completionId,
  focus,
  onFocusChange,
}: NativeReadingDisplayProps) {
  const [completionReported, setCompletionReported] = useState(false);

  if (isPending) {
    return (
      <div
        className="flex flex-col items-center gap-3 rounded-lg border border-border/60 bg-card px-4 py-8 text-center"
        role="status"
        aria-live="polite"
        data-testid="native-reading-pending"
      >
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">Reading your cards…</p>
      </div>
    );
  }

  if (error) {
    return (
      <Alert className="border-destructive/30 bg-destructive/10">
        <AlertCircle className="text-destructive mt-0.5 h-5 w-5 flex-shrink-0" aria-hidden="true" />
        <AlertDescription className="text-destructive-foreground mt-0.5">{error}</AlertDescription>
      </Alert>
    );
  }

  if (!reading) return null;

  if (!completionReported && completionId) {
    setCompletionReported(true);
    void reportCompletion(completionId);
    trackEvent("native_reading_viewed", { spreadId });
  }

  return (
    <div className="space-y-6" data-testid="native-reading">
      <section aria-label="Answer" className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h2 className="mb-2 text-lg font-semibold text-foreground">Answer</h2>
        <div data-testid="native-answer">
          <ReadingMarkdown>{reading.answer}</ReadingMarkdown>
        </div>
      </section>

      <section aria-label="Your reading" className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h2 className="mb-2 text-lg font-semibold text-foreground">Your reading</h2>
        <div data-testid="native-reading-body">
          <ReadingMarkdown>{reading.reading}</ReadingMarkdown>
        </div>
      </section>

      <FollowUpBlock
        followUpReading={followUpReading}
        followUpPending={followUpPending}
        followUpError={followUpError}
        followUpHistory={followUpHistory}
        onFollowUp={onFollowUp}
      />

      <CopyForAIButton
        spreadId={spreadId}
        question={question}
        drawn={drawnCards}
        significatorPreference={significatorPreference}
        nativeReading={{ answer: reading.answer, reading: reading.reading }}
      />

      {onFocusChange && (
        <details className="rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-foreground">
            Advanced: correct reading focus
          </summary>
          <p className="mt-2 text-xs text-muted-foreground">
            Automatic understanding is used by default. If the question was read in the wrong area, adjust it here; the same cards are re-read without drawing again.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-muted-foreground">
              Life area
              <select
                value={focus?.subject ?? ""}
                onChange={(event) =>
                  onFocusChange({
                    ...focus,
                    subject: event.target.value
                      ? (event.target.value as QuestionSubject)
                      : undefined,
                  })
                }
                className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Automatic</option>
                {QUESTION_SUBJECTS.filter((subject) => subject !== "general").map((subject) => (
                  <option key={subject} value={subject}>
                    {SUBJECT_LABELS[subject]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              Question type
              <select
                value={focus?.intent ?? ""}
                onChange={(event) =>
                  onFocusChange({
                    ...focus,
                    intent: event.target.value
                      ? (event.target.value as QuestionIntent)
                      : undefined,
                  })
                }
                className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Automatic</option>
                {QUESTION_INTENTS.filter((intent) => intent !== "general").map((intent) => (
                  <option key={intent} value={intent}>
                    {INTENT_LABELS[intent]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </details>
      )}

      <details className="rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
        <summary className="flex cursor-pointer items-center gap-1 text-sm font-semibold text-foreground">
          Reading details
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </summary>
        <ul className="mt-2 space-y-1 font-mono text-xs text-muted-foreground">
          {reading.technical.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
      </details>
    </div>
  );
});
