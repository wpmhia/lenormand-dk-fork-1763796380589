import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCardById, getCards } from "@/lib/data";
import CardDetailClient from "@/app/cards/[id]/CardDetailClient";

export const revalidate = 3600;

interface PageProps {
  params: Promise<{ id: string }>;
}

function parseCardId(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id >= 1 && id <= 36 ? id : null;
}

export async function generateStaticParams() {
  return getCards().map((card) => ({ id: card.id.toString() }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const cardId = parseCardId(id);
  const card = cardId === null ? undefined : getCardById(getCards(), cardId);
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
      title: `${card.name}: Lenormand Card #${card.id}`,
      description,
      type: "article",
      url: `/learn/card-meanings/${card.id}`,
    },
  };
}

export default async function CardMeaningPage({ params }: PageProps) {
  const { id } = await params;
  const cardId = parseCardId(id);
  const allCards = getCards();
  const card = cardId === null ? undefined : getCardById(allCards, cardId);
  if (!card) notFound();

  return (
    <CardDetailClient card={card} allCards={allCards} variant="learn" />
  );
}
