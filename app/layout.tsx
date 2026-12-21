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
import { Providers } from "./providers";

// Self-hosted display face + system sans: the build never fetches fonts from the network.

export const metadata: Metadata = {
  metadataBase: new URL("https://lenormand.dk"),
  title: "Lenormand Intelligence | Every card tells a story",
  description:
    "Discover traditional Lenormand through thoughtful interpretations of your cards, their combinations and connections. Interpreted on your device.",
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
  authors: [{ name: "Lenormand Intelligence" }],
  creator: "Lenormand Intelligence",
  publisher: "Lenormand Intelligence",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://lenormand.dk",
    siteName: "Lenormand Intelligence",
    title: "Lenormand Intelligence | Every card tells a story",
    description:
      "Discover traditional Lenormand through thoughtful interpretations of your cards, their combinations and connections.",
    images: [
      {
        url: "https://lenormand.dk/images/hero-image-lenormand-victorian-portrait.webp",
        width: 960,
        height: 1280,
        alt: "Woman in a Victorian salon wearing a pearl necklace, holding a Lenormand card at a table with cards laid out",
        type: "image/webp",
      },
      {
        url: "https://lenormand.dk/favicon-512.png",
        width: 512,
        height: 512,
        alt: "Lenormand Intelligence compass-rose mark",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Lenormand Intelligence | Every card tells a story",
    description:
      "Discover traditional Lenormand through thoughtful interpretations of your cards.",
    images: ["https://lenormand.dk/images/hero-image-lenormand-victorian-portrait.webp"],
    creator: "@LenormandAI",
  },
  icons: {
    icon: [
      { rel: "icon", url: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", url: "/favicon.ico" },
      {
        rel: "icon",
        url: "/favicon-32x32.png",
        sizes: "32x32",
        type: "image/png",
      },
      {
        rel: "icon",
        url: "/favicon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        rel: "icon",
        url: "/favicon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    apple: "/favicon-192.png",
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
  name: "Lenormand Intelligence",
  description:
    "Discover traditional Lenormand through thoughtful interpretations of your cards, their combinations and connections. Interpreted on your device.",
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
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Lenormand" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="application-name" content="Lenormand Intelligence" />
        <script
          id="chunk-recovery-bootstrap"
          dangerouslySetInnerHTML={{ __html: CHUNK_RECOVERY_SCRIPT }}
        />
        <link rel="manifest" href="/manifest.json" />
        <link rel="preload" href={CARD_BACK_URL} as="image" type="image/webp" />
        <link rel="apple-touch-icon" href="/favicon-192.png" />
        <link rel="apple-touch-icon" sizes="192x192" href="/favicon-192.png" />
        <link rel="apple-touch-icon" sizes="512x512" href="/favicon-512.png" />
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
