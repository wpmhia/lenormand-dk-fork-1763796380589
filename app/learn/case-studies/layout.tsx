import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Lenormand Case Studies | Learn with Élise Laurent",
  description:
    "Study fictional Lenormand case studies step by step, with questions, drawn cards, position analysis and clear limits.",
  alternates: {
    canonical: "/learn/case-studies",
  },
};

export default function CaseStudiesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
