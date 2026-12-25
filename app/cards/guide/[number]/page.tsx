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
  if (!/^\d+$/.test(number)) notFound();
  const cardId = Number(number);
  if (!Number.isSafeInteger(cardId) || cardId < 1 || cardId > 36) notFound();
  const card = getCardById(await getCards(), cardId);
  if (!card) notFound();
  permanentRedirect(`/cards/${card.id}`);
}
