import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ModulePageClient } from "@/components/ModulePageClient";
import { SpreadDiagram } from "@/components/learn/SpreadDiagram";
import { SPREAD_DEFINITIONS, type SpreadId } from "@/lib/spread-definitions";
import { SPREAD_PREVIEW_CARDS } from "@/lib/spread-examples";
import {
  GRAND_TABLEAU_CENTRE_AXIS_POSITIONS,
  GRAND_TABLEAU_CENTRE_CONVENTION_POSITIONS,
  GRAND_TABLEAU_ROWS,
  GRAND_TABLEAU_COLUMNS,
} from "@/lib/grand-tableau-geometry";
import { Compass, MapPin, Target, TrendingUp, Info } from "lucide-react";

export const metadata = {
  title: "Spreads & Layouts | Lenormand Course",
  description:
    "From the single card and three- or five-card lines to the Petit Tableau and the 4×9 Grand Tableau.",
  alternates: { canonical: "/learn/spreads" },
};

const SPREAD_GROUPS: Array<{
  category: string;
  description: string;
  spreads: Array<{
    id: SpreadId;
    difficulty: "Beginner" | "Intermediate" | "Expert";
    useCase: string;
    layout: string;
    labels?: string[];
  }>;
}> = [
  {
    category: "Single Card",
    description: "One card read directly against a focused question.",
    spreads: [
      {
        id: "single-card",
        difficulty: "Beginner",
        useCase: "A concise question or daily reflection; not a guaranteed answer.",
        layout: "One card, read directly against the question.",
      },
    ],
  },
  {
    category: "3-Card Sentence",
    description: "A short ordered line for a focused question.",
    spreads: [
      {
        id: "sentence-3",
        difficulty: "Beginner",
        useCase: "Foundational line reading for any focused question.",
        layout: "Three cards left to right as one connected line.",
        labels: ["Opening", "Central", "Closing"],
      },
    ],
  },
  {
    category: "5-Card Sentence",
    description: "A longer ordered line with room for more context.",
    spreads: [
      {
        id: "sentence-5",
        difficulty: "Intermediate",
        useCase: "A focused question that benefits from more connected card context.",
        layout: "Five cards left to right as one connected line.",
        labels: ["1", "2", "Centre", "4", "5"],
      },
    ],
  },
  {
    category: "Petit Tableau",
    description: "A nine-card 3×3 grid read in lines around its geometric centre.",
    spreads: [
      {
        id: "comprehensive",
        difficulty: "Intermediate",
        useCase: "A broad question where rows, columns and diagonals add context.",
        layout: "3 rows × 3 columns. Numbering gives position only, not time order.",
      },
    ],
  },
  {
    category: "Grand Tableau",
    description: "All 36 cards in four rows of nine, read with houses and neighbours.",
    spreads: [
      {
        id: "grand-tableau",
        difficulty: "Expert",
        useCase: "A broad question that benefits from the full deck; not a guaranteed forecast.",
        layout: "4 rows × 9 columns. Card positions and houses are mapped separately.",
      },
    ],
  },
];

const TECHNIQUES = [
  {
    name: "Ordered lines",
    description:
      "Read a linear spread in supplied order from left to right. Reversing a pair can change its emphasis; do not assume the reverse says the same thing.",
    icon: TrendingUp,
  },
  {
    name: "Relevant geometry",
    description:
      "Use only rows, columns, diagonals, adjacency and houses that exist in the current spread and materially address the question.",
    icon: Compass,
  },
  {
    name: "Houses and adjacency",
    description:
      "In a Grand Tableau, house occupancy and immediate neighbouring cells are separate relationships. Neighbours are the eight surrounding cells; grid edges do not wrap.",
    icon: Target,
  },
];

const CENTRE_AXIS = new Set(GRAND_TABLEAU_CENTRE_AXIS_POSITIONS);
const CENTRE_CONVENTION = new Set(GRAND_TABLEAU_CENTRE_CONVENTION_POSITIONS);

export default function SpreadsPage() {
  return (
    <ModulePageClient
      moduleId="spreads"
      icon={<Compass className="h-8 w-8 text-primary" />}
    >
      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle
            id="popular-spreads"
            className="flex items-center text-2xl text-foreground"
          >
            <Compass className="mr-3 h-6 w-6 text-primary" />
            Spreads used by the app
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
            These definitions come from the same spread registry the readings
            use. Every example below is a shuffled draw shown with card artwork;
            the numbers on the cards are their deck numbers, not position labels.
          </p>
          <div className="space-y-8">
            {SPREAD_GROUPS.map((group) => (
              <section key={group.category} id={group.category.toLowerCase().replace(/\s+/g, "-")}>
                <div className="mb-4">
                  <h2 className="mb-1 font-display text-2xl font-medium text-foreground">
                    {group.category}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {group.description}
                  </p>
                </div>
                <div className="space-y-5">
                  {group.spreads.map((item) => {
                    const definition = SPREAD_DEFINITIONS[item.id];
                    const positions =
                      "positions" in definition ? definition.positions : undefined;
                    const exampleCards =
                      SPREAD_PREVIEW_CARDS[item.id] ??
                      Array.from({ length: definition.cardCount }, (_, i) => i + 1);
                    return (
                      <Card
                        key={item.id}
                        className="interactive-card shadow-none"
                        data-selected="true"
                      >
                        <CardContent className="p-5 sm:p-6">
                          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-lg font-semibold text-foreground">
                                  {definition.label}
                                </h3>
                                <Badge variant="outline">
                                  {definition.cardCount} card
                                  {definition.cardCount === 1 ? "" : "s"}
                                </Badge>
                                <Badge variant="secondary">{item.difficulty}</Badge>
                              </div>
                              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                                {definition.description}
                              </p>
                            </div>
                          </div>

                          <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center">
                            <div className="rounded-lg bg-muted/40 p-4">
                              <h4 className="mb-2 text-sm font-semibold text-foreground">
                                Example layout
                              </h4>
                              <SpreadDiagram
                                spreadId={item.id}
                                cardIds={exampleCards}
                                labels={item.labels}
                                highlightPositions={
                                  item.id === "sentence-5" ? [3] : undefined
                                }
                                compact={item.id === "grand-tableau"}
                                caption={
                                  item.id === "grand-tableau"
                                    ? "A shuffled 36-card draw in 4×9 order, shown with card artwork."
                                    : `Shuffled example: ${exampleCards.length} drawn cards.`
                                }
                              />
                            </div>

                            <div className="space-y-3 text-sm">
                              <div className="rounded-lg border border-border/60 bg-card/50 p-3">
                                <p className="font-medium text-foreground">Layout</p>
                                <p className="mt-0.5 text-muted-foreground">{item.layout}</p>
                              </div>
                              <div className="rounded-lg border border-border/60 bg-card/50 p-3">
                                <p className="font-medium text-foreground">Best for</p>
                                <p className="mt-0.5 text-muted-foreground">{item.useCase}</p>
                              </div>
                              {positions ? (
                                <details className="rounded-lg border border-border/60 bg-card/50 p-3">
                                  <summary className="cursor-pointer font-medium text-foreground">
                                    Positions &amp; meanings
                                  </summary>
                                  <div className="mt-3 grid gap-2">
                                    {positions.map((position) => (
                                      <div key={position.index} className="flex gap-2 text-xs">
                                        <span className="step-number h-6 w-6 shrink-0 text-[10px]">
                                          {position.index + 1}
                                        </span>
                                        <div>
                                          <p className="font-medium text-foreground">
                                            {position.label}
                                          </p>
                                          <p className="text-muted-foreground">
                                            {position.meaning}
                                          </p>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </details>
                              ) : null}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <Target className="mr-3 h-6 w-6 text-primary" />
            Advanced reading techniques
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            {TECHNIQUES.map((technique) => (
              <div
                key={technique.name}
                className="rounded-lg border border-border/60 bg-muted/30 p-4"
              >
                <technique.icon className="mb-2 h-5 w-5 text-primary" aria-hidden="true" />
                <h4 className="text-sm font-semibold text-foreground">
                  {technique.name}
                </h4>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {technique.description}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            A reader may also apply an optional modern frame such as
            Situation–Challenge–Advice to a three-card line. It is a chosen
            overlay, not the app&apos;s preset and not a universal Lenormand
            rule; a third card in such a frame does not guarantee advice or
            resolution.
          </p>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <MapPin className="mr-3 h-6 w-6 text-primary" />
            The Grand Tableau: 4×9 structure
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="leading-relaxed text-muted-foreground">
            The Grand Tableau uses all 36 cards in four rows of nine. The
            surviving 1799 Game of Hope source documents a game and a playful
            oracle layout; it does not establish every modern Grand Tableau
            technique or fixed card meaning.
          </p>

          <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
            <p className="text-sm leading-relaxed text-foreground">
              <strong>Person cards:</strong> Man (#28) and Woman (#29) can serve
              as person cards or an explicitly selected reading focus. Do not
              automatically identify either card as the querent, their partner
              or another real person.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-lg bg-muted/40 p-4">
              <h4 className="mb-3 font-semibold text-foreground">
                Example drawn layout
              </h4>
              <SpreadDiagram
                spreadId="grand-tableau"
                cardIds={SPREAD_PREVIEW_CARDS["grand-tableau"]}
                compact
                caption="Shuffled 36-card draw with card artwork. Position is where each card lands; houses are read separately."
              />
            </div>
            <div className="rounded-lg border border-border/60 bg-card/50 p-4">
              <h4 className="mb-1 font-semibold text-foreground">
                Numbered house-position reference
              </h4>
              <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
                This is not a drawn reading. It shows the fixed cell numbers:
                position N is read in House N (the house named by deck card N).
              </p>
              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: `repeat(${GRAND_TABLEAU_COLUMNS}, minmax(0, 1fr))` }}
              >
                {Array.from(
                  { length: GRAND_TABLEAU_ROWS * GRAND_TABLEAU_COLUMNS },
                  (_, i) => i + 1,
                ).map((position) => (
                  <div
                    key={position}
                    className={`flex aspect-square items-center justify-center rounded text-[10px] font-semibold tabular-nums sm:text-xs ${
                      CENTRE_AXIS.has(position)
                        ? "bg-primary text-primary-foreground"
                        : CENTRE_CONVENTION.has(position)
                          ? "border border-primary/60 bg-primary/15 text-primary"
                          : "bg-muted text-foreground/80"
                    }`}
                  >
                    {position}
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-1 text-[11px] leading-relaxed text-muted-foreground">
                <p>
                  <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-primary align-middle" />
                  Mathematical centre axis: positions{" "}
                  {GRAND_TABLEAU_CENTRE_AXIS_POSITIONS.join(" and ")} (middle
                  column in the two middle rows).
                </p>
                <p>
                  <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border border-primary/60 bg-primary/15 align-middle" />
                  Separately documented four-cell reference convention:
                  positions {GRAND_TABLEAU_CENTRE_CONVENTION_POSITIONS.join(", ")}.
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center text-2xl text-foreground">
            <Info className="mr-3 h-6 w-6 text-primary" />
            Fourth-row positions in a 4×9 tableau
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="leading-relaxed text-muted-foreground">
            Positions 33–36 are ordinary cells in the fourth row. They do not
            form a separate fate row or universal outcome zone; read them
            through their houses, positions and relationships with the question
            and any selected focus.
          </p>
        </CardContent>
      </Card>
    </ModulePageClient>
  );
}
