import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Lenormand Combination Explorer | Learn with Élise Laurent",
  description:
    "Choose two Lenormand cards and study their shared contextual reference note, with provenance and limits kept clear.",
  alternates: {
    canonical: "/learn/combinations",
  },
  openGraph: {
    title: "Lenormand Combination Explorer | Learn with Élise Laurent",
    description:
      "Explore ordered Lenormand card combinations, core meanings and contextual interpretations without AI requests.",
    type: "website",
    url: "/learn/combinations",
  },
};

export default function CombinationsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
