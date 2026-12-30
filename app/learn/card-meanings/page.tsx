"use client";

import Link from "next/link";
import { CardImage } from "@/components/CardImage";
import { CardArtworkButton } from "@/components/CardArtworkButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BreadcrumbNav } from "@/components/BreadcrumbNav";
import { BackLink } from "@/components/BackLink";
import { LearningProgressTracker } from "@/components/LearningProgressTracker";
import { BackToTop } from "@/components/BackToTop";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Search,
  Grid3X3,
  List,
  CheckCircle,
} from "lucide-react";
import { useState, useMemo, useEffect } from "react";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { getCardFaceUrl } from "@/lib/card-assets";

const cardMeanings = CARD_CATALOG;

export default function CardMeaningsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchTerm(searchTerm), 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const filteredCards = useMemo(() => {
    const query = debouncedSearchTerm.trim().toLowerCase();
    if (!query) return cardMeanings;
    return cardMeanings.filter(
      (card) =>
        card.name.toLowerCase().includes(query) ||
        card.uprightMeaning.toLowerCase().includes(query) ||
        card.keywords.some((keyword) => keyword.toLowerCase().includes(query)),
    );
  }, [debouncedSearchTerm]);

  const lightboxCards = useMemo(
    () => filteredCards.map((card) => ({ id: card.id, name: card.name })),
    [filteredCards],
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border/60 bg-card/30">
        <div className="container-narrow py-3">
          <BreadcrumbNav
            items={[
              { name: "Home", url: "/" },
              { name: "Learn", url: "/learn" },
              { name: "Card Meanings", url: "/learn/card-meanings" },
            ]}
          />
        </div>
      </div>

      <div className="educational-layout lesson-layout container-narrow py-6 md:py-8">
        <header className="mb-6 border-b border-border/60 pb-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <BackLink href="/learn" className="mb-1.5">
                Back to Course
              </BackLink>
              <p className="section-kicker mb-1.5">Module 2 · Beginner</p>
              <h1 className="font-display text-3xl font-medium text-foreground sm:text-4xl">
                Card meanings
              </h1>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                The source-compared core meaning and keywords of all 36
                canonical Lenormand cards, with contextual variants kept
                separate.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                45 minutes
              </span>
              <Badge variant="secondary">Beginner</Badge>
            </div>
          </div>
        </header>

        <div className="surface mb-6 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-md flex-1">
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="text"
                enterKeyHint="search"
                placeholder="Search cards by name, keyword or meaning…"
                aria-label="Search card meanings"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-11 pl-9 text-sm"
              />
            </div>
            <div
              className="segmented grid-cols-2 rounded-full"
              role="group"
              aria-label="Card layout"
            >
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
                className="segmented-item rounded-full px-3.5"
              >
                {viewMode === "grid" ? (
                  <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Grid3X3 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
                className="segmented-item rounded-full px-3.5"
              >
                {viewMode === "list" ? (
                  <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                List
              </button>
            </div>
          </div>
        </div>

        {viewMode === "grid" ? (
          <div className="lesson-section grid grid-cols-1 gap-4 md:gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCards.map((card, cardIndex) => (
              <div key={card.id} className="relative">
                <Link
                  href={`/learn/card-meanings/${card.id}`}
                  className="focus-ring block rounded-xl"
                >
                  <Card className="interactive-card h-full overflow-hidden border-border/60 bg-card/50 shadow-none">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="step-number mb-2">{card.id}</span>
                          <CardTitle className="text-xl text-foreground">
                            {card.name}
                          </CardTitle>
                        </div>
                        <CardImage
                          src={getCardFaceUrl(card.id)}
                          alt={`${card.name} Lenormand card, number ${card.id}`}
                          width={68}
                          height={102}
                          sizes="68px"
                          className="aspect-[2/3] w-16 shrink-0 rounded-[3px] object-contain shadow-elevation-2"
                          priority={cardIndex < 4}
                        />
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-0">
                      <div className="flex flex-wrap gap-1.5">
                        {card.keywords.map((keyword) => (
                          <Badge
                            key={keyword}
                            variant="outline"
                            className="text-[10px]"
                          >
                            {keyword}
                          </Badge>
                        ))}
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {card.uprightMeaning}
                      </p>
                      <p className="text-[11px] text-muted-foreground/80">
                        House {card.id} in the Grand Tableau
                      </p>
                    </CardContent>
                  </Card>
                </Link>
                <CardArtworkButton
                  card={{ id: card.id, name: card.name }}
                  cards={lightboxCards}
                  className="absolute right-5 top-5 z-10 aspect-[2/3] w-16 rounded-[3px] bg-transparent md:right-6 md:top-6"
                >
                  <span className="sr-only">Enlarge {card.name} card artwork</span>
                </CardArtworkButton>
              </div>
            ))}
          </div>
        ) : (
          <div className="lesson-section space-y-4 md:space-y-6">
            {filteredCards.map((card) => (
              <div key={card.id} className="relative">
                <Link
                  href={`/learn/card-meanings/${card.id}`}
                  className="focus-ring block rounded-xl"
                >
                  <Card className="interactive-card border-border/60 bg-card/50 shadow-none">
                    <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <CardImage
                          src={getCardFaceUrl(card.id)}
                          alt={`${card.name} Lenormand card, number ${card.id}`}
                          width={48}
                          height={72}
                          sizes="48px"
                          className="aspect-[2/3] w-12 shrink-0 rounded-[3px] object-contain shadow-elevation-1"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="step-number">{card.id}</span>
                            <h3 className="font-display text-lg font-medium text-foreground">
                              {card.name}
                            </h3>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {card.keywords.map((keyword) => (
                              <Badge
                                key={keyword}
                                variant="outline"
                                className="text-[10px]"
                              >
                                {keyword}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="text-left text-xs text-muted-foreground sm:max-w-[45%] sm:text-right">
                        <p>{card.uprightMeaning}</p>
                        <p className="mt-1 text-primary/90">
                          House {card.id} in the Grand Tableau
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
                <CardArtworkButton
                  card={{ id: card.id, name: card.name }}
                  cards={lightboxCards}
                  className="absolute left-4 top-4 z-10 aspect-[2/3] w-12 rounded-[3px] bg-transparent"
                >
                  <span className="sr-only">Enlarge {card.name} card artwork</span>
                </CardArtworkButton>
              </div>
            ))}
          </div>
        )}

        {debouncedSearchTerm && filteredCards.length === 0 && (
          <div className="status-warning text-center text-sm">
            No cards found matching &ldquo;{debouncedSearchTerm}&rdquo;. Try a
            different search term.
          </div>
        )}

        <Card className="surface border-border/60 bg-card/45 shadow-none">
          <CardHeader>
            <CardTitle id="learning-the-cards" className="text-2xl">
              Learning the cards
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-5 md:grid-cols-2">
              {[
                [
                  "Start with the core meaning",
                  "Learn each card's source-compared core meaning as a symbolic reference, not proof of a concrete event.",
                ],
                [
                  "Keep contextual variants separate",
                  "Secondary or school-specific readings are labelled separately and never replace the core meaning.",
                ],
                [
                  "Read cards together",
                  "A card's expression in a reading depends on its neighbours, order, spread geometry and the question.",
                ],
                [
                  "Use spaced review",
                  "Review due cards with the flashcards and practise explaining combinations in context.",
                ],
              ].map(([title, body], index) => (
                <div key={title} className="flex items-start gap-3">
                  <span className="step-number">{index + 1}</span>
                  <div>
                    <h3 className="text-sm font-medium text-foreground">
                      {title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Core meanings are source-compared editorial summaries; expert
              review is still pending. See each card page for source references
              and review status.
            </p>
          </CardContent>
        </Card>

        <LearningProgressTracker moduleId="card-meanings" />

        <div className="flex flex-col gap-3 border-t border-border/60 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/learn/history-basics">
            <Button variant="outline" className="w-full gap-2 sm:w-auto">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Previous: History &amp; Basics
            </Button>
          </Link>
          <Link href="/learn/reading-fundamentals">
            <Button className="w-full gap-2 sm:w-auto">
              Next: Reading Fundamentals
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </div>

      <BackToTop />
    </div>
  );
}
