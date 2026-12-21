"use client";

import Link from "next/link";
import { useLearningProgress } from "@/components/LearningProgressTracker";
import {
  BookOpen,
  ArrowRight,
  Club,
  Target,
  Star,
  Zap,
  Compass,
  LayoutGrid,
  Lightbulb,
  Brain,
  Users,
} from "lucide-react";

const MODULES = [
  {
    id: "history-basics",
    title: "History & Basics",
    description: "Where Lenormand comes from, and the 36-card system in plain terms.",
    icon: BookOpen,
    duration: "20 min",
    points: ["Historical origins", "The 36-card deck", "How the system works"],
  },
  {
    id: "card-meanings",
    title: "Card Meanings",
    description: "All thirty-six cards, with traditional cores, keywords and practical readings.",
    icon: Star,
    duration: "45 min",
    points: ["All 36 cards", "Core meanings", "Contextual nuance"],
  },
  {
    id: "reading-fundamentals",
    title: "Reading Fundamentals",
    description: "Read cards as sentences: order, adjacency, focus and a clear answer.",
    icon: Target,
    duration: "30 min",
    points: ["Cards as sentences", "5-card lines", "Question types"],
  },
  {
    id: "card-combinations",
    title: "Card Combinations",
    description: "How one card modifies another, and why context changes the same pair.",
    icon: Zap,
    duration: "25 min",
    points: ["Modifier cards", "Direction in pairs", "Context combinations"],
  },
  {
    id: "spreads",
    title: "Spreads & Layouts",
    description: "3 and 5-card lines, the Petit Tableau, and the 36-card Grand Tableau.",
    icon: Compass,
    duration: "35 min",
    points: ["Linear spreads", "Rows, columns, diagonals", "Reading a tableau"],
  },
  {
    id: "grand-tableau-techniques",
    title: "Grand Tableau Mastery",
    description: "Significators, houses, neighbours, and the documented lines through the grid.",
    icon: LayoutGrid,
    duration: "40 min",
    points: ["Significators", "Houses and neighbours", "Method limits"],
  },
  {
    id: "advanced",
    title: "Advanced Concepts",
    description: "Source-conscious notes on timing, playing-card insets and interpretive variation.",
    icon: Lightbulb,
    duration: "40 min",
    points: ["Timing methods", "Playing-card insets", "Cultural schools"],
  },
  {
    id: "marie-annes-system",
    title: "Marie-Anne and the Petit Deck",
    description: "Separate documented deck history from later reading methods.",
    icon: Club,
    duration: "30 min",
    points: ["Source limits", "Deck history", "Modern method status"],
  },
];

const RESOURCES = [
  { href: "/learn/practice", title: "Practice readings", description: "Guided five-card exercises with sample interpretations.", icon: Compass },
  { href: "/learn/case-studies", title: "Case studies", description: "Complete spreads analysed step by step, without invented facts.", icon: Users },
  { href: "/learn/ethics", title: "Ethics & limits", description: "Responsible reading, privacy and the boundaries of a symbolic spread.", icon: Target },
];

export default function LearnPage() {
  const { completedCount } = useLearningProgress();

  return (
    <div className="page-layout">
      <header className="mb-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-medium leading-tight text-foreground sm:text-4xl">
            Learn Lenormand
          </h1>
          <p className="mt-2 text-base leading-relaxed text-muted-foreground">
            A practical course in card meanings, combinations, lines and Grand Tableau technique.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/learn/history-basics">
            <span className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">
              Start learning
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
          <Link href="/cards">
            <span className="inline-flex h-11 items-center gap-2 rounded-full border border-border/70 px-5 text-sm text-foreground transition-colors hover:border-primary/50 hover:text-primary">
              Explore the deck
            </span>
          </Link>
        </div>
        <p className="text-xs text-muted-foreground md:self-end">
          {completedCount > 0 ? `${completedCount} of ${MODULES.length} modules complete` : "Progress saved on this device"}
        </p>
      </header>

      <section aria-label="Course modules" className="mb-12">
        <div className="mb-5">
          <h2 className="font-display text-2xl font-medium text-foreground">Modules</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {MODULES.map((module, index) => (
            <Link key={module.id} href={`/learn/${module.id}`} className="group block">
              <article className="flex h-full gap-3 rounded-xl border border-border/50 bg-card/30 p-4 shadow-elevation-1 transition-[border-color,background-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/50 hover:shadow-elevation-2">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-[10px] font-semibold tabular-nums text-primary" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-[15px] font-medium text-foreground transition-colors group-hover:text-primary">
                      {module.title}
                    </h3>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {module.duration}
                    </span>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{module.description}</p>
                </div>
              </article>
            </Link>
          ))}
        </div>
      </section>

      <section aria-label="Practice and resources" className="mb-10 border-t border-border/40 pt-8">
        <div className="mb-4">
          <h2 className="font-display text-2xl font-medium text-foreground">Practice</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {RESOURCES.map((resource) => (
            <Link key={resource.href} href={resource.href} className="group block">
              <article className="h-full rounded-xl border border-border/60 bg-card/40 p-4 transition-colors hover:border-primary/40 hover:bg-card">
                <div className="mb-2 flex items-center justify-between">
                  <resource.icon className="h-4 w-4 text-primary" />
                  <ArrowRight className="h-4 w-4 text-primary/50 transition-transform group-hover:translate-x-0.5" />
                </div>
                <h3 className="text-sm font-medium text-foreground group-hover:text-primary">{resource.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{resource.description}</p>
              </article>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-3 rounded-xl border border-border/60 bg-card/40 p-5 sm:grid-cols-2 md:p-6">
        <Link href="/learn/flashcards" className="group flex items-center justify-between gap-4 rounded-lg border border-border/50 bg-background/40 p-4 transition-colors hover:border-primary/40">
          <div>
            <p className="flex items-center gap-2 text-sm font-medium text-foreground group-hover:text-primary">
              <Brain className="h-4 w-4 text-primary" />
              Flashcards
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Test card meanings and combinations with spaced repetition.</p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-primary/60 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Link href="/learn/card-combinations" className="group flex items-center justify-between gap-4 rounded-lg border border-border/50 bg-background/40 p-4 transition-colors hover:border-primary/40">
          <div>
            <p className="flex items-center gap-2 text-sm font-medium text-foreground group-hover:text-primary">
              <BookOpen className="h-4 w-4 text-primary" />
              Combination library
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Study how two cards modify one another across life contexts.</p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-primary/60 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </section>
    </div>
  );
}
