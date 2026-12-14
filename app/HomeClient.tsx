"use client";

import { useState, lazy, Suspense, useMemo, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import heroImage from "@/public/images/hero-image.jpg";
import { Button } from "@/components/ui/button";
import { ReadingCounter } from "@/components/ReadingCounter";
import { ReadingTypeCard } from "@/components/ReadingTypeCard";
import { AstrodroidBanner } from "@/components/AstrodroidBanner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Card as CardType } from "@/lib/types";
import {
  ArrowRight,
  Heart,
  Shield,
  BookOpen,
  Target,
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
        <div className="relative grid items-center gap-10 md:grid-cols-[1.3fr_0.85fr] md:gap-16 lg:gap-20">
          <div className="relative z-10 text-center md:text-left">
            <h1 className="hero-title logo-font relative mb-5 text-foreground">
              <span className="block">The art of</span>
              <span className="block text-primary">reading the cards.</span>
            </h1>
            <p className="lead mx-auto mb-8 max-w-[54ch] text-muted-foreground md:mx-0">
              Discover traditional Lenormand through thoughtful interpretations of your cards, their combinations and connections.
            </p>

            <div className="flex flex-col items-center gap-5 md:items-start">
              <div className="flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row sm:items-center">
                <Button asChild className="w-full gap-2 px-6 py-2.5 text-sm font-normal tracking-wide sm:w-auto">
                  <Link href="/read/new">
                    Start a reading
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowDailyCard(true)}
                  className="w-full gap-2 text-sm font-normal text-muted-foreground transition-colors hover:text-foreground sm:w-auto"
                >
                  <Heart className="h-3.5 w-3.5" />
                  Daily card
                </Button>
              </div>

              <p className="-mt-2 text-xs tracking-wide text-muted-foreground/90">
                Free to use · Private · No account required
              </p>

              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <a
                  href="https://www.reddit.com/r/LenormandIntelligence/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  >
                    <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.75.803 1.75 1.75 0 .721-.442 1.33-1.068 1.623.07.41.098.837.098 1.273 0 2.63-3.068 4.77-6.845 4.77-3.776 0-6.844-2.14-6.844-4.77 0-.436.028-.862.098-1.273-.626-.292-1.068-.902-1.068-1.623 0-.947.782-1.75 1.75-1.75.476 0 .898.182 1.206.491 1.194-.856 2.85-1.418 4.674-1.488l-.8-3.747-2.597.547a1.25 1.25 0 0 1-2.498-.056c0-.688.562-1.249 1.25-1.249.418 0 .786.206 1.012.527l2.967-.624a.625.625 0 0 1 .256 0l2.967.624c.226-.321.594-.527 1.012-.527zM8.75 12.5a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm6.5 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5z" />
                  </svg>
                  Community
                </a>
                <ReadingCounter initialCount={initialCount} />
              </div>
            </div>
          </div>

          <div className="relative z-10 flex justify-center md:justify-end">
            <Image
              src={heroImage}
              alt="Lenormand cards arranged in a traditional reading spread"
              width={400}
              height={550}
              priority
              sizes="(max-width: 640px) 70vw, (max-width: 1024px) 40vw, 30vw"
              className="h-auto w-[58vw] max-w-[215px] rounded-sm object-cover shadow-elevation-2 transition-shadow duration-200 hover:shadow-elevation-3 sm:max-w-[240px] md:w-full md:max-w-[260px] lg:max-w-[285px]"
            />
          </div>
        </div>

        <div className="mt-10 border-t border-border/60 pt-5 md:mt-14">
          <p className="text-sm text-muted-foreground/85">
            Traditional symbolism. Modern interpretation. Entirely yours.
          </p>
        </div>
      </div>

      {/* Astrodroid Banner */}
      <div className="container-section !py-0">
        <AstrodroidBanner />
      </div>

      {/* Choose a Spread */}
      <div className="container-section">
        <div className="rounded-3xl bg-gradient-to-r from-primary/5 via-transparent to-primary/5 p-6 md:p-10 lg:p-12">
          <div className="mb-8 text-center md:mb-10">
            <h2 className="relative mb-3 text-2xl font-medium text-foreground sm:text-3xl">
              Choose a spread
              <div className="absolute -bottom-3 left-1/2 h-px w-16 -translate-x-1/2 bg-gradient-to-r from-primary to-primary/40"></div>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base text-muted-foreground">
              Every spread is available, from a single card to the full Grand Tableau.
            </p>
          </div>
          <div className="grid items-stretch gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-5">
            <ReadingTypeCard
              icon={<Shield className="h-5 w-5 text-primary" />}
              title="Single Card"
              description="Quick daily guidance"
              cardCount={1}
              spreadId="single-card"
            />
            <ReadingTypeCard
              icon={<Heart className="h-5 w-5 text-primary" />}
              title="3-Card Sentence"
              description="Three-card narrative"
              cardCount={3}
              spreadId="sentence-3"
            />
            <ReadingTypeCard
              icon={<Target className="h-5 w-5 text-primary" />}
              title="5-Card Sentence"
              description="Detailed answer"
              cardCount={5}
              spreadId="sentence-5"
            />
            <ReadingTypeCard
              icon={<BookOpen className="h-5 w-5 text-primary" />}
              title="Petit Tableau"
              description="9-card grid &mdash; deeper exploration"
              cardCount={9}
              spreadId="comprehensive"
            />
            <ReadingTypeCard
              icon={<ArrowRight className="h-5 w-5 text-primary" />}
              title="Grand Tableau"
              description="All 36 cards"
              cardCount={36}
              spreadId="grand-tableau"
            />
          </div>
        </div>
      </div>

      {/* How It Works */}
      <div className="container-section">
        <div className="mb-10 text-center md:mb-12">
          <h2 className="relative mb-3 text-2xl font-medium text-foreground sm:text-3xl">
            How it works
            <div className="absolute -bottom-3 left-1/2 h-px w-20 -translate-x-1/2 bg-gradient-to-r from-primary to-primary/50"></div>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-base text-muted-foreground">
            A traditional reading in three steps.
          </p>
        </div>
        <div className="grid gap-6 sm:grid-cols-3">
          <Card className="border-border bg-muted/40 text-center sm:text-left">
            <CardHeader>
              <CardTitle className="flex flex-col items-center gap-3 text-foreground sm:flex-row">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/40 text-sm font-medium text-primary">
                  1
                </span>
                <span className="text-lg font-medium">Choose a spread</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              A single card, a 3 or 5-card sentence, the 9-card Petit Tableau, or the full 36-card Grand Tableau.
            </CardContent>
          </Card>
          <Card className="border-border bg-muted/40 text-center sm:text-left">
            <CardHeader>
              <CardTitle className="flex flex-col items-center gap-3 text-foreground sm:flex-row">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/40 text-sm font-medium text-primary">
                  2
                </span>
                <span className="text-lg font-medium">Ask and draw</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Ask a clear question, then draw cards virtually or enter cards from your own Lenormand deck.
            </CardContent>
          </Card>
          <Card className="border-border bg-muted/40 text-center sm:text-left">
            <CardHeader>
              <CardTitle className="flex flex-col items-center gap-3 text-foreground sm:flex-row">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/40 text-sm font-medium text-primary">
                  3
                </span>
                <span className="text-lg font-medium">Read the answer</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              The interpretation appears the moment your cards are placed: the answer first, the reading below, and the technical detail one tap away.
            </CardContent>
          </Card>
        </div>

        <div className="mx-auto mt-10 max-w-2xl space-y-4 rounded-lg border border-border/60 bg-muted/30 px-6 py-6 text-center">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Every reading is interpreted on your own device, from traditional card meanings and the geometry of your spread. Nothing is sent to a model, and no account is needed.
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            If you wish to bring a reading to another assistant, <span className="text-foreground">Copy for AI</span> gives you the complete context &mdash; your question, the cards, their positions and the interpretation &mdash; to paste wherever you like.
          </p>
          <p className="text-xs text-muted-foreground/80">
            Lenormand offers a symbolic view of what may come next, not a proven forecast.
          </p>
        </div>
      </div>

      {/* Learn Section */}
      <div className="container-section bg-gradient-to-b from-background via-primary/5 to-background">
        <div className="mb-10 text-center md:mb-12">
          <h2 className="relative mb-3 text-2xl font-medium text-foreground sm:text-3xl">
            Learn Lenormand
            <div className="absolute -bottom-3 left-1/2 h-px w-16 -translate-x-1/2 bg-gradient-to-r from-primary to-primary/40"></div>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-base text-muted-foreground">
            The traditional meanings of all thirty-six cards.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {previewCards.map((card) => (
            <Link key={card.id} href={`/learn/card-meanings/${card.id}`}>
              <Card className="h-full cursor-pointer border-border bg-muted/50 transition-[border-color,box-shadow] duration-200 hover:border-primary/50 hover:shadow-elevation-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base font-medium text-foreground">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-primary/30 text-[11px] font-normal text-primary/80">
                      {card.id}
                    </span>
                    {card.name}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                    {typeof card.meaning === "string" ? card.meaning : card.meaning?.general}
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
        <div className="mt-8 text-center">
            <Button asChild variant="outline" size="lg" className="gap-2">
              <Link href="/learn">
              <BookOpen className="h-4 w-4" />
              View All 36 Cards
              </Link>
            </Button>
        </div>
      </div>

      {/* Support / Footer CTA */}
      <div className="container-section !py-12">
        <div className="mx-auto max-w-xl text-center">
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
