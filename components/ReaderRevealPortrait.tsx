import Image from "next/image";
import readerReveal from "@/assets/reader/lenormand-reader-reveal.webp";
import readerRevealOriginal from "@/assets/reader/lenormand-reader-reveal.png";
import { ExpandablePortrait } from "@/components/ExpandablePortrait";
import { resolveAssetSrc } from "@/lib/media-assets";
import { cn } from "@/lib/utils";

export const READER_REVEAL_ALT =
  "Fictional Victorian Lenormand reader in a navy velvet dress, wearing a single-strand necklace of uniformly sized, spherical pearls and touching it gently with one finger";
export const READER_REVEAL_ORIGINAL_URL = resolveAssetSrc(readerRevealOriginal);

interface ReaderRevealPortraitProps {
  className?: string;
}

export function ReaderRevealPortrait({ className }: ReaderRevealPortraitProps) {
  return (
    <ExpandablePortrait
      dataTestId="reader-reveal-portrait"
      ariaLabel="Enlarge Lenormand reader portrait"
      className={cn(
        "inline-flex h-10 w-10 shrink-0 rounded-full border border-primary/75 bg-card shadow-elevation-1 ring-1 ring-primary/15 transition-shadow duration-200 hover:shadow-elevation-2 hover:ring-primary/35 sm:h-12 sm:w-12",
        className,
      )}
      portrait={{
        src: READER_REVEAL_ORIGINAL_URL,
        alt: READER_REVEAL_ALT,
        width: 1254,
        height: 1254,
        title: "Lenormand reader",
        description: "Full-resolution uncropped reveal portrait of the fictional Victorian Lenormand reader.",
      }}
    >
      <Image
        src={readerReveal}
        alt={READER_REVEAL_ALT}
        width={96}
        height={96}
        sizes="(max-width: 639px) 40px, 48px"
        unoptimized
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </ExpandablePortrait>
  );
}
