"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { trackEvent } from "@/lib/analytics";
import { reportCompletion } from "@/lib/spread-completion";
import type { Card as CardType } from "@/lib/types";
import type { ClassicAnalysis } from "@/lib/classic-analysis";
import { CopyForAIButton } from "@/components/CopyForAIButton";
import { ActionInfoTooltip } from "@/components/ActionInfoTooltip";
import type { SignificatorPreference } from "@/lib/significator";

export function ClassicAnalysisView({ analysis }: { analysis: ClassicAnalysis }) {
  return (
    <div className="rr-mask space-y-4" data-testid="classic-analysis">
      <p className="text-sm text-muted-foreground">{analysis.summary}</p>
      <ul className="space-y-2">
        {analysis.cards.map((card) => (
          <li key={card.position} className="text-sm text-foreground">
            <span className="font-semibold">{card.position}. {card.name}</span>
            {card.meaning ? <span className="text-muted-foreground"> — {card.meaning}</span> : null}
          </li>
        ))}
      </ul>
      {(analysis.combinations?.length ?? 0) > 0 && (
        <div className="space-y-2" data-testid="classic-combinations">
          <p className="text-sm font-semibold text-foreground">Combinations</p>
          <ul className="space-y-2">
            {analysis.combinations.map((combo) => (
              <li key={`${combo.fromPosition}-${combo.toPosition}`} className="text-sm text-foreground">
                <span className="font-semibold">
                  {combo.fromPosition}. {combo.fromName} + {combo.toPosition}. {combo.toName}
                </span>
                <span className="text-muted-foreground"> ({combo.tone}, {combo.relation}) — {combo.meaning}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {analysis.geometry.length > 0 && (
        <details className="rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-foreground">Spread geometry</summary>
          <ul className="mt-2 space-y-1 font-mono text-xs text-muted-foreground">
            {analysis.geometry.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-xs text-muted-foreground/80">{analysis.note}</p>
    </div>
  );
}

function shouldTrackCompletion(completionId: string): boolean {
  if (typeof sessionStorage === "undefined") return true;
  const key = `reading_completed_tracked:${completionId}`;
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
  } catch {
    return true;
  }
  return true;
}

export function ClassicAnalysisWithInterpretation({
  analysis,
  onInterpret,
  significatorPreference = "both",
  countCompletion = true,
  completionId = null,
}: {
  analysis: ClassicAnalysis;
  onInterpret: () => void;
  significatorPreference?: SignificatorPreference;
  countCompletion?: boolean;
  completionId?: string | null;
}) {
  const drawn = analysis.cards.map((line, index) => ({ id: line.cardId, position: index }));

  const cardCount = analysis.cards.length;
  const spreadId = analysis.spreadId;
  useEffect(() => {
    if (!completionId || shouldTrackCompletion(completionId)) {
      trackEvent("reading_completed", { spreadId, cardCount });
    }
    if (!countCompletion || !completionId) return;
    void reportCompletion(completionId);
  }, [spreadId, cardCount, countCompletion, completionId]);

  return (
    <>
      <div className="flex flex-col gap-6">
        <CopyForAIButton
          spreadId={spreadId as never}
          question={analysis.question}
          drawn={drawn}
          significatorPreference={significatorPreference}
        />
        <div className="flex items-center justify-center gap-1 pt-1">
          <Button
            variant="outline"
            onClick={() => {
              trackEvent("interpretation_requested", { spreadId: analysis.spreadId });
              onInterpret();
            }}
            className="h-10 text-sm"
          >
            Interpret these cards
          </Button>
          <ActionInfoTooltip
            action="Interpret these cards"
            text="Get a complete Lenormand reading that connects your cards, their combinations and your question into one clear interpretation, generated on your device."
          />
        </div>
      </div>
      <ClassicAnalysisDisclosure analysis={analysis} />
    </>
  );
}

export function ClassicAnalysisDisclosure({ analysis }: { analysis: ClassicAnalysis }) {
  return (
    <details className="group rounded-xl border border-border/60 bg-muted/25 px-4 py-3 open:border-selected-border/50 open:bg-selected/25" data-testid="classic-analysis-disclosure">
      <summary className="focus-ring cursor-pointer select-none rounded-md py-1 text-sm font-medium text-foreground">
        Full traditional card meanings
      </summary>
      <div className="mt-4">
        <ClassicAnalysisView analysis={analysis} />
      </div>
    </details>
  );
}
