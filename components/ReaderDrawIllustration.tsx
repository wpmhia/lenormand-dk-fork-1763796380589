import Image from "next/image";
import readerDraw from "@/assets/reader/lenormand-reader-draw.webp";
import { cn } from "@/lib/utils";

export const READER_DRAW_ALT =
  "Fictional Victorian Lenormand reader drawing from a single deck";

interface ReaderDrawIllustrationProps {
  className?: string;
}

export function ReaderDrawIllustration({ className }: ReaderDrawIllustrationProps) {
  return (
    <Image
      src={readerDraw}
      alt={READER_DRAW_ALT}
      width={160}
      height={160}
      sizes="(min-width: 1536px) 128px, 112px"
      unoptimized
      className={cn(
        "aspect-square rounded-2xl border border-primary/20 object-cover opacity-80 shadow-elevation-1",
        className,
      )}
      data-testid="reader-draw-illustration"
    />
  );
}
