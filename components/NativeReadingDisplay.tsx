"use client";

import { useEffect, useState, memo } from "react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, ChevronDown } from "lucide-react";
import { ReadingMarkdown } from "@/lib/reading-parser";
import { trackEvent } from "@/lib/analytics";
import { reportCompletion } from "@/lib/spread-completion";
import { ReadingActions } from "@/components/reading/ReadingActions";
import { AnswerSection } from "@/components/AnswerSection";
import { ReadingPreparation } from "@/components/ReadingPreparation";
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
  onContinueTraditional?: () => void;
  degradedMode?: boolean;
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
          <span className="text-xs font-normal text-muted-foreground">Same cards</span>
        </summary>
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
            data-rr-is-password="true"
            className="rr-mask h-11 w-full rounded-lg border border-input bg-card/55 px-3 text-sm text-foreground transition-colors placeholder:text-muted-foreground hover:border-selected-border/40 focus-visible:border-selected-border/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          />
          <Button
            onClick={submit}
            disabled={followUpPending || !draft.trim()}
            className="h-11 shrink-0 rounded-full px-5"
          >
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
          <ul className="rr-mask mt-4 space-y-3 border-t border-border/50 pt-3">
            {followUpHistory.map((turn, index) => (
              <li key={index} className={turn.role === "user" ? "text-sm font-medium text-foreground" : "text-sm text-muted-foreground"}>
                <span className="mr-1.5 text-xs text-muted-foreground/70">
                  {turn.role === "user" ? "You" : "Follow-up"}
                </span>
                {turn.content}
              </li>
            ))}
          </ul>
        )}
        {followUpPending ? (
          <div className="mt-3" data-testid="follow-up-preparing">
            <ReadingPreparation />
          </div>
        ) : followUpReading ? (
          <div className="rr-mask reading-crossfade-in mt-3 space-y-2 rounded-xl border border-selected-border/40 bg-selected/35 px-4 py-3" data-testid="follow-up-answer">
            <p className="text-xs font-medium text-primary">Follow-up answer</p>
            <div className="reading-copy text-sm leading-relaxed text-foreground">
              <ReadingMarkdown>{followUpReading.answer}</ReadingMarkdown>
            </div>
            <div className="reading-copy border-t border-border/50 pt-2 text-sm leading-relaxed text-muted-foreground">
              <ReadingMarkdown>{followUpReading.reading}</ReadingMarkdown>
            </div>
          </div>
        ) : null}
      </details>
    </div>
  );
}

export const NativeReadingDisplay = memo(function NativeReadingDisplay({
  reading,
  isPending,
  error,
  onRetry,
  onContinueTraditional,
  degradedMode = false,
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
    if (isPending) return;
    if (!reading || !completionId || completionReported) return;
    setCompletionReported(true);
    void reportCompletion(completionId, {
      analytics: { spreadId, cardCount: drawnCards.length },
    });
    trackEvent("native_reading_viewed", { spreadId });
  }, [reading, isPending, completionId, completionReported, spreadId, drawnCards.length]);

  if (isPending) {
    return <ReadingPreparation />;
  }

  if (error) {
    return (
      <Alert className="border-destructive/30 bg-destructive/10" data-testid="reading-error">
        <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-destructive" aria-hidden="true" />
        <AlertDescription className="mt-0.5 space-y-3 text-destructive">
          <span className="block">{error}</span>
          <div className="flex flex-wrap gap-2">
            {onRetry && (
              <Button type="button" variant="outline" size="sm" onClick={onRetry} className="rounded-full">
                Try again
              </Button>
            )}
            {onContinueTraditional && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onContinueTraditional}
                className="rounded-full"
                data-testid="continue-traditional-reading"
              >
                Continue with a traditional reading
              </Button>
            )}
          </div>
        </AlertDescription>
      </Alert>
    );
  }

  if (!reading) return null;

  return (
    <div className="reading-crossfade-in space-y-4 sm:space-y-6" data-testid="native-reading">
      {degradedMode && (
        <Alert className="mx-auto max-w-[48rem] border-primary/30 bg-card/70" data-testid="degraded-reading-notice">
          <AlertDescription className="flex flex-col gap-3 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>
              Question-specific understanding is temporarily unavailable. This is a traditional,
              question-independent reading based only on the drawn cards.
            </span>
            {onRetry && (
              <Button type="button" variant="outline" size="sm" onClick={onRetry} className="shrink-0 rounded-full">
                Try again
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}
      <article className="reading-surface mx-auto max-w-[48rem] space-y-5 px-3 py-4 sm:space-y-8 sm:px-8 sm:py-8">
        <AnswerSection testId="native-answer">
          <ReadingMarkdown>{reading.answer}</ReadingMarkdown>
        </AnswerSection>

        <section aria-label="Your reading" className="border-t border-border/40 pt-4 sm:pt-6">
          <div className="rr-mask reading-copy text-[1rem] text-foreground/90" data-testid="native-reading-body">
            <ReadingMarkdown>{reading.reading}</ReadingMarkdown>
          </div>
        </section>
      </article>

      <div className="mx-auto max-w-[48rem] space-y-3">
        <ReadingActions
          spreadId={spreadId}
          question={question}
          drawn={drawnCards}
          significatorPreference={significatorPreference}
          reading={{
            answer: reading.answer,
            reading: reading.reading,
            narrativeSource: reading.narrativeSource,
            answerSource: reading.answerSource,
            explanationSource: reading.explanationSource,
            narrativeFallbackReason: reading.narrativeFallbackReason,
          }}
          technical={reading.technical}
          analysis={reading.plan.analysis}
          plan={reading.plan}
          facts={reading.facts}
          relationGraph={reading.relationGraph}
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
              Adjust the area or question type if the automatic reading missed your intent. The same cards are re-read.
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
          <div className="rr-mask mt-3 space-y-2">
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
