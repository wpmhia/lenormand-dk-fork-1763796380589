import Image from "next/image";
import preparingPortrait from "@/assets/reader/lenormand-reader-preparing.webp";

export const READING_PREPARING_MESSAGE = "Preparing your reading…";
export const READING_PREPARING_ALT =
  "Fictional Victorian Lenormand reader leaning on one hand beside a card spread, wearing a single-strand pearl necklace";

export function ReadingPreparation() {
  return (
    <div
      className="flex flex-col items-center gap-5 rounded-xl border border-border/60 bg-card/40 px-4 py-8 text-center sm:gap-6 sm:py-10"
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="reading-preparing"
    >
      <div className="relative aspect-[3/4] w-[min(64vw,13.5rem)] overflow-hidden rounded-[1.1rem] border border-primary/35 bg-card shadow-elevation-2 ring-1 ring-primary/10 sm:w-60">
        <Image
          src={preparingPortrait}
          alt={READING_PREPARING_ALT}
          width={600}
          height={800}
          sizes="(max-width: 639px) 216px, 240px"
          priority
          unoptimized
          className="h-full w-full object-cover object-center"
          data-testid="reading-preparing-portrait"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/35 via-transparent to-transparent"
          aria-hidden="true"
        />
      </div>

      <div className="flex items-center justify-center gap-2.5">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 shrink-0 animate-spin text-primary motion-reduce:animate-none"
          fill="none"
          aria-hidden="true"
          data-testid="reading-preparing-indicator"
        >
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
          <path
            d="M12 3a9 9 0 0 1 9 9"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <p className="font-display text-[1.05rem] font-medium leading-none text-foreground">
          {READING_PREPARING_MESSAGE}
        </p>
      </div>
    </div>
  );
}
