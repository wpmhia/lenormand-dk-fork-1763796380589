import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  if (request.headers.has("Next-Action")) {
    return new NextResponse(null, { status: 404 });
  }

  const pathname = request.nextUrl.pathname;

  const response = NextResponse.next();

  // The public MCP endpoint is stateless and must not set a browser session cookie.
  if (pathname !== "/api/mcp" && !request.cookies.get("reading_session")) {
    response.cookies.set("reading_session", crypto.randomUUID(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("X-Permitted-Cross-Domain-Policies", "none");
  if (process.env.NODE_ENV === "production") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  // HTML documents reference build-specific chunk hashes. Never let a CDN or browser keep a
  // stale document after a deployment retires those chunks. Static assets and API responses
  // keep their own cache policy.
  const isStaticAsset =
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/images/") ||
    /\.(?:svg|png|jpe?g|gif|webp|avif|ico|css|js|map|woff2?|ttf|otf|txt|xml|json|webmanifest)$/i.test(pathname);
  if (!pathname.startsWith("/api/") && !isStaticAsset) {
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
    response.headers.set("CDN-Cache-Control", "no-store");
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Expires", "0");
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next|favicon.ico).*)"],
};
