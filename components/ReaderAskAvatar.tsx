import Image from "next/image";
import readerAsk from "@/assets/reader/lenormand-reader-ask.webp";
import { cn } from "@/lib/utils";

export const READER_ASK_ALT = "Fictional Victorian Lenormand reader attentively listening";

interface ReaderAskAvatarProps {
  className?: string;
}

export function ReaderAskAvatar({ className }: ReaderAskAvatarProps) {
  return (
    <span
      className={cn(
        "relative inline-flex h-10 w-10 shrink-0 overflow-hidden rounded-full border border-primary/75 bg-card shadow-elevation-1 ring-1 ring-primary/15 sm:h-12 sm:w-12",
        className,
      )}
      data-testid="reader-ask-avatar"
    >
      <Image
        src={readerAsk}
        alt={READER_ASK_ALT}
        width={96}
        height={96}
        sizes="(max-width: 639px) 40px, 48px"
        unoptimized
        className="h-full w-full object-cover"
      />
    </span>
  );
}
