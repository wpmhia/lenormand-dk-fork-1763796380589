import type { Metadata } from "next";
import { createSafeJsonLd } from "@/lib/sanitize";

export const metadata: Metadata = {
  title: "Lenormand Card Meanings | Learn with Élise Laurent",
  description:
    "Study the source-compared core meanings and keywords of all 36 Lenormand cards, with contextual variants kept clearly separate.",
  alternates: {
    canonical: "/learn/card-meanings",
  },
  openGraph: {
    title: "Lenormand Card Meanings | Learn with Élise Laurent",
    description:
      "All 36 Lenormand card meanings, core keywords and contextual notes from the canonical card catalog.",
    type: "website",
    url: "/learn/card-meanings",
  },
};

export default function CardMeaningsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Lenormand Card Meanings",
    description:
      "Source-compared core meanings for all 36 Petit Lenormand cards.",
    url: "https://lenormand.dk/learn/card-meanings",
  };
  return (
    <>
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: createSafeJsonLd(itemListSchema) }}
      />
      {children}
    </>
  );
}
