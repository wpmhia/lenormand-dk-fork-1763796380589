import preparingPortrait from "@/assets/reader/lenormand-reader-preparing.webp";
import preparingMobile from "@/assets/reader/lenormand-reader-reveal-mobile.webp";
import preparingPortraitOriginal from "@/assets/reader/lenormand-reader-preparing.png";
import preparingMobileOriginal from "@/assets/reader/lenormand-reader-reveal-mobile.png";
import { ExpandablePortrait } from "@/components/ExpandablePortrait";

function resolveAssetSrc(asset: typeof preparingPortrait | string): string {
  return typeof asset === "string" ? asset : asset.src;
}

const preparingPortraitSrc = resolveAssetSrc(preparingPortrait);
const preparingMobileSrc = resolveAssetSrc(preparingMobile);
export const READING_PREPARING_PORTRAIT_ORIGINAL_URL = resolveAssetSrc(preparingPortraitOriginal);
export const READING_PREPARING_MOBILE_ORIGINAL_URL = resolveAssetSrc(preparingMobileOriginal);

export function readingPreparingOriginalPortrait(desktop: boolean) {
  return desktop
    ? {
        src: READING_PREPARING_PORTRAIT_ORIGINAL_URL,
        alt: READING_PREPARING_ALT,
        width: 1086,
        height: 1448,
        title: "Lenormand reader",
        description: "Full-resolution uncropped preparation portrait of the fictional Victorian Lenormand reader.",
      }
    : {
        src: READING_PREPARING_MOBILE_ORIGINAL_URL,
        alt: READING_PREPARING_ALT,
        width: 1672,
        height: 941,
        title: "Lenormand reader",
        description: "Full-resolution uncropped landscape preparation portrait of the fictional Victorian Lenormand reader.",
      };
}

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
        <ExpandablePortrait
          dataTestId="reading-preparing-portrait-trigger"
          ariaLabel="Enlarge Lenormand reader portrait"
          className="block h-full w-full"
          portrait={() =>
            readingPreparingOriginalPortrait(
              typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches,
            )
          }
        >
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
              className="reading-preparing__portrait transition-transform duration-300 group-hover:scale-[1.01]"
              data-testid="reading-preparing-portrait"
            />
          </picture>
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/40 via-transparent to-transparent"
            aria-hidden="true"
          />
        </ExpandablePortrait>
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
