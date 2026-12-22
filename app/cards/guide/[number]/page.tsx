import { notFound, permanentRedirect } from "next/navigation";
import { getCardById, getCards } from "@/lib/data";

interface CardGuidePageProps {
  params: Promise<{
    number: string;
  }>;
}

/**
 * Historic guide URLs are preserved as permanent redirects to the canonical
 * card detail page so there are not two competing pages for the same card.
 */
export default async function CardGuidePage({ params }: CardGuidePageProps) {
  const { number } = await params;
  const cardId = parseInt(number, 10);
  if (!Number.isInteger(cardId)) notFound();
  const card = getCardById(await getCards(), cardId);
  if (!card) notFound();
  permanentRedirect(`/cards/${card.id}`);
}
