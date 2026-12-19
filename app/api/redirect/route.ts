import { NextRequest, NextResponse } from "next/server";
import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import { sanitizeRedirectDestination } from "@/lib/redirect-safety";

export async function OPTIONS() {
  return handleCorsPreflight();
}

const redirectMap: Record<string, string> = {
  reading: "/read/new",
  cards: "/cards",
  learn: "/learn",
  about: "/about",
  privacy: "/privacy",
  terms: "/terms",
  home: "/",
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.json(
      { error: "No redirect code provided" },
      { status: 400, headers: corsHeaders },
    );
  }

  const destination = redirectMap[code];

  if (!destination) {
    return NextResponse.json(
      { error: "Invalid redirect code" },
      { status: 404, headers: corsHeaders },
    );
  }

  return NextResponse.json(
    { url: destination },
    { headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400", ...corsHeaders } },
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { code, url, permanent } = body;

    let destination: string | null = null;

    if (code) {
      destination = redirectMap[code] || null;
    } else if (url) {
      const safe = sanitizeRedirectDestination(url);
      if (!safe.ok) {
        const error =
          safe.reason === "invalid-protocol"
            ? "Invalid URL protocol"
            : safe.reason === "credentials"
              ? "URL cannot contain credentials"
              : "Invalid URL provided. Only relative paths allowed.";
        return NextResponse.json(
          { error },
          { status: 400, headers: corsHeaders },
        );
      }
      destination = safe.path;
    }

    if (!destination) {
      return NextResponse.json(
        { error: "No valid destination found" },
        { status: 400, headers: corsHeaders },
      );
    }

    return NextResponse.json(
      {
        url: destination,
        permanent: permanent === true || permanent === "true",
      },
      { status: 200, headers: corsHeaders },
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400, headers: corsHeaders },
    );
  }
}
