"use client";

import { useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Diamond,
  Clock,
  Heart,
  Target,
  BookOpen,
  Grid3X3,
  Crown,
  Users,
  Briefcase,
  ZoomIn,
} from "lucide-react";
import Link from "next/link";
import { CardImage } from "@/components/CardImage";
import { CardArtworkButton } from "@/components/CardArtworkButton";
import { BackLink } from "@/components/BackLink";
import { BreadcrumbNav } from "@/components/BreadcrumbNav";
import { getCardFaceUrl } from "@/lib/card-assets";
import { Card as CardType } from "@/lib/types";
import { SIGNIFICATOR_CARDS } from "@/lib/spreads";
import { getCardTimingKnowledge, TIMING_METHOD_NOTE } from "@/lib/timing";
import { CARD_MEANING_SOURCES, CANONICAL_PAIRS } from "@/lib/card-catalog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  MeaningSection,
  TwoColumnAspects,
  ComboSection,
  ContextualMeaning,
} from "@/components/CardDetailSections";

interface CardDetailClientProps {
  card: CardType;
  allCards: CardType[];
  /** "learn" keeps the learner inside the course while sharing the canonical detail view. */
  variant?: "library" | "learn";
}

export default function CardDetailClient({
  card,
  allCards,
  variant = "library",
}: CardDetailClientProps) {
  const isLearn = variant === "learn";
  const basePath = isLearn ? "/learn/card-meanings" : "/cards";
  const cardsMap = useMemo(
    () => new Map(allCards.map((c) => [c.id, c])),
    [allCards],
  );
  const getCardName = (id: number) => cardsMap.get(id)?.name || `Card ${id}`;

  const previousCardId = card.id > 1 ? card.id - 1 : 36;
  const nextCardId = card.id < 36 ? card.id + 1 : 1;

  const meaning = card.meaning;
  const timing = getCardTimingKnowledge(card.id);
  const meaningSources = CARD_MEANING_SOURCES.filter((source) =>
    meaning.sourceIds?.includes(source.id),
  );

  // Only the canonical registry can supply source-reviewed pairs. The native engine's contextual
  // pair interpretations are explained separately below and never presented as historical doctrine.
  const sourceReviewedCombos = useMemo(
    () =>
      CANONICAL_PAIRS.filter(
        (pair) => pair.firstCardId === card.id || pair.secondCardId === card.id,
      ).map((pair) => ({
        withCardId:
          pair.firstCardId === card.id ? pair.secondCardId : pair.firstCardId,
        meaning: pair.meaning,
      })),
    [card.id],
  );

  const distinctGeneral =
    meaning.general && meaning.general.trim() !== card.uprightMeaning.trim()
      ? meaning.general
      : null;
  const hasSecondaryMeanings = (meaning.secondaryMeanings?.length ?? 0) > 0;
  const hasPositiveNegative =
    (meaning.positive?.length ?? 0) > 0 || (meaning.negative?.length ?? 0) > 0;
  const hasContextualMeanings = Boolean(
    meaning.relationships || meaning.careerFinance,
  );
  const hasAdditionalMeanings = Boolean(
    distinctGeneral ||
      hasSecondaryMeanings ||
      hasPositiveNegative ||
      hasContextualMeanings,
  );

  return (
    <div className={isLearn ? "page-layout educational-layout" : "page-layout"}>
      <div className={isLearn ? "lesson-layout mx-auto max-w-6xl" : "mx-auto max-w-6xl"}>
        {isLearn ? (
          <div className="mb-3">
            <BreadcrumbNav
              items={[
                { name: "Home", url: "/" },
                { name: "Learn", url: "/learn" },
                { name: "Card Meanings", url: "/learn/card-meanings" },
                { name: card.name, url: `/learn/card-meanings/${card.id}` },
              ]}
            />
          </div>
        ) : null}
        <BackLink href={basePath} className="mb-2">
          {isLearn ? "Back to Card Meanings" : "Back to Cards"}
        </BackLink>

        <section className="mb-5 grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start lg:gap-8">
          <div className="mx-auto w-full max-w-[300px] sm:max-w-[340px] lg:mx-0 lg:max-w-[380px]">
            <CardArtworkButton
              card={card}
              cards={allCards}
              className="group block w-full rounded-[6px] text-left"
            >
              <div className="relative aspect-[2/3] overflow-hidden rounded-[6px] border border-primary/25 bg-muted/20 shadow-elevation-4 shadow-primary/10">
                <CardImage
                  src={getCardFaceUrl(card.id)}
                  alt={`${card.name} Lenormand card, number ${card.id}`}
                  fill
                  className="object-contain"
                  sizes="(max-width: 640px) 86vw, (max-width: 1024px) 340px, 380px"
                  priority
                />
                <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full border border-primary/30 bg-background/85 px-2.5 py-1 text-[11px] font-medium text-primary opacity-100 shadow-elevation-2 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100">
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Enlarge
                </span>
              </div>
            </CardArtworkButton>
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="gap-1.5 border-primary/30 bg-primary/10 px-3 py-1 text-primary"
              >
                <Diamond className="h-3.5 w-3.5" aria-hidden="true" />
                Card #{card.id} of 36
              </Badge>
              {card.strength ? (
                <Badge variant="secondary" className="px-3 py-1 text-xs">
                  <Target className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {card.strength} strength
                </Badge>
              ) : null}
            </div>

            <h1 className="font-display text-4xl font-medium leading-tight text-foreground sm:text-5xl">
              {card.name}
            </h1>
            <div className="mt-2 max-w-2xl">
              <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary/80">
                General Meaning
              </h2>
              <p className="text-base leading-relaxed text-foreground/90 sm:text-lg">
                {card.uprightMeaning}
              </p>
            </div>

            <div className="mt-4">
              <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary/80">
                Core keywords
              </h2>
              <div className="flex flex-wrap gap-2">
                {card.keywords.map((keyword, index) => (
                  <Badge
                    key={`${keyword}-${index}`}
                    variant="secondary"
                    className="px-3 py-1 text-sm"
                  >
                    {keyword}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:max-w-xl">
              <div className="rounded-lg border border-border/50 bg-card/35 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary/75">
                  Strength
                </p>
                <p className="mt-1 text-sm text-foreground/90">
                  {card.strength ?? "Not recorded"}
                </p>
              </div>
              <div className="rounded-lg border border-border/50 bg-card/35 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary/75">
                  Grand Tableau
                </p>
                <p className="mt-1 text-sm text-foreground/90">House {card.id}</p>
              </div>
              {timing ? (
                <div className="rounded-lg border border-border/50 bg-card/35 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary/75">
                    School-specific timing
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-foreground/85">
                    {timing.learningLabel}
                  </p>
                </div>
              ) : null}
              <div className="rounded-lg border border-border/50 bg-card/35 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary/75">
                  Review status
                </p>
                <p className="mt-1 text-xs leading-relaxed text-foreground/85">
                  {meaning.reviewStatus ?? "Review status not recorded."}
                </p>
              </div>
            </div>
          </div>
        </section>

        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="mb-4 grid h-11 w-full grid-cols-3 max-sm:text-xs">
            <TabsTrigger value="overview" className="gap-1.5 px-2 sm:gap-2 sm:px-4">
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Overview</span>
            </TabsTrigger>
            <TabsTrigger value="meanings" className="gap-1.5 px-2 sm:gap-2 sm:px-4">
              <Heart className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Meanings</span>
            </TabsTrigger>
            <TabsTrigger value="pairs" className="gap-1.5 px-2 sm:gap-2 sm:px-4">
              <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Pairs</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-0 lesson-flow">
            <section className="rounded-xl border border-border/60 bg-card/40 p-4 sm:p-5">
              <h2 className="flex items-center gap-2 font-display text-xl font-medium text-foreground">
                <Grid3X3 className="h-5 w-5 text-primary" aria-hidden="true" />
                In the Grand Tableau
              </h2>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {(card.id === SIGNIFICATOR_CARDS.anima ||
                  card.id === SIGNIFICATOR_CARDS.animus) && (
                  <div className="rounded-lg border border-primary/30 bg-selected/40 p-3.5">
                    <div className="mb-1.5 flex items-center gap-2">
                      <Crown className="h-4 w-4 text-primary" aria-hidden="true" />
                      <h3 className="text-sm font-semibold text-foreground">
                        Person card / optional focus
                      </h3>
                    </div>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      Man and Woman may be read as person cards or used as an
                      explicitly selected reading focus. Neither card
                      automatically identifies the querent, a partner, or
                      another specific person. Interpret their placement from
                      the actual spread rather than assigning universal
                      past/future meanings to directions.
                    </p>
                  </div>
                )}

                <div className="rounded-lg bg-muted/40 p-3.5">
                  <div className="mb-1.5 flex items-center gap-2">
                    <Grid3X3 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-foreground">
                      Grid position
                    </h3>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Card #{card.id} names <strong>House {card.id}</strong> in
                    the Grand Tableau. In an actual shuffled tableau, any card
                    can occupy this position. When another card lands in this
                    card&apos;s house, its meaning is coloured by{" "}
                    {card.name}&apos;s topic. The houses follow the card order:
                    House 1 (Rider), House 2 (Clover), ..., House 36 (Cross).
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-border/60 bg-card/40 p-4 sm:p-5">
              <h2 className="flex items-center gap-2 font-display text-xl font-medium text-foreground">
                <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
                Sources &amp; references
              </h2>
              {meaningSources.length > 0 ? (
                <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                  {meaningSources.map((source) => (
                    <li key={source.id} className="leading-relaxed">
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
                      >
                        {source.title}
                      </a>
                      <span>: {source.scope}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  No specific source citation is recorded for this card yet.
                </p>
              )}
            </section>

            <p className="status-warning text-xs leading-relaxed">
              These are <strong>base meanings</strong>. In actual Lenormand
              readings, the final meaning comes from combinations, line context,
              houses, and surrounding cards. The surrounding cards decide which
              expression is active.
            </p>
          </TabsContent>

          <TabsContent value="meanings" className="mt-0 lesson-flow">
            {!hasAdditionalMeanings ? (
              <p className="rounded-xl border border-border/60 bg-card/40 p-4 text-sm leading-relaxed text-muted-foreground">
                No additional context-specific meanings have been recorded for{" "}
                {card.name} yet. Its source-compared core meaning is shown
                above; surrounding cards and the spread decide how it is
                expressed in a reading.
              </p>
            ) : null}

            {distinctGeneral ? (
              <div className="rounded-xl border border-border/60 bg-card/40 p-4 sm:p-5">
                <MeaningSection title="General meaning" content={distinctGeneral} />
              </div>
            ) : null}

            {hasSecondaryMeanings ? (
              <section className="rounded-xl border border-border/60 bg-card/40 p-4 sm:p-5">
                <h2 className="font-display text-xl font-medium text-foreground">
                  Context-dependent interpretations
                </h2>
                <ul className="mt-2 list-inside list-disc space-y-1.5 text-sm leading-relaxed text-muted-foreground">
                  {meaning.secondaryMeanings?.map((secondary, index) => (
                    <li key={index}>{secondary}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            {hasPositiveNegative ? (
              <TwoColumnAspects
                positiveTitle="When favourable"
                positiveAspects={meaning.positive}
                negativeTitle="When difficult"
                negativeAspects={meaning.negative}
              />
            ) : null}

            {hasContextualMeanings ? (
              <section className="space-y-3">
                <h2 className="font-display text-xl font-medium text-foreground">
                  Contextual meanings
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  <ContextualMeaning
                    icon={<Heart className="h-5 w-5" />}
                    title="In relationships"
                    content={meaning.relationships}
                  />
                  <ContextualMeaning
                    icon={<Briefcase className="h-5 w-5" />}
                    title="Career & finance"
                    content={meaning.careerFinance}
                  />
                </div>
              </section>
            ) : null}

            {timing ? (
              <section className="rounded-xl border border-border/60 bg-card/40 p-4 sm:p-5">
                <h2 className="flex items-center gap-2 font-display text-xl font-medium text-foreground">
                  <Clock className="h-5 w-5 text-primary" aria-hidden="true" />
                  School-specific timing reference
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-foreground/85">
                  {timing.learningLabel}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {TIMING_METHOD_NOTE}
                </p>
              </section>
            ) : null}
          </TabsContent>

          <TabsContent value="pairs" className="mt-0">
            <ComboSection
              combos={sourceReviewedCombos}
              getCardName={getCardName}
              cardName={card.name}
            />
          </TabsContent>
        </Tabs>

        <div className="mt-5 border-t border-border/60 pt-4">
          <div className="flex items-center justify-between gap-2">
            <Link href={`${basePath}/${previousCardId}`}>
              <Button
                variant="outline"
                size="default"
                className="gap-1 px-3 text-xs sm:gap-2 sm:px-5 sm:text-sm"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Previous Card</span>
              </Button>
            </Link>

            <div className="text-center text-xs text-muted-foreground sm:text-sm">
              Card {card.id} of 36
            </div>

            <Link href={`${basePath}/${nextCardId}`}>
              <Button
                variant="outline"
                size="default"
                className="gap-1 px-3 text-xs sm:gap-2 sm:px-5 sm:text-sm"
              >
                <span className="hidden sm:inline">Next Card</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
