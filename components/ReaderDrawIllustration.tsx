import { ExpandablePortrait } from "@/components/ExpandablePortrait";
import { resolveAssetSrc } from "@/lib/media-assets";
import { cn } from "@/lib/utils";
import drawDesktopOriginal from "@/assets/reader/lenormand-reader-draw-desktop.png";
import drawMobileOriginal from "@/assets/reader/lenormand-reader-draw-mobile.png";

const DRAW_IMAGE_REVISION = "888e3855b05f";
const versioned = (file: string) => `/images/${file}?v=${DRAW_IMAGE_REVISION}`;

const desktopAvifSrcSet = [
  [561, "lenormand-reader-draw-desktop-561.avif"],
  [842, "lenormand-reader-draw-desktop-842.avif"],
  [1122, "lenormand-reader-draw-desktop.avif"],
]
  .map(([width, file]) => `${versioned(file as string)} ${width}w`)
  .join(", ");

const desktopWebpSrcSet = [
  [561, "lenormand-reader-draw-desktop-561.webp"],
  [842, "lenormand-reader-draw-desktop-842.webp"],
  [1122, "lenormand-reader-draw-desktop.webp"],
]
  .map(([width, file]) => `${versioned(file as string)} ${width}w`)
  .join(", ");

const mobileAvifSrcSet = [
  [640, "lenormand-reader-draw-mobile-640.avif"],
  [960, "lenormand-reader-draw-mobile-960.avif"],
  [1280, "lenormand-reader-draw-mobile-1280.avif"],
  [1672, "lenormand-reader-draw-mobile.avif"],
]
  .map(([width, file]) => `${versioned(file as string)} ${width}w`)
  .join(", ");

const mobileWebpSrcSet = [
  [640, "lenormand-reader-draw-mobile-640.webp"],
  [960, "lenormand-reader-draw-mobile-960.webp"],
  [1280, "lenormand-reader-draw-mobile-1280.webp"],
  [1672, "lenormand-reader-draw-mobile.webp"],
]
  .map(([width, file]) => `${versioned(file as string)} ${width}w`)
  .join(", ");

export const READER_DRAW_ALT =
  "Fictional Victorian Lenormand reader in a navy velvet dress with gold embroidery and a single-strand pearl necklace, inviting you to draw from a single deck";

export const READER_DRAW_DESKTOP_ORIGINAL_URL = resolveAssetSrc(drawDesktopOriginal);
export const READER_DRAW_MOBILE_ORIGINAL_URL = resolveAssetSrc(drawMobileOriginal);

export function readerDrawOriginalPortrait(desktop: boolean) {
  return desktop
    ? {
        src: READER_DRAW_DESKTOP_ORIGINAL_URL,
        alt: READER_DRAW_ALT,
        width: 1122,
        height: 1402,
        title: "Lenormand reader",
        description: "Full-resolution uncropped desktop draw illustration of the fictional Victorian Lenormand reader.",
      }
    : {
        src: READER_DRAW_MOBILE_ORIGINAL_URL,
        alt: READER_DRAW_ALT,
        width: 1672,
        height: 941,
        title: "Lenormand reader",
        description: "Full-resolution uncropped landscape draw illustration of the fictional Victorian Lenormand reader.",
      };
}

interface ReaderDrawIllustrationProps {
  className?: string;
}

export function ReaderDrawIllustration({ className }: ReaderDrawIllustrationProps) {
  return (
    <figure
      className={cn(
        "relative mx-auto w-full max-w-[min(100%,min(340px,40svh))] overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-elevation-3 [@media(max-width:767px)_and_(max-height:700px)]:!max-w-[min(100%,32svh)] [@media(max-width:767px)_and_(max-height:600px)]:hidden [@media(max-height:540px)]:hidden",
        className,
      )}
      data-testid="reader-draw-artwork"
    >
      <ExpandablePortrait
        dataTestId="reader-draw-trigger"
        ariaLabel="Enlarge Lenormand reader portrait"
        className="block w-full text-left"
        portrait={() =>
          readerDrawOriginalPortrait(
            typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches,
          )
        }
      >
        <picture>
          <source
            media="(min-width: 768px)"
            type="image/avif"
            srcSet={desktopAvifSrcSet}
            sizes="(min-width: 768px) 42vw, 100vw"
          />
          <source
            media="(min-width: 768px)"
            type="image/webp"
            srcSet={desktopWebpSrcSet}
            sizes="(min-width: 768px) 42vw, 100vw"
          />
          <source type="image/avif" srcSet={mobileAvifSrcSet} sizes="(max-width: 767px) 100vw, 42vw" />
          <source type="image/webp" srcSet={mobileWebpSrcSet} sizes="(max-width: 767px) 100vw, 42vw" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={versioned("lenormand-reader-draw-mobile.webp")}
            alt={READER_DRAW_ALT}
            width={1672}
            height={941}
            loading="eager"
            decoding="async"
            className="block aspect-[1672/941] h-auto w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.01] md:aspect-[1122/1402]"
            data-testid="reader-draw-illustration"
          />
        </picture>
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/50 via-background/5 to-transparent"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-primary/15 transition-colors duration-200 group-hover:ring-primary/35"
          aria-hidden="true"
        />
      </ExpandablePortrait>
    </figure>
  );
}
