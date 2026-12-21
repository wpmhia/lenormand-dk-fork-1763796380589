import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("h-6 w-6 shrink-0 text-primary", className)}
      aria-hidden="true"
      fill="none"
    >
      <circle cx="16" cy="16" r="13.25" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      <circle cx="16" cy="16" r="9.5" stroke="currentColor" strokeWidth="0.6" opacity="0.28" />
      <path
        d="M16 3.5l2.05 8.05L26 7.5l-3.9 6.45L28.5 16l-6.4 2.05L26 24.5l-7.95-4.05L16 28.5l-2.05-8.05L6 24.5l3.9-6.45L3.5 16l6.4-2.05L6 7.5l7.95 4.05L16 3.5z"
        fill="currentColor"
        opacity="0.92"
      />
      <circle cx="16" cy="16" r="2" fill="hsl(var(--background))" />
    </svg>
  );
}
