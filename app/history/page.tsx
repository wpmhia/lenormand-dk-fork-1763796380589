"use client";

import { useState, Suspense } from "react";
import { useReadingHistory } from "@/hooks/useReadingHistory";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Trash2, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import Link from "next/link";
import { SavedReading } from "@/lib/types/reading";

function HistoryPageContent() {
  const { readings, isLoading, removeReading } = useReadingHistory();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (window.confirm("Are you sure you want to delete this reading?")) {
      setDeletingId(id);
      try {
        await removeReading(id);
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
      <header className="mb-7 border-b border-border/60 pb-6">
        <Link
          href="/"
          className="focus-ring mb-4 inline-flex items-center gap-2 rounded-full text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back
        </Link>
        <p className="section-kicker mb-1.5">Saved readings</p>
        <h1 className="font-display text-3xl font-medium text-foreground">Reading history</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {readings.length === 0
            ? "Readings saved on this device will appear here."
            : `${readings.length} reading${readings.length !== 1 ? "s" : ""} saved on this device`}
        </p>
      </header>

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
    <article className="interactive-card" data-selected={isExpanded ? "true" : "false"}>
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
              <span className="rounded-full border border-border/60 bg-card/60 px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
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
            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                {reading.interpretationFull ? "Interpretation" : "Card details"}
              </h4>
              {reading.interpretationFull ? (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                  {reading.interpretationFull}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Saved without an interpretation. The question and cards are shown above.
                </p>
              )}
            </div>
            {reading.notes && (
              <div>
                <h4 className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-primary">Notes</h4>
                <p className="text-sm text-muted-foreground">{reading.notes}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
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
