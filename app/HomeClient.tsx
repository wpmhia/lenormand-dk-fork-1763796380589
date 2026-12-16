"use client";

import { useState, lazy, Suspense, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import heroImage from "@/public/images/hero-image.jpg";
import { Button } from "@/components/ui/button";
import { ReadingCounter } from "@/components/ReadingCounter";
import { ReadingTypeCard } from "@/components/ReadingTypeCard";
import { AstrodroidBanner } from "@/components/AstrodroidBanner";
import { Card as CardType } from "@/lib/types";
import {
  ArrowRight,
  Heart,
  Shield,
  BookOpen,
  Target,
  Layers,
  Sparkles,
  Coffee,
} from "lucide-react";

const DailyCardModal = lazy(() => import("@/components/DailyCardModal").then(mod => ({ default: mod.DailyCardModal })));

interface HomeClientProps {
  initialCount: number;
  initialFormatted: string;
  cards: CardType[];
}

export function HomeClient({ initialCount, initialFormatted, cards: initialCards }: HomeClientProps) {
  const [showDailyCard, setShowDailyCard] = useState(false);
  const previewCards = useMemo(() => initialCards.slice(0, 6), [initialCards]);

  return (
    <div className="bg-background text-foreground">
      {/* Hero Section */}
      <div className="container-hero">
        <div className="grid items-center gap-8 md:grid-cols-[1.25fr_0.75fr] md:gap-12 lg:gap-16">
          <div className="relative z-10 text-center md:text-left">
            <p className="mb-4 text-xs font-medium uppercase tracking-[0.22em] text-primary">
              Traditional Lenormand · Modern interpretation
            </p>
            <h1 className="hero-title logo-font relative mb-4 text-foreground">
              <span className="block">The art of</span>
              <span className="block text-primary">reading the cards.</span>
            </h1>
            <p className="lead mx-auto mb-6 max-w-[54ch] text-muted-foreground md:mx-0">
              Discover traditional Lenormand through thoughtful interpretations of your cards, their combinations and connections.
            </p>

            <div className="flex flex-col items-center gap-4 md:items-start">
              <div className="flex w-full flex-col items-center gap-2.5 sm:w-auto sm:flex-row sm:items-center">
                <Button asChild className="h-12 w-full rounded-full px-6 text-sm font-medium tracking-wide sm:w-auto">
                  <Link href="/read/new">
                    Start a reading
                    <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowDailyCard(true)}
                  className="h-11 w-full gap-2 rounded-full px-4 text-sm font-normal text-muted-foreground hover:text-foreground sm:w-auto"
                >
                  <Heart className="h-3.5 w-3.5" />
                  Daily card
                </Button>
              </div>

              <p className="text-xs tracking-wide text-muted-foreground/90">
                Free to use · Private · No account required
              </p>

              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <a
                  href="https://www.reddit.com/r/LenormandIntelligence/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
                    <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.75.803 1.75 1.75 0 .721-.442 1.33-1.068 1.623.07.41.098.837.098 1.273 0 2.63-3.068 4.77-6.845 4.77-3.776 0-6.844-2.14-6.844-4.77 0-.436.028-.862.098-1.273-.626-.292-1.068-.902-1.068-1.623 0-.947.782-1.75 1.75-1.75.476 0 .898.182 1.206.491 1.194-.856 2.85-1.418 4.674-1.488l-.8-3.747-2.597.547a1.25 1.25 0 0 1-2.498-.056c0-.688.562-1.249 1.25-1.249.418 0 .786.206 1.012.527l2.967-.624a.625.625 0 0 1 .256 0l2.967.624c.226-.321.594-.527 1.012-.527zM8.75 12.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm6.5 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5z" />
                  </svg>
                  Community
                </a>
                <ReadingCounter initialCount={initialCount} />
              </div>
            </div>
          </div>

          <div className="relative z-10 flex justify-center md:justify-end">
            <div className="relative">
              <div aria-hidden className="absolute -inset-3 rounded-sm border border-primary/10" />
              <Image
                src={heroImage}
                alt="Lenormand cards arranged in a traditional reading spread"
                width={400}
                height={550}
                priority
                sizes="(max-width: 640px) 56vw, (max-width: 1024px) 34vw, 26vw"
                className="relative h-auto w-[52vw] max-w-[190px] rounded-sm object-cover shadow-elevation-3 sm:max-w-[215px] md:w-full md:max-w-[235px] lg:max-w-[255px]"
              />
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4 md:mt-10">
          <p className="text-sm text-muted-foreground/85">
            Traditional symbolism. Modern interpretation. Entirely yours.
          </p>
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground/70">
            36 cards · 630 combinations
          </p>
        </div>
      </div>

      {/* Astrodroid Banner */}
      <div className="container-section !py-0">
        <AstrodroidBanner />
      </div>

      {/* Choose a Spread */}
      <div className="container-section">
        <div className="mb-7 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-[0.2em] text-primary">Readings</p>
            <h2 className="font-display text-2xl font-medium text-foreground sm:text-3xl">
              Choose a spread
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            Start with one card or open the whole deck. Every spread is read from its own geometry, not a generic template.
          </p>
        </div>
        <div className="grid items-stretch gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-5">
          <ReadingTypeCard
            icon={<Shield className="h-4 w-4 text-primary" />}
            title="Single Card"
            description="One clear theme for the day or question"
            cardCount={1}
            spreadId="single-card"
          />
          <ReadingTypeCard
            icon={<Heart className="h-4 w-4 text-primary" />}
            title="3-Card Sentence"
            description="A short narrative in three cards"
            cardCount={3}
            spreadId="sentence-3"
          />
          <ReadingTypeCard
            icon={<Target className="h-4 w-4 text-primary" />}
            title="5-Card Sentence"
            description="A detailed line with surrounding context"
            cardCount={5}
            spreadId="sentence-5"
          />
          <ReadingTypeCard
            icon={<Layers className="h-4 w-4 text-primary" />}
            title="Petit Tableau"
            description="A nine-card grid read in lines"
            cardCount={9}
            spreadId="comprehensive"
          />
          <ReadingTypeCard
            icon={<Sparkles className="h-4 w-4 text-primary" />}
            title="Grand Tableau"
            description="All 36 cards with houses and significators"
            cardCount={36}
            spreadId="grand-tableau"
          />
        </div>
      </div>

      {/* How It Works */}
      <div className="border-y border-border/50 bg-muted/25">
        <div className="container-section !py-10 md:!py-12">
          <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-[0.2em] text-primary">Method</p>
              <h2 className="mb-5 font-display text-2xl font-medium text-foreground sm:text-3xl">
                A traditional reading in three steps.
              </h2>
              <ol className="space-y-5">
                <li className="flex gap-4 border-t border-border/50 pt-4">
                  <span className="font-display text-2xl leading-none text-primary/80">1</span>
                  <div>
                    <h3 className="text-base font-medium text-foreground">Choose a spread</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      A single card, a 3 or 5-card sentence, the 9-card Petit Tableau, or the full 36-card Grand Tableau.
                    </p>
                  </div>
                </li>
                <li className="flex gap-4 border-t border-border/50 pt-4">
                  <span className="font-display text-2xl leading-none text-primary/80">2</span>
                  <div>
                    <h3 className="text-base font-medium text-foreground">Ask and draw</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      Ask a clear question, then draw cards virtually or enter cards from your own Lenormand deck.
                    </p>
                  </div>
                </li>
                <li className="flex gap-4 border-t border-border/50 pt-4">
                  <span className="font-display text-2xl leading-none text-primary/80">3</span>
                  <div>
                    <h3 className="text-base font-medium text-foreground">Read the answer</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      The interpretation appears the moment your cards are placed: the answer first, the reading below, and the technical detail one tap away.
                    </p>
                  </div>
                </li>
              </ol>
            </div>

            <div className="space-y-4 self-center rounded-xl border border-border/60 bg-card/60 p-5 md:p-6">
              <p className="text-sm leading-relaxed text-muted-foreground">
                Every reading is interpreted on your own device, from traditional card meanings and the geometry of your spread. Nothing is sent to a model, and no account is needed.
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                If you wish to bring a reading to another assistant, <span className="text-foreground">Copy for AI</span> gives you the complete context &mdash; your question, the cards, their positions and the interpretation &mdash; to paste wherever you like.
              </p>
              <p className="border-t border-border/50 pt-3 text-xs text-muted-foreground/80">
                Lenormand offers a symbolic view of what may come next, not a proven forecast.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Learn Section */}
      <div className="container-section">
        <div className="mb-7 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-[0.2em] text-primary">Library</p>
            <h2 className="font-display text-2xl font-medium text-foreground sm:text-3xl">
              Learn Lenormand
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            The traditional meanings of all thirty-six cards, with combinations and reading method.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {previewCards.map((card) => (
            <Link key={card.id} href={`/learn/card-meanings/${card.id}`} className="group block">
              <article className="flex h-full items-start gap-3 rounded-xl border border-border/60 bg-card/50 p-4 transition-colors hover:border-primary/40 hover:bg-card">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/30 text-[11px] text-primary">
                  {card.id}
                </span>
                <div className="min-w-0">
                  <h3 className="text-base font-medium text-foreground transition-colors group-hover:text-primary">
                    {card.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                    {typeof card.meaning === "string" ? card.meaning : card.meaning?.general}
                  </p>
                </div>
              </article>
            </Link>
          ))}
        </div>
        <div className="mt-6">
          <Button asChild variant="outline" size="sm" className="gap-2 rounded-full">
            <Link href="/learn">
              <BookOpen className="h-4 w-4" />
              View All 36 Cards
            </Link>
          </Button>
        </div>
      </div>

      {/* Support / Footer CTA */}
      <div className="container-section !py-8">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-3 text-center">
          <a
            href="https://ko-fi.com/lenormand"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
          >
            <Coffee className="h-4 w-4" />
            Buy me a coffee
          </a>
        </div>
      </div>

      <Suspense fallback={null}>
        <DailyCardModal
          open={showDailyCard}
          onOpenChange={setShowDailyCard}
          cards={initialCards}
        />
      </Suspense>
    </div>
  );
}
