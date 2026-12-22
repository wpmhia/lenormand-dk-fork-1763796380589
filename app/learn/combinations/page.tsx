"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, BookOpen, Info, RefreshCw, Shuffle } from "lucide-react";
import { CardImage } from "@/components/CardImage";
import { CardArtworkButton } from "@/components/CardArtworkButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BreadcrumbNav } from "@/components/BreadcrumbNav";
import { BackLink } from "@/components/BackLink";
import { BackToTop } from "@/components/BackToTop";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { getCardFaceUrl } from "@/lib/card-assets";
import {
  COMBINATION_CONTEXTS,
  getCombinationReading,
} from "@/lib/learn/combinations";

const ALL_CARD_IDS = CARD_CATALOG.map((card) => card.id);

function CardMeaningPanel({ cardId }: { cardId: number }) {
  const card = CARD_CATALOG.find((item) => item.id === cardId);
  if (!card) return null;
  return (
    <div className="rounded-xl border border-border/60 bg-card/45 p-4">
      <div className="mb-3 flex gap-4">
        <CardArtworkButton
          card={{ id: card.id, name: card.name }}
          cards={CARD_CATALOG.map((item) => ({ id: item.id, name: item.name }))}
          className="block w-20 shrink-0 overflow-hidden rounded-[3px]"
        >
          <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[3px] border border-primary/30 bg-midnight">
            <CardImage
              src={getCardFaceUrl(card.id)}
              alt={`${card.name} Lenormand card, number ${card.id}`}
              fill
              className="object-contain"
              sizes="80px"
            />
          </div>
        </CardArtworkButton>
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-primary/80">
            Card #{card.id}
          </p>
          <h3 className="font-display text-2xl font-medium text-foreground">
            {card.name}
          </h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {card.keywords.map((keyword) => (
              <Badge key={keyword} variant="outline" className="text-[10px]">
                {keyword}
              </Badge>
            ))}
          </div>
        </div>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {card.uprightMeaning}
      </p>
      {card.meaning.secondaryMeanings?.length ? (
        <div className="mt-3 border-t border-border/50 pt-3">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.14em] text-primary/80">
            Secondary or contextual readings
          </p>
          <ul className="list-inside list-disc space-y-1 text-xs leading-relaxed text-muted-foreground">
            {card.meaning.secondaryMeanings.map((secondary) => (
              <li key={secondary}>{secondary}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <Link
        href={`/learn/card-meanings/${card.id}`}
        className="focus-ring mt-3 inline-flex items-center gap-1.5 rounded-sm text-xs text-primary underline-offset-4 hover:underline"
      >
        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
        Study {card.name}
      </Link>
    </div>
  );
}

export default function CombinationsPage() {
  const [firstId, setFirstId] = useState(10);
  const [secondId, setSecondId] = useState(33);
  const [contextId, setContextId] = useState("general");

  const reading = useMemo(
    () => getCombinationReading(firstId, secondId, contextId),
    [firstId, secondId, contextId],
  );

  const swap = () => {
    setFirstId(secondId);
    setSecondId(firstId);
  };

  const randomize = () => {
    const shuffled = [...ALL_CARD_IDS].sort(() => Math.random() - 0.5);
    setFirstId(shuffled[0]!);
    setSecondId(shuffled[1]!);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border/60 bg-card/30">
        <div className="container-narrow py-3">
          <BreadcrumbNav
            items={[
              { name: "Home", url: "/" },
              { name: "Learn", url: "/learn" },
              { name: "Combination Explorer", url: "/learn/combinations" },
            ]}
          />
        </div>
      </div>

      <div className="container-narrow py-6 md:py-8">
        <header className="mb-6 border-b border-border/60 pb-5">
          <BackLink href="/learn" className="mb-1.5">
            Back to Course
          </BackLink>
          <p className="section-kicker mb-1.5">Interactive study tool</p>
          <h1 className="font-display text-3xl font-medium text-foreground sm:text-4xl">
            Combination Explorer
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Choose two cards and a context, then reverse their order. The
            ordered relationship comes from the same native engine used in
            readings; no AI request is made.
          </p>
        </header>

        <Card className="mb-6 border-border/60 bg-card/45 shadow-none">
          <CardContent className="space-y-4 p-4 sm:p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="combination-first"
                  className="mb-1.5 block text-xs font-medium text-foreground"
                >
                  First card (left)
                </label>
                <select
                  id="combination-first"
                  value={firstId}
                  onChange={(event) => setFirstId(Number(event.target.value))}
                  className="form-control h-11 w-full text-sm"
                >
                  {CARD_CATALOG.map((card) => (
                    <option
                      key={card.id}
                      value={card.id}
                      disabled={card.id === secondId}
                    >
                      {String(card.id).padStart(2, "0")} · {card.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="combination-second"
                  className="mb-1.5 block text-xs font-medium text-foreground"
                >
                  Second card (right)
                </label>
                <select
                  id="combination-second"
                  value={secondId}
                  onChange={(event) => setSecondId(Number(event.target.value))}
                  className="form-control h-11 w-full text-sm"
                >
                  {CARD_CATALOG.map((card) => (
                    <option
                      key={card.id}
                      value={card.id}
                      disabled={card.id === firstId}
                    >
                      {String(card.id).padStart(2, "0")} · {card.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <div>
                <label
                  htmlFor="combination-context"
                  className="mb-1.5 block text-xs font-medium text-foreground"
                >
                  Life context
                </label>
                <select
                  id="combination-context"
                  value={contextId}
                  onChange={(event) => setContextId(event.target.value)}
                  className="form-control h-11 w-full text-sm"
                >
                  {COMBINATION_CONTEXTS.map((context) => (
                    <option key={context.id} value={context.id}>
                      {context.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <Button
                  type="button"
                  variant="outline"
                  onClick={swap}
                  className="gap-2"
                >
                  <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                  Reverse order
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={randomize}
                  className="gap-2"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Random pair
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {reading ? (
          <div className="space-y-6" aria-live="polite">
            <section aria-label="Selected cards and core meanings">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-medium text-foreground">
                  {reading.first.name} + {reading.second.name}
                </h2>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={swap}
                  className="gap-1.5 rounded-full"
                >
                  <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                  Show {reading.second.name} + {reading.first.name}
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <CardMeaningPanel cardId={reading.first.id} />
                <CardMeaningPanel cardId={reading.second.id} />
              </div>
            </section>

            <section aria-label="Ordered contextual interpretation">
              <Card className="border-primary/25 bg-primary/5 shadow-none">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="section-kicker mb-0">Native engine reading</p>
                    <Badge variant="outline">{reading.relationLabel}</Badge>
                    <Badge variant="secondary">{reading.directionLabel}</Badge>
                  </div>
                  <CardTitle className="text-xl">
                    {reading.first.name} → {reading.second.name}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Context: {reading.context.label}
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-base leading-relaxed text-foreground/90">
                    {reading.interpretation}
                  </p>
                  <div className="rounded-lg border border-border/60 bg-card/55 p-4">
                    <p className="mb-1 text-xs font-medium uppercase tracking-[0.14em] text-primary/80">
                      If the order is reversed
                    </p>
                    <p className="text-sm font-medium text-foreground">
                      {reading.second.name} → {reading.first.name}:{" "}
                      {reading.reversed.relationLabel} ·{" "}
                      {reading.reversed.directionLabel}
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                      {reading.reversed.interpretation}
                    </p>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {reading.reversed.differs
                        ? "The order changes the relationship or emphasis in this context."
                        : "This pair keeps the same relationship class in this context, though the wording still begins from the other card."}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </section>

            {reading.knowledgeBank ? (
              <section aria-label="Native knowledge bank note">
                <Card className="border-border/60 bg-card/45 shadow-none">
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="section-kicker mb-0">Reference note</p>
                      <Badge variant="secondary">
                        Lenormand.dk original contextual interpretation
                      </Badge>
                    </div>
                    <CardTitle className="text-lg">
                      Native knowledge bank: {reading.knowledgeBank.firstCard.name}{" "}
                      + {reading.knowledgeBank.secondCard.name}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {reading.knowledgeBank.text}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground/85">
                      This note is original Lenormand.dk contextual writing, not
                      source-reviewed historical doctrine. The bank stores each
                      pair once with the lower card number first
                      ({reading.knowledgeBank.firstCard.id} +{" "}
                      {reading.knowledgeBank.secondCard.id}), so it is a
                      reference note rather than a directed reading. Ordered
                      emphasis above comes from the engine&apos;s relationship
                      logic.
                    </p>
                  </CardContent>
                </Card>
              </section>
            ) : null}

            <section aria-label="Method note">
              <Card className="border-border/60 bg-muted/30 shadow-none">
                <CardContent className="flex items-start gap-3 p-4 text-sm text-muted-foreground">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <p className="leading-relaxed">
                    The relationship class is calculated from the directed card
                    order and reviewed core concepts; the contextual wording is
                    built from the same native interpretation functions used in
                    readings. Nothing here is sent to an AI provider. Read more
                    about method and provenance in{" "}
                    <Link
                      href="/learn/card-combinations"
                      className="text-primary underline underline-offset-4 hover:text-primary/80"
                    >
                      Card Combinations
                    </Link>
                    .
                  </p>
                </CardContent>
              </Card>
            </section>
          </div>
        ) : (
          <p className="status-warning text-sm">
            Choose two different cards to explore a combination.
          </p>
        )}
      </div>

      <BackToTop />
    </div>
  );
}
