"use client";

import { trackEvent } from "@/lib/analytics";

const BANNER_ALT =
  "Discover Astrodroid, your free personal astrology companion, from the creators of Lenormand.dk.";

const BANNER_HREF = "https://astrodroid.net/";

export function AstrodroidBanner() {
  return (
    <a
      href={BANNER_HREF}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackEvent("astrodroid_banner_click")}
      className="block overflow-hidden rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span className="block aspect-[720/650] w-full sm:aspect-[2172/724]">
        <picture>
          <source
            media="(min-width: 640px)"
            type="image/avif"
            srcSet="/images/astrodroid/astrodroid-banner-desktop-1280.avif 1280w, /images/astrodroid/astrodroid-banner-desktop-2172.avif 2172w"
            sizes="(min-width: 1280px) 1216px, calc(100vw - 48px)"
          />
          <source
            media="(min-width: 640px)"
            type="image/webp"
            srcSet="/images/astrodroid/astrodroid-banner-desktop-1280.webp 1280w, /images/astrodroid/astrodroid-banner-desktop-2172.webp 2172w"
            sizes="(min-width: 1280px) 1216px, calc(100vw - 48px)"
          />
          <source
            type="image/avif"
            srcSet="/images/astrodroid/astrodroid-banner-mobile-480.avif 480w, /images/astrodroid/astrodroid-banner-mobile-720.avif 720w"
            sizes="(max-width: 639px) calc(100vw - 32px), 1216px"
          />
          <source
            type="image/webp"
            srcSet="/images/astrodroid/astrodroid-banner-mobile-480.webp 480w, /images/astrodroid/astrodroid-banner-mobile-720.webp 720w"
            sizes="(max-width: 639px) calc(100vw - 32px), 1216px"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/astrodroid/astrodroid-banner-desktop-1280.webp"
            alt={BANNER_ALT}
            width={2172}
            height={724}
            loading="lazy"
            decoding="async"
            className="block h-full w-full"
          />
        </picture>
      </span>
    </a>
  );
}
