import SharedReadingClient from "./SharedReadingClient";

interface PageProps {
  params: Promise<{
    encoded: string;
  }>;
}

export default async function SharedReadingPage({ params }: PageProps) {
  const { encoded } = await params;
  return <SharedReadingClient encoded={encoded} />;
}
