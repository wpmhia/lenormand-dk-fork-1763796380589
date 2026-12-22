import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ModulePageClient } from "@/components/ModulePageClient";
import { SpreadDiagram } from "@/components/learn/SpreadDiagram";
import {
  Target,
  Shuffle,
  MessageSquare,
  BookOpen,
  HelpCircle,
  Briefcase,
  Clock,
  Heart,
  TrendingUp,
} from "lucide-react";

export const metadata = {
  title: "Reading Fundamentals | Lenormand Course",
  description:
    "Learn how a Lenormand line is read as one connected whole: order, adjacency, focal point and the role of the question.",
  alternates: { canonical: "/learn/reading-fundamentals" },
};

export default function ReadingFundamentalsPage() {
  return (
    <ModulePageClient
      moduleId="reading-fundamentals"
      icon={<Target className="h-8 w-8 text-primary" />}
    >
      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <MessageSquare className="mr-3 h-6 w-6 text-primary" />
            Reading cards as a connected line
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <p className="leading-relaxed text-muted-foreground">
            The distinctive feature of Lenormand is reading cards together in
            context. A short spread is not a list of isolated keywords and it is
            not a fixed grammatical template. The cards form one line: their
            order, their neighbours and the question work together to shape the
            reading.
          </p>

          <div className="rounded-lg border border-border bg-muted/35 p-4 sm:p-6">
            <h3 className="mb-4 font-semibold text-foreground">
              Example: Three-Card Sentence
            </h3>
            <SpreadDiagram
              spreadId="sentence-3"
              cardIds={[24, 6, 31]}
              labels={["Opening", "Central", "Closing"]}
              caption="24 Heart · 6 Clouds · 31 Sun — drawn left to right as one line"
            />
            <div className="mt-5 rounded-lg border border-primary/20 bg-primary/5 p-4">
              <p className="text-sm leading-relaxed text-muted-foreground">
                <strong className="text-foreground">How it works:</strong> the
                whole three-card line is read from left to right. The middle
                card — Clouds — is the focal point of the line, not a fixed
                outcome, and the closing card is simply the final position.
                The pairs 1+2 and 2+3 show how each card meets its neighbour;
                the reading weighs the full line against the question.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <MessageSquare className="mr-3 h-6 w-6 text-primary" />
            Five-Card Sentence: one line, no fixed slots
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <p className="leading-relaxed text-muted-foreground">
            The five-card spread gives more room for a connected story. Read
            the             whole line first, then examine how neighbouring cards modify one
            another. There is no fixed grammatical template, no predetermined
            outcome slot and no automatic card number timing rule.
          </p>

          <SpreadDiagram
            spreadId="sentence-5"
            cardIds={[3, 21, 33, 4, 31]}
            labels={["1", "2", "Centre", "4", "5"]}
            highlightPositions={[3]}
            caption="5 cards in drawn order. The third card is the focal point; the line as a whole carries the meaning."
          />

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
              <h3 className="mb-2 font-semibold text-foreground">
                Reading sequence
              </h3>
              <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
                <li>Read the full line once, left to right, as a whole.</li>
                <li>Identify the central card as the focal point.</li>
                <li>
                  Check adjacent pairs (1+2, 2+3, 3+4, 4+5) and the central
                  three-card window for support and tension.
                </li>
                <li>
                  Return to the question: which part of the line actually
                  addresses it?
                </li>
                <li>
                  State the answer without turning the final card into a
                  guaranteed verdict.
                </li>
              </ol>
            </div>
            <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
              <h3 className="mb-2 font-semibold text-foreground">
                What the model does not do
              </h3>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
                <li>It does not assign fixed grammatical roles to positions.</li>
                <li>It does not treat the last card as the outcome.</li>
                <li>
                  It does not convert card numbers or pips into days, weeks or
                  months.
                </li>
                <li>
                  It does not assign Man or Woman automatically to the querent,
                  a partner or a third person.
                </li>
                <li>
                  It does not treat symbolic meaning as proof of an event.
                </li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <Shuffle className="mr-3 h-6 w-6 text-primary" />
            Basic reading steps
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-5">
            {[
              {
                step: 1,
                title: "Prepare your question",
                description:
                  "Write a concrete question. The question focuses the reading; it does not prove its assumptions.",
              },
              {
                step: 2,
                title: "Shuffle and draw",
                description:
                  "Shuffle while holding the question in mind, then draw the cards for the chosen spread in order.",
              },
              {
                step: 3,
                title: "Read the whole spread first",
                description:
                  "For a line, read left to right as one connected message. For a grid, notice rows, columns, diagonals and the centre before zooming in.",
              },
              {
                step: 4,
                title: "Study the relationships",
                description:
                  "Compare adjacent cards and relevant position relationships. Order can change emphasis; a reversed pair does not automatically say the same thing.",
              },
              {
                step: 5,
                title: "Answer from the evidence",
                description:
                  "Explain your interpretation in plain language, state uncertainty where the cards are unclear and avoid inventing people, motives or dates.",
              },
            ].map((item) => (
              <div key={item.step} className="flex items-start gap-4">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/15 text-primary">
                  <span className="text-sm font-bold">{item.step}</span>
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <BookOpen className="mr-3 h-6 w-6 text-primary" />
            Reading quality &amp; structure
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="leading-relaxed text-muted-foreground">
            Every reading uses the same core behaviour: it preserves the actual
            question, the drawn cards and their order, then explains how the
            cards inform the question. Extra cards add context, not padding.
          </p>

          <div className="rounded-lg border border-primary/20 bg-primary/5 p-5">
            <h3 className="mb-3 font-semibold text-foreground">
              A clear answer has three parts
            </h3>
            <div className="space-y-2.5 text-sm text-muted-foreground">
              <p>
                <strong className="text-foreground">1. The cards:</strong>{" "}
                what the drawn cards bring in their reviewed core sense.
              </p>
              <p>
                <strong className="text-foreground">2. The relationships:</strong>{" "}
                how order, adjacency, the focal point and the structure of the
                spread shape those meanings.
              </p>
              <p>
                <strong className="text-foreground">3. The answer:</strong> a
                direct symbolic response to the current question, grounded in
                the actual cards and positions.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
            <h3 className="mb-2 font-semibold text-foreground">
              Spread-specific method
            </h3>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                <strong className="text-foreground">3-card:</strong> preserve
                order and read the line as one connected phrase; the central
                card is the focal point.
              </p>
              <p>
                <strong className="text-foreground">5-card:</strong> preserve
                order, use relevant neighbouring combinations and keep the
                central window in view; no universal ending-card rule applies.
              </p>
              <p>
                <strong className="text-foreground">9-card:</strong> read rows,
                columns, diagonals and neighbours around the geometric centre
                without assigning a fixed chronology to positions.
              </p>
              <p>
                <strong className="text-foreground">Grand Tableau:</strong> use
                the actual 4×9 positions, houses, immediate neighbours and any
                selected focus. Directions are geometric, not universal
                past/future or conscious/unconscious labels.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <HelpCircle className="mr-3 h-6 w-6 text-primary" />
            Common Lenormand questions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="leading-relaxed text-muted-foreground">
            Lenormand is commonly used for practical everyday questions. The
            cards offer symbolic interpretation; they do not establish that an
            event, accusation or prediction is fact.
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            {[
              {
                category: "Love & relationships",
                icon: Heart,
                questions: [
                  "Will they contact me soon?",
                  "What is shaping this relationship?",
                  "How do they feel about me?",
                  "What should I understand about my ex?",
                  "Is a new relationship coming?",
                ],
              },
              {
                category: "Career & work",
                icon: Briefcase,
                questions: [
                  "What is shaping my job interview?",
                  "Should I change jobs?",
                  "What matters at work this week?",
                  "Is this a good time to start a business?",
                  "What do I need to know about my career?",
                ],
              },
              {
                category: "Timing questions",
                icon: Clock,
                questions: [
                  "When will I hear back about X?",
                  "When will this situation change?",
                  "How long until things improve?",
                  "What is the timeline for this outcome?",
                  "When should I take action?",
                ],
              },
              {
                category: "General guidance",
                icon: TrendingUp,
                questions: [
                  "What do I need to know about this situation?",
                  "What should I focus on this week?",
                  "What advice do the cards have for me?",
                  "What obstacles might I face?",
                  "What is the best path forward?",
                ],
              },
            ].map((section) => (
              <div
                key={section.category}
                className="rounded-lg border border-primary/20 bg-primary/5 p-4"
              >
                <div className="mb-3 flex items-center">
                  <section.icon className="mr-2 h-5 w-5 text-primary" />
                  <h3 className="font-semibold text-foreground">
                    {section.category}
                  </h3>
                </div>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  {section.questions.map((question) => (
                    <li key={question}>• &ldquo;{question}&rdquo;</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="status-warning text-sm">
            <h3 className="mb-2 font-semibold">How to ask Lenormand questions</h3>
            <div className="space-y-2">
              <p>
                <strong>Be specific:</strong> &ldquo;Will I get the job?&rdquo;
                is clearer than &ldquo;What about my career?&rdquo;
              </p>
              <p>
                <strong>Include a timeframe when relevant:</strong> &ldquo;What
                should I focus on this week?&rdquo; gives the line a practical
                frame, though timing is never guaranteed.
              </p>
              <p>
                <strong>Ask about others carefully:</strong> you can ask how a
                situation involves someone else, but avoid questions that try
                to control or predict someone&apos;s private internal state.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </ModulePageClient>
  );
}
