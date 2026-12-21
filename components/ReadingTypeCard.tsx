import Link from "next/link";
import { ReactNode } from "react";

interface ReadingTypeCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  cardCount: number;
  badge?: string;
  badgeVariant?: "default" | "secondary" | "destructive" | "outline";
  spreadId?: string;
}

function SpreadMiniature({
  cardCount,
  spreadId,
}: {
  cardCount: number;
  spreadId?: string;
}) {
  if (cardCount === 36 || spreadId === "grand-tableau") {
    return (
      <div className="grid w-[74px] grid-cols-9 gap-[3px]" aria-hidden="true">
        {Array.from({ length: 36 }).map((_, index) => (
          <span
            key={index}
            className="aspect-[2/3] rounded-[1px] border border-primary/35 bg-midnight shadow-sm"
          />
        ))}
      </div>
    );
  }
  if (cardCount === 9) {
    return (
      <div className="grid w-[62px] grid-cols-3 gap-1" aria-hidden="true">
        {Array.from({ length: 9 }).map((_, index) => (
          <span
            key={index}
            className="aspect-[2/3] rounded-[2px] border border-primary/40 bg-midnight shadow-sm"
          />
        ))}
      </div>
    );
  }
  if (cardCount === 1) {
    return (
      <div className="flex h-[54px] items-center" aria-hidden="true">
        <span className="h-[50px] w-[33px] rounded-[2px] border border-primary/55 bg-midnight shadow-md ring-1 ring-primary/15" />
      </div>
    );
  }
  const width = cardCount === 3 ? "w-[34px]" : "w-[22px]";
  return (
    <div className="flex h-[54px] items-center gap-1.5" aria-hidden="true">
      {Array.from({ length: cardCount }).map((_, index) => (
        <span
          key={index}
          className={`aspect-[2/3] ${width} rounded-[2px] border border-primary/40 bg-midnight shadow-sm`}
        />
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
        <div className="flex min-h-[66px] items-center justify-center rounded-lg border border-border/40 bg-[radial-gradient(circle_at_50%_20%,hsl(var(--gold)/0.10),transparent_70%)] px-2 py-1.5">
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
