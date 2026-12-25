"use client";

import { useState, lazy, Suspense, useMemo, useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CardImage } from "@/components/CardImage";
import { CardArtworkButton } from "@/components/CardArtworkButton";
import { ReadingCounter } from "@/components/ReadingCounter";
import { ExpandablePortrait } from "@/components/ExpandablePortrait";
import { resolveAssetSrc } from "@/lib/media-assets";
import heroDesktopOriginal from "@/assets/hero/lenormand-hero-desktop.png";
import heroMobileOriginal from "@/assets/hero/lenormand-hero-mobile.png";
import heroMobileCompactOriginal from "@/assets/hero/lenormand-hero-mobile-compact.png";
import { ReadingTypeCard } from "@/components/ReadingTypeCard";
import { AstrodroidBanner } from "@/components/AstrodroidBanner";
import { Card as CardType } from "@/lib/types";
import { getCardFaceUrl } from "@/lib/card-assets";
import { getDailyCardCache } from "@/lib/daily-card";
import { MCP_ENDPOINT_URL } from "@/lib/mcp/config";
import {
  ArrowRight,
  Heart,
  Shield,
  BookOpen,
  Target,
  Layers,
  Sparkles,
  Coffee,
  PlugZap,
} from "lucide-react";

const HERO_REVISION = "038b59e1cbd6";
const heroVersion = (file: string) => `/images/${file}?v=${HERO_REVISION}`;
const heroImage = heroVersion("lenormand-hero-desktop.webp");
const heroDesktopAvifSrcSet = [
  [640, "lenormand-hero-desktop-640.avif"],
  [960, "lenormand-hero-desktop-960.avif"],
  [1280, "lenormand-hero-desktop-1280.avif"],
  [1672, "lenormand-hero-desktop.avif"],
].map(([width, file]) => `${heroVersion(file as string)} ${width}w`).join(", ");
const heroDesktopWebpSrcSet = [
  [640, "lenormand-hero-desktop-640.webp"],
  [960, "lenormand-hero-desktop-960.webp"],
  [1280, "lenormand-hero-desktop-1280.webp"],
  [1672, "lenormand-hero-desktop.webp"],
].map(([width, file]) => `${heroVersion(file as string)} ${width}w`).join(", ");
const HERO_COMPACT_REVISION = "6310396174e8";
const compactHeroVersion = (file: string) => `/images/${file}?v=${HERO_COMPACT_REVISION}`;
const heroMobileCompactWebpSrcSet = [
  [480, "lenormand-hero-mobile-compact-480.webp"],
  [640, "lenormand-hero-mobile-compact-640.webp"],
  [960, "lenormand-hero-mobile-compact-960.webp"],
  [1280, "lenormand-hero-mobile-compact-1280.webp"],
  [1536, "lenormand-hero-mobile-compact.webp"],
].map(([width, file]) => `${compactHeroVersion(file as string)} ${width}w`).join(", ");
const heroMobileCompactAvifSrcSet = [
  [480, "lenormand-hero-mobile-compact-480.avif"],
  [640, "lenormand-hero-mobile-compact-640.avif"],
  [960, "lenormand-hero-mobile-compact-960.avif"],
  [1280, "lenormand-hero-mobile-compact-1280.avif"],
  [1536, "lenormand-hero-mobile-compact.avif"],
].map(([width, file]) => `${compactHeroVersion(file as string)} ${width}w`).join(", ");

const heroMobileAvifSrcSet = [
  [480, "lenormand-hero-mobile-480.avif"],
  [768, "lenormand-hero-mobile-768.avif"],
  [1080, "lenormand-hero-mobile-1080.avif"],
  [1086, "lenormand-hero-mobile.avif"],
].map(([width, file]) => `${heroVersion(file as string)} ${width}w`).join(", ");
const heroMobileWebpSrcSet = [
  [480, "lenormand-hero-mobile-480.webp"],
  [768, "lenormand-hero-mobile-768.webp"],
  [1080, "lenormand-hero-mobile-1080.webp"],
  [1086, "lenormand-hero-mobile.webp"],
].map(([width, file]) => `${heroVersion(file as string)} ${width}w`).join(", ");

const HERO_DESKTOP_ORIGINAL_URL = resolveAssetSrc(heroDesktopOriginal);
const HERO_MOBILE_ORIGINAL_URL = resolveAssetSrc(heroMobileOriginal);
const HERO_MOBILE_COMPACT_ORIGINAL_URL = resolveAssetSrc(heroMobileCompactOriginal);
const HERO_IMAGE_ALT =
  "Élise Laurent, Victorian Lenormand reader in a navy velvet dress with a single-strand pearl necklace beside cards laid out on a table";

function heroOriginalPortrait() {
  const compact =
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 767px) and (orientation: portrait)").matches;
  const mobile =
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 1023px) and (orientation: portrait)").matches;
  if (compact) {
    return {
      src: HERO_MOBILE_COMPACT_ORIGINAL_URL,
      alt: HERO_IMAGE_ALT,
      width: 1536,
      height: 1024,
      title: "Élise Laurent",
      description: "Full-resolution uncropped mobile hero portrait of Élise Laurent, the Lenormand reader.",
    };
  }
  if (mobile) {
    return {
      src: HERO_MOBILE_ORIGINAL_URL,
      alt: HERO_IMAGE_ALT,
      width: 1086,
      height: 1448,
      title: "Élise Laurent",
      description: "Full-resolution uncropped tablet hero portrait of Élise Laurent, the Lenormand reader.",
    };
  }
  return {
    src: HERO_DESKTOP_ORIGINAL_URL,
    alt: HERO_IMAGE_ALT,
    width: 1672,
    height: 941,
    title: "Élise Laurent",
    description: "Full-resolution uncropped desktop hero portrait of Élise Laurent, the Lenormand reader.",
  };
}

const DailyCardModal = lazy(() =>
  import("@/components/DailyCardModal").then((mod) => ({
    default: mod.DailyCardModal,
  })),
);

interface HomeClientProps {
  initialCount: number | null;
  initialFormatted: string | null;
  cards: CardType[];
}

export function HomeClient({
  initialCount,
  initialFormatted,
  cards: initialCards,
}: HomeClientProps) {
  const [showDailyCard, setShowDailyCard] = useState(false);
  const [hasDrawnDailyCard, setHasDrawnDailyCard] = useState(false);
  useEffect(() => {
    setHasDrawnDailyCard(Boolean(getDailyCardCache()?.drawn));
  }, [showDailyCard]);
  const previewCards = useMemo(() => {
    const featuredIds = [29, 24, 6, 31, 32, 16];
    const featured = featuredIds
      .map((id) => initialCards.find((card) => card.id === id))
      .filter((card): card is CardType => Boolean(card));
    return featured.length > 0 ? featured : initialCards.slice(0, 6);
  }, [initialCards]);

  return (
    <div className="bg-background text-foreground">
      {/* Hero Section */}
      <section className="lenormand-hero atmosphere-hero" aria-labelledby="home-hero-title">
        <div className="lenormand-hero__media">
          <ExpandablePortrait
            dataTestId="home-hero-portrait-trigger"
            ariaLabel="Enlarge Lenormand reader portrait"
            className="lenormand-hero__trigger block h-full w-full"
            portrait={heroOriginalPortrait}
          >
          <picture className="lenormand-hero__picture">
            <source
              type="image/avif"
              media="(max-width: 767px) and (orientation: portrait)"
              srcSet={heroMobileCompactAvifSrcSet}
              sizes="100vw"
            />
            <source
              type="image/webp"
              media="(max-width: 767px) and (orientation: portrait)"
              srcSet={heroMobileCompactWebpSrcSet}
              sizes="100vw"
            />
            <source
              type="image/avif"
              media="(max-width: 1023px) and (orientation: portrait)"
              srcSet={heroMobileAvifSrcSet}
              sizes="100vw"
            />
            <source
              type="image/webp"
              media="(max-width: 1023px) and (orientation: portrait)"
              srcSet={heroMobileWebpSrcSet}
              sizes="100vw"
            />
            <source
              type="image/avif"
              media="(orientation: landscape), (min-width: 1024px)"
              srcSet={heroDesktopAvifSrcSet}
              sizes="100vw"
            />
            <source
              type="image/webp"
              media="(orientation: landscape), (min-width: 1024px)"
              srcSet={heroDesktopWebpSrcSet}
              sizes="100vw"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={heroImage}
              alt={HERO_IMAGE_ALT}
              width={1672}
              height={941}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="lenormand-hero__image transition-transform duration-500 group-hover:scale-[1.01]"
            />
          </picture>
          </ExpandablePortrait>
        </div>

        <div className="container-hero lenormand-hero__inner">
          <div className="lenormand-hero__grid">
            <div className="lenormand-hero__content">
              <h1
                id="home-hero-title"
                className="hero-title logo-font relative mb-5 text-balance text-ivory sm:mb-6"
              >
                <span className="block">Every card</span>
                <span className="block text-primary">tells a story.</span>
              </h1>

              <p className="lenormand-hero__subtitle">
                Traditional Lenormand. Intelligent interpretations.
              </p>

              <div className="lenormand-hero__actions">
                <div className="lenormand-hero__buttons">
                  <Button
                    asChild
                    className="h-12 rounded-full px-6 text-sm font-medium tracking-wide shadow-none"
                  >
                    <Link href="/read/new">
                      Start a reading
                      <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowDailyCard(true)}
                    className="h-12 rounded-full border-primary/35 bg-card/35 px-5 text-sm font-normal text-foreground/90 shadow-none hover:border-primary/60 hover:bg-primary/10 hover:text-primary"
                  >
                    {hasDrawnDailyCard ? "View today's card" : "Draw today's card"}
                  </Button>
                </div>

                <p className="lenormand-hero__support">
                  Free to use · Private · No account required
                </p>

                <div className="lenormand-hero__meta">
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
            <div className="lenormand-hero__spacer" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* Choose a Spread */}
      <div className="container-section">
        <h2 className="mb-6 font-display text-2xl font-medium text-foreground sm:text-3xl">
          Choose a spread
        </h2>
        <div className="spread-previews space-y-4">
          <div className="spread-row spread-row--lines grid items-stretch gap-4 sm:grid-cols-3 lg:gap-5">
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
          </div>
          <div className="spread-row spread-row--tail grid items-stretch gap-4 md:grid-cols-[minmax(0,0.65fr)_minmax(0,1.35fr)] lg:gap-5">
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
      </div>

      {/* MCP Feature */}
      <section
        className="relative overflow-hidden border-y border-primary/15 bg-card/20"
        aria-labelledby="home-mcp-title"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(34rem_18rem_at_82%_50%,hsl(var(--gold)/0.08),transparent_72%)]"
        />
        <div className="container relative py-8 md:py-10">
          <div className="grid gap-6 md:grid-cols-12 md:items-center md:gap-8">
            <div className="min-w-0 md:col-span-7">
              <p className="text-[0.68rem] font-medium uppercase tracking-[0.34em] text-primary/80">
                LENORMAND FOR AI ASSISTANTS
              </p>
              <h2
                id="home-mcp-title"
                className="mt-2.5 font-display text-2xl font-medium leading-[1.1] tracking-[-0.01em] text-ivory sm:text-3xl lg:text-[2.4rem]"
              >
                Your AI. <span className="text-primary/95">Our cards.</span>
              </h2>
              <p className="mt-3 max-w-2xl font-display text-base italic leading-snug text-foreground/80 sm:text-lg">
                Bring traditional Lenormand readings directly into your favourite
                AI assistant. Connect through the open Model Context Protocol and
                access our native interpretation engine.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
                <Button
                  asChild
                  className="h-10 rounded-full px-4 text-sm font-medium tracking-wide shadow-none"
                >
                  <Link href="/mcp">
                    Connect your AI
                    <ArrowRight
                      className="ml-1.5 h-4 w-4"
                      aria-hidden="true"
                    />
                  </Link>
                </Button>
                <p className="text-[0.7rem] font-medium uppercase tracking-[0.16em] text-primary/85">
                  Free · Traditional · Provider-independent
                </p>
              </div>
            </div>
            <div className="min-w-0 md:col-span-5">
              <div className="rounded-xl border border-primary/20 bg-background/45 p-3.5 shadow-elevation-1 sm:p-4">
                <div className="flex items-center gap-2 text-primary">
                  <PlugZap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="text-[0.62rem] font-medium uppercase tracking-[0.22em]">
                    Model Context Protocol
                  </span>
                </div>
                <div className="mt-3 border-t border-border/50 pt-3">
                  <p className="text-[0.62rem] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                    MCP endpoint
                  </p>
                  <code className="mt-1 block break-all font-mono text-[0.76rem] leading-5 text-foreground">
                    {MCP_ENDPOINT_URL}
                  </code>
                </div>
                <p className="mt-2.5 text-[0.7rem] leading-5 text-muted-foreground">
                  Streamable HTTP · No account required · Native deterministic
                  readings
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Privacy and Interpretation */}
      <div className="border-y border-border/40 bg-muted/20">
        <div className="container-section !py-8 md:!py-10">
          <div className="mx-auto max-w-3xl space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p>
              Card meanings, positions and spread geometry are assembled in your
              browser. For a question-based reading, the original question with
              the card names and significators is sent to DeepSeek in one call
              for a concise English Answer; the English Reading is generated
              on our server from the native spread facts. Account information,
              profiles and unrelated history are never sent.
            </p>
            <p>
              MCP readings are different: an external AI assistant sends its
              question and card layout to Lenormand.dk, where the native
              deterministic interpretation runs on the server without any
              DeepSeek or other paid LLM call. MCP questions and readings are
              not stored in history or sent to analytics.
            </p>
            <p>
              To bring a reading with you,{" "}
              <span className="text-foreground">Copy for AI</span> exports your
              question, cards, positions and interpretation.
            </p>
          </div>
        </div>
      </div>

      {/* Learn Section */}
      <div className="container-section">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-2xl font-medium text-foreground sm:text-3xl">
            Learn Lenormand
          </h2>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="gap-2 rounded-full"
          >
            <Link href="/learn">
              <BookOpen className="h-4 w-4" />
              View All 36 Cards
            </Link>
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {previewCards.map((card) => (
            <div key={card.id} className="relative">
              <Link
                href={`/learn/card-meanings/${card.id}`}
                className="focus-ring group block rounded-xl"
              >
                <article className="flex h-full items-center gap-3 rounded-xl border border-border/45 bg-card/30 p-3 transition-[border-color,background-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/55 hover:shadow-elevation-2">
                  <div className="relative aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-[3px] shadow-elevation-1">
                    <CardImage
                      src={getCardFaceUrl(card.id)}
                      alt={`${card.name} Lenormand card, number ${card.id}`}
                      fill
                      className="object-contain"
                      sizes="56px"
                      loading="lazy"
                    />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-primary/75">
                      Card {card.id.toString().padStart(2, "0")}
                    </span>
                    <h3 className="font-display text-lg font-medium leading-tight text-foreground transition-colors group-hover:text-primary">
                      {card.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {typeof card.meaning === "string"
                        ? card.meaning
                        : card.meaning?.general}
                    </p>
                  </div>
                </article>
              </Link>
              <CardArtworkButton
                card={card}
                cards={previewCards}
                className="absolute left-3 top-3 z-10 aspect-[2/3] w-14 rounded-[3px] bg-transparent"
              >
                <span className="sr-only">Enlarge {card.name} card artwork</span>
              </CardArtworkButton>
            </div>
          ))}
        </div>
      </div>

      {/* Astrodroid Banner */}
      <div className="container-section !py-0">
        <AstrodroidBanner />
      </div>

      {/* Support / Footer CTA */}
      <div className="container-section !py-8">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-3 text-center">
          <a
            href="https://ko-fi.com/lenormand"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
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
