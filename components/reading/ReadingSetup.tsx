"use client";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowRight } from "lucide-react";
import { ReaderAskAvatar } from "@/components/ReaderAskAvatar";
import { SpreadSelect, Spread } from "./SpreadSelect";
import { MethodToggle } from "./MethodToggle";
import { primaryActionLabel, resolveDrawingMethod } from "@/lib/reading-flow";

const SUGGESTED_QUESTIONS = [
  "What happens next?",
  "What does this connection show?",
  "What do the cards show about work?",
];

export function ReadingSetupHeading() {
  return (
    <div className="flex items-center gap-3">
      <ReaderAskAvatar />
      <h1 className="font-display text-2xl font-medium leading-tight text-foreground md:text-[2rem]">
        Ask the cards
      </h1>
    </div>
  );
}

interface ReadingSetupProps {
  question: string;
  onQuestionChange: (question: string) => void;
  spread: Spread;
  onSpreadChange: (spread: Spread) => void;
  method: "virtual" | "physical" | null;
  onMethodChange: (method: "virtual" | "physical") => void;
  onContinue: () => void;
  disabled?: boolean;
  isLoading?: boolean;
}

export function ReadingSetup({
  question,
  onQuestionChange,
  spread,
  onSpreadChange,
  method,
  onMethodChange,
  onContinue,
  disabled = false,
  isLoading = false,
}: ReadingSetupProps) {
  const charCount = question.length;
  const selectedMethod = resolveDrawingMethod(method);
  const actionLabel = primaryActionLabel(selectedMethod);

  return (
    <section className="reading-surface space-y-4" aria-label="Reading setup">
      <div className="relative">
        <label htmlFor="question" className="sr-only">
          Your Question
        </label>
        <Textarea
          id="question"
          value={question}
          onChange={(event) => onQuestionChange(event.target.value)}
          placeholder="What would you like to know?"
          className="rr-mask min-h-[104px] resize-none rounded-xl border-border/80 bg-card/60 pb-7 pr-16 text-[15px] leading-relaxed placeholder:text-muted-foreground/80"
          data-rr-is-password="true"
          maxLength={500}
          aria-describedby="question-count"
        />
        <span
          id="question-count"
          className="pointer-events-none absolute bottom-2.5 right-3 text-[10px] tabular-nums text-muted-foreground/75"
          aria-live="polite"
        >
          {charCount}/500
        </span>
      </div>

      {question.length === 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Example questions">
            {SUGGESTED_QUESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => onQuestionChange(suggestion)}
                className="focus-ring max-w-full rounded-full border border-border/70 bg-card/40 px-3.5 py-2 text-left text-xs leading-4 text-muted-foreground transition-colors hover:border-selected-border/50 hover:bg-accent hover:text-foreground"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <SpreadSelect value={spread} onChange={onSpreadChange} disabled={disabled} />
        <MethodToggle value={method} onChange={onMethodChange} disabled={disabled} />
      </div>

      <div className="border-t border-border/40 pt-3.5">
        <Button
          type="button"
          onClick={onContinue}
          disabled={isLoading}
          size="lg"
          data-testid="reading-continue"
          className="w-full gap-2 rounded-full text-sm font-medium"
        >
          {actionLabel}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}

export type { Spread };
