import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Shared Lenormand Reading | Lenormand",
  robots: { index: false, follow: false },
};

export default function SharedReadingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
