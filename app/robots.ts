import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = "https://lenormand.dk";

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/.next/", "/env-check", "/redirect", "/history", "/read/shared/"],
      },
      {
        userAgent: "GPTBot",
        allow: "/",
        disallow: ["/api/", "/env-check", "/redirect", "/history", "/read/shared/"],
      },
      {
        userAgent: "CCBot",
        allow: "/",
        disallow: ["/api/", "/env-check", "/redirect", "/history", "/read/shared/"],
      },
      {
        userAgent: "ChatGPT-User",
        allow: "/",
        disallow: ["/api/", "/env-check", "/redirect", "/history", "/read/shared/"],
      },
      {
        userAgent: "Googlebot",
        allow: "/",
        disallow: ["/api/", "/.next/", "/env-check", "/redirect", "/history", "/read/shared/"],
      },
      {
        userAgent: "Bingbot",
        allow: "/",
        disallow: ["/api/", "/.next/", "/env-check", "/redirect", "/history", "/read/shared/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
