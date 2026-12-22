import Link from "next/link";
import { CardImage } from "@/components/CardImage";
import { CardArtworkButton } from "@/components/CardArtworkButton";
import { getCardFaceUrl } from "@/lib/card-assets";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BreadcrumbNav } from "@/components/BreadcrumbNav";
import { BackLink } from "@/components/BackLink";
import { BackToTop } from "@/components/BackToTop";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { getCards } from "@/lib/data";
import { getCardTimingKnowledge, TIMING_METHOD_NOTE } from "@/lib/timing";
import { CARD_MEANING_SOURCES } from "@/lib/card-catalog";

export const revalidate = 3600;

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CardMeaningPage({ params }: PageProps) {
  const { id } = await params;
  const cardId = parseInt(id);
  const allCards = getCards();
  const card = allCards.find((c) => c.id === cardId);
  if (!card) notFound();

  const previousCardId = Math.max(1, card.id - 1);
  const nextCardId = Math.min(36, card.id + 1);
  const meaningSources = CARD_MEANING_SOURCES.filter((source) => card.meaning.sourceIds?.includes(source.id));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-card/30">
        <div className="container-narrow py-3">
          <BreadcrumbNav
            items={[
              { name: "Learn", url: "/learn" },
              { name: "Card Meanings", url: "/learn/card-meanings" },
              { name: card.name, url: `/learn/card-meanings/${card.id}` },
            ]}
          />
        </div>
      </div>

      <div className="container-narrow py-6 md:py-8">
        <header className="mb-6 flex flex-col gap-4 border-b border-border/60 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <BackLink href="/learn/card-meanings" className="mb-1.5">
              Back to Card Meanings
            </BackLink>
            <p className="section-kicker mb-1.5">Card {card.id.toString().padStart(2, "0")} of 36</p>
            <h1 className="font-display text-4xl font-medium text-foreground">{card.name}</h1>
            <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted-foreground">{card.uprightMeaning}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link href={`/learn/card-meanings/${previousCardId}`}>
              <Button variant="outline" size="sm" aria-label="Previous card"><ArrowLeft className="h-4 w-4" aria-hidden="true" /></Button>
            </Link>
            <Link href={`/learn/card-meanings/${nextCardId}`}>
              <Button variant="outline" size="sm" aria-label="Next card"><ArrowRight className="h-4 w-4" aria-hidden="true" /></Button>
            </Link>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
          <div>
            <CardArtworkButton
              card={card}
              cards={allCards}
              className="mx-auto block w-full max-w-[220px] rounded-[4px]"
            >
              <div className="relative aspect-[2/3] overflow-hidden rounded-[4px] shadow-elevation-3 shadow-primary/10">
                <CardImage
                  src={getCardFaceUrl(card.id)}
                  alt={`${card.name} Lenormand card, number ${card.id}`}
                  fill
                  className="object-contain"
                  sizes="(max-width: 1024px) 45vw, 220px"
                  priority
                />
              </div>
            </CardArtworkButton>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {card.keywords.map((keyword) => (
                <Badge key={keyword} variant="outline">{keyword}</Badge>
              ))}
            </div>
          </div>

          <div className="space-y-5">
            <Card className="border-border/60 bg-card/55 shadow-none">
              <CardContent className="space-y-4 p-5">
                <h2 className="font-display text-2xl font-medium">Meaning</h2>
                <p className="leading-relaxed text-muted-foreground">{card.uprightMeaning}</p>
                <p className="text-xs text-muted-foreground">
                  Review status: <span className="text-foreground">{card.meaning.reviewStatus ?? "not recorded"}</span>
                </p>
                {meaningSources.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Sources:{" "}
                    {meaningSources.map((source, index) => (
                      <span key={source.id}>
                        {index > 0 ? "; " : ""}
                        <a href={source.url} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2 hover:text-primary/80">
                          {source.title}
                        </a>
                      </span>
                    ))}
                  </p>
                )}
              </CardContent>
            </Card>

            {card.meaning.secondaryMeanings && card.meaning.secondaryMeanings.length > 0 && (
              <Card className="border-border/60 bg-card/50 shadow-none">
                <CardContent className="p-5">
                  <h2 className="mb-3 text-sm font-medium text-primary">Context-dependent interpretations</h2>
                  <ul className="list-inside list-disc space-y-2 text-sm leading-relaxed text-muted-foreground">
                    {card.meaning.secondaryMeanings.map((secondary, index) => <li key={index}>{secondary}</li>)}
                  </ul>
                </CardContent>
              </Card>
            )}

            {getCardTimingKnowledge(card.id) && (
              <Card className="border-border/60 bg-card/50 shadow-none">
                <CardContent className="p-5">
                  <h2 className="mb-2 text-sm font-medium text-primary">School-specific timing reference</h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">{getCardTimingKnowledge(card.id)?.learningLabel}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{TIMING_METHOD_NOTE}</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        <div className="mt-7 flex flex-col gap-3 border-t border-border/60 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <Link href={`/learn/card-meanings/${previousCardId}`}>
            <Button variant="outline" className="w-full gap-2 sm:w-auto">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Previous card
            </Button>
          </Link>
          <Link href={`/learn/card-meanings/${nextCardId}`}>
            <Button className="w-full gap-2 sm:w-auto">
              Next card
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </div>
      <BackToTop />
    </div>
  );
}
