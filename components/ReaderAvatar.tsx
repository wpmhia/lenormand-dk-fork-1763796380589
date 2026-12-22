import Image from "next/image";
import readerAvatar from "@/assets/avatar/lenormand-reader-avatar.webp";
import readerAvatarOriginal from "@/assets/avatar/lenormand-reader.png";
import { ExpandablePortrait } from "@/components/ExpandablePortrait";
import { resolveAssetSrc } from "@/lib/media-assets";
import { cn } from "@/lib/utils";

// Import the local asset so Next bundles it into the deployment's static media.
export const READER_AVATAR_URL = resolveAssetSrc(readerAvatar);
export const READER_AVATAR_ALT = "Fictional Victorian Lenormand reader portrait";
export const READER_AVATAR_ORIGINAL_URL = resolveAssetSrc(readerAvatarOriginal);

interface ReaderAvatarProps {
  className?: string;
}

export function ReaderAvatar({ className }: ReaderAvatarProps) {
  return (
    <ExpandablePortrait
      dataTestId="reader-avatar"
      ariaLabel="Enlarge Lenormand reader portrait"
      className={cn(
        "inline-flex h-12 w-12 shrink-0 rounded-full border border-primary/75 bg-card shadow-elevation-1 ring-1 ring-primary/15 transition-shadow duration-200 hover:shadow-elevation-2 hover:ring-primary/35 min-[360px]:h-14 min-[360px]:w-14 md:h-[72px] md:w-[72px]",
        className,
      )}
      portrait={{
        src: READER_AVATAR_ORIGINAL_URL,
        alt: READER_AVATAR_ALT,
        width: 1254,
        height: 1254,
        title: "Lenormand reader",
        description: "Full-resolution uncropped portrait of the fictional Victorian Lenormand reader.",
      }}
    >
      <Image
        src={readerAvatar}
        alt={READER_AVATAR_ALT}
        width={144}
        height={144}
        sizes="(max-width: 767px) 56px, 72px"
        unoptimized
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </ExpandablePortrait>
  );
}
