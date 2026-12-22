import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCardById, getCards } from "@/lib/data";
import CardDetailClient from "@/app/cards/[id]/CardDetailClient";

export const revalidate = 3600;

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateStaticParams() {
  return getCards().map((card) => ({ id: card.id.toString() }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const card = getCardById(getCards(), parseInt(id, 10));
  if (!card) {
    return {
      title: "Card Not Found | Lenormand",
      description: "The requested Lenormand card could not be found.",
    };
  }
  const description = `Study ${card.name} (card #${card.id}) in the Lenormand course: source-compared core meaning, keywords, contextual notes and review status.`;
  return {
    title: `${card.name} Lenormand Meaning | Learn Lenormand`,
    description,
    alternates: {
      canonical: `/cards/${card.id}`,
    },
    openGraph: {
      title: `${card.name} — Lenormand Card #${card.id}`,
      description,
      type: "article",
      url: `/learn/card-meanings/${card.id}`,
    },
  };
}

export default async function CardMeaningPage({ params }: PageProps) {
  const { id } = await params;
  const cardId = parseInt(id, 10);
  const allCards = getCards();
  const card = getCardById(allCards, cardId);
  if (!card) notFound();

  return (
    <CardDetailClient card={card} allCards={allCards} variant="learn" />
  );
}
