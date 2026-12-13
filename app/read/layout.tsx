import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Lenormand Readings | Lenormand Intelligence",
  description:
    "Draw traditional Lenormand cards and receive your reading instantly, interpreted on your device. Or copy the complete context to ChatGPT, Claude, Gemini, or any assistant.",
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
