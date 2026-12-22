"use client";

import Link from "next/link";
import { CardImage } from "@/components/CardImage";
import { CardArtworkButton } from "@/components/CardArtworkButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { BreadcrumbNav } from "@/components/BreadcrumbNav";
import { BackLink } from "@/components/BackLink";
import { LearningProgressTracker } from "@/components/LearningProgressTracker";
import { BackToTop } from "@/components/BackToTop";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Search,
  Grid3X3,
  List,
  CheckCircle,
} from "lucide-react";
import { useState, useMemo, useEffect } from "react";
import { getCardTimingKnowledge } from "@/lib/timing";
import { getCardFaceUrl } from "@/lib/card-assets";

const cardMeanings = [
  {
    number: 1,
    name: "The Rider",
    keywords: ["News", "Messages", "Communication", "Speed"],
    location: "On the move, via message",
    associations: ["Letters", "Visitors", "Quick changes", "News from afar"],
  },
  {
    number: 2,
    name: "The Clover",
    keywords: ["Luck", "Opportunity", "Happiness", "Risk"],
    location: "Brief moment, small luck",
    associations: [
      "Good fortune",
      "Short-term luck",
      "Gambling",
      "Taking chances",
    ],
  },
  {
    number: 3,
    name: "The Ship",
    keywords: ["Travel", "Journey", "Distance", "Progress"],
    location: "Distance, travel, abroad",
    associations: [
      "Long journeys",
      "Moving away",
      "Business trips",
      "Progress over time",
    ],
  },
  {
    number: 4,
    name: "The House",
    keywords: ["Home", "Family", "Security", "Foundation"],
    location: "At home, family gathering",
    associations: [
      "Family matters",
      "Property",
      "Stability",
      "Long-term planning",
    ],
  },
  {
    number: 5,
    name: "The Tree",
    keywords: ["Health", "Growth", "Nature", "Longevity"],
    location: "Over months, roots deepen",
    associations: [
      "Physical health",
      "Healing",
      "Personal growth",
      "Family tree",
    ],
  },
  {
    number: 6,
    name: "The Clouds",
    keywords: ["Confusion", "Uncertainty", "Secrets", "Thoughts"],
    location: "Uncertain, pending clarity",
    associations: ["Mental fog", "Hidden information", "Doubts", "Indecision"],
  },
  {
    number: 7,
    name: "The Snake",
    keywords: ["Deception", "Wisdom", "Healing", "Transformation"],
    location: "Through complication, indirect path",
    associations: [
      "Betrayal",
      "Hidden enemies",
      "Medical issues",
      "Personal growth",
    ],
  },
  {
    number: 8,
    name: "The Coffin",
    keywords: ["Endings", "Transformation", "Grief", "Release"],
    location: "Closure, conclusion imminent",
    associations: [
      "Death of situation",
      "Major change",
      "Letting go",
      "New beginnings",
    ],
  },
  {
    number: 9,
    name: "The Bouquet",
    keywords: ["Gifts", "Celebration", "Beauty", "Gratitude"],
    location: "Social gathering, celebration",
    associations: ["Presents", "Romance", "Social events", "Appreciation"],
  },
  {
    number: 10,
    name: "The Scythe",
    keywords: ["Cutting", "Decisions", "Sudden change", "Surgery"],
    location: "Sharp, unexpected moment",
    associations: [
      "Breaking free",
      "Harvesting",
      "Sudden events",
      "Making choices",
    ],
  },
  {
    number: 11,
    name: "The Whip",
    keywords: ["Conflict", "Arguments", "Discipline", "Repetition"],
    location: "Argument, tension, conflict zone",
    associations: [
      "Quarrels",
      "Physical punishment",
      "Mental abuse",
      "Endless cycles",
    ],
  },
  {
    number: 12,
    name: "The Birds",
    keywords: ["Communication", "Conversation", "Worry", "Thoughts"],
    location: "Dialogue, phone call, group chat",
    associations: ["Phone calls", "Gossip", "Anxiety", "Mental chatter"],
  },
  {
    number: 13,
    name: "The Child",
    keywords: ["New beginnings", "Innocence", "Youth", "Potential"],
    location: "Fresh start, new situation",
    associations: ["Children", "New projects", "Fresh starts", "Naivety"],
  },
  {
    number: 14,
    name: "The Fox",
    keywords: ["Cunning", "Deception", "Intelligence", "Caution"],
    location: "Workplace, through self-interest",
    associations: [
      "Trickery",
      "Business dealings",
      "Street smarts",
      "Being careful",
    ],
  },
  {
    number: 15,
    name: "The Bear",
    keywords: ["Strength", "Protection", "Authority", "Wealth"],
    location: "Authority figure, leadership role",
    associations: [
      "Power",
      "Leadership",
      "Financial security",
      "Mother figure",
    ],
  },
  {
    number: 16,
    name: "The Stars",
    keywords: ["Hope", "Inspiration", "Spirituality", "Guidance"],
    location: "Internet, digital realm, guidance",
    associations: [
      "Dreams",
      "Intuition",
      "Divine guidance",
      "Wishes coming true",
    ],
  },
  {
    number: 17,
    name: "The Stork",
    keywords: ["Change", "Movement", "New life", "Progress"],
    location: "Relocation, transition period",
    associations: [
      "Pregnancy",
      "Moving house",
      "Life transitions",
      "Positive change",
    ],
  },
  {
    number: 18,
    name: "The Dog",
    keywords: ["Loyalty", "Friendship", "Trust", "Protection"],
    location: "Close relationship, reliable friend",
    associations: [
      "True friends",
      "Faithful companion",
      "Dependability",
      "Guardianship",
    ],
  },
  {
    number: 19,
    name: "The Tower",
    keywords: ["Authority", "Government", "Isolation", "Structure"],
    location: "Government, company, authority",
    associations: [
      "Official matters",
      "Institutions",
      "Solitude",
      "Rigid systems",
    ],
  },
  {
    number: 20,
    name: "The Garden",
    keywords: ["Public life", "Community", "Gatherings", "Growth"],
    location: "Social media, public event, gathering",
    associations: [
      "Social events",
      "Public recognition",
      "Networking",
      "Community involvement",
    ],
  },
  {
    number: 21,
    name: "The Mountain",
    keywords: ["Obstacles", "Challenges", "Patience", "Perspective"],
    location: "Obstacle blocking path",
    associations: [
      "Difficulties",
      "Delays",
      "High goals",
      "Overcoming barriers",
    ],
  },
  {
    number: 22,
    name: "The Crossroads",
    keywords: ["Choices", "Decisions", "Direction", "Opportunity"],
    location: "Choice moment, fork in path",
    associations: [
      "Multiple paths",
      "Life choices",
      "Crossroads in life",
      "New directions",
    ],
  },
  {
    number: 23,
    name: "The Mice",
    keywords: ["Loss", "Theft", "Stress", "Small problems"],
    location: "Stress accumulating, small losses",
    associations: [
      "Financial loss",
      "Worries",
      "Pests",
      "Gradual deterioration",
    ],
  },
  {
    number: 24,
    name: "The Heart",
    keywords: ["Love", "Emotions", "Relationships", "Passion"],
    location: "Intimate space, close to heart",
    associations: [
      "Romantic love",
      "Emotional matters",
      "Deep feelings",
      "Heart chakra",
    ],
  },
  {
    number: 25,
    name: "The Ring",
    keywords: ["Commitment", "Contracts", "Cycles", "Partnership"],
    location: "Commitment ceremony, bound agreement",
    associations: [
      "Marriage",
      "Agreements",
      "Endless cycles",
      "Binding agreements",
    ],
  },
  {
    number: 26,
    name: "The Book",
    keywords: ["Knowledge", "Secrets", "Learning", "Mystery"],
    location: "Confidential, documents, education",
    associations: [
      "Education",
      "Hidden information",
      "Research",
      "Confidential matters",
    ],
  },
  {
    number: 27,
    name: "The Letter",
    keywords: ["Communication", "Documents", "News", "Information"],
    location: "Inbox, email, official correspondence",
    associations: [
      "Important mail",
      "Legal documents",
      "Messages",
      "Correspondence",
    ],
  },
  {
    number: 28,
    name: "The Man",
    keywords: ["First person", "Primary position", "Querent", "Central focus"],
    location: "The first person in the reading (primary perspective)",
    associations: [
      "The questioner",
      "Primary subject",
      "First person's perspective",
      "Primary key person",
    ],
  },
  {
    number: 29,
    name: "The Woman",
    keywords: [
      "Second person",
      "Secondary position",
      "Other figure",
      "Related person",
    ],
    location: "The second person in the reading (secondary perspective)",
    associations: [
      "Secondary subject",
      "Other person",
      "Second person's perspective",
      "Related key person",
    ],
  },
  {
    number: 30,
    name: "The Lilies",
    keywords: ["Peace", "Harmony", "Purity", "Spirituality"],
    location: "Home comfort, winter season",
    associations: [
      "Calm",
      "Sexual matters",
      "Peace of mind",
      "Spiritual growth",
    ],
  },
  {
    number: 31,
    name: "The Sun",
    keywords: ["Success", "Happiness", "Clarity", "Vitality"],
    location: "Bright, visible, public domain",
    associations: ["Achievement", "Joy", "Good health", "Positive outcomes"],
  },
  {
    number: 32,
    name: "The Moon",
    keywords: ["Emotions", "Intuition", "Imagination", "Cycles"],
    location: "Night, emotions, recognition",
    associations: ["Feelings", "Psychic abilities", "Creativity", "Night time"],
  },
  {
    number: 33,
    name: "The Key",
    keywords: ["Solutions", "Answers", "Unlocking", "Success"],
    location: "Unlock, answer appears",
    associations: [
      "Finding answers",
      "Opening doors",
      "Resolutions",
      "Master key",
    ],
  },
  {
    number: 34,
    name: "The Fish",
    keywords: ["Abundance", "Wealth", "Emotions", "Fertility"],
    location: "Money flow, business transaction",
    associations: [
      "Money",
      "Business success",
      "Emotional depth",
      "Multiplication",
    ],
  },
  {
    number: 35,
    name: "The Anchor",
    keywords: ["Stability", "Security", "Patience", "Grounding"],
    location: "Secure port, lasting foundation",
    associations: [
      "Reliability",
      "Safe harbor",
      "Long-term commitment",
      "Being stuck",
    ],
  },
  {
    number: 36,
    name: "The Cross",
    keywords: ["Burden", "Sacrifice", "Faith", "Destiny"],
    location: "Weight upon you, fate's moment",
    associations: [
      "Heavy responsibilities",
      "Religious matters",
      "Life lessons",
      "Karma",
    ],
  },
];

export default function CardMeaningsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchTerm(searchTerm), 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const filteredCards = useMemo(
    () =>
      cardMeanings.filter(
        (card) =>
          card.name.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
          card.keywords.some((keyword) =>
            keyword.toLowerCase().includes(debouncedSearchTerm.toLowerCase()),
          ),
      ),
    [debouncedSearchTerm],
  );

  const lightboxCards = useMemo(
    () => filteredCards.map((card) => ({ id: card.number, name: card.name })),
    [filteredCards],
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border/60 bg-card/30">
        <div className="container-narrow py-3">
          <BreadcrumbNav
            items={[
              { name: "Home", url: "/" },
              { name: "Learn", url: "/learn" },
              { name: "Card Meanings", url: "/learn/card-meanings" },
            ]}
          />
        </div>
      </div>

      <div className="container-narrow py-6 md:py-8">
        <header className="mb-6 border-b border-border/60 pb-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <BackLink href="/learn" className="mb-1.5">
                Back to Course
              </BackLink>
              <p className="section-kicker mb-1.5">Module 2 · Beginner</p>
              <h1 className="font-display text-3xl font-medium text-foreground sm:text-4xl">
                Card meanings &amp; associations
              </h1>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                The traditional meanings and symbolic associations of all 36 Lenormand cards.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />45 minutes</span>
              <Badge variant="secondary">Beginner</Badge>
            </div>
          </div>
        </header>

        <div className="surface mb-6 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-md flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="text"
                enterKeyHint="search"
                placeholder="Search cards by name or keyword…"
                aria-label="Search card meanings"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-11 pl-9 text-sm"
              />
            </div>
            <div className="segmented grid-cols-2 rounded-full" role="group" aria-label="Card layout">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
                className="segmented-item rounded-full px-3.5"
              >
                {viewMode === "grid" ? <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" /> : <Grid3X3 className="h-3.5 w-3.5" aria-hidden="true" />}
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
                className="segmented-item rounded-full px-3.5"
              >
                {viewMode === "list" ? <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" /> : <List className="h-3.5 w-3.5" aria-hidden="true" />}
                List
              </button>
            </div>
          </div>
        </div>

        {viewMode === "grid" ? (
          <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCards.map((card, cardIndex) => (
              <div key={card.number} className="relative">
                <Link href={`/learn/card-meanings/${card.number}`} className="focus-ring block rounded-xl">
                  <Card className="interactive-card h-full overflow-hidden border-border/60 bg-card/50 shadow-none">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="step-number mb-2">{card.number}</span>
                          <CardTitle className="text-xl text-foreground">{card.name}</CardTitle>
                        </div>
                        <CardImage
                          src={getCardFaceUrl(card.number)}
                          alt={`${card.name} Lenormand card, number ${card.number}`}
                          width={68}
                          height={102}
                          sizes="68px"
                          className="aspect-[2/3] w-16 shrink-0 rounded-[3px] object-contain shadow-elevation-2"
                          priority={cardIndex < 4}
                        />
                      </div>
                    </CardHeader>
                  <CardContent className="space-y-3 pt-0">
                    <div className="flex flex-wrap gap-1.5">
                      {card.keywords.map((keyword) => (
                        <Badge key={keyword} variant="outline" className="text-[10px]">{keyword}</Badge>
                      ))}
                    </div>
                    <dl className="space-y-1.5 text-xs">
                      <div><dt className="inline font-medium text-foreground">Timing: </dt><dd className="inline text-muted-foreground">{getCardTimingKnowledge(card.number)?.learningLabel || "Not a timing card on its own."}</dd></div>
                      <div><dt className="inline font-medium text-foreground">Where: </dt><dd className="inline text-muted-foreground">{card.location}</dd></div>
                      <div><dt className="inline font-medium text-foreground">Associations: </dt><dd className="inline text-primary/90">{card.associations.join(", ")}</dd></div>
                    </dl>
                  </CardContent>
                  </Card>
                </Link>
                <CardArtworkButton
                  card={{ id: card.number, name: card.name }}
                  cards={lightboxCards}
                  className="absolute right-5 top-5 z-10 aspect-[2/3] w-16 rounded-[3px] bg-transparent md:right-6 md:top-6"
                >
                  <span className="sr-only">Enlarge {card.name} card artwork</span>
                </CardArtworkButton>
              </div>
            ))}
          </div>
        ) : (
          <div className="mb-8 space-y-2.5">
            {filteredCards.map((card) => (
              <div key={card.number} className="relative">
                <Link href={`/learn/card-meanings/${card.number}`} className="focus-ring block rounded-xl">
                  <Card className="interactive-card border-border/60 bg-card/50 shadow-none">
                    <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <CardImage
                        src={getCardFaceUrl(card.number)}
                        alt={`${card.name} Lenormand card, number ${card.number}`}
                        width={48}
                        height={72}
                        sizes="48px"
                        className="aspect-[2/3] w-12 shrink-0 rounded-[3px] object-contain shadow-elevation-1"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="step-number">{card.number}</span>
                          <h3 className="font-display text-lg font-medium text-foreground">{card.name}</h3>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {card.keywords.map((keyword) => (
                            <Badge key={keyword} variant="outline" className="text-[10px]">{keyword}</Badge>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="text-left text-xs text-muted-foreground sm:max-w-[45%] sm:text-right">
                      <p><span className="font-medium text-foreground">Timing:</span> {getCardTimingKnowledge(card.number)?.learningLabel || "Not a timing card on its own."}</p>
                      <p><span className="font-medium text-foreground">Where:</span> {card.location}</p>
                      <p className="mt-1 text-primary/90">{card.associations.join(", ")}</p>
                    </div>
                    </CardContent>
                  </Card>
                </Link>
                <CardArtworkButton
                  card={{ id: card.number, name: card.name }}
                  cards={lightboxCards}
                  className="absolute left-4 top-4 z-10 aspect-[2/3] w-12 rounded-[3px] bg-transparent"
                >
                  <span className="sr-only">Enlarge {card.name} card artwork</span>
                </CardArtworkButton>
              </div>
            ))}
          </div>
        )}

        {debouncedSearchTerm && filteredCards.length === 0 && (
          <div className="status-warning mb-8 text-center text-sm">
            No cards found matching &ldquo;{debouncedSearchTerm}&rdquo;. Try a different search term.
          </div>
        )}

        <Card className="surface mb-6 border-border/60 bg-card/45 shadow-none">
          <CardHeader>
            <CardTitle id="learning-the-cards" className="text-2xl">Learning the cards</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-5 md:grid-cols-2">
              {[
                ["Start with keywords", "Start with the source-compared core meanings; use them as symbolic references, not proof of a concrete event."],
                ["Study associations", "Learn the symbolic associations to understand how cards interact."],
                ["Learn timing & location", "Timing and location are school-dependent references; keep them tied to the actual question and spread."],
                ["Practice daily", "Review 3–5 cards daily. Repetition builds familiarity and confidence."],
              ].map(([title, body], index) => (
                <div key={title} className="flex items-start gap-3">
                  <span className="step-number">{index + 1}</span>
                  <div>
                    <h3 className="text-sm font-medium text-foreground">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="mb-8">
          <LearningProgressTracker moduleId="card-meanings" />
        </div>

        <div className="flex flex-col gap-3 border-t border-border/60 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/learn/history-basics">
            <Button variant="outline" className="w-full gap-2 sm:w-auto">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Previous: History &amp; Basics
            </Button>
          </Link>
          <Link href="/learn/reading-fundamentals">
            <Button className="w-full gap-2 sm:w-auto">
              Next: Reading Fundamentals
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </div>

      <BackToTop />
    </div>
  );
}
