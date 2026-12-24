import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Lenormand Readings | Lenormand",
  description:
    "Draw traditional Lenormand cards and receive your reading instantly, traditional card meanings, exact spread facts and one clear reading. Or copy the complete context to ChatGPT, Claude, Gemini, or any assistant.",
  openGraph: {
    title: "Lenormand Readings | Your Cards. Your Reading.",
    description:
      "We provide the cards, the Lenormand method and the interpretation of your story.",
    type: "website",
    url: "https://lenormand.dk/read",
  },
};

export default function ReadLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
