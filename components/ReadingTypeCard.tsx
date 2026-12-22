import Link from "next/link";
import { ReactNode } from "react";
import { getCardFaceUrl } from "@/lib/card-assets";

interface ReadingTypeCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  cardCount: number;
  badge?: string;
  badgeVariant?: "default" | "secondary" | "destructive" | "outline";
  spreadId?: string;
}

const GRAND_TABLEAU_CARDS = Array.from({ length: 36 }, (_, index) => index + 1);

const SPREAD_PREVIEW_CARDS: Record<string, readonly number[]> = {
  "single-card": [31],
  "sentence-3": [1, 27, 33],
  "sentence-5": [1, 27, 29, 33, 31],
  comprehensive: [1, 27, 33, 24, 29, 25, 31, 32, 2],
  "grand-tableau": GRAND_TABLEAU_CARDS,
};

const PREVIEW_CARDS_BY_COUNT: Record<number, readonly number[]> = {
  1: SPREAD_PREVIEW_CARDS["single-card"],
  3: SPREAD_PREVIEW_CARDS["sentence-3"],
  5: SPREAD_PREVIEW_CARDS["sentence-5"],
  9: SPREAD_PREVIEW_CARDS.comprehensive,
  36: GRAND_TABLEAU_CARDS,
};

function resolvePreviewCardIds(cardCount: number, spreadId?: string): readonly number[] {
  if (cardCount === 36 || spreadId === "grand-tableau") return GRAND_TABLEAU_CARDS;
  return (
    (spreadId ? SPREAD_PREVIEW_CARDS[spreadId] : undefined) ??
    PREVIEW_CARDS_BY_COUNT[cardCount] ??
    Array.from({ length: Math.max(1, cardCount) }, (_, index) => (index % 36) + 1)
  );
}

function MiniatureCard({ cardId }: { cardId: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getCardFaceUrl(cardId)}
      alt=""
      width={340}
      height={510}
      loading="lazy"
      decoding="async"
      draggable={false}
      className="block aspect-[2/3] w-full rounded-[2px] border border-primary/35 bg-midnight object-cover shadow-[0_2px_6px_rgba(0,0,0,0.45)] ring-1 ring-primary/10"
    />
  );
}

function SpreadMiniature({
  cardCount,
  spreadId,
}: {
  cardCount: number;
  spreadId?: string;
}) {
  const cardIds = resolvePreviewCardIds(cardCount, spreadId);

  if (cardCount === 36 || spreadId === "grand-tableau") {
    return (
      <div className="grid w-full max-w-[280px] grid-cols-9 gap-[2px]" aria-hidden="true">
        {cardIds.slice(0, 36).map((cardId) => (
          <MiniatureCard key={cardId} cardId={cardId} />
        ))}
      </div>
    );
  }
  if (cardCount === 9) {
    return (
      <div className="grid w-full max-w-[166px] grid-cols-3 gap-1.5" aria-hidden="true">
        {cardIds.slice(0, 9).map((cardId) => (
          <MiniatureCard key={cardId} cardId={cardId} />
        ))}
      </div>
    );
  }
  if (cardCount === 1) {
    return (
      <div className="w-full max-w-[144px]" aria-hidden="true">
        <MiniatureCard cardId={cardIds[0] ?? 31} />
      </div>
    );
  }
  const maxWidth = cardCount === 3 ? "max-w-[240px]" : "max-w-[260px]";
  return (
    <div
      className={`grid w-full ${maxWidth} ${cardCount === 3 ? "grid-cols-3 gap-2" : "grid-cols-5 gap-1.5"}`}
      aria-hidden="true"
    >
      {cardIds.slice(0, cardCount).map((cardId) => (
        <MiniatureCard key={cardId} cardId={cardId} />
      ))}
    </div>
  );
}

export function ReadingTypeCard({
  icon,
  title,
  description,
  cardCount,
  spreadId,
}: ReadingTypeCardProps) {
  const href = spreadId ? `/read/new?spread=${spreadId}` : "/read/new";

  return (
    <Link href={href} className="focus-ring block h-full rounded-xl">
      <article className="group flex h-full flex-col gap-3 rounded-xl border border-border/55 bg-card/35 p-4 transition-[border-color,background-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/55 hover:shadow-elevation-2">
        <div className="flex h-[260px] w-full items-center justify-center rounded-lg border border-border/40 bg-[radial-gradient(circle_at_50%_20%,hsl(var(--gold)/0.10),transparent_70%)] p-2">
          <SpreadMiniature cardCount={cardCount} spreadId={spreadId} />
        </div>
        <div className="flex items-center gap-2.5">
          <span className="text-primary/90">{icon}</span>
          <h3 className="min-w-0 flex-1 text-sm font-medium leading-snug text-foreground transition-colors group-hover:text-primary">
            {title}
          </h3>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
        <span className="mt-auto text-[10px] font-medium uppercase tracking-[0.14em] text-primary/70">
          {cardCount} card{cardCount !== 1 ? "s" : ""}
        </span>
      </article>
    </Link>
  );
}
