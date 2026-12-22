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

export const GRAND_TABLEAU_CARDS: readonly number[] = [
  29, 14, 31, 6, 17, 25, 36, 2, 20,
  9, 33, 4, 28, 12, 22, 1, 35, 18,
  26, 11, 32, 5, 21, 15, 3, 30, 24,
  27, 7, 34, 16, 23, 10, 19, 13, 8,
];

export const SPREAD_PREVIEW_CARDS: Record<string, readonly number[]> = {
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

export interface SpreadPreviewGeometry {
  columns: number;
  rows: number;
}

export const SPREAD_PREVIEW_GEOMETRY: Record<string, SpreadPreviewGeometry> = {
  "single-card": { columns: 1, rows: 1 },
  "sentence-3": { columns: 3, rows: 1 },
  "sentence-5": { columns: 5, rows: 1 },
  comprehensive: { columns: 3, rows: 3 },
  "grand-tableau": { columns: 9, rows: 4 },
};

const PREVIEW_GEOMETRY_BY_COUNT: Record<number, SpreadPreviewGeometry> = {
  1: SPREAD_PREVIEW_GEOMETRY["single-card"],
  3: SPREAD_PREVIEW_GEOMETRY["sentence-3"],
  5: SPREAD_PREVIEW_GEOMETRY["sentence-5"],
  9: SPREAD_PREVIEW_GEOMETRY.comprehensive,
  36: SPREAD_PREVIEW_GEOMETRY["grand-tableau"],
};

function resolvePreviewCardIds(cardCount: number, spreadId?: string): readonly number[] {
  if (cardCount === 36 || spreadId === "grand-tableau") return GRAND_TABLEAU_CARDS;
  return (
    (spreadId ? SPREAD_PREVIEW_CARDS[spreadId] : undefined) ??
    PREVIEW_CARDS_BY_COUNT[cardCount] ??
    Array.from({ length: Math.max(1, cardCount) }, (_, index) => (index % 36) + 1)
  );
}

function resolvePreviewGeometry(
  cardCount: number,
  spreadId?: string,
): SpreadPreviewGeometry {
  if (cardCount === 36 || spreadId === "grand-tableau") {
    return SPREAD_PREVIEW_GEOMETRY["grand-tableau"];
  }
  return (
    (spreadId ? SPREAD_PREVIEW_GEOMETRY[spreadId] : undefined) ??
    PREVIEW_GEOMETRY_BY_COUNT[cardCount] ?? { columns: cardCount, rows: 1 }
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
      className="block aspect-[2/3] h-[var(--spread-card-height)] w-[var(--spread-card-width)] shrink-0 rounded-[2px] border border-primary/35 bg-midnight object-cover shadow-[0_2px_6px_rgba(0,0,0,0.45)] ring-1 ring-primary/10"
    />
  );
}

function SpreadMiniature({
  cardCount,
  spreadId,
  geometry,
}: {
  cardCount: number;
  spreadId?: string;
  geometry: SpreadPreviewGeometry;
}) {
  const cardIds = resolvePreviewCardIds(cardCount, spreadId);
  const visibleCount = geometry.columns * geometry.rows;

  return (
    <div
      className="grid shrink-0"
      style={{
        gridTemplateColumns: `repeat(${geometry.columns}, var(--spread-card-width))`,
        columnGap: "var(--spread-card-gap)",
        rowGap: "var(--spread-card-gap)",
      }}
      aria-hidden="true"
    >
      {cardIds.slice(0, visibleCount).map((cardId) => (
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
  const geometry = resolvePreviewGeometry(cardCount, spreadId);

  return (
    <Link href={href} className="focus-ring block h-full rounded-xl">
      <article className="spread-preview-card group flex h-full flex-col gap-3 rounded-xl border border-border/55 bg-card/35 p-3 transition-[border-color,background-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card/55 hover:shadow-elevation-2 lg:p-4">
        <div
          className="spread-preview-stage mx-auto flex w-fit max-w-full items-center justify-center overflow-hidden rounded-lg border border-border/40 bg-[radial-gradient(circle_at_50%_20%,hsl(var(--gold)/0.10),transparent_70%)]"
          data-preview-rows={geometry.rows}
        >
          <SpreadMiniature
            cardCount={cardCount}
            spreadId={spreadId}
            geometry={geometry}
          />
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
