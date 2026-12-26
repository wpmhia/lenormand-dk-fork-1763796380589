import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ModulePageClient } from "@/components/ModulePageClient";
import {
  BookOpen,
  Diamond,
  Clock,
  Star,
  Heart,
  Lightbulb,
  Target,
} from "lucide-react";

export const metadata = {
  title: "History & Basics | Lenormand Course",
  description:
    "Discover what the historical record supports about Lenormand and learn the fundamental principles of the 36-card system.",
  alternates: { canonical: "/learn/history-basics" },
};

export default function HistoryBasicsPage() {
  return (
    <ModulePageClient
      moduleId="history-basics"
      icon={<BookOpen className="h-8 w-8 text-primary" />}
    >
      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle
            id="what-is-lenormand"
            className="flex items-center text-2xl text-foreground"
          >
            <Diamond className="mr-3 h-6 w-6 text-primary" />
            What is Lenormand?
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="leading-relaxed text-muted-foreground">
            Petit Lenormand is a 36-card cartomancy deck built from everyday
            images. A related 36-card German parlour game,{" "}
            <em>Das Spiel der Hoffnung</em>, was published around 1799. The
            later deck was posthumously associated with Marie-Anne Lenormand;
            the exact history of that connection is not fully documented.
          </p>
          <p className="leading-relaxed text-muted-foreground">
            The modern 36-card deck and its interpretation methods became known
            as Lenormand in the 19th century. Later publishers and practitioners
            developed the symbolic language and reading traditions connected to
            her name. This course teaches a source-compared, symbolic
            interpretation of the current question and drawn cards; it is not
            evidence of events or a guaranteed forecast.
          </p>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle
            id="origins-history"
            className="flex items-center text-2xl text-foreground"
          >
            <Clock className="mr-3 h-6 w-6 text-primary" />
            Origins & History
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h3 className="mb-3 font-semibold text-foreground">
              Marie Anne Adelaide Lenormand (1772-1843)
            </h3>
            <p className="leading-relaxed text-muted-foreground">
              A celebrated French fortune-teller whose clientele included
              high-profile figures of her era. She is remembered as one of the
              best-known diviners of her time.
            </p>
          </div>

          <div>
            <h3 className="mb-3 font-semibold text-foreground">
              Das Spiel der Hoffnung (The Game of Hope)
            </h3>
            <p className="leading-relaxed text-muted-foreground">
              <em>Das Spiel der Hoffnung</em> is a 36-card German parlour game
              published around 1799 and associated with Johann Kaspar Hechtel.
              Its surviving instructions describe the game and a playful oracle
              layout; they do not give the modern fixed divinatory meanings for
              every card.
            </p>
          </div>

          <div>
            <h3 className="mb-3 font-semibold text-foreground">
              Posthumous Naming
            </h3>
            <p className="leading-relaxed text-muted-foreground">
              After Lenormand&apos;s death in 1843, the 36-card deck became
              widely marketed under her name as the &ldquo;Petit
              Lenormand.&rdquo; The association enhanced its mystique and helped
              popularise it across Europe.
            </p>
          </div>

          <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
            <p className="text-sm text-foreground">
              <strong>Historical note:</strong> The surviving record does not
              establish that Marie-Anne Lenormand designed this 36-card deck or
              authored its current card meanings and pair methods. Treat modern
              keywords as later interpretations, not as direct quotations from
              her practice.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <Star className="mr-3 h-6 w-6 text-primary" />
            Four layers of knowledge
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-muted-foreground sm:grid-cols-2">
          <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
            <h3 className="mb-1 font-semibold text-foreground">
              Historical facts
            </h3>
            <p className="text-sm leading-relaxed">
              What a surviving source or dated document actually records, such
              as the 1799 Game of Hope and the later publishing history.
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
            <h3 className="mb-1 font-semibold text-foreground">
              Contemporary traditions
            </h3>
            <p className="text-sm leading-relaxed">
              Core meanings compared across contemporary practitioner
              references. These are editorial summaries, still pending expert
              review.
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
            <h3 className="mb-1 font-semibold text-foreground">
              School-specific techniques
            </h3>
            <p className="text-sm leading-relaxed">
              Methods that vary by author or school, such as timing tables and
              playing-card insets. They are labelled as school-specific and are
              not treated as universal doctrine.
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-muted/30 p-4">
            <h3 className="mb-1 font-semibold text-foreground">
              Lenormand.dk contextual readings
            </h3>
            <p className="text-sm leading-relaxed">
              Original interpretations generated from the reviewed core
              meanings, card order, spread geometry and question. They are
              clearly labelled as contextual, never as source-reviewed history.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <Heart className="mr-3 h-6 w-6 text-primary" />
            How this app approaches the cards
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-muted-foreground">
          <p>
            The app preserves the current question, drawn cards, order, spread
            geometry and any optional selected focus. It supplies source-compared
            core meanings and treats a combination as contextual interpretation
            unless an explicit reviewed source is recorded.
          </p>
          <p>
            Cards can support reflection on a question, but they do not
            establish that an event occurred, identify a person&apos;s motives
            or guarantee a future outcome. This course uses upright meanings;
            other contemporary practices may differ.
          </p>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <Lightbulb className="mr-3 h-6 w-6 text-primary" />
            What Lenormand can help with
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-5 text-muted-foreground">
            People commonly use Lenormand to reflect on practical questions. A
            reading is symbolic interpretation, not independent evidence that a
            real-world event or allegation is true.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              [
                "Daily guidance",
                "A single card as a prompt for reflection; it does not guarantee how the day will unfold.",
              ],
              [
                "Decision making",
                "Consider options symbolically without treating a forecast as certain.",
              ],
              [
                "Relationships",
                "Reflect on a bond without assuming unprovided events or motives.",
              ],
              [
                "Career & work",
                "Reflect on work questions; timing and outcomes are not guaranteed.",
              ],
              [
                "Problem solving",
                "Consider alternative perspectives without claiming access to hidden facts.",
              ],
              [
                "Self-reflection",
                "Explore a different angle on a personal question.",
              ],
            ].map(([title, body]) => (
              <div
                key={title}
                className="rounded-lg border border-border/60 bg-muted/25 p-4"
              >
                <h3 className="mb-1 font-semibold text-foreground">{title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {body}
                </p>
              </div>
            ))}
          </div>
          <div className="status-warning mt-6 text-sm">
            <p className="font-medium">
              Key principle: the question focuses the interpretation; it does
              not prove its assumptions.
            </p>
            <p className="mt-1">
              Be clear and specific. A focused question narrows the subject, but
              it does not guarantee an outcome. For example, ask &ldquo;Should I
              accept this job offer?&rdquo; rather than &ldquo;What about my
              career?&rdquo;
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <Target className="mr-3 h-6 w-6 text-primary" />
            Why learn Lenormand?
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {[
            [
              "Question-led interpretation",
              "The answer should address the question and explain how the drawn cards inform it.",
            ],
            [
              "Context matters",
              "A relationship question does not by itself prove a partner's actions or identify a person card.",
            ],
            [
              "Timing is uncertain",
              "Timing methods vary; the course does not promise that an event will occur by a date.",
            ],
            [
              "Accessible learning",
              "Learn the core meanings, spread structure and the source status of secondary variants.",
            ],
          ].map(([title, body]) => (
            <div key={title} className="flex items-start gap-3">
              <Target className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <h3 className="font-semibold text-foreground">{title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {body}
                </p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </ModulePageClient>
  );
}
