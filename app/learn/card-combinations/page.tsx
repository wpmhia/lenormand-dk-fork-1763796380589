import { ArrowRight, BookOpen, Combine, HelpCircle } from "lucide-react";
import Link from "next/link";
import { ModulePageClient } from "@/components/ModulePageClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CANONICAL_PAIRS } from "@/lib/card-catalog";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";

export const metadata = {
  title: "Reading Lenormand Combinations | Lenormand Course",
  description:
    "A context-first approach to ordered Lenormand combinations, with a clear distinction between source-reviewed references and original contextual readings.",
  alternates: { canonical: "/learn/card-combinations" },
};

const NATIVE_PAIR_NOTES = Object.keys(KNOWLEDGE_BANK).filter((key) =>
  key.startsWith("pair."),
).length;

export default function CardCombinationsPage() {
  return (
    <ModulePageClient
      moduleId="card-combinations"
      icon={<Combine className="h-8 w-8 text-primary" />}
    >
      <Card className="mb-8 border-primary/20 bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Combine className="h-5 w-5 text-primary" />
            A context-first method
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
          <p>
            A card pairing is an interpretive synthesis, not automatically a
            fixed dictionary entry. Start with the current question, the core
            meanings of the cards actually drawn, their order and their
            positions. Explain the best-supported reading in plain language; do
            not turn a symbol into a proven real-world event.
          </p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              Identify what the question is asking without treating its
              assumptions as evidence.
            </li>
            <li>
              Read consecutive cards in a line from left to right. Order can
              affect emphasis; do not assume the reverse order says exactly the
              same thing.
            </li>
            <li>
              Combine meanings in context rather than listing a memorised
              phrase for every pair.
            </li>
            <li>
              Use only combinations that contribute to the question. Explain
              material support and conflict without forcing every card into a
              story.
            </li>
            <li>
              Separate symbolic suggestions from claims about a named person,
              event, motive or guaranteed outcome.
            </li>
          </ol>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-muted/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-primary" />
            Keep the symbols distinct
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-muted-foreground">
          <p>
            <strong>Paths (#22)</strong> concerns choices, alternatives and
            decisions. <strong>Cross (#36)</strong> concerns burden, hardship,
            duty and suffering; it is not a synonym for Paths.
          </p>
          <p>
            <strong>Fox (#14)</strong> can concern work, strategy, self-interest,
            caution or deception depending on context. Fox alone does not prove
            infidelity.
          </p>
          <p>
            <strong>Man (#28)</strong> and <strong>Woman (#29)</strong> are
            person cards whose identity depends on the question and the selected
            focus. Neither is automatically the querent or a partner.
          </p>
          <p>
            Other secondary meanings vary by school. For example, some readers
            associate Lily with sexuality or Fish with independence; those are
            contextual variants, not automatic conclusions.
          </p>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle>How the reference layers differ</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary/80">
                Source-reviewed registry
              </p>
              <p className="mt-2 font-display text-2xl text-foreground">
                {CANONICAL_PAIRS.length} published
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                The canonical pair registry only publishes a pair when it has an
                explicit source citation, scope note and review status. No pair
                should be presented as established doctrine without them.
              </p>
            </div>
            <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary/80">
                Lenormand.dk contextual reference bank
              </p>
              <p className="mt-2 font-display text-2xl text-foreground">
                {NATIVE_PAIR_NOTES} contextual notes
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Original contextual interpretations written for this platform.
                They are not historical doctrine and are always labelled as
                original contextual readings.
              </p>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            In a production reading, one production reading call interprets the cards,
            their order, positions and spread together in the context of the
            actual question. The educational Combination Explorer instead shows
            the shared reference bank: one unordered contextual note per pair,
            not a directed reading. You can study that reference material
            directly in the explorer.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild className="gap-2">
              <Link href="/learn/combinations">
                Open the Combination Explorer
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="gap-2">
              <Link href="/learn/card-meanings">
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                Study the 36 core meanings
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </ModulePageClient>
  );
}
