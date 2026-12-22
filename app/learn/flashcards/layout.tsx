import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Lenormand Flashcards | Learn with Élise Laurent",
  description:
    "Study all 36 Lenormand cards with lightweight spaced repetition: review due cards, revisit difficult cards and track mastered cards on this device.",
  alternates: {
    canonical: "/learn/flashcards",
  },
};

export default function FlashcardsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
