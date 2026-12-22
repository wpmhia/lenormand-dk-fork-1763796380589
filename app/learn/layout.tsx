import type { Metadata } from "next";
import Script from "next/script";
import { createSafeJsonLd } from "@/lib/sanitize";
import { COURSE_MODULES, TOTAL_COURSE_MODULES } from "@/lib/learn/course";

export const metadata: Metadata = {
  title: "Learn Lenormand with Élise Laurent | Lenormand.dk",
  description:
    "Learn the art of Lenormand with Élise Laurent, from your first card to the Grand Tableau: card meanings, combinations, spreads, flashcards, practice readings and case studies.",
  keywords: [
    "learn Lenormand",
    "Lenormand course",
    "Lenormand card meanings",
    "how to read Lenormand",
    "Lenormand reading techniques",
    "Lenormand combinations",
    "Lenormand spreads",
    "Lenormand flashcards",
    "Lenormand practice readings",
    "Grand Tableau",
    "Élise Laurent",
  ],
  alternates: {
    canonical: "/learn",
  },
  openGraph: {
    title: "Learn the Art of Lenormand | Élise Laurent",
    description:
      "From your first card to the Grand Tableau. Discover how the cards speak when you read them together.",
    type: "website",
    url: "/learn",
    siteName: "Lenormand",
    images: [
      {
        url: "/images/learn/elise-learn-hero.webp",
        width: 1672,
        height: 941,
        alt: "Élise Laurent in a burgundy Victorian dress, gold-wire spectacles and gold choker, teaching in her study.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Learn the Art of Lenormand | Élise Laurent",
    description:
      "Card meanings, combinations, spreads, flashcards and guided practice from your first card to the Grand Tableau.",
    images: ["/images/learn/elise-learn-hero.webp"],
  },
};

export default function LearnLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const learningSchema = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: "Learn the Art of Lenormand",
    description:
      "A guided Lenormand course with Élise Laurent: card meanings, combinations, spreads, flashcards, practice readings and case studies.",
    url: "https://lenormand.dk/learn",
    provider: {
      "@type": "Organization",
      name: "Lenormand",
      url: "https://lenormand.dk",
    },
    educationalLevel: "Beginner to Advanced",
    inLanguage: "en",
    isAccessibleForFree: true,
    numberOfCredits: TOTAL_COURSE_MODULES,
    hasPart: COURSE_MODULES.map((module) => ({
      "@type": "Course",
      name: module.title,
      description: module.description,
      url: `https://lenormand.dk/learn/${module.id}`,
      position: module.order,
    })),
  };

  return (
    <>
      <Script
        id="learn-course-schema"
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: createSafeJsonLd(learningSchema) }}
      />
      {children}
    </>
  );
}
