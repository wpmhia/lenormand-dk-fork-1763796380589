"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card as CardType, ReadingCard } from "@/lib/types";
import { getCardById } from "@/lib/data";
import { Diamond, AlertCircle } from "lucide-react";

interface PhysicalCardInputProps {
  allCards: CardType[];
  targetCount: number;
  onSubmit: (cards: ReadingCard[]) => void;
  isSubmitting?: boolean;
  /** Cards from a previous entry, restored when the user navigates back. */
  initialCards?: ReadingCard[];
}

interface ParsedCardResult {
  cards: ReadingCard[];
  errors: string[];
  warnings: string[];
}

export function PhysicalCardInput({
  allCards,
  targetCount,
  onSubmit,
  isSubmitting = false,
  initialCards,
}: PhysicalCardInputProps) {
  const [input, setInput] = useState(() =>
    (initialCards ?? [])
      .map((card) => getCardById(allCards, card.id)?.name ?? String(card.id))
      .join(", "),
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [parsedCards, setParsedCards] = useState<ReadingCard[]>([]);
  const [truncationWarning, setTruncationWarning] = useState<string | null>(null);
  const truncationTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const parseCards = useCallback((inputValue: string): ParsedCardResult => {
    const trimmed = inputValue.trim();
    if (!trimmed) return { cards: [], errors: [], warnings: [] };

    const inputs = trimmed
      .split(/[,;\s\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const cards: ReadingCard[] = [];
    const errors: string[] = [];
    const warnings: string[] = [];
    const seenIds = new Set<number>();
    const unmatched: string[] = [];

    inputs.forEach((cardInput, i) => {
      let card: CardType | undefined;

      // Try number first
      const isNumericInput = /^\d+$/.test(cardInput);
      const num = isNumericInput ? Number(cardInput) : NaN;
      if (isNumericInput) {
        if (num < 1 || num > 36) {
          errors.push(`"${cardInput}" is not valid (must be 1-36)`);
          return;
        }
        card = allCards.find((c) => c.id === num);
      }

      // Try name/keywords
      if (!card) {
        card = allCards.find(
          (c) =>
            c.name.toLowerCase() === cardInput.toLowerCase() ||
            c.keywords.some((k) => k.toLowerCase() === cardInput.toLowerCase())
        );
      }

      if (card) {
        if (seenIds.has(card.id)) {
          warnings.push(`"${cardInput}" is a duplicate of ${card.name}`);
          return;
        }
        seenIds.add(card.id);
        cards.push({ id: card.id, position: i });
      } else {
        unmatched.push(cardInput);
      }
    });

    if (unmatched.length > 0) {
      warnings.push(`Unrecognized: ${unmatched.join(", ")}`);
    }

    return { cards, errors, warnings };
  }, [allCards]);

  // Parse on input change
  useEffect(() => {
    const result = parseCards(input);
    setParsedCards(result.cards);
    setErrors(result.errors);
    setWarnings(result.warnings);
  }, [input, parseCards]);

  // Keyboard shortcut: Ctrl+Enter to submit
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (parsedCards.length === targetCount && !isSubmitting) {
          onSubmit(parsedCards);
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [parsedCards, targetCount, isSubmitting, onSubmit]);

  // Cleanup truncation warning timeout on unmount
  useEffect(() => {
    return () => {
      if (truncationTimeoutRef.current) {
        clearTimeout(truncationTimeoutRef.current);
      }
    };
  }, []);

  const isComplete = parsedCards.length === targetCount;
  const hasErrors = errors.length > 0;

  // Get full card data for chips
  const cardChips = useMemo(() => {
    return parsedCards.map((card) => ({
      ...card,
      fullCard: getCardById(allCards, card.id),
    }));
  }, [parsedCards, allCards]);

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label htmlFor="physical-cards" className="text-sm font-medium text-foreground">
            Enter your cards
          </Label>
          <div className="flex items-center gap-2">
            <span
              className={`text-sm font-medium ${
                isComplete
                  ? "text-green-600 dark:text-green-400"
                  : "text-muted-foreground"
              }`}
            >
              {parsedCards.length} / {targetCount} cards
            </span>
            {isComplete && (
              <span
                className="h-2 w-2 rounded-full bg-green-500"
                aria-hidden="true"
              />
            )}
          </div>
        </div>

        <Textarea
          id="physical-cards"
          inputMode="text"
          autoCapitalize="words"
          autoCorrect="off"
          spellCheck={false}
          value={input}
          onChange={(e) => {
            const newValue = e.target.value;
            // Prevent entering more cards than needed
            const inputs = newValue
              .split(/[,;\s\n]+/)
              .map((s) => s.trim())
              .filter((s) => s.length > 0);
            if (inputs.length > targetCount) {
              const truncated = inputs.slice(0, targetCount).join(", ");
              const removedCount = inputs.length - targetCount;
              setInput(truncated);
              setTruncationWarning(
                `${removedCount} card${removedCount > 1 ? 's' : ''} removed. Maximum ${targetCount} cards allowed for this spread.`
              );
              // Clear previous timeout and set new one
              if (truncationTimeoutRef.current) {
                clearTimeout(truncationTimeoutRef.current);
              }
              truncationTimeoutRef.current = setTimeout(() => setTruncationWarning(null), 5000);
            } else {
              setInput(newValue);
              setTruncationWarning(null);
            }
          }}
          placeholder={`Enter ${targetCount} card numbers or names\n\nExamples:\n1, 5, 12\nRider, Clover, Ship\nBirds, 20, Cross`}
          className={`min-h-[120px] resize-none rounded-xl border-border/80 bg-card/60 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-primary/20 ${
            hasErrors ? "border-destructive focus:border-destructive" : ""
          }`}
          rows={4}
          aria-invalid={hasErrors}
        />

        {/* Live Card Chips */}
        {cardChips.length > 0 && (
          <div className="flex flex-wrap gap-2" aria-live="polite">
            {cardChips.map((card, index) => (
              <div
                key={`${card.id}-${index}`}
                className="inline-flex items-center gap-1 rounded-md border border-primary/20 bg-primary/10 px-2 py-1 text-sm font-medium text-primary"
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary/20 text-xs font-bold">
                  {card.id}
                </span>
                {card.fullCard?.name || "Unknown"}
              </div>
            ))}
          </div>
        )}

        {/* Truncation Warning */}
        {truncationWarning && (
          <Alert variant="default" className="border-amber-500/20 bg-amber-500/10">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-amber-700">
              {truncationWarning}
            </AlertDescription>
          </Alert>
        )}

        {/* Error Messages - Prominent Alert */}
        {errors.length > 0 && (
          <Alert variant="destructive" className="border-destructive/20 bg-destructive/5">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <ul className="list-disc pl-4 text-sm">
                {errors.map((error, i) => (
                  <li key={`error-${i}`}>{error}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {/* Warning Messages */}
        {warnings.length > 0 && (
          <div className="space-y-1">
            {warnings.map((warning, i) => (
              <p
                key={`warning-${i}`}
                className="text-xs text-amber-700 dark:text-amber-300"
                role="alert"
              >
                {warning}
              </p>
            ))}
          </div>
        )}

        {/* Help Text */}
        <p className="text-xs leading-relaxed text-muted-foreground">
          Use numbers (1–36) or card names, separated by commas or spaces — for example “Rider, Clover, Ship”.
        </p>
      </div>

      <Button
        onClick={() => onSubmit(parsedCards)}
        disabled={!isComplete || isSubmitting}
        className="w-full rounded-full"
        size="lg"
      >
        {isSubmitting ? (
          <>
            <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            Starting...
          </>
        ) : (
          <>
            <Diamond className="mr-2 h-4 w-4" />
            Start Reading
          </>
        )}
      </Button>
    </div>
  );
}
