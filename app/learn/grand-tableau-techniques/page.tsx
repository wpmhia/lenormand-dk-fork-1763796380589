import { Compass, Grid3X3, Users, Layers, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ModulePageClient } from "@/components/ModulePageClient";
import { SpreadDiagram } from "@/components/learn/SpreadDiagram";
import { GRAND_TABLEAU_CARDS } from "@/lib/spread-examples";
import {
  GRAND_TABLEAU_CENTRE_AXIS_POSITIONS,
  GRAND_TABLEAU_CENTRE_CONVENTION_POSITIONS,
} from "@/lib/grand-tableau-geometry";

export const metadata = {
  title: "Grand Tableau | Lenormand Course",
  description:
    "A source-conscious guide to the 4×9 Grand Tableau structure, houses, person-card focus and immediate neighbours.",
  alternates: { canonical: "/learn/grand-tableau-techniques" },
};

export default function GrandTableauTechniquesPage() {
  return (
    <ModulePageClient
      moduleId="grand-tableau-techniques"
      icon={<Compass className="h-8 w-8 text-primary" />}
    >
      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-2xl">
            <Grid3X3 className="h-6 w-6 text-primary" />
            The fixed 4×9 grid
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-muted-foreground">
          <p>
            Positions are numbered left to right, then top to bottom. The app
            supplies all 36 row and column coordinates and maps each position to
            its house card.
          </p>
          <p>
            A card at position N occupies the house named by deck card N. The
            card physically adjacent to it is a separate fact: adjacency does
            not imply house occupancy, and sharing a house does not imply
            adjacency.
          </p>
          <p>
            Immediate neighbours are the eight surrounding cells (horizontal,
            vertical and diagonal). Grid edges do not wrap. Cells at the right
            edge are not adjacent to cells at the left edge of the next row.
          </p>
          <SpreadDiagram
            spreadId="grand-tableau"
            cardIds={GRAND_TABLEAU_CARDS}
            compact
            className="mt-5 rounded-lg bg-muted/35 p-4"
            caption="Example shuffled 4×9 draw, shown with the original card artwork. This is a reading layout, not a numbered house reference."
          />
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-2xl">
            <Layers className="h-6 w-6 text-primary" />
            Centre axis and centre convention
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-muted-foreground">
          <p>
            The mathematical centre of the 4×9 grid is not a single cell. The
            centre axis consists of the {" "}
            {GRAND_TABLEAU_CENTRE_AXIS_POSITIONS.join(" and ")} in the middle
            column of the two middle rows. That geometry is calculated directly
            from the grid dimensions.
          </p>
          <p>
            The separately documented four-cell reference convention uses
            positions {GRAND_TABLEAU_CENTRE_CONVENTION_POSITIONS.join(", ")}.
            The app keeps these two references distinct and does not present
            the four-cell convention as the mathematical centre.
          </p>
          <div className="rounded-lg border border-primary/25 bg-primary/5 p-4 text-sm text-foreground">
            A centre reference is a positional focal influence. It is never a
            predetermined outcome, a guaranteed answer or a hidden future cell.
          </div>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-2xl">
            <Users className="h-6 w-6 text-primary" />
            Man, Woman and reading focus
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-muted-foreground">
          <p>
            Man (#28) and Woman (#29) are person cards. A selected reading focus
            directs attention to that card; it does not, by itself, identify the
            querent, a spouse, a partner or any particular person.
          </p>
          <p>
            Left, right, above, below and diagonal describe geometry. They do
            not have universal past/future, visible/hidden or psychological
            meanings in this application.
          </p>
          <p>
            Interpret the focus card and nearby cards only in relation to the
            current question and the actual draw. Do not infer an absent
            relationship or personal history.
          </p>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-muted/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-5 w-5 text-primary" />
            Advanced techniques: review status
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Mirrors, knight moves and other advanced tableau methods vary among
            modern schools. This application does not calculate or present them
            as established facts. They should be enabled only after a method is
            explicitly sourced, defined for this 4×9 layout and covered by
            positional regression tests.
          </p>
          <p>
            The 1799 Game of Hope source is useful for deck and game history and
            an early playful oracle layout; it is not evidence for every later
            Grand Tableau convention.
          </p>
        </CardContent>
      </Card>
    </ModulePageClient>
  );
}
