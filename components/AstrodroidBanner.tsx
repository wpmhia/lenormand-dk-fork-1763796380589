"use client";

import { ArrowUpRight } from "lucide-react";
import { trackEvent } from "@/lib/analytics";

const BANNER_HREF = "https://astrodroid.net/";
const BANNER_LOGO = "/images/astrodroid/astrodroid-logo.png";
const BANNER_BRAND = "AstroDroid";
const BANNER_SUBTITLE = "Your personal astrology companion";
const BANNER_LABEL = `${BANNER_BRAND} — ${BANNER_SUBTITLE}`;

export function AstrodroidBanner() {
  return (
    <a
      href={BANNER_HREF}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${BANNER_LABEL} (opens in a new tab)`}
      onClick={() => trackEvent("astrodroid_banner_click")}
      className="group mx-auto flex min-h-16 w-full max-w-md items-center gap-3 rounded-xl border border-border/60 bg-card/40 px-3.5 py-2.5 text-left text-foreground transition-colors duration-200 hover:border-border hover:bg-card/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:min-h-[68px] sm:max-w-lg sm:gap-4 sm:px-4"
    >
      <span className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-border/70 bg-muted/40 sm:h-10 sm:w-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={BANNER_LOGO}
          alt=""
          aria-hidden="true"
          width={40}
          height={40}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium leading-5 tracking-[0.01em] text-foreground">
          {BANNER_BRAND}
        </span>
        <span className="mt-0.5 block truncate text-xs leading-4 text-muted-foreground">
          {BANNER_SUBTITLE}
        </span>
      </span>
      <ArrowUpRight
        className="h-4 w-4 shrink-0 text-muted-foreground/70 transition-colors duration-200 group-hover:text-primary"
        strokeWidth={1.75}
        aria-hidden="true"
      />
    </a>
  );
}
