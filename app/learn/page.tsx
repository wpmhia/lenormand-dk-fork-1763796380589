"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Circle,
  FileText,
  PenLine,
  Shuffle,
} from "lucide-react";
import { useLearningProgressStore } from "@/hooks/useLearningProgress";
import {
  COURSE_MODULES,
  TOTAL_COURSE_MODULES,
} from "@/lib/learn/course";

const PRACTICE_LINKS = [
  {
    href: "/learn/flashcards",
    title: "Flashcards",
    description:
      "Review due cards, revisit difficult ones and study all 36 with lightweight spaced repetition.",
    icon: Brain,
  },
  {
    href: "/learn/combinations",
    title: "Combination explorer",
    description:
      "Choose two cards, reverse their order and see how the native engine reads the relationship.",
    icon: Shuffle,
  },
  {
    href: "/learn/practice",
    title: "Practice readings",
    description:
      "Guided single card, three- and five-card lines, Petit Tableau and Grand Tableau examples.",
    icon: PenLine,
  },
  {
    href: "/learn/case-studies",
    title: "Case studies",
    description:
      "Complete fictional readings analysed step by step, with context and limits kept clear.",
    icon: FileText,
  },
] as const;

export default function LearnPage() {
  const {
    mounted,
    completedCount,
    totalModules,
    nextModule,
    latestModule,
    flashcards,
    moduleProgress,
  } = useLearningProgressStore();

  const firstModule = COURSE_MODULES[0]!;
  const hasStarted = mounted && (completedCount > 0 || Boolean(latestModule));
  const primaryTarget = nextModule ?? firstModule;
  const primaryHref =
    mounted && !nextModule ? "/learn/flashcards" : primaryTarget.href;
  const primaryLabel =
    mounted && !nextModule
      ? "Review with flashcards"
      : hasStarted
        ? "Continue learning"
        : "Start learning";

  const reviewedCardCount = Object.values(flashcards).filter(
    (entry) => entry.reviews > 0,
  ).length;

  return (
    <div className="min-h-screen bg-background">
      <section className="relative overflow-hidden border-b border-border/50">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(46rem_24rem_at_18%_10%,hsl(var(--gold)/0.10),transparent_68%),radial-gradient(34rem_20rem_at_88%_18%,hsl(var(--teal)/0.35),transparent_72%)]"
        />
        <div className="container relative py-6 sm:py-8 lg:py-10">
          <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-10">
            <div className="max-w-2xl">
              <p className="section-kicker mb-3">
                Lenormand · Learn with Élise Laurent
              </p>
              <h1 className="font-display text-4xl font-medium leading-[1.04] tracking-[-0.01em] text-ivory sm:text-5xl lg:text-[3.4rem]">
                Learn the Art of <span className="italic text-primary/95">Lenormand</span>
              </h1>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-foreground/80 sm:text-lg">
                From your first card to the Grand Tableau. Discover how the cards
                speak when you read them together.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Link
                  href={primaryHref}
                  className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  {primaryLabel}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/cards"
                  className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full border border-primary/40 px-5 text-sm text-foreground transition-colors hover:border-primary/70 hover:text-primary"
                >
                  Explore the deck
                </Link>
              </div>

              <p
                className="mt-4 text-xs text-muted-foreground"
                aria-live="polite"
              >
                {mounted ? (
                  completedCount > 0 || hasStarted ? (
                    <>
                      {completedCount} of {totalModules} modules complete
                      {nextModule
                        ? ` · Next: ${nextModule.title}`
                        : " · Course complete"}
                    </>
                  ) : (
                    `0 of ${totalModules} modules complete · Progress is saved on this device`
                  )
                ) : (
                  "Your learning progress is saved on this device"
                )}
              </p>
            </div>

            <figure className="mx-auto w-full max-w-[560px] lg:mx-0 lg:ml-auto">
              <div className="overflow-hidden rounded-xl border border-primary/25 bg-card/40 p-1.5 shadow-elevation-3">
                <picture>
                  <source
                    type="image/avif"
                    srcSet="/images/learn/elise-learn-hero-640.avif 640w, /images/learn/elise-learn-hero-960.avif 960w, /images/learn/elise-learn-hero-1280.avif 1280w, /images/learn/elise-learn-hero.avif 1672w"
                    sizes="(max-width: 640px) 92vw, (max-width: 1024px) 90vw, 540px"
                  />
                  <source
                    type="image/webp"
                    srcSet="/images/learn/elise-learn-hero-640.webp 640w, /images/learn/elise-learn-hero-960.webp 960w, /images/learn/elise-learn-hero-1280.webp 1280w, /images/learn/elise-learn-hero.webp 1672w"
                    sizes="(max-width: 640px) 92vw, (max-width: 1024px) 90vw, 540px"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/learn/elise-learn-hero.webp"
                    alt="Élise Laurent in a burgundy Victorian velvet dress, gold-wire spectacles and a polished gold choker, standing beside a chalkboard and an open book in a study."
                    width={1672}
                    height={941}
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    className="block aspect-[16/9] w-full rounded-lg object-cover object-center"
                  />
                </picture>
              </div>
              <figcaption className="mt-2 text-center text-[11px] leading-relaxed text-muted-foreground/80 lg:text-right">
                Élise Laurent is Lenormand.dk&apos;s fictional editorial guide.
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      <div className="container py-8 md:py-10">
        <section aria-label="Course modules">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="section-kicker mb-1.5">Your learning journey</p>
              <h2 className="font-display text-2xl font-medium text-ivory sm:text-3xl">
                {mounted
                  ? `${completedCount} of ${TOTAL_COURSE_MODULES} complete`
                  : `0 of ${TOTAL_COURSE_MODULES} complete`}
              </h2>
            </div>
            <Link
              href="/learn/card-meanings"
              className="focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-full text-sm text-primary/85 transition-colors hover:text-primary"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Meet the 36 cards
            </Link>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {COURSE_MODULES.map((module) => {
              const isComplete =
                mounted && Boolean(moduleProgress[module.id]?.completed);
              return (
                <ModuleCard
                  key={module.id}
                  module={module}
                  isComplete={isComplete}
                  mounted={mounted}
                />
              );
            })}
          </div>
        </section>

        <section
          aria-label="Practice with Élise"
          className="mt-10 border-t border-border/50 pt-8"
        >
          <div className="mb-5">
            <p className="section-kicker mb-1.5">Practice with Élise</p>
            <h2 className="font-display text-2xl font-medium text-ivory sm:text-3xl">
              Learn by doing
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PRACTICE_LINKS.map((resource) => (
              <Link
                key={resource.href}
                href={resource.href}
                className="focus-ring group block rounded-xl"
              >
                <article className="interactive-card flex h-full flex-col p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <resource.icon
                      className="h-4 w-4 text-primary"
                      aria-hidden="true"
                    />
                    <ArrowRight
                      className="h-4 w-4 text-primary/55 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="text-sm font-medium text-foreground transition-colors group-hover:text-primary">
                    {resource.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {resource.description}
                  </p>
                  {resource.href === "/learn/flashcards" && mounted ? (
                    <p className="mt-3 text-[11px] text-primary/80">
                      {reviewedCardCount > 0
                        ? `${reviewedCardCount} of 36 reviewed`
                        : "All 36 cards ready to review"}
                    </p>
                  ) : null}
                </article>
              </Link>
            ))}
          </div>
          <p className="mt-5 text-xs text-muted-foreground">
            <Link
              href="/learn/ethics"
              className="focus-ring rounded-sm underline underline-offset-4 hover:text-primary"
            >
              Ethics &amp; reading limits
            </Link>{" "}
            — responsible practice and the boundaries of a symbolic spread.
          </p>
        </section>
      </div>
    </div>
  );
}

function ModuleCard({
  module,
  isComplete,
  mounted,
}: {
  module: (typeof COURSE_MODULES)[number];
  isComplete: boolean;
  mounted: boolean;
}) {
  return (
    <Link href={module.href} className="focus-ring group block rounded-xl">
      <article
        className="interactive-card flex h-full gap-3 p-4"
        data-selected={isComplete ? "true" : "false"}
      >
        <span
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/35 bg-primary/10 text-[11px] font-semibold tabular-nums text-primary"
          aria-hidden="true"
        >
          {String(module.order).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-[15px] font-medium text-foreground transition-colors group-hover:text-primary">
              {module.title}
            </h3>
            <span className="mt-0.5 shrink-0">
              {mounted && isComplete ? (
                <CheckCircle2
                  className="h-4 w-4 text-primary"
                  aria-label="Completed"
                />
              ) : (
                <Circle
                  className="h-4 w-4 text-muted-foreground/70"
                  aria-hidden="true"
                />
              )}
            </span>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {module.description}
          </p>
          <p className="mt-2 text-[11px] text-muted-foreground/85">
            {module.duration} · {module.difficulty}
          </p>
        </div>
      </article>
    </Link>
  );
}
