"use client";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowRight } from "lucide-react";
import { SpreadSelect, Spread } from "./SpreadSelect";
import { MethodToggle } from "./MethodToggle";
import type { QuestionIntent, QuestionSubject } from "@/lib/interpretation/schema";

const SUGGESTED_QUESTIONS = [
  "What happens next?",
  "What does this connection show?",
  "What do the cards show about work?",
];

interface ReadingSetupProps {
  question: string;
  onQuestionChange: (question: string) => void;
  /** Manual subject/intent override, used when automatic recognition cannot read the question. */
  focus?: { subject: QuestionSubject; intent: QuestionIntent } | null;
  onFocusChange?: (focus: { subject: QuestionSubject; intent: QuestionIntent } | null) => void;
  recognition?: { subject: string | null; intent: string | null; understood: boolean } | null;
  spread: Spread;
  onSpreadChange: (spread: Spread) => void;
  method: "virtual" | "physical" | null;
  onMethodChange: (method: "virtual" | "physical") => void;
  onContinue: () => void;
  disabled?: boolean;
  isLoading?: boolean;
}

const FOCUS_SUBJECTS = [
  ["love", "Love & relationships"],
  ["marriage", "Marriage & commitment"],
  ["career", "Work & career"],
  ["money", "Money"],
  ["family", "Family"],
  ["friendship", "Friendship"],
  ["health", "Health"],
  ["housing", "Home & housing"],
  ["decisions", "A decision"],
  ["general", "Something else"],
];

const FOCUS_INTENTS = [
  ["yes-no", "Will it happen?"],
  ["current", "What is the situation now?"],
  ["future", "Where is it going?"],
  ["obstacles", "What is in the way?"],
  ["opportunities", "Where is the opening?"],
  ["advice", "What should I do?"],
  ["decision", "Which way should I go?"],
  ["timing", "When?"],
  ["general", "A general reading"],
];

export function ReadingSetup({
  question,
  onQuestionChange,
  focus,
  onFocusChange,
  recognition,
  spread,
  onSpreadChange,
  method,
  onMethodChange,
  onContinue,
  disabled = false,
  isLoading = false,
}: ReadingSetupProps) {
  const charCount = question.length;

  return (
    <section className="space-y-5" aria-label="Reading setup">
      {/* Reading focus: automatic recognition with a manual override */}
      {onFocusChange && (
        <div className="space-y-2 rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-foreground">Reading focus</span>
            {focus && (
              <button
                type="button"
                onClick={() => onFocusChange(null)}
                className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
              >
                Use automatic recognition
              </button>
            )}
          </div>
          {recognition && !focus && (
            <p className="text-xs text-muted-foreground">
              {recognition.understood
                ? `Detected: ${recognition.subject ?? "a general subject"}, ${recognition.intent ?? "a general question"}.`
                : "This question could not be classified automatically. Choose the focus below, or read the general reading."}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-muted-foreground">
              Subject
              <select
                value={focus?.subject ?? ""}
                onChange={(event) =>
                  onFocusChange({
                    subject: event.target.value as QuestionSubject,
                    intent: focus?.intent ?? "general",
                  })
                }
                className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Automatic</option>
                {FOCUS_SUBJECTS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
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
                    subject: focus?.subject ?? "general",
                    intent: event.target.value as QuestionIntent,
                  })
                }
                className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Automatic</option>
                {FOCUS_INTENTS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {/* Question Input */}
      <div className="space-y-2">
        <label htmlFor="question" className="text-sm font-medium text-foreground">
          Your Question
        </label>
        <Textarea
          id="question"
          value={question}
          onChange={(e) => {
            onQuestionChange(e.target.value);
          }}
          placeholder="What would you like to know?"
          className="min-h-[88px] resize-none rounded-md border-border bg-background text-foreground transition-[border-color,box-shadow] duration-200 placeholder:text-muted-foreground focus:border-primary focus:shadow-elevation-2 focus:ring-2 focus:ring-primary/20"
          maxLength={500}
          aria-describedby="question-count"
        />
        <div
          id="question-count"
          className="text-right text-xs text-muted-foreground"
          aria-live="polite"
        >
          {charCount}/500 characters
        </div>
      </div>

      {/* Suggested Questions */}
      {question.length === 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Try one</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  onQuestionChange(q);
                }}
                className="max-w-full rounded-full border border-border/80 bg-background/70 px-3 py-1.5 text-left text-xs leading-4 text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted/60 hover:text-foreground"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Spread Selection */}
      <SpreadSelect
        value={spread}
        onChange={onSpreadChange}
        disabled={disabled}
      />

      {/* Method Selection */}
      <MethodToggle
        value={method}
        onChange={onMethodChange}
        disabled={disabled}
      />

      {/* Primary action */}
      <Button
        onClick={onContinue}
        disabled={isLoading}
        size="lg"
        className="w-full gap-2 text-base"
      >
        Draw the Cards
        <ArrowRight className="h-4 w-4" />
      </Button>
    </section>
  );
}

export type { Spread };
