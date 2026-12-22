import { Metadata } from "next";
import {
  BookOpen,
  BrainCircuit,
  LayoutGrid,
  Layers,
  Shield,
} from "lucide-react";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How Readings Work | Lenormand",
  description:
    "How Lenormand.dk combines AI question understanding, deterministic Lenormand interpretation and AI-assisted narrative rendering.",
  alternates: {
    canonical: "/how-readings-work",
  },
};

export default function HowReadingsWorkPage() {
  return (
    <div className="page-layout">
      <div className="container mx-auto max-w-4xl px-4 py-16">
        <h1 className="mb-4 font-display text-3xl font-medium text-foreground sm:text-4xl">
          How Readings Work
        </h1>
        <p className="mb-12 text-lg text-muted-foreground">
          Lenormand.dk is a traditional reading method supported by a carefully
          defined architecture: AI question understanding, deterministic
          Lenormand interpretation and AI-assisted narrative rendering.
        </p>

        <div className="space-y-12">
          <section>
            <div className="mb-4 flex items-center gap-3">
              <Layers className="h-6 w-6 text-primary" />
              <h2 className="font-display text-2xl font-medium text-foreground">
                What the app uses
              </h2>
            </div>
            <div className="space-y-3 leading-relaxed text-muted-foreground">
              <p>
                Every reading starts with real Lenormand structure. The app uses
                the spread you select, the cards you draw (whether virtually or
                from your physical deck), and the full 36-card Lenormand system.
              </p>
              <ul className="list-disc space-y-2 pl-6">
                <li>
                  <strong>Card meanings</strong> &mdash; Source-compared core
                  meanings for all 36 cards, with expert review status shown.
                </li>
                <li>
                  <strong>Card combinations</strong> &mdash; Interpreted in the
                  question and spread context. No pair is called established
                  doctrine unless it is source-reviewed in the canonical registry.
                </li>
                <li>
                  <strong>Spread geometry</strong> &mdash; The app knows whether
                  you are reading a 3-card line, a 9-card Petit Tableau, or a
                  36-card Grand Tableau, and formats the reading structure
                  accordingly.
                </li>
                <li>
                  <strong>Grand Tableau structure</strong> &mdash; The 4×9 grid,
                  all houses, and immediate Man/Woman neighbours are supplied
                  from actual coordinates. House occupancy and adjacency remain
                  separate; unsupported mirror methods are not supplied.
                </li>
              </ul>
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-center gap-3">
              <BrainCircuit className="h-6 w-6 text-primary" />
              <h2 className="font-display text-2xl font-medium text-foreground">
                The three stages of a reading
              </h2>
            </div>
            <div className="space-y-8 leading-relaxed text-muted-foreground">
              <div>
                <h3 className="mb-2 text-lg font-medium text-foreground">
                  1. AI question understanding
                </h3>
                <p>
                  When you enter a non-empty question, its text is sent through
                  our server to DeepSeek to produce a structured English
                  understanding of the question: its subject, intent, temporal
                  framing and nuance. Follow-up questions may also include the
                  original question and recent conversation context so that
                  pronouns resolve correctly. At this stage DeepSeek receives
                  only question text and relevant conversation context &mdash;
                  never your drawn cards, spread geometry or reading.
                </p>
                <p className="mt-3">
                  Daily-card readings and readings with an empty question do not
                  call DeepSeek. Question understanding is cached for reuse when
                  only the drawn cards or spread change.
                </p>
              </div>

              <div>
                <h3 className="mb-2 text-lg font-medium text-foreground">
                  2. Deterministic Lenormand interpretation
                </h3>
                <p>
                  Your cards are drawn in your browser, and the native Lenormand
                  engine builds the authoritative interpretation on your device.
                  It combines the full 36-card catalog, the question
                  understanding, ordered positions, spread geometry, relevant
                  lines, combinations and houses into a structured
                  interpretation plan.
                </p>
                <p className="mt-3">
                  This layer is deterministic: the same cards, spread and
                  question context produce the same structural reading. It
                  determines the direction, evidence, caveats and conclusion, and
                  it never invents extra cards or treats uncatalogued pairings as
                  fixed doctrine. It also produces a complete native Answer and
                  Reading that remains available as the fallback if narrative
                  rendering is unavailable.
                </p>
              </div>

              <div>
                <h3 className="mb-2 text-lg font-medium text-foreground">
                  3. AI-assisted narrative rendering
                </h3>
                <p>
                  For question-based readings, DeepSeek Flash receives an
                  authoritative brief built from the native plan and renders the
                  final Answer and Reading as natural prose. That brief contains
                  your question, the spread and drawn cards with their positions,
                  the question understanding, contextual card meanings, the
                  selected relationships and the computed interpretation plan.
                  The model is asked to express that plan faithfully, not to
                  reinterpret the cards or invent evidence.
                </p>
                <p className="mt-3">
                  Its response is parsed and validated against the plan. If the
                  narrative service is unavailable, returns invalid output or
                  contradicts the plan, Lenormand.dk displays the deterministic
                  native reading instead. A reading is never blocked or replaced
                  with unsupported claims.
                </p>
              </div>

              <div>
                <h3 className="mb-2 text-lg font-medium text-foreground">
                  Optional: Copy for AI
                </h3>
                <p>
                  <strong>Copy for AI</strong> is an optional secondary feature.
                  It builds a complete, self-contained reading context in your
                  browser &mdash; question, cards, positions, relationships and
                  the authoritative interpretation &mdash; and copies it to your
                  clipboard so you can paste it into an AI assistant of your
                  choice. The copy action itself sends nothing and calls no
                  external service.
                </p>
              </div>
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-center gap-3">
              <Shield className="h-6 w-6 text-primary" />
              <h2 className="font-display text-2xl font-medium text-foreground">
                Daily Card is different
              </h2>
            </div>
            <div className="space-y-3 leading-relaxed text-muted-foreground">
              <p>
                The Daily Card does <strong>not</strong> use the AI at all. It
                is fully deterministic:
              </p>
              <ul className="list-disc space-y-2 pl-6">
                <li>A single card is drawn randomly from the 36-card deck</li>
                <li>
                  The app displays an authored daily interpretation, three
                  keywords and one practical focus for the day
                </li>
                <li>
                  Everything comes from the shared local daily-card content
                  source, not from an AI model
                </li>
                <li>
                  It is instant, free, and the same editorial reading is shown
                  to everyone who draws the same card that day
                </li>
              </ul>
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-center gap-3">
              <BookOpen className="h-6 w-6 text-primary" />
              <h2 className="font-display text-2xl font-medium text-foreground">
                What makes it Lenormand
              </h2>
            </div>
            <div className="space-y-3 leading-relaxed text-muted-foreground">
              <p>
                The app uses a source-conscious Lenormand-style method and marks
                where review is still pending:
              </p>
              <ul className="list-disc space-y-2 pl-6">
                <li>
                  <strong>Upright-only in this app</strong> &mdash; This
                  application does not interpret reversals; some contemporary
                  schools use them.
                </li>
                <li>
                  <strong>Combination reading</strong> &mdash; Multi-card
                  readings synthesize adjacent and relevant cards in context;
                  uncatalogued pairs are not fixed doctrine.
                </li>
                <li>
                  <strong>Line reading</strong> &mdash; 3-card and 5-card
                  spreads preserve left-to-right order; pair order is not
                  silently reversed.
                </li>
                <li>
                  <strong>Petit Tableau</strong> &mdash; The 9-card grid supplies
                  rows, columns, diagonals, and a central focal card; only
                  question-relevant lines need synthesis, without chronology.
                </li>
                <li>
                  <strong>Grand Tableau</strong> &mdash; The full 36-card spread
                  supplies the 4×9 grid, all 36 houses, and bounded immediate
                  person-card neighbours. Adjacency and house occupancy are
                  separate; mirror methods are not currently treated as doctrine.
                </li>
              </ul>
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-center gap-3">
              <LayoutGrid className="h-6 w-6 text-primary" />
              <h2 className="font-display text-2xl font-medium text-foreground">
                What readings are not
              </h2>
            </div>
            <div className="space-y-3 leading-relaxed text-muted-foreground">
              <p>
                Lenormand readings are tools for reflection and practical
                guidance. They are not:
              </p>
              <ul className="list-disc space-y-2 pl-6">
                <li>Medical, legal, financial, or emergency advice</li>
                <li>A guarantee of future events</li>
                <li>Substitutes for professional consultation</li>
              </ul>
              <p>
                Use readings as a mirror for your own thinking and as practical
                guidance for the situations you face.
              </p>
            </div>
          </section>

          <div className="rounded-lg border border-primary/20 bg-primary/5 p-6 text-center">
            <p className="text-sm text-muted-foreground">
              Ready for a reading?{" "}
              <Link href="/read/new" className="text-primary hover:underline">
                Start here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
