"use client";

import { useEffect, useRef, useState, memo } from "react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, Check, Copy } from "lucide-react";
import { ReadingMarkdown } from "@/lib/reading-parser";
import { trackEvent } from "@/lib/analytics";
import { reportCompletion } from "@/lib/spread-completion";
import { ReadingActions } from "@/components/reading/ReadingActions";
import { AnswerSection } from "@/components/AnswerSection";
import { ReadingPreparation } from "@/components/ReadingPreparation";
import { CopyForAIButton } from "@/components/CopyForAIButton";
import { copyTextToClipboard } from "@/lib/clipboard";
import { buildFollowUpCopyText } from "@/lib/copy-for-ai";
import { stripRedundantReadingHeading } from "@/lib/reading-presentation";
import {
  READING_ACTION_ICON_CLASS,
  READING_ACTION_ICON_STROKE,
  READING_ICON_BUTTON_CLASS,
} from "@/lib/reading-action-styles";
import type { ReadingCard } from "@/lib/types";
import type { SignificatorPreference } from "@/lib/significator";
import { DEFAULT_SUBJECT_GENDER, type SubjectGender } from "@/lib/subject-gender";
import type { SpreadId } from "@/lib/spread-definitions";
import type { FollowUpExchange, ModelReading } from "@/lib/interpretation/types";

type FollowUpHistoryEntry =
  | { role: "user" | "assistant"; content: string }
  | { question: string; answer?: string };

interface NativeReadingDisplayProps {
  reading: ModelReading | null;
  isPending: boolean;
  error: string | null;
  onRetry?: () => void;
  followUpPending: boolean;
  followUpError: string | null;
  onRetryFollowUp?: () => void;
  followUpHistory: readonly FollowUpHistoryEntry[];
  onFollowUp: (question: string) => void;
  /** Legacy compatibility for callers that still pass the current follow-up answer separately. */
  followUpReading?: { answer: string; reading?: string } | null;
  spreadId: SpreadId;
  question: string;
  drawnCards: ReadingCard[];
  significatorPreference: SignificatorPreference;
  subjectGender?: SubjectGender;
  completionId?: string | null;
  showFollowUp?: boolean;
}

interface DisplayFollowUp {
  question: string;
  answer: string | null;
}

function normalizeFollowUps(
  history: readonly FollowUpHistoryEntry[],
  legacyAnswer: string | null,
  pending: boolean,
): DisplayFollowUp[] {
  const items: DisplayFollowUp[] = [];
  let pendingQuestion: string | null = null;

  for (const entry of history) {
    if (!entry || typeof entry !== "object") continue;
    if ("question" in entry) {
      const question = typeof entry.question === "string" ? entry.question.trim() : "";
      const answer = typeof entry.answer === "string" ? entry.answer.trim() : "";
      if (question || answer) items.push({ question, answer: answer || null });
      continue;
    }
    if (!("role" in entry)) continue;
    const content = typeof entry.content === "string" ? entry.content.trim() : "";
    if (!content) continue;
    if (entry.role === "user") {
      if (pendingQuestion) items.push({ question: pendingQuestion, answer: null });
      pendingQuestion = content;
    } else if (entry.role === "assistant") {
      if (pendingQuestion) {
        items.push({ question: pendingQuestion, answer: content });
        pendingQuestion = null;
      } else {
        items.push({ question: "", answer: content });
      }
    }
  }

  if (pendingQuestion) {
    if (
      !pending &&
      legacyAnswer &&
      items.every((item) => item.answer !== legacyAnswer)
    ) {
      items.push({ question: pendingQuestion, answer: legacyAnswer });
    } else {
      items.push({ question: pendingQuestion, answer: null });
    }
  } else if (!pending && legacyAnswer && items.length === 0) {
    items.push({ question: "", answer: legacyAnswer });
  }

  return items;
}

function FollowUpActions({
  spreadId,
  originalQuestion,
  drawnCards,
  significatorPreference,
  subjectGender,
  previousFollowUps,
  followUp,
  mainReading,
}: {
  spreadId: SpreadId;
  originalQuestion: string;
  drawnCards: ReadingCard[];
  significatorPreference: SignificatorPreference;
  subjectGender: SubjectGender;
  previousFollowUps: FollowUpExchange[];
  followUp: FollowUpExchange;
  mainReading: { answer: string; reading: string };
}) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(buildFollowUpCopyText(followUp.question, followUp.answer));
    setCopyStatus(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyStatus("idle"), 2200);
  };

  return (
    <div className="flex flex-wrap items-center justify-end gap-0.5" data-testid="follow-up-actions">
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy follow-up answer"
        title={copyStatus === "copied" ? "Copied" : "Copy follow-up answer"}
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
        question={originalQuestion}
        drawn={drawnCards}
        significatorPreference={significatorPreference}
        subjectGender={subjectGender}
        previousFollowUps={previousFollowUps}
        currentFollowUp={followUp}
        modelReading={mainReading}
        compact
      />
      <span className="sr-only" role="status" aria-live="polite">
        {copyStatus === "copied"
          ? "Follow-up question and answer copied to the clipboard."
          : copyStatus === "failed"
            ? "Your browser blocked clipboard access. Copy the follow-up manually."
            : ""}
      </span>
      {copyStatus === "failed" ? (
        <p className="basis-full text-right text-xs text-muted-foreground" role="status">
          Your browser blocked clipboard access. Copy the follow-up manually.
        </p>
      ) : null}
    </div>
  );
}

function FollowUpBlock({
  followUpReading,
  followUpPending,
  followUpError,
  onRetryFollowUp,
  followUpHistory,
  onFollowUp,
  spreadId,
  originalQuestion,
  drawnCards,
  significatorPreference,
  subjectGender,
  mainReading,
}: Pick<
  NativeReadingDisplayProps,
  | "followUpReading"
  | "followUpPending"
  | "followUpError"
  | "onRetryFollowUp"
  | "followUpHistory"
  | "onFollowUp"
  | "spreadId"
  | "drawnCards"
  | "significatorPreference"
> & {
  originalQuestion: string;
  subjectGender: SubjectGender;
  mainReading: { answer: string; reading: string };
}) {
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const entries = normalizeFollowUps(followUpHistory, followUpReading?.answer ?? null, followUpPending);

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
        {entries.length > 0 && (
          <div className="rr-mask mt-4 space-y-4 border-t border-border/50 pt-3">
            {entries.map((entry, index) => {
              const previousFollowUps: FollowUpExchange[] = entries
                .slice(0, index)
                .filter((item): item is DisplayFollowUp & { answer: string } =>
                  Boolean(item.question && item.answer),
                )
                .map((item) => ({ question: item.question, answer: item.answer }));
              return (
                <article
                  key={`${index}-${entry.question}`}
                  className="space-y-2"
                  data-testid={entry.answer ? "follow-up-answer" : "follow-up-pending-question"}
                >
                  {entry.question ? (
                    <div data-testid="follow-up-question">
                      <p className="text-xs font-medium text-primary">Follow-up question</p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">{entry.question}</p>
                    </div>
                  ) : null}
                  {entry.answer ? (
                    <div className="space-y-2 rounded-xl border border-selected-border/40 bg-selected/35 px-4 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-xs font-medium text-primary">Follow-up answer</p>
                        <FollowUpActions
                          spreadId={spreadId}
                          originalQuestion={originalQuestion}
                          drawnCards={drawnCards}
                          significatorPreference={significatorPreference}
                          subjectGender={subjectGender}
                          previousFollowUps={previousFollowUps}
                          followUp={{ question: entry.question, answer: entry.answer }}
                          mainReading={mainReading}
                        />
                      </div>
                      <div className="reading-copy text-sm leading-relaxed text-foreground">
                        <ReadingMarkdown>{entry.answer}</ReadingMarkdown>
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
        {followUpPending ? (
          <div className="mt-3" data-testid="follow-up-preparing">
            <ReadingPreparation />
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
  followUpPending,
  followUpError,
  onRetryFollowUp,
  followUpHistory,
  onFollowUp,
  followUpReading = null,
  spreadId,
  question,
  drawnCards,
  significatorPreference,
  subjectGender = DEFAULT_SUBJECT_GENDER,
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

  const readingBody = stripRedundantReadingHeading(reading.reading);
  const mainReading = { answer: reading.answer, reading: readingBody };

  return (
    <div className="reading-crossfade-in space-y-4 sm:space-y-6" data-testid="native-reading">
      <article className="reading-surface mx-auto max-w-[48rem] space-y-5 px-3 py-4 sm:space-y-8 sm:px-8 sm:py-8">
        <AnswerSection testId="native-answer">
          <ReadingMarkdown>{reading.answer}</ReadingMarkdown>
        </AnswerSection>

        <AnswerSection
          heading="Your reading"
          testId="native-reading-body"
          className="border-t border-border/40 pt-4 sm:pt-6"
        >
          <ReadingMarkdown>{readingBody}</ReadingMarkdown>
        </AnswerSection>
      </article>

      <div className="mx-auto max-w-[48rem] space-y-3">
        <ReadingActions
          spreadId={spreadId}
          question={question}
          drawn={drawnCards}
          significatorPreference={significatorPreference}
          subjectGender={subjectGender}
          reading={mainReading}
        />
        {showFollowUp ? (
          <FollowUpBlock
            followUpReading={followUpReading}
            followUpPending={followUpPending}
            followUpError={followUpError}
            onRetryFollowUp={onRetryFollowUp}
            followUpHistory={followUpHistory}
            onFollowUp={onFollowUp}
            spreadId={spreadId}
            originalQuestion={question}
            drawnCards={drawnCards}
            significatorPreference={significatorPreference}
            subjectGender={subjectGender}
            mainReading={mainReading}
          />
        ) : null}
      </div>
    </div>
  );
});
