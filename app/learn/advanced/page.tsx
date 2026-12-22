import { Clock, Globe, Grid3X3, Spade, Layers } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ModulePageClient } from "@/components/ModulePageClient";

export const metadata = {
  title: "Advanced Concepts | Lenormand Course",
  description:
    "Distinguish school-specific timing, playing-card insets, interpretive variation and the limits of a symbolic spread.",
  alternates: { canonical: "/learn/advanced" },
};

export default function AdvancedPage() {
  return (
    <ModulePageClient
      moduleId="advanced"
      icon={<Grid3X3 className="h-8 w-8 text-primary" />}
    >
      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Layers className="h-5 w-5 text-primary" />
            Four kinds of claim
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-muted-foreground">
          <p>
            Keep four layers apart whenever you study or explain a technique:
          </p>
          <ul className="list-disc space-y-2 pl-5 text-sm">
            <li>
              <strong className="text-foreground">Historical facts</strong>:
              what a dated source actually records.
            </li>
            <li>
              <strong className="text-foreground">Contemporary traditions</strong>:
              source-compared core meanings and common reading conventions.
            </li>
            <li>
              <strong className="text-foreground">School-specific techniques</strong>:
              methods that differ by author or tradition, such as timing tables
              and playing-card insets.
            </li>
            <li>
              <strong className="text-foreground">Lenormand.dk contextual interpretations</strong>:
              original readings generated from the reviewed core meanings,
              order, geometry and question. They are not historical doctrine.
            </li>
          </ul>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Clock className="h-5 w-5 text-primary" />
            Timing
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-muted-foreground">
          <p>
            Timing tables differ by source and school. A requested observation
            window frames the question; it does not establish when an event will
            happen.
          </p>
          <p>
            This course does not teach a formula that converts card numbers or
            pips into days, weeks or months. The app also does not send
            learning-only card timing labels as model evidence. A generated
            timing remains open unless the current question and spread provide a
            defensible basis; no deadline or probability is forced.
          </p>
          <p>
            Where a timing reference appears on a card page, it is labelled as
            school-specific and is not a prediction guarantee.
          </p>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Spade className="h-5 w-5 text-primary" />
            Playing-card insets
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-muted-foreground">
          <p>
            Many Petit Lenormand decks show a playing-card inset on each card.
            Readers may use these correspondences, but their methods and
            meanings vary by school.
          </p>
          <p>
            The app&apos;s interpretation engine uses the reviewed pictorial
            core meanings and spread structure; it does not pass suit or rank
            correspondences as additional evidence.
          </p>
        </CardContent>
      </Card>

      <Card className="mb-8 border-border bg-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Globe className="h-5 w-5 text-primary" />
            Interpretive variation
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-muted-foreground">
          <p>
            Meanings and methods vary among authors and schools. Avoid treating
            broad national or religious labels as one uniform practice.
            Attribute a secondary meaning to a named, cited source and keep it
            separate from the core meaning.
          </p>
          <p>
            Uncited pair lists, invented histories and single-card claims about
            a real person or event are not source evidence. Original contextual
            interpretations on this site are labelled as such.
          </p>
        </CardContent>
      </Card>

      <Card className="border-border bg-muted/30">
        <CardHeader>
          <CardTitle className="text-xl">Grand Tableau methods</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-muted-foreground">
          <p>
            The application supplies the 4×9 coordinates, all houses and
            immediate neighbours for the drawn cards. House occupancy is
            separate from adjacency.
          </p>
          <p>
            Mirrors, knight moves and school-specific directional
            interpretations are not currently computed or presented as
            established app methods. They require a named source, exact boundary
            rules and regression tests before use.
          </p>
        </CardContent>
      </Card>
    </ModulePageClient>
  );
}
