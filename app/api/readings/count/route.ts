export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { getReadingCount, formatReadingCount } from "@/lib/counter";
import { corsHeaders, handleCorsPreflight } from "@/lib/cors";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET() {
  try {
    const count = await getReadingCount();

    if (count === null) {
      return new Response(
        JSON.stringify({ available: false, count: null, formatted: null }),
        {
          status: 503,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "private, no-cache, no-store",
            ...corsHeaders,
          },
        },
      );
    }

    return new Response(
      JSON.stringify({
        available: true,
        count,
        formatted: formatReadingCount(count),
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-cache, no-store",
          ...corsHeaders,
        },
      },
    );
  } catch {
    return new Response(
      JSON.stringify({ available: false, count: null, formatted: null }),
      {
        status: 503,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-cache, no-store",
          ...corsHeaders,
        },
      },
    );
  }
}
