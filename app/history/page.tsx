"use client";

import { useState, Suspense } from "react";
import { CardImage } from "@/components/CardImage";
import { CardArtworkButton } from "@/components/CardArtworkButton";
import { useReadingHistory } from "@/hooks/useReadingHistory";
import { getCardFaceUrl } from "@/lib/card-assets";
import { Button } from "@/components/ui/button";
import { BackLink } from "@/components/BackLink";
import { AnswerSection } from "@/components/AnswerSection";
import { ReadingMarkdown } from "@/lib/reading-parser";
import { splitSavedReadingInterpretation } from "@/lib/reading-presentation";
import { Trash2, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import Link from "next/link";
import { SavedReading } from "@/lib/types/reading";

function HistoryPageContent() {
  const { readings, isLoading, error, removeReading } = useReadingHistory();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (window.confirm("Are you sure you want to delete this reading?")) {
      setDeletingId(id);
      try {
        await removeReading(id);
      } catch (deleteError) {
        console.error("Failed to delete reading:", deleteError);
      } finally {
        setDeletingId(null);
      }
    }
  };

  const formatDate = (timestamp: number) =>
    new Date(timestamp).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center" role="status" aria-live="polite">
        <div className="text-center">
          <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin text-primary" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">Loading your reading history…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container-narrow py-8 md:py-12">
      <header className="mb-5">
        <BackLink href="/" className="mb-1.5">
          Back
        </BackLink>
        <h1 className="font-display text-3xl font-medium text-foreground">Reading history</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {readings.length === 0
            ? "Readings saved on this device will appear here."
            : `${readings.length} reading${readings.length !== 1 ? "s" : ""} saved on this device`}
        </p>
      </header>

      {error ? (
        <div role="alert" className="status-error mb-4 text-sm">
          {error}
        </div>
      ) : null}

      {readings.length === 0 ? (
        <div className="surface flex flex-col items-center px-6 py-12 text-center">
          <h2 className="font-display text-2xl font-medium text-foreground">No readings yet</h2>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            Start a new Lenormand reading and it will appear here.
          </p>
          <Button asChild className="mt-6 rounded-full">
            <Link href="/read/new">Start a Reading</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {readings.map((reading) => (
            <ReadingItem
              key={reading.id}
              reading={reading}
              isExpanded={expandedId === reading.id}
              onToggleExpand={() => setExpandedId(expandedId === reading.id ? null : reading.id)}
              onDelete={() => handleDelete(reading.id)}
              isDeleting={deletingId === reading.id}
              formatDate={formatDate}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ReadingItem({
  reading,
  isExpanded,
  onToggleExpand,
  onDelete,
  isDeleting,
  formatDate,
}: {
  reading: SavedReading;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onDelete: () => void;
  isDeleting: boolean;
  formatDate: (timestamp: number) => string;
}) {
  return (
    <article className="rr-mask interactive-card" data-selected={isExpanded ? "true" : "false"}>
      <div className="flex items-start gap-2 p-4">
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          className="focus-ring flex min-w-0 flex-1 items-start gap-3 rounded-lg text-left"
        >
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <h3 className="truncate text-[15px] font-medium text-foreground">
                {reading.question || "Untitled Reading"}
              </h3>
              <span className="text-xs text-muted-foreground">
                {reading.spreadType}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">{formatDate(reading.timestamp)}</p>
            {reading.cards.length > 0 && (
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                {reading.cards.slice(0, 5).map((c) => c.name).join(", ")}
                {reading.cards.length > 5 ? ` +${reading.cards.length - 5} more` : ""}
              </p>
            )}
          </div>
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/60 bg-card/50 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground" aria-hidden="true">
            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={isDeleting}
          className="focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive disabled:opacity-45"
          aria-label="Delete reading"
        >
          {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      {isExpanded && (
        <div className="border-t border-border/60 bg-background/35 px-4 py-4">
          <div className="space-y-3">
            {reading.cards.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-medium text-primary">Cards</h4>
                <ul className="grid grid-cols-5 gap-2 sm:grid-cols-9">
                  {reading.cards.map((card, index) => (
                    <li key={`${card.id}-${card.position}-${index}`} className="min-w-0">
                      <CardArtworkButton
                        card={card}
                        cards={reading.cards}
                        className="block w-full rounded-[4px]"
                      >
                        <div className="relative aspect-[2/3] overflow-hidden rounded-[4px] shadow-elevation-1">
                          <CardImage
                            src={getCardFaceUrl(card.id)}
                            alt={`${card.name} Lenormand card`}
                            fill
                            className="object-contain"
                            sizes="(max-width: 640px) 18vw, 90px"
                            loading="lazy"
                          />
                        </div>
                      </CardArtworkButton>
                      <p className="mt-1 truncate text-[10px] text-muted-foreground">{card.name}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {reading.interpretationFull ? (
              <SavedReadingInterpretation full={reading.interpretationFull} />
            ) : (
              <div>
                <h4 className="mb-1 text-xs font-medium text-primary">Card details</h4>
                <p className="text-sm text-muted-foreground">
                  Saved without an interpretation. The question and cards are shown above.
                </p>
              </div>
            )}
            {reading.notes && (
              <div>
                <h4 className="mb-1 text-xs font-medium text-primary">Notes</h4>
                <p className="text-sm text-muted-foreground">{reading.notes}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function SavedReadingInterpretation({ full }: { full: string }) {
  const sections = splitSavedReadingInterpretation(full);

  if (sections.answer || sections.reading) {
    return (
      <div className="space-y-4">
        {sections.answer ? (
          <AnswerSection testId="saved-answer">
            <ReadingMarkdown>{sections.answer}</ReadingMarkdown>
          </AnswerSection>
        ) : null}
        {sections.reading ? (
          <section aria-label="Your reading" className="border-t border-border/40 pt-4">
            <div
              className="rr-mask reading-copy text-[1rem] text-foreground/90"
              data-testid="saved-reading-body"
            >
              <ReadingMarkdown>{sections.reading}</ReadingMarkdown>
            </div>
          </section>
        ) : null}
      </div>
    );
  }

  if (sections.legacy) {
    return (
      <AnswerSection heading="Interpretation" testId="saved-interpretation">
        <ReadingMarkdown>{sections.legacy}</ReadingMarkdown>
      </AnswerSection>
    );
  }

  return null;
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<HistoryLoading />}>
      <HistoryPageContent />
    </Suspense>
  );
}

function HistoryLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center" role="status">
      <div className="text-center">
        <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Loading your reading history…</p>
      </div>
    </div>
  );
}
