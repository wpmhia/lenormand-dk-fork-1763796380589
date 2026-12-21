import { CARD_BACK_URL } from "@/lib/card-assets";
import { cn } from "@/lib/utils";

interface CardBackProps {
  className?: string;
  label?: string;
  decorative?: boolean;
}

export function CardBack({
  className,
  label = "Face-down Lenormand card",
  decorative = false,
}: CardBackProps) {
  return (
    <div
      className={cn("card-back", className)}
      style={{ backgroundImage: `url(${CARD_BACK_URL})` }}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? true : undefined}
    />
  );
}
