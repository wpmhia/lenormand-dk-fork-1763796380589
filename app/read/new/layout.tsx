import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "New Lenormand Reading | Lenormand Intelligence",
  description:
    "Ask your question, draw your Lenormand cards, and receive your reading instantly. Free, no account required.",
  openGraph: {
    title: "New Lenormand Reading",
    description:
      "Draw traditional Lenormand cards and receive your reading on the spot.",
    type: "website",
    url: "https://lenormand.dk/read/new",
  },
};

export default function NewReadLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
