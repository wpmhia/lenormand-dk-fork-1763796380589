import { NextRequest, NextResponse } from "next/server";
import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import { sanitizeRedirectDestination } from "@/lib/redirect-safety";
import { BodyTooLargeError, readBodyWithLimit } from "@/lib/rate-limit";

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
  let body: { code?: unknown; url?: unknown; permanent?: unknown };
  try {
    body = JSON.parse(await readBodyWithLimit(request, 2_000)) as typeof body;
  } catch (error) {
    const tooLarge = error instanceof BodyTooLargeError;
    return NextResponse.json(
      { error: tooLarge ? "Request body too large" : "Invalid request body" },
      { status: tooLarge ? 413 : 400, headers: corsHeaders },
    );
  }

  try {
    const code = typeof body.code === "string" ? body.code : null;
    const url = body.url;
    const permanent = body.permanent;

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
