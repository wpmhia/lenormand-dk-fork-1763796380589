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
import type { SignificatorPreference } from "@/lib/significator";
import type { SpreadId } from "@/lib/spread-definitions";
import type { ModelReading } from "@/lib/interpretation/types";

interface NativeReadingDisplayProps {
  reading: ModelReading | null;
  isPending: boolean;
  error: string | null;
  onRetry?: () => void;
  followUpReading: ModelReading | null;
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
  showFollowUp?: boolean;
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
  showFollowUp = true,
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
          </div>
        </AlertDescription>
      </Alert>
    );
  }

  if (!reading) return null;

  return (
    <div className="reading-crossfade-in space-y-4 sm:space-y-6" data-testid="native-reading">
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
          reading={{ answer: reading.answer, reading: reading.reading }}
          technical={reading.technical}
        />
        {showFollowUp ? (
          <FollowUpBlock
            followUpReading={followUpReading}
            followUpPending={followUpPending}
            followUpError={followUpError}
            onRetryFollowUp={onRetryFollowUp}
            followUpHistory={followUpHistory}
            onFollowUp={onFollowUp}
          />
        ) : null}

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
