import preparingPortrait from "@/assets/reader/lenormand-reader-preparing.webp";
import preparingMobile from "@/assets/reader/lenormand-reader-reveal-mobile.webp";

function resolveAssetSrc(asset: typeof preparingPortrait | string): string {
  return typeof asset === "string" ? asset : asset.src;
}

const preparingPortraitSrc = resolveAssetSrc(preparingPortrait);
const preparingMobileSrc = resolveAssetSrc(preparingMobile);

export const READING_PREPARING_MESSAGE = "Preparing your reading…";
export const READING_PREPARING_ALT =
  "Fictional Victorian Lenormand reader with her hand resting near her chin and a single-strand pearl necklace";

export function ReadingPreparation() {
  return (
    <div
      className="flex flex-col items-center gap-2 rounded-xl border border-border/60 bg-card/40 px-3 py-2.5 text-center sm:gap-6 sm:px-4 sm:py-10"
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="reading-preparing"
    >
      <div className="reading-preparing__media border border-primary/35 bg-card shadow-elevation-2 ring-1 ring-primary/10">
        <picture>
          <source media="(min-width: 640px)" srcSet={preparingPortraitSrc} width={600} height={800} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preparingMobileSrc}
            alt={READING_PREPARING_ALT}
            width={1280}
            height={720}
            loading="eager"
            decoding="async"
            className="reading-preparing__portrait"
            data-testid="reading-preparing-portrait"
          />
        </picture>
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/40 via-transparent to-transparent"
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
