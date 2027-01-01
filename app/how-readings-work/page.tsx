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
    "How Lenormand.dk combines one concise DeepSeek English Answer with a native deterministic English Reading.",
  alternates: {
    canonical: "/how-readings-work",
  },
};

export default function HowReadingsWorkPage() {
  return (
    <div className="educational-layout page-layout">
      <div className="container mx-auto max-w-4xl px-4 py-16">
        <h1 className="mb-4 font-display text-3xl font-medium text-foreground sm:text-4xl">
          How Readings Work
        </h1>
        <p className="mb-12 text-lg text-muted-foreground">
          Lenormand.dk uses exact native spread facts and source-compared
          traditional card cores. For a question-based website reading, one
          DeepSeek Flash call understands the original question in any language
          and returns a concise English Answer. The English Reading is generated
          on Lenormand.dk&apos;s server by deterministic NLG from the native
          cards, geometry and house facts. MCP readings skip the DeepSeek call
          and return the same server-side deterministic interpretation directly
          to an external AI assistant. Traditional card meanings remain available
          in Learn and through card interactions, and the Daily Card uses local
          editorial content.
        </p>

        <div className="space-y-8">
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
                  <strong>Card meanings</strong>: Source-compared core
                  meanings for all 36 cards, with expert review status shown.
                </li>
                <li>
                  <strong>Card combinations</strong>: Interpreted in the
                  question and spread context. No pair is called established
                  doctrine unless it is source-reviewed in the canonical registry.
                </li>
                <li>
                  <strong>Spread geometry</strong>: The app knows whether
                  you are reading a 3-card line, a 9-card Petit Tableau, or a
                  36-card Grand Tableau, and formats the reading structure
                  accordingly.
                </li>
                <li>
                  <strong>Grand Tableau structure</strong>: The 4×9 grid,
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
                How a question-based reading is generated
              </h2>
            </div>
            <div className="space-y-8 leading-relaxed text-muted-foreground">
              <div>
                <h3 className="mb-3 text-lg font-medium text-foreground">
                  1. Native facts and traditional knowledge
                </h3>
                <p>
                  Your cards are drawn in your browser. The app holds the original
                  question, the drawn cards and their exact positions, the
                  selected spread method and geometry, valid named relationships,
                  applicable houses, significator positions, contextual
                  combination notes and concise source-compared card meanings.
                  These full facts drive the deterministic Reading generated on
                  our server. For the Answer, DeepSeek receives the question, drawn
                  cards and positions, named valid relationships, houses,
                  significators, card cores, contextual combination notes and the
                  optional subject gender for pronouns about the person asked
                  about. No question classification, polarity score or
                  deterministic conclusion is sent.
                </p>
                <p className="mt-3">
                  Traditional card meanings and spread geometry remain available
                  in Learn and through card interactions; they make no provider
                  request.
                </p>
              </div>

              <div>
                <h3 className="mb-3 text-lg font-medium text-foreground">
                  2. One DeepSeek Answer call and a server-side Reading
                </h3>
                <p>
                  The server sends the original question, drawn cards and positions,
                  named valid relationships, houses, optional subject gender,
                  significators, traditional card cores and contextual combination
                  notes to DeepSeek Flash in one request. The subject gender only
                  guides pronouns for the person asked about and never changes card
                  meanings or significators. DeepSeek understands the question
                  directly and returns an English Answer whose length is
                  proportionate to the spread and question; an exhaustive
                  card-by-card explanation is not requested. A deterministic
                  English NLG Reading then explains the cards, rows, columns,
                  significators and house relationships on our server without a
                  provider call. There is no separate understanding, translation,
                  repair or second model call.
                </p>
                <p className="mt-3">
                  If the provider is unavailable, times out or returns incomplete
                  output, Lenormand.dk shows a retryable error. It does not
                  silently fall back to an older deterministic interpretation
                  engine. Daily Card readings use local editorial content and do
                  not call DeepSeek.
                </p>
              </div>

              <div>
                <h3 className="mb-3 text-lg font-medium text-foreground">
                  MCP: the same native engine without DeepSeek
                </h3>
                <p>
                  External AI assistants can connect through{" "}
                  <Link
                    href="/mcp"
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    Lenormand.dk&apos;s MCP endpoint
                  </Link>
                  . The external assistant understands the question and composes
                  the final answer. Lenormand.dk generates the authoritative
                  native deterministic reading on its server from the same spread
                  facts, card meanings, combinations and geometry, without
                  calling DeepSeek or any other paid LLM. MCP questions and
                  readings are processed in memory and are not stored in reading
                  history or sent to analytics.
                </p>
              </div>

              <div>
                <h3 className="mb-3 text-lg font-medium text-foreground">
                  Optional: Copy for AI
                </h3>
                <p>
                  <strong>Copy for AI</strong> is an optional secondary feature.
                  It builds a self-contained context in your browser (question,
                  cards, positions, geometry, houses and the completed reading)
                  and copies it to your clipboard. The copy action
                  itself sends nothing and calls no external service.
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
                  <strong>Upright-only in this app</strong>: This
                  application does not interpret reversals; some contemporary
                  schools use them.
                </li>
                <li>
                  <strong>Combination reading</strong>: Multi-card
                  readings synthesize adjacent and relevant cards in context;
                  uncatalogued pairs are not fixed doctrine.
                </li>
                <li>
                  <strong>Line reading</strong>: 3-card and 5-card
                  spreads preserve left-to-right order; pair order is not
                  silently reversed.
                </li>
                <li>
                  <strong>Petit Tableau</strong>: The 9-card grid supplies
                  rows, columns, diagonals, and a central focal card; only
                  question-relevant lines need synthesis, without chronology.
                </li>
                <li>
                  <strong>Grand Tableau</strong>: The full 36-card spread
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
