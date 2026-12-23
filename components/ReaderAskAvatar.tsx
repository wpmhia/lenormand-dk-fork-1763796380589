import Image from "next/image";
import readerAsk from "@/assets/reader/lenormand-reader-ask.webp";
import readerAskOriginal from "@/assets/reader/lenormand-reader-ask.png";
import { ExpandablePortrait } from "@/components/ExpandablePortrait";
import { resolveAssetSrc } from "@/lib/media-assets";
import { cn } from "@/lib/utils";

export const READER_ASK_ALT = "Élise Laurent, Lenormand reader attentively listening";
export const READER_ASK_ORIGINAL_URL = resolveAssetSrc(readerAskOriginal);

interface ReaderAskAvatarProps {
  className?: string;
}

export function ReaderAskAvatar({ className }: ReaderAskAvatarProps) {
  return (
    <ExpandablePortrait
      dataTestId="reader-ask-avatar"
      ariaLabel="Enlarge Lenormand reader portrait"
      className={cn(
        "inline-flex h-10 w-10 shrink-0 rounded-full border border-primary/75 bg-card shadow-elevation-1 ring-1 ring-primary/15 transition-shadow duration-200 hover:shadow-elevation-2 hover:ring-primary/35 sm:h-12 sm:w-12",
        className,
      )}
      portrait={{
        src: READER_ASK_ORIGINAL_URL,
        alt: READER_ASK_ALT,
        width: 1254,
        height: 1254,
        title: "Élise Laurent",
        description: "Full-resolution uncropped attentive portrait of Élise Laurent.",
      }}
    >
      <Image
        src={readerAsk}
        alt={READER_ASK_ALT}
        width={96}
        height={96}
        sizes="(max-width: 639px) 40px, 48px"
        unoptimized
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </ExpandablePortrait>
  );
}
