import { CardImage } from "@/components/CardImage";
import { cn } from "@/lib/utils";

export const READER_AVATAR_URL = "/images/lenormand-reader-avatar.webp";
export const READER_AVATAR_ALT = "Fictional Victorian Lenormand reader portrait";

interface ReaderAvatarProps {
  className?: string;
}

export function ReaderAvatar({ className }: ReaderAvatarProps) {
  return (
    <span
      className={cn(
        "relative inline-flex h-12 w-12 shrink-0 overflow-hidden rounded-full border border-primary/75 bg-card shadow-elevation-1 ring-1 ring-primary/15 min-[360px]:h-14 min-[360px]:w-14 md:h-[72px] md:w-[72px]",
        className,
      )}
      data-testid="reader-avatar"
    >
      <CardImage
        src={READER_AVATAR_URL}
        alt={READER_AVATAR_ALT}
        width={144}
        height={144}
        sizes="(max-width: 767px) 56px, 72px"
        className="h-full w-full object-cover"
      />
    </span>
  );
}
