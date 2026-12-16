import Link from "next/link";
import { ArrowRight } from "lucide-react";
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
      <article className="group flex h-full min-h-[148px] flex-col justify-between rounded-xl border border-border/60 bg-card/55 p-4 transition-[border-color,background-color,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background">
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-primary/25 bg-primary/5">
              {icon}
            </span>
            <span className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground/80">
              {cardCount} card{cardCount !== 1 ? "s" : ""}
            </span>
          </div>
          <h3 className="text-[15px] font-medium leading-snug text-foreground transition-colors group-hover:text-primary">
            {title}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
        <div className="mt-4 flex justify-end">
          <ArrowRight className="h-4 w-4 text-primary/60 transition-transform group-hover:translate-x-0.5" />
        </div>
      </article>
    </Link>
  );
}
