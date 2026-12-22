import Image from "next/image";
import readerReveal from "@/assets/reader/lenormand-reader-reveal.webp";
import { cn } from "@/lib/utils";

export const READER_REVEAL_ALT =
  "Fictional Victorian Lenormand reader presenting the revealed cards";

interface ReaderRevealPortraitProps {
  className?: string;
}

export function ReaderRevealPortrait({ className }: ReaderRevealPortraitProps) {
  return (
    <span
      className={cn(
        "relative inline-flex h-10 w-10 shrink-0 overflow-hidden rounded-full border border-primary/75 bg-card shadow-elevation-1 ring-1 ring-primary/15 sm:h-12 sm:w-12",
        className,
      )}
      data-testid="reader-reveal-portrait"
    >
      <Image
        src={readerReveal}
        alt={READER_REVEAL_ALT}
        width={96}
        height={96}
        sizes="(max-width: 639px) 40px, 48px"
        unoptimized
        className="h-full w-full object-cover"
      />
    </span>
  );
}
