import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Practice Readings | Learn Lenormand with Élise Laurent",
  description:
    "Guided Lenormand practice readings: single card, three-card and five-card lines, Petit Tableau and Grand Tableau, with hints and sample interpretations.",
  alternates: {
    canonical: "/learn/practice",
  },
};

export default function PracticeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
