import "./globals.css";
import type { Metadata } from "next";
import Script from "next/script";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/header";
import { InstallPromptBanner } from "@/components/InstallPromptBanner";
import { ChunkLoadRecovery } from "@/components/ChunkLoadRecovery";
import { CHUNK_RECOVERY_SCRIPT } from "@/lib/chunk-recovery";
import { Suspense } from "react";
import { createSafeJsonLd } from "@/lib/sanitize";
import { UMAMI_PRIVACY_BOOTSTRAP } from "@/lib/analytics";
import { CARD_BACK_URL } from "@/lib/card-assets";
import { FAVICON_REVISION } from "@/lib/favicon";
import { Providers } from "./providers";

// Self-hosted display face + system sans: the build never fetches fonts from the network.

const FAVICON = {
  ico: `/favicon.ico?v=${FAVICON_REVISION}`,
  svg: `/favicon.svg?v=${FAVICON_REVISION}`,
  png32: `/favicon-32x32.png?v=${FAVICON_REVISION}`,
  png192: `/favicon-192.png?v=${FAVICON_REVISION}`,
  png512: `/favicon-512.png?v=${FAVICON_REVISION}`,
} as const;

export const metadata: Metadata = {
  metadataBase: new URL("https://lenormand.dk"),
  title: "Lenormand | Every card tells a story",
  description:
    "Discover traditional Lenormand through thoughtful interpretations of your cards, their combinations and connections. Traditional card meanings, exact spread facts and one clear reading.",
  keywords: [
    "Lenormand cards",
    "Lenormand readings",
    "Lenormand sentence reading",
    "practical Lenormand",
    "Lenormand 3 card spread",
    "Lenormand 9 card spread",
    "Lenormand Grand Tableau",
    "Lenormand card meanings",
    "online Lenormand",
    "lenormand vs tarot",
    "card divination",
    "36 card deck",
    "Marie-Anne Lenormand",
    "cartomancy",
    "clear card answers",
  ],
  authors: [{ name: "Lenormand" }],
  creator: "Lenormand",
  publisher: "Lenormand",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://lenormand.dk",
    siteName: "Lenormand",
    title: "Lenormand | Every card tells a story",
    description:
      "Discover traditional Lenormand through thoughtful interpretations of your cards, their combinations and connections.",
    images: [
      {
        url: "https://lenormand.dk/images/lenormand-hero-desktop.webp?v=038b59e1cbd6",
        width: 1672,
        height: 941,
        alt: "Dark-haired Victorian woman in a velvet dress with Lenormand cards laid out on a table",
        type: "image/webp",
      },
      {
        url: `https://lenormand.dk${FAVICON.png512}`,
        width: 512,
        height: 512,
        alt: "Lenormand compass-rose mark",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Lenormand | Every card tells a story",
    description:
      "Discover traditional Lenormand through thoughtful interpretations of your cards.",
    images: ["https://lenormand.dk/images/lenormand-hero-desktop.webp?v=038b59e1cbd6"],
    creator: "@LenormandAI",
  },
  icons: {
    icon: [
      { rel: "icon", url: FAVICON.svg, type: "image/svg+xml" },
      { rel: "icon", url: FAVICON.ico },
      {
        rel: "icon",
        url: FAVICON.png32,
        sizes: "32x32",
        type: "image/png",
      },
      {
        rel: "icon",
        url: FAVICON.png192,
        sizes: "192x192",
        type: "image/png",
      },
      {
        rel: "icon",
        url: FAVICON.png512,
        sizes: "512x512",
        type: "image/png",
      },
    ],
    apple: FAVICON.png192,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  alternates: {
    canonical: "https://lenormand.dk",
    languages: {
      "x-default": "https://lenormand.dk",
      "en": "https://lenormand.dk",
    },
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Lenormand",
  description:
    "Discover traditional Lenormand through thoughtful interpretations of your cards, their combinations and connections. Traditional card meanings, exact spread facts and one clear reading.",
  url: "https://lenormand.dk",
  applicationCategory: "Lifestyle",
  isAccessibleForFree: true,
  developer: {
    "@type": "Organization",
    name: "Humanstack",
    url: "https://humanstack.dk/",
  },
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is Lenormand?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Lenormand is a 36-card cartomancy system named after Marie-Anne Lenormand. It uses everyday symbolism read in combinations to tell stories.",
      },
    },
    {
      "@type": "Question",
      name: "How many cards are in a Lenormand deck?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "A traditional Lenormand deck has exactly 36 cards, from the Rider (card 1) to the Cross (card 36).",
      },
    },
    {
      "@type": "Question",
      name: "How do Lenormand cards differ from tarot?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Lenormand uses 36 concrete cards read as sentences for direct guidance, while Tarot uses 78 archetypal cards for psychological insight.",
      },
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover" />
        <meta name="theme-color" content="#0B141E" />
        <meta name="color-scheme" content="dark" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Lenormand" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="application-name" content="Lenormand" />
        <script
          id="chunk-recovery-bootstrap"
          dangerouslySetInnerHTML={{ __html: CHUNK_RECOVERY_SCRIPT }}
        />
        <link rel="manifest" href="/manifest.json" />
        <link rel="preload" href={CARD_BACK_URL} as="image" type="image/webp" />
        <link rel="apple-touch-icon" href={FAVICON.png192} />
        <link rel="apple-touch-icon" sizes="192x192" href={FAVICON.png192} />
        <link rel="apple-touch-icon" sizes="512x512" href={FAVICON.png512} />
        <script
          id="umami-privacy-bootstrap"
          dangerouslySetInnerHTML={{ __html: UMAMI_PRIVACY_BOOTSTRAP }}
        />
        <Script
          defer
          src="https://gstat.up.railway.app/script.js"
          data-website-id="725954cf-c348-4e03-9516-bf3afd9dbaef"
          data-exclude-search="true"
          data-exclude-hash="true"
          data-before-send="__umamiBeforeSend"
          data-do-not-track="true"
        />
        <Script
          defer
          src="https://gstat.up.railway.app/recorder.js"
          data-website-id="725954cf-c348-4e03-9516-bf3afd9dbaef"
        />
        <Script
          id="schema-org"
          type="application/ld+json"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: createSafeJsonLd(structuredData) }}
        />
        <Script
          id="faq-schema"
          type="application/ld+json"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: createSafeJsonLd(faqSchema) }}
        />
      </head>
      <body className="antialiased" suppressHydrationWarning>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
        >
          Skip to main content
        </a>
        <TooltipProvider>
          <Providers>
            <div
              className="flex min-h-screen flex-col bg-background text-foreground"
              suppressHydrationWarning
            >
              <Header />
              <main id="main-content" className="flex-grow">{children}</main>
              <Footer />
            </div>
            <Toaster />
            <ChunkLoadRecovery />
            <InstallPromptBanner />
          </Providers>
        </TooltipProvider>
      </body>
    </html>
  );
}
