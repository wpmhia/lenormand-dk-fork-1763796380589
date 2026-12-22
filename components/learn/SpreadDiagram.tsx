import { CardImage } from "@/components/CardImage";
import { getCardFaceUrl } from "@/lib/card-assets";
import { getCardCatalogMap } from "@/lib/card-catalog";
import { getDefinition, type SpreadId } from "@/lib/spread-definitions";
import { SPREAD_GEOMETRY } from "@/lib/grid-relations";
import { cn } from "@/lib/utils";

interface SpreadDiagramProps {
  spreadId: SpreadId;
  cardIds: readonly number[];
  labels?: readonly string[];
  highlightPositions?: readonly number[];
  caption?: string;
  className?: string;
  compact?: boolean;
}

const CARD_MAP = getCardCatalogMap();

function geometryFor(spreadId: SpreadId, cardCount: number) {
  if (spreadId === "grand-tableau") return { columns: 9, rows: 4 };
  if (spreadId === "comprehensive") return { columns: 3, rows: 3 };
  if (spreadId === "sentence-5") return { columns: 5, rows: 1 };
  if (spreadId === "sentence-3") return { columns: 3, rows: 1 };
  const fallback = SPREAD_GEOMETRY[cardCount as keyof typeof SPREAD_GEOMETRY];
  if (fallback && fallback.kind === "grid") {
    return { columns: fallback.columns, rows: fallback.rows };
  }
  return { columns: Math.max(1, cardCount), rows: 1 };
}

export function SpreadDiagram({
  spreadId,
  cardIds,
  labels,
  highlightPositions = [],
  caption,
  className,
  compact = false,
}: SpreadDiagramProps) {
  const geometry = geometryFor(spreadId, cardIds.length);
  const definition = getDefinition(spreadId);
  const highlighted = new Set(highlightPositions);

  const maxWidth =
    spreadId === "grand-tableau"
      ? "max-w-none"
      : spreadId === "comprehensive"
        ? compact
          ? "max-w-[210px]"
          : "max-w-[260px] sm:max-w-[320px]"
        : spreadId === "sentence-5"
          ? compact
            ? "max-w-[330px]"
            : "max-w-[420px] sm:max-w-[500px]"
          : spreadId === "sentence-3"
            ? compact
              ? "max-w-[210px]"
              : "max-w-[270px] sm:max-w-[330px]"
            : "max-w-[110px]";

  return (
    <figure className={cn("mx-auto w-full", maxWidth, className)}>
      <div
        className={cn(
          "grid w-full items-start",
          compact ? "gap-[2px]" : "gap-1 sm:gap-1.5",
        )}
        style={{ gridTemplateColumns: `repeat(${geometry.columns}, minmax(0, 1fr))` }}
        role="img"
        aria-label={
          caption ??
          `${definition?.label ?? "Spread"} example with ${cardIds.length} Lenormand cards`
        }
      >
        {cardIds.map((cardId, index) => {
          const card = CARD_MAP.get(cardId);
          const name = card?.name ?? `Card ${cardId}`;
          const position = index + 1;
          const isHighlighted = highlighted.has(position);
          return (
            <div key={`${cardId}-${index}`} className="min-w-0">
              <div
                className={cn(
                  "relative aspect-[2/3] w-full overflow-hidden rounded-[2px] border bg-midnight shadow-elevation-1",
                  isHighlighted
                    ? "border-primary ring-2 ring-primary/80"
                    : "border-primary/35",
                )}
              >
                <CardImage
                  src={getCardFaceUrl(cardId)}
                  alt={`${name} Lenormand card, number ${cardId}`}
                  fill
                  className="object-contain"
                  sizes={
                    spreadId === "grand-tableau"
                      ? "(max-width: 640px) 10vw, 72px"
                      : "(max-width: 640px) 18vw, 96px"
                  }
                />
              </div>
              {labels?.[index] ? (
                <span
                  className={cn(
                    "mt-1 block text-center leading-tight text-muted-foreground",
                    compact ? "text-[9px]" : "text-[10px] sm:text-[11px]",
                  )}
                >
                  {labels[index]}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      {caption ? (
        <figcaption className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}
