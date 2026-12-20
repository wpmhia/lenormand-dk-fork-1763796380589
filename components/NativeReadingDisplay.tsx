"use client";

import { useEffect, useState, memo } from "react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, Loader2, ChevronDown } from "lucide-react";
import { ReadingMarkdown } from "@/lib/reading-parser";
import { trackEvent } from "@/lib/analytics";
import { reportCompletion } from "@/lib/spread-completion";
import { ReadingActions } from "@/components/reading/ReadingActions";
import type { Card as CardType, ReadingCard } from "@/lib/types";
import type { NativeReading } from "@/lib/interpretation/narrative";
import type { SignificatorPreference } from "@/lib/significator";
import type { SpreadId } from "@/lib/spread-definitions";
import {
  SUBJECT_LABELS,
  INTENT_LABELS,
  QUESTION_SUBJECTS,
  QUESTION_INTENTS,
  type QuestionIntent,
  type QuestionSubject,
} from "@/lib/interpretation/schema";

interface NativeReadingDisplayProps {
  reading: NativeReading | null;
  isPending: boolean;
  error: string | null;
  onRetry?: () => void;
  followUpReading: NativeReading | null;
  followUpPending: boolean;
  followUpError: string | null;
  onRetryFollowUp?: () => void;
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
  onRetryFollowUp,
  followUpHistory,
  onFollowUp,
}: Pick<
  NativeReadingDisplayProps,
  "followUpReading" | "followUpPending" | "followUpError" | "onRetryFollowUp" | "followUpHistory" | "onFollowUp"
>) {
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);

  const submit = () => {
    if (!draft.trim() || followUpPending) return;
    onFollowUp(draft.trim());
    setDraft("");
  };

  return (
    <div className="space-y-3" data-testid="follow-up-block">
      <details
        className="interactive-card px-4 py-3"
        data-selected={open ? "true" : "false"}
        open={open}
        onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-foreground">
          <span>Ask a follow-up question</span>
          <span className="text-xs font-normal text-muted-foreground">Same cards · no redraw</span>
        </summary>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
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
            className="h-11 w-full rounded-lg border border-input bg-card/55 px-3 text-sm text-foreground transition-colors placeholder:text-muted-foreground hover:border-selected-border/40 focus-visible:border-selected-border/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          />
          <Button
            onClick={submit}
            disabled={followUpPending || !draft.trim()}
            className="h-11 shrink-0 rounded-full px-5"
          >
            {followUpPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Ask
          </Button>
        </div>
        {followUpError && (
          <div className="mt-2 space-y-2" role="status">
            <p className="text-sm text-destructive">{followUpError}</p>
            {onRetryFollowUp && (
              <Button type="button" variant="outline" size="sm" onClick={onRetryFollowUp} className="rounded-full">
                Try again
              </Button>
            )}
          </div>
        )}
        {followUpHistory.length > 0 && (
          <ul className="mt-4 space-y-3 border-t border-border/50 pt-3">
            {followUpHistory.map((turn, index) => (
              <li key={index} className={turn.role === "user" ? "text-sm font-medium text-foreground" : "text-sm text-muted-foreground"}>
                <span className="mr-1 block text-[10px] uppercase tracking-[0.16em] text-muted-foreground/70">
                  {turn.role === "user" ? "You asked" : "Follow-up"}
                </span>
                {turn.content}
              </li>
            ))}
          </ul>
        )}
        {followUpReading && (
          <div className="mt-3 space-y-2 rounded-xl border border-selected-border/40 bg-selected/35 px-4 py-3" data-testid="follow-up-answer">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Follow-up answer</p>
            <div className="reading-copy text-sm leading-relaxed text-foreground">
              <ReadingMarkdown>{followUpReading.answer}</ReadingMarkdown>
            </div>
            <div className="reading-copy border-t border-border/50 pt-2 text-sm leading-relaxed text-muted-foreground">
              <ReadingMarkdown>{followUpReading.reading}</ReadingMarkdown>
            </div>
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
  onRetry,
  followUpReading,
  followUpPending,
  followUpError,
  onRetryFollowUp,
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

  useEffect(() => {
    if (!reading || !completionId || completionReported) return;
    setCompletionReported(true);
    void reportCompletion(completionId);
    trackEvent("native_reading_viewed", { spreadId });
  }, [reading, completionId, completionReported, spreadId]);

  if (isPending) {
    return (
      <div
        className="flex flex-col items-center gap-3 rounded-xl border border-border/60 bg-card/40 px-4 py-9 text-center"
        role="status"
        aria-live="polite"
        data-testid="native-reading-pending"
      >
        <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">Reading your cards…</p>
      </div>
    );
  }

  if (error) {
    return (
      <Alert className="border-destructive/30 bg-destructive/10">
        <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-destructive" aria-hidden="true" />
        <AlertDescription className="mt-0.5 space-y-3 text-destructive">
          <span className="block">{error}</span>
          {onRetry && (
            <Button type="button" variant="outline" size="sm" onClick={onRetry} className="rounded-full">
              Try again
            </Button>
          )}
        </AlertDescription>
      </Alert>
    );
  }

  if (!reading) return null;

  return (
    <div className="space-y-7" data-testid="native-reading">
      <div className="flex items-center gap-2 border-b border-border/60 pb-3">
        <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-primary">Reading</span>
      </div>

      <article className="mx-auto max-w-[46rem] space-y-7">
        <section aria-label="Answer" className="space-y-2.5">
          <h2 className="font-display text-2xl font-medium leading-none text-primary">Answer</h2>
          <div className="reading-copy text-[1.06rem] leading-[1.78] text-foreground" data-testid="native-answer">
            <ReadingMarkdown>{reading.answer}</ReadingMarkdown>
          </div>
        </section>

        <section aria-label="Your reading" className="space-y-3 border-t border-border/60 pt-6">
          <h2 className="font-display text-[1.65rem] font-medium leading-tight text-foreground">
            Your reading
          </h2>
          <div className="reading-copy text-[1rem] leading-[1.8] text-foreground/90" data-testid="native-reading-body">
            <ReadingMarkdown>{reading.reading}</ReadingMarkdown>
          </div>
        </section>
      </article>

      <div className="mx-auto max-w-[46rem] space-y-3">
        <ReadingActions
          spreadId={spreadId}
          question={question}
          drawn={drawnCards}
          significatorPreference={significatorPreference}
          reading={{ answer: reading.answer, reading: reading.reading }}
          technical={reading.technical}
          analysis={reading.plan.analysis as never}
          plan={reading.plan}
          cards={reading.facts.cards.map((card) => ({
            id: card.cardId,
            name: card.name,
            position: card.position,
          }))}
        />
        <FollowUpBlock
          followUpReading={followUpReading}
          followUpPending={followUpPending}
          followUpError={followUpError}
          onRetryFollowUp={onRetryFollowUp}
          followUpHistory={followUpHistory}
          onFollowUp={onFollowUp}
        />

        {onFocusChange && (
          <details className="interactive-card px-4 py-3">
            <summary className="focus-ring cursor-pointer rounded-md text-sm font-medium text-foreground">
              Advanced: correct reading focus
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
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
                  className="h-10 w-full rounded-lg border border-input bg-card/55 px-2 text-sm text-foreground transition-colors hover:border-selected-border/40 focus-visible:border-selected-border/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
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
                  className="h-10 w-full rounded-lg border border-input bg-card/55 px-2 text-sm text-foreground transition-colors hover:border-selected-border/40 focus-visible:border-selected-border/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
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

        <details className="interactive-card px-4 py-3">
          <summary className="focus-ring flex cursor-pointer items-center gap-1.5 rounded-md text-sm font-medium text-foreground">
            Reading details
            <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </summary>
          <div className="mt-3 space-y-2">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Positions, houses, combinations and the methodology used for this spread. The full list of traditional meanings sits under the cards.
            </p>
            <ul className="space-y-1 font-mono text-[11px] leading-relaxed text-muted-foreground">
              {reading.technical.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          </div>
        </details>
      </div>
    </div>
  );
});
