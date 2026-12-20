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

export function ReadingTypeCard({
  icon,
  title,
  description,
  cardCount,
  spreadId,
}: ReadingTypeCardProps) {
  const href = spreadId ? `/read/new?spread=${spreadId}` : "/read/new";

  return (
    <Link href={href} className="block h-full">
      <article className="group flex h-full flex-col gap-2 rounded-lg border border-border/45 bg-card/25 p-3.5 transition-colors hover:border-primary/35 hover:bg-card/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background">
        <div className="flex items-center gap-2.5">
          <span className="text-primary/85">{icon}</span>
          <h3 className="min-w-0 flex-1 text-sm font-medium leading-snug text-foreground transition-colors group-hover:text-primary">
            {title}
          </h3>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {cardCount} card{cardCount !== 1 ? "s" : ""}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      </article>
    </Link>
  );
}
